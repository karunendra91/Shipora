package com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.service;

import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.dto.request.CreateParcelRequest;
import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.dto.request.UpdateParcelStatusRequest;
import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.dto.response.ParcelResponse;
import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.entity.Parcel;
import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.entity.AppUser;
import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.repository.ParcelRepository;
import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.repository.UserRepository;
import java.util.UUID;
import java.util.Map;
import java.util.Set;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.entity.UserRole;

@Service
public class ParcelService {
    private static final Map<Parcel.ParcelStatus, Set<Parcel.ParcelStatus>> ALLOWED_STATUS_CHANGES = Map.of(
            Parcel.ParcelStatus.BOOKED, Set.of(Parcel.ParcelStatus.PICKED_UP, Parcel.ParcelStatus.CANCELLED),
            Parcel.ParcelStatus.PICKED_UP, Set.of(Parcel.ParcelStatus.IN_TRANSIT, Parcel.ParcelStatus.CANCELLED),
            Parcel.ParcelStatus.IN_TRANSIT, Set.of(Parcel.ParcelStatus.OUT_FOR_DELIVERY, Parcel.ParcelStatus.CANCELLED),
            Parcel.ParcelStatus.OUT_FOR_DELIVERY, Set.of(Parcel.ParcelStatus.DELIVERED, Parcel.ParcelStatus.CANCELLED),
            Parcel.ParcelStatus.DELIVERED, Set.of(),
            Parcel.ParcelStatus.CANCELLED, Set.of()
    );

    private final ParcelRepository parcelRepository;
    private final UserRepository userRepository;
    private final ParcelEmailService parcelEmailService;
    private final TransactionTemplate transactionTemplate;

    public ParcelService(
            ParcelRepository parcelRepository,
            UserRepository userRepository,
            ParcelEmailService parcelEmailService,
            PlatformTransactionManager transactionManager
    ) {
        this.parcelRepository = parcelRepository;
        this.userRepository = userRepository;
        this.parcelEmailService = parcelEmailService;
        this.transactionTemplate = new TransactionTemplate(transactionManager);
    }

    public ParcelResponse createParcel(CreateParcelRequest request, String userEmail) {
        ParcelAndCustomer result = transactionTemplate.execute(transactionStatus -> {
            AppUser creator = userRepository.findByEmail(userEmail)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authenticated user was not found"));
            Parcel parcel = new Parcel(
                    generateTrackingNumber(),
                    request.senderName().trim(),
                    request.senderPhone().trim(),
                    request.senderAddress().trim(),
                    request.recipientName().trim(),
                    request.recipientPhone().trim(),
                    request.recipientAddress().trim(),
                    request.weightKg()
            );
            parcel.setCreatedBy(creator);
            return new ParcelAndCustomer(
                    parcelRepository.saveAndFlush(parcel),
                    creator.getName(),
                    creator.getEmail(),
                    null
            );
        });
        if (result == null) {
            throw new IllegalStateException("Parcel creation transaction returned no result");
        }
        Parcel saved = result.parcel();
        boolean emailSent = parcelEmailService.sendBookingEmail(saved, result.customerName(), result.customerEmail());
        return toResponse(saved, emailSent, emailSent
                ? "Parcel booked successfully and the confirmation email was sent."
                : "Parcel booked successfully, but the confirmation email could not be sent.");
    }

