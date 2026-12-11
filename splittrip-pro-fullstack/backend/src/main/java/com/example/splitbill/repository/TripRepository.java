package com.example.splitbill.repository;

import com.example.splitbill.model.Trip;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface TripRepository extends JpaRepository<Trip, Long> {
    List<Trip> findByOwnerUserIdOrOwnerUserIdIsNull(Long ownerUserId);
}
