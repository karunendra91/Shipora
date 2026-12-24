package com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.entity;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "users", uniqueConstraints = @UniqueConstraint(name = "uk_users_email", columnNames = "email"))
public class AppUser {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(nullable = false, length = 100)
    private String name;
    @Column(nullable = false, length = 190)
    private String email;
    @Column(name = "password_hash", nullable = false)
    private String passwordHash;
    @Column(name = "phone_number", length = 30)
    private String phoneNumber;
    @Column(nullable = false)
    private boolean active = true;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 30)
    private UserRole role;
    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    protected AppUser() {}
    public AppUser(String name, String email, String passwordHash, UserRole role) {
        this.name = name; this.email = email; this.passwordHash = passwordHash; this.role = role;
    }
    public AppUser(String name, String email, String passwordHash, UserRole role, String phoneNumber) {
        this(name, email, passwordHash, role);
        this.phoneNumber = phoneNumber;
    }
    @PrePersist void onCreate() { createdAt = Instant.now(); }
    public Long getId() { return id; }
    public String getName() { return name; }
    public String getEmail() { return email; }
    public String getPasswordHash() { return passwordHash; }
    public UserRole getRole() { return role; }
    public String getPhoneNumber() { return phoneNumber; }
    public boolean isActive() { return active; }
    public void setName(String name) { this.name = name; }
    public void setPhoneNumber(String phoneNumber) { this.phoneNumber = phoneNumber; }
    public void setActive(boolean active) { this.active = active; }
}
