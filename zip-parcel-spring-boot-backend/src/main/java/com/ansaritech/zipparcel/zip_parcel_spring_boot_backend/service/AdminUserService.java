package com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.service;

import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.dto.request.CreateAgentRequest;
import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.dto.response.UserResponse;
import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.entity.AppUser;
import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.entity.UserRole;
import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.repository.UserRepository;
import java.util.List;
import java.util.Locale;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AdminUserService {
    private final UserRepository users;
    private final PasswordEncoder passwords;

    public AdminUserService(UserRepository users, PasswordEncoder passwords) {
        this.users = users;
        this.passwords = passwords;
    }

    @Transactional
    public UserResponse createAgent(CreateAgentRequest request) {
        String email = request.email().trim().toLowerCase(Locale.ROOT);
        if (users.existsByEmail(email)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Email is already registered");
        }
        AppUser user = users.save(new AppUser(request.name().trim(), email,
                passwords.encode(request.password()), UserRole.DELIVERY_AGENT, request.phoneNumber().trim()));
        return response(user);
    }

    @Transactional(readOnly = true)
    public List<UserResponse> agents(String query) {
        return users.findAll().stream()
                .filter(user -> user.getRole() == UserRole.DELIVERY_AGENT)
                .filter(user -> query == null || query.isBlank()
                        || user.getName().toLowerCase(Locale.ROOT).contains(query.trim().toLowerCase(Locale.ROOT))
                        || user.getEmail().toLowerCase(Locale.ROOT).contains(query.trim().toLowerCase(Locale.ROOT)))
                .map(this::response)
                .toList();
    }

    @Transactional
    public UserResponse updateAgent(Long id, String name, String phoneNumber, Boolean active) {
        AppUser user = findAgent(id);
        if (name != null) {
            if (name.isBlank() || name.length() > 100) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Name must contain 1 to 100 characters");
            user.setName(name.trim());
        }
        if (phoneNumber != null) {
            if (phoneNumber.isBlank() || phoneNumber.length() > 30) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Phone number must contain 1 to 30 characters");
            user.setPhoneNumber(phoneNumber.trim());
        }
        if (active != null) user.setActive(active);
        return response(user);
    }

    private AppUser findAgent(Long id) {
        AppUser user = users.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Delivery agent not found"));
        if (user.getRole() != UserRole.DELIVERY_AGENT) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Delivery agent not found");
        }
        return user;
    }

    private UserResponse response(AppUser user) {
        return new UserResponse(user.getId(), user.getName(), user.getEmail(), user.getPhoneNumber(), user.getRole(), user.isActive());
    }
}
