package com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.dto.request;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CreateAgentRequest(
        @NotBlank @Size(max = 100) String name,
        @NotBlank @Email @Size(max = 190) String email,
        @NotBlank @Size(max = 30) String phoneNumber,
        @NotBlank @Size(min = 8, max = 72) String password
) {}
