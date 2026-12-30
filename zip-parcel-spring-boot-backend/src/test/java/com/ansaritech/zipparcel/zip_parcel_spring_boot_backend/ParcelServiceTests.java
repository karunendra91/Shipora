package com.ansaritech.zipparcel.zip_parcel_spring_boot_backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.dto.request.CreateParcelRequest;
import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.dto.request.UpdateParcelStatusRequest;
import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.entity.AppUser;
import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.entity.Parcel;
import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.entity.Parcel.ParcelStatus;
import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.entity.UserRole;
import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.repository.ParcelRepository;
import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.repository.UserRepository;
import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.service.ParcelEmailService;
import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.service.ParcelService;
import java.math.BigDecimal;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.TransactionSystemException;
import org.springframework.transaction.support.SimpleTransactionStatus;
import org.springframework.web.server.ResponseStatusException;

class ParcelServiceTests {
    private ParcelRepository parcelRepository;
    private UserRepository userRepository;
    private ParcelEmailService emailService;
    private PlatformTransactionManager transactionManager;
    private ParcelService parcelService;
    private AppUser customer;

    @BeforeEach
    void setUp() {
        parcelRepository = mock(ParcelRepository.class);
        userRepository = mock(UserRepository.class);
        emailService = mock(ParcelEmailService.class);
        transactionManager = mock(PlatformTransactionManager.class);
        when(transactionManager.getTransaction(any(TransactionDefinition.class)))
                .thenReturn(new SimpleTransactionStatus());
        parcelService = new ParcelService(parcelRepository, userRepository, emailService, transactionManager);
        customer = new AppUser("Parcel Owner", "owner@example.test", "not-a-real-password", UserRole.CUSTOMER);
        when(userRepository.findByEmail(customer.getEmail())).thenReturn(Optional.of(customer));
    }

    @Test
    void bookingReturnsEmailFailureWithoutFailingParcelCreation() {
        when(parcelRepository.saveAndFlush(any(Parcel.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(emailService.sendBookingEmail(any(Parcel.class), any(String.class), any(String.class))).thenReturn(false);

        var response = parcelService.createParcel(createRequest(), customer.getEmail());

        assertFalse(response.emailSent());
        assertEquals("Parcel booked successfully, but the confirmation email could not be sent.", response.message());
        verify(parcelRepository).saveAndFlush(any(Parcel.class));
        var callOrder = inOrder(transactionManager, emailService);
        callOrder.verify(transactionManager).commit(any());
        callOrder.        verify(emailService).sendBookingEmail(any(Parcel.class), any(String.class), any(String.class));
    }

    @Test
    void failedBookingPersistenceDoesNotSendEmail() {
        when(parcelRepository.saveAndFlush(any(Parcel.class)))
                .thenThrow(new DataIntegrityViolationException("database failure"));

        assertThrows(DataIntegrityViolationException.class,
                () -> parcelService.createParcel(createRequest(), customer.getEmail()));

        verify(emailService, never()).sendBookingEmail(any(Parcel.class), any(String.class), any(String.class));
    }

    @Test
    void failedBookingCommitDoesNotSendEmail() {
        when(parcelRepository.saveAndFlush(any(Parcel.class))).thenAnswer(invocation -> invocation.getArgument(0));
        doThrow(new TransactionSystemException("commit failure"))
                .when(transactionManager).commit(any());

        assertThrows(TransactionSystemException.class,
                () -> parcelService.createParcel(createRequest(), customer.getEmail()));

        verify(emailService, never()).sendBookingEmail(any(Parcel.class), any(String.class), any(String.class));
    }

    @Test
    void repeatedStatusDoesNotSendAnotherEmail() {
        Parcel parcel = mock(Parcel.class);
        AtomicReference<ParcelStatus> currentStatus = new AtomicReference<>(ParcelStatus.BOOKED);
        when(parcel.getStatus()).thenAnswer(invocation -> currentStatus.get());
        doAnswer(invocation -> {
            currentStatus.set(invocation.getArgument(0));
            return null;
        }).when(parcel).setStatus(any(ParcelStatus.class));
        when(parcel.getCreatedBy()).thenReturn(customer);
        when(parcelRepository.findByIdForUpdate(42L)).thenReturn(Optional.of(parcel));
        when(parcelRepository.saveAndFlush(parcel)).thenReturn(parcel);
        when(emailService.sendStatusEmail(
                parcel, customer.getName(), customer.getEmail(), ParcelStatus.BOOKED)).thenReturn(true);

        var response = parcelService.updateStatus(
                42L, new UpdateParcelStatusRequest(ParcelStatus.PICKED_UP), "admin@example.test", true);
        assertTrue(response.emailSent());

        assertThrows(ResponseStatusException.class, () -> parcelService.updateStatus(
                42L, new UpdateParcelStatusRequest(ParcelStatus.PICKED_UP), "admin@example.test", true));
        verify(emailService).sendStatusEmail(
                parcel, customer.getName(), customer.getEmail(), ParcelStatus.BOOKED);
    }

    @Test
    void statusUpdateRemainsSuccessfulWhenNotificationFails() {
        Parcel parcel = mock(Parcel.class);
        AtomicReference<ParcelStatus> currentStatus = new AtomicReference<>(ParcelStatus.BOOKED);
        when(parcel.getStatus()).thenAnswer(invocation -> currentStatus.get());
        doAnswer(invocation -> {
            currentStatus.set(invocation.getArgument(0));
            return null;
        }).when(parcel).setStatus(any(ParcelStatus.class));
        when(parcel.getCreatedBy()).thenReturn(customer);
        when(parcelRepository.findByIdForUpdate(43L)).thenReturn(Optional.of(parcel));
        when(parcelRepository.saveAndFlush(parcel)).thenReturn(parcel);
        when(emailService.sendStatusEmail(
                parcel, customer.getName(), customer.getEmail(), ParcelStatus.BOOKED)).thenReturn(false);

        var response = parcelService.updateStatus(
                43L, new UpdateParcelStatusRequest(ParcelStatus.PICKED_UP), "admin@example.test", true);

        assertFalse(response.emailSent());
        assertEquals(ParcelStatus.PICKED_UP, currentStatus.get());
    }

    private CreateParcelRequest createRequest() {
        return new CreateParcelRequest(
                "Sender",
                "111-222",
                "Pickup address",
                "Recipient",
                "333-444",
                "Delivery address",
                new BigDecimal("2.500")
        );
    }
}
