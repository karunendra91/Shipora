package com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.dto.response;

import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.entity.UserRole;

public record UserResponse(Long id, String name, String email, String phoneNumber, UserRole role, boolean active) {}
