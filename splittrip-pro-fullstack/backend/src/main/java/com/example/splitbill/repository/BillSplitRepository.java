package com.example.splitbill.repository;

import com.example.splitbill.model.BillSplit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.transaction.annotation.Transactional;
import java.util.List;

public interface BillSplitRepository extends JpaRepository<BillSplit, Long> {
    List<BillSplit> findByBillId(Long billId);
    List<BillSplit> findByBillIdIn(List<Long> billIds);

    @Transactional
    void deleteByBillId(Long billId);
}
