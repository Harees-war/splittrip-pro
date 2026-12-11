package com.example.splitbill.repository;

import com.example.splitbill.model.Bill;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface BillRepository extends JpaRepository<Bill, Long> {
    List<Bill> findByTripIdOrderByBillDateDescIdDesc(Long tripId);
}
