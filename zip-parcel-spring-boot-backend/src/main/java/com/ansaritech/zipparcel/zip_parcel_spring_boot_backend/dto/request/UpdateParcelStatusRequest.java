package com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.dto.request;

import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.entity.Parcel.ParcelStatus;
import jakarta.validation.constraints.NotNull;

public record UpdateParcelStatusRequest(
        @NotNull ParcelStatus status
) {}
