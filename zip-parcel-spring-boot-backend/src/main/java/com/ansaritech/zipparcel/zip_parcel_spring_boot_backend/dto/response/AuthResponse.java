package com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.dto.response;

import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.entity.UserRole;

public record AuthResponse(
        String accessToken,
        String tokenType,
        long expiresInSeconds,
        Long userId,
        String name,
        String email,
        UserRole role
) {}
