package com.ansaritech.zipparcel.zip_parcel_spring_boot_backend;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.dto.request.CreateAgentRequest;
import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.dto.request.RegisterRequest;
import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.entity.AppUser;
import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.entity.UserRole;
import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.repository.UserRepository;
import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.service.AdminUserService;
import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.auth.AuthService;
import java.time.Instant;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.web.server.ResponseStatusException;

@ExtendWith(MockitoExtension.class)
class RoleAccountManagementTests {
    @Mock UserRepository users;
    @Mock PasswordEncoder passwords;
    @Mock JwtEncoder jwtEncoder;

    @Test
    void publicRegistrationAllowsCustomerAndAdminButRejectsAgent() {
        AuthService auth = new AuthService(users, passwords, jwtEncoder, 3600);
        when(users.existsByEmail(any())).thenReturn(false);
        when(passwords.encode("Password123!")).thenReturn("hashed");
        when(users.save(any(AppUser.class))).thenAnswer(invocation -> {
            AppUser user = invocation.getArgument(0);
            org.springframework.test.util.ReflectionTestUtils.setField(user, "id", 1L);
            return user;
        });
        when(jwtEncoder.encode(any(JwtEncoderParameters.class))).thenReturn(jwt());

        for (UserRole role : new UserRole[]{UserRole.CUSTOMER, UserRole.ADMIN}) {
            auth.register(new RegisterRequest("Name", role.name().toLowerCase() + "@example.com", "Password123!", role));
        }
        ArgumentCaptor<AppUser> saved = ArgumentCaptor.forClass(AppUser.class);
        verify(users, times(2)).save(saved.capture());
        assertEquals(UserRole.CUSTOMER, saved.getAllValues().get(0).getRole());
        assertEquals(UserRole.ADMIN, saved.getAllValues().get(1).getRole());

        assertThrows(ResponseStatusException.class, () -> auth.register(
                new RegisterRequest("Agent", "agent@example.com", "Password123!", UserRole.DELIVERY_AGENT)));
        verify(users, times(2)).save(any(AppUser.class));
    }

    @Test
    void adminAgentCreationAlwaysAssignsAgentRoleAndHashesPassword() {
        AdminUserService service = new AdminUserService(users, passwords);
        when(users.existsByEmail("agent@example.com")).thenReturn(false);
        when(passwords.encode("Password123!")).thenReturn("hashed-password");
        when(users.save(any(AppUser.class))).thenAnswer(invocation -> invocation.getArgument(0));

        var result = service.createAgent(new CreateAgentRequest("Agent One", "agent@example.com", "9876543210", "Password123!"));

        ArgumentCaptor<AppUser> user = ArgumentCaptor.forClass(AppUser.class);
        verify(users).save(user.capture());
        assertEquals(UserRole.DELIVERY_AGENT, user.getValue().getRole());
        assertEquals("hashed-password", user.getValue().getPasswordHash());
        assertEquals(UserRole.DELIVERY_AGENT, result.role());
    }

    @Test
    void inactiveAgentCannotLogIn() {
        AuthService auth = new AuthService(users, passwords, jwtEncoder, 3600);
        AppUser inactive = new AppUser("Agent", "agent@example.com", "hashed", UserRole.DELIVERY_AGENT);
        inactive.setActive(false);
        when(users.findByEmail("agent@example.com")).thenReturn(Optional.of(inactive));

        assertThrows(org.springframework.security.authentication.BadCredentialsException.class,
                () -> auth.login(new com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.dto.request.LoginRequest("agent@example.com", "Password123!")));
        verifyNoInteractions(jwtEncoder);
    }

    private Jwt jwt() {
        Instant now = Instant.now();
        return Jwt.withTokenValue("test-token")
                .header("alg", "HS256")
                .issuedAt(now)
                .expiresAt(now.plusSeconds(3600))
                .subject("test@example.com")
                .build();
    }
}
