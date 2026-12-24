package com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.dto.response;

import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.entity.Parcel.ParcelStatus;
import java.math.BigDecimal;
import java.time.Instant;

public record ParcelResponse(
        Long id,
        String trackingNumber,
        String senderName,
        String senderPhone,
        String senderAddress,
        String recipientName,
        String recipientPhone,
        String recipientAddress,
        BigDecimal weightKg,
        ParcelStatus status,
        Instant createdAt,
        Instant updatedAt,
        boolean emailSent,
        String message
) {}
