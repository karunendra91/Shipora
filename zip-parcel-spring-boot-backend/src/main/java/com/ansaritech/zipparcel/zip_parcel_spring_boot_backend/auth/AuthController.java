package com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.auth;

import jakarta.validation.Valid;
import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.dto.request.LoginRequest;
import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.dto.request.RegisterRequest;
import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.dto.response.AuthResponse;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private final AuthService auth;
    public AuthController(AuthService auth) { this.auth=auth; }
    @PostMapping("/register") @ResponseStatus(HttpStatus.CREATED)
    public AuthResponse register(@Valid @RequestBody RegisterRequest request) { return auth.register(request); }
    @PostMapping("/login")
    public AuthResponse login(@Valid @RequestBody LoginRequest request) { return auth.login(request); }
}
