package com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.auth;

import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.entity.*;
import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.repository.UserRepository;
import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.dto.request.LoginRequest;
import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.dto.request.RegisterRequest;
import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.dto.response.AuthResponse;
import java.time.Instant;
import java.util.Locale;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;


@Service
public class AuthService {
    private final UserRepository users; private final PasswordEncoder passwords; private final JwtEncoder encoder; private final long ttl;
    public AuthService(UserRepository users, PasswordEncoder passwords, JwtEncoder encoder,
                       @Value("${security.jwt.expiration-seconds:3600}") long ttl) {
        this.users=users; this.passwords=passwords; this.encoder=encoder; this.ttl=ttl;
    }
    @Transactional
    public AuthResponse register(RegisterRequest req) {
        if (req.role() != UserRole.ADMIN && req.role() != UserRole.CUSTOMER) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Public registration is limited to CUSTOMER and ADMIN accounts");
        }
        String email=req.email().trim().toLowerCase(Locale.ROOT);
        if(users.existsByEmail(email)) throw new ResponseStatusException(HttpStatus.CONFLICT, "Email is already registered");
        AppUser user=users.save(new AppUser(req.name().trim(), email, passwords.encode(req.password()), req.role()));
        return tokenFor(user);
    }
    public AuthResponse login(LoginRequest req) {
        String email=req.email().trim().toLowerCase(Locale.ROOT);
        AppUser user=users.findByEmail(email)
                .orElseThrow(() -> new BadCredentialsException("Invalid email or password"));
        if (!user.isActive()) throw new BadCredentialsException("Invalid email or password");
        if(!passwords.matches(req.password(), user.getPasswordHash())) throw new BadCredentialsException("Invalid email or password");
        return tokenFor(user);
    }
    private AuthResponse tokenFor(AppUser user) {
        Instant now=Instant.now();
        JwtClaimsSet.Builder claimsBuilder = JwtClaimsSet.builder().issuer("zip-parcel-api").issuedAt(now).expiresAt(now.plusSeconds(ttl))
                .subject(user.getEmail()).claim("role", user.getRole().name());
        if (user.getId() != null) claimsBuilder.claim("uid", user.getId());
        JwtClaimsSet claims = claimsBuilder.build();
        String token=encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(),claims)).getTokenValue();
        return new AuthResponse(token,"Bearer",ttl,user.getId(),user.getName(),user.getEmail(),user.getRole());
    }
}
