package com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.repository;

import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.entity.Parcel;
import jakarta.persistence.LockModeType;
import java.util.Optional;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ParcelRepository extends JpaRepository<Parcel, Long> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select parcel from Parcel parcel where parcel.id = :parcelId")
    Optional<Parcel> findByIdForUpdate(@Param("parcelId") Long parcelId);

    Optional<Parcel> findByTrackingNumber(String trackingNumber);

    boolean existsByTrackingNumber(String trackingNumber);

    Page<Parcel> findByCreatedByEmail(String email, Pageable pageable);

    Optional<Parcel> findByIdAndCreatedByEmail(Long id, String email);

    Optional<Parcel> findByTrackingNumberAndCreatedByEmail(String trackingNumber, String email);

    Page<Parcel> findByAssignedAgentEmail(String email, Pageable pageable);

    long countByAssignedAgentId(Long agentId);
}
