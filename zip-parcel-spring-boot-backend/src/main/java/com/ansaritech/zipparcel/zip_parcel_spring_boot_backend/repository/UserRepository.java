package com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.repository;

import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.entity.AppUser;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface UserRepository extends JpaRepository<AppUser, Long> {
    Optional<AppUser> findByEmail(String email);
    boolean existsByEmail(String email);
}
