package com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.controller;

import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.dto.request.CreateAgentRequest;
import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.dto.response.UserResponse;
import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.service.AdminUserService;
import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.service.ParcelService;
import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.dto.response.ParcelResponse;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.data.domain.Sort;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/admin/agents")
@PreAuthorize("hasRole('ADMIN')")
public class AdminUserController {
    private final AdminUserService adminUserService;
    private final ParcelService parcelService;

    public AdminUserController(AdminUserService adminUserService, ParcelService parcelService) {
        this.adminUserService = adminUserService;
        this.parcelService = parcelService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public UserResponse createAgent(@Valid @RequestBody CreateAgentRequest request) {
        return adminUserService.createAgent(request);
    }

    @GetMapping
    public List<UserResponse> listAgents(@RequestParam(required = false) String search) {
        return adminUserService.agents(search);
    }

    @PatchMapping("/{id}")
    public UserResponse updateAgent(@PathVariable Long id, @RequestBody AgentUpdateRequest request) {
        return adminUserService.updateAgent(id, request.name(), request.phoneNumber(), request.active());
    }

    @GetMapping("/{id}/parcels")
    public Page<ParcelResponse> agentParcels(
            @PathVariable Long id,
            @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable
    ) {
        return parcelService.getAgentParcels(id, pageable);
    }


    public record AgentUpdateRequest(String name, String phoneNumber, Boolean active) {}
}