    public ParcelResponse updateStatus(Long parcelId, UpdateParcelStatusRequest request, String userEmail, boolean admin) {
        ParcelAndCustomer result = transactionTemplate.execute(transactionStatus -> {
            Parcel parcel = parcelRepository.findByIdForUpdate(parcelId)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Parcel not found"));
            if (!admin && (parcel.getAssignedAgent() == null || !parcel.getAssignedAgent().getEmail().equals(userEmail))) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Delivery agents can update only their assigned parcels");
            }
            Parcel.ParcelStatus previousStatus = parcel.getStatus();
            if (!ALLOWED_STATUS_CHANGES.get(previousStatus).contains(request.status())) {
                throw new ResponseStatusException(
                        HttpStatus.CONFLICT,
                        "Parcel status cannot change from " + previousStatus + " to " + request.status()
                );
            }
            parcel.setStatus(request.status());
            Parcel saved = parcelRepository.saveAndFlush(parcel);
            AppUser customer = saved.getCreatedBy();
            return new ParcelAndCustomer(
                    saved,
                    customer == null ? null : customer.getName(),
                    customer == null ? null : customer.getEmail(),
                    previousStatus
            );
        });
        if (result == null) {
            throw new IllegalStateException("Parcel status transaction returned no result");
        }
        boolean emailSent = parcelEmailService.sendStatusEmail(
                result.parcel(), result.customerName(), result.customerEmail(), result.previousStatus());
        return toResponse(result.parcel(), emailSent, emailSent
                ? "Parcel status updated successfully and the customer notification was sent."
                : "Parcel status updated, but notification email could not be sent.");
    }

    private record ParcelAndCustomer(
            Parcel parcel,
            String customerName,
            String customerEmail,
            Parcel.ParcelStatus previousStatus
    ) {}

    @Transactional(readOnly = true)
    public ParcelResponse getParcel(Long parcelId) {
        Parcel parcel = parcelRepository.findById(parcelId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Parcel not found"));
        return toResponse(parcel);
    }

    @Transactional(readOnly = true)
    public ParcelResponse getAssignedParcel(Long parcelId, String agentEmail) {
        Parcel parcel = parcelRepository.findById(parcelId)
                .filter(p -> p.getAssignedAgent() != null && p.getAssignedAgent().getEmail().equals(agentEmail))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Parcel not found"));
        return toResponse(parcel);
    }

    @Transactional(readOnly = true)
    public ParcelResponse getMyParcel(Long parcelId, String userEmail) {
        Parcel parcel = parcelRepository.findByIdAndCreatedByEmail(parcelId, userEmail)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Parcel not found"));
        return toResponse(parcel);
    }

    @Transactional(readOnly = true)
    public ParcelResponse getParcelByTrackingNumber(String trackingNumber) {
        Parcel parcel = parcelRepository.findByTrackingNumber(trackingNumber.trim().toUpperCase())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Parcel not found"));
        return toResponse(parcel);
    }

    @Transactional(readOnly = true)
    public ParcelResponse getAssignedParcelByTrackingNumber(String trackingNumber, String agentEmail) {
        Parcel parcel = parcelRepository.findByTrackingNumber(trackingNumber.trim().toUpperCase())
                .filter(p -> p.getAssignedAgent() != null && p.getAssignedAgent().getEmail().equals(agentEmail))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Parcel not found"));
        return toResponse(parcel);
    }

    @Transactional(readOnly = true)
    public Page<ParcelResponse> getAssignedParcels(String agentEmail, Pageable pageable) {
        return parcelRepository.findByAssignedAgentEmail(agentEmail, pageable).map(this::toResponse);
    }

    @Transactional(readOnly = true)
    public ParcelResponse getMyParcelByTrackingNumber(String trackingNumber, String userEmail) {
        Parcel parcel = parcelRepository.findByTrackingNumberAndCreatedByEmail(
                        trackingNumber.trim().toUpperCase(), userEmail)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Parcel not found"));
        return toResponse(parcel);
    }

    @Transactional(readOnly = true)
    public Page<ParcelResponse> getParcels(Pageable pageable) {
        return parcelRepository.findAll(pageable).map(this::toResponse);
    }

    @Transactional(readOnly = true)
    public Page<ParcelResponse> getMyParcels(String userEmail, Pageable pageable) {
        return parcelRepository.findByCreatedByEmail(userEmail, pageable).map(this::toResponse);
    }

    @Transactional(readOnly = true)
    public Page<ParcelResponse> getAgentParcels(Long agentId, Pageable pageable) {
        AppUser agent = userRepository.findById(agentId)
                .filter(user -> user.getRole() == UserRole.DELIVERY_AGENT)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Delivery agent not found"));
        return parcelRepository.findByAssignedAgentEmail(agent.getEmail(), pageable).map(this::toResponse);
    }

    @Transactional
    public ParcelResponse assignParcel(Long parcelId, Long agentId) {
        Parcel parcel = parcelRepository.findById(parcelId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Parcel not found"));
        AppUser agent = userRepository.findById(agentId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Delivery agent not found"));
        if (agent.getRole() != UserRole.DELIVERY_AGENT) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Parcel can only be assigned to a delivery agent");
        }
        if (!agent.isActive()) throw new ResponseStatusException(HttpStatus.CONFLICT, "Inactive agents cannot receive assignments");
        parcel.setAssignedAgent(agent);
        return toResponse(parcelRepository.save(parcel));
    }

    private String generateTrackingNumber() {
        String trackingNumber;
        do {
            trackingNumber = "ZP" + UUID.randomUUID().toString().replace("-", "").substring(0, 20).toUpperCase();
        } while (parcelRepository.existsByTrackingNumber(trackingNumber));
        return trackingNumber;
    }

    private ParcelResponse toResponse(Parcel parcel) {
        return toResponse(parcel, false, null);
    }

    private ParcelResponse toResponse(Parcel parcel, boolean emailSent, String message) {
        return new ParcelResponse(
                parcel.getId(),
                parcel.getTrackingNumber(),
                parcel.getSenderName(),
                parcel.getSenderPhone(),
                parcel.getSenderAddress(),
                parcel.getRecipientName(),
                parcel.getRecipientPhone(),
                parcel.getRecipientAddress(),
                parcel.getWeightKg(),
                parcel.getStatus(),
                parcel.getCreatedAt(),
                parcel.getUpdatedAt(),
                emailSent,
                message
        );
    }
}
