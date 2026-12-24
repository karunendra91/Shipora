package com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.dto.request;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

public record CreateParcelRequest(
        @NotBlank @Size(max = 120) String senderName,
        @NotBlank @Size(max = 30) String senderPhone,
        @NotBlank @Size(max = 500) String senderAddress,
        @NotBlank @Size(max = 120) String recipientName,
        @NotBlank @Size(max = 30) String recipientPhone,
        @NotBlank @Size(max = 500) String recipientAddress,
        @NotNull @DecimalMin(value = "0.001") @Digits(integer = 5, fraction = 3) BigDecimal weightKg
) {}
