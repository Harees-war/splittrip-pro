package com.example.splitbill.repository;

import com.example.splitbill.model.SettlementPayment;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface SettlementPaymentRepository extends JpaRepository<SettlementPayment, Long> {
    List<SettlementPayment> findByTripIdOrderByPaidDateDescIdDesc(Long tripId);
}
