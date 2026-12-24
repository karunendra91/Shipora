package com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.controller;

import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.dto.request.CreateParcelRequest;
import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.dto.request.UpdateParcelStatusRequest;
import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.dto.response.ParcelResponse;
import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.service.ParcelService;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import java.security.Principal;
import org.springframework.security.core.Authentication;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/parcels")
public class ParcelController {
    private final ParcelService parcelService;

    public ParcelController(ParcelService parcelService) {
        this.parcelService = parcelService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('CUSTOMER', 'ADMIN')")
    public ParcelResponse createParcel(@Valid @RequestBody CreateParcelRequest request, Principal principal) {
        return parcelService.createParcel(request, principal.getName());
    }

    @GetMapping("/{parcelId}")
    @PreAuthorize("hasAnyRole('CUSTOMER', 'DELIVERY_AGENT', 'ADMIN')")
    public ParcelResponse getParcel(@PathVariable Long parcelId, Principal principal, Authentication authentication) {
        if (authentication.getAuthorities().stream().anyMatch(a -> a.getAuthority().equals("ROLE_CUSTOMER"))) {
            return parcelService.getMyParcel(parcelId, principal.getName());
        }
        if (authentication.getAuthorities().stream().anyMatch(a -> a.getAuthority().equals("ROLE_DELIVERY_AGENT"))) {
            return parcelService.getAssignedParcel(parcelId, principal.getName());
        }
        return parcelService.getParcel(parcelId);
    }

    @GetMapping("/tracking/{trackingNumber}")
    @PreAuthorize("hasAnyRole('CUSTOMER', 'DELIVERY_AGENT', 'ADMIN')")
    public ParcelResponse getParcelByTrackingNumber(
            @PathVariable String trackingNumber, Principal principal, Authentication authentication
    ) {
        if (authentication.getAuthorities().stream().anyMatch(a -> a.getAuthority().equals("ROLE_CUSTOMER"))) {
            return parcelService.getMyParcelByTrackingNumber(trackingNumber, principal.getName());
        }
        if (authentication.getAuthorities().stream().anyMatch(a -> a.getAuthority().equals("ROLE_DELIVERY_AGENT"))) {
            return parcelService.getAssignedParcelByTrackingNumber(trackingNumber, principal.getName());
        }
        return parcelService.getParcelByTrackingNumber(trackingNumber);
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('CUSTOMER', 'DELIVERY_AGENT', 'ADMIN')")
    public Page<ParcelResponse> getParcels(
            Principal principal,
            Authentication authentication,
            @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable
    ) {
        if (authentication.getAuthorities().stream().anyMatch(a -> a.getAuthority().equals("ROLE_DELIVERY_AGENT"))) {
            return parcelService.getAssignedParcels(principal.getName(), pageable);
        }
        return parcelService.getParcels(pageable);
    }

    @GetMapping("/my")
    @PreAuthorize("hasRole('CUSTOMER')")
    public Page<ParcelResponse> getMyParcels(
            Principal principal,
            @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable
    ) {
        return parcelService.getMyParcels(principal.getName(), pageable);
    }

    @GetMapping("/assigned")
    @PreAuthorize("hasRole('DELIVERY_AGENT')")
    public Page<ParcelResponse> getAssignedParcels(
            Principal principal,
            @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable
    ) {
        return parcelService.getAssignedParcels(principal.getName(), pageable);
    }

    @PatchMapping("/{parcelId}/status")
    @PreAuthorize("hasAnyRole('DELIVERY_AGENT', 'ADMIN')")
    public ParcelResponse updateParcelStatus(
            @PathVariable Long parcelId,
            @Valid @RequestBody UpdateParcelStatusRequest request,
            Principal principal,
            Authentication authentication
    ) {
        boolean admin = authentication.getAuthorities().stream().anyMatch(a -> a.getAuthority().equals("ROLE_ADMIN"));
        return parcelService.updateStatus(parcelId, request, principal.getName(), admin);
    }
}
