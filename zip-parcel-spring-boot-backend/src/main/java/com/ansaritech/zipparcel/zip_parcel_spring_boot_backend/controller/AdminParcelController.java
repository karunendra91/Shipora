package com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.controller;

import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.dto.response.ParcelResponse;
import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.service.ParcelService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/admin/parcels")
@PreAuthorize("hasRole('ADMIN')")
public class AdminParcelController {
    private final ParcelService parcelService;

    public AdminParcelController(ParcelService parcelService) {
        this.parcelService = parcelService;
    }

    @PutMapping("/{parcelId}/assignment")
    public ParcelResponse assign(@PathVariable Long parcelId, @Valid @RequestBody AssignmentRequest request) {
        return parcelService.assignParcel(parcelId, request.agentId());
    }

    public record AssignmentRequest(@NotNull Long agentId) {}
}
