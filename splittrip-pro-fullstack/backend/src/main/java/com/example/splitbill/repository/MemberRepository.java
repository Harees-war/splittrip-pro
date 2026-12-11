package com.example.splitbill.repository;

import com.example.splitbill.model.Member;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface MemberRepository extends JpaRepository<Member, Long> {
    List<Member> findByTripId(Long tripId);
}
