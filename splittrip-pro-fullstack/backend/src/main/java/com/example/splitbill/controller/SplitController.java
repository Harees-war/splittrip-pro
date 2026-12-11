package com.example.splitbill.controller;

import com.example.splitbill.model.*;
import com.example.splitbill.repository.*;
import com.example.splitbill.service.SplitService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.*;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api")
@CrossOrigin(origins = "*")
public class SplitController {

    private final TripRepository tripRepository;
    private final MemberRepository memberRepository;
    private final BillRepository billRepository;
    private final BillSplitRepository billSplitRepository;
    private final SettlementPaymentRepository settlementPaymentRepository;
    private final SplitService splitService;

    public SplitController(TripRepository tripRepository,
                           MemberRepository memberRepository,
                           BillRepository billRepository,
                           BillSplitRepository billSplitRepository,
                           SettlementPaymentRepository settlementPaymentRepository,
                           SplitService splitService) {
        this.tripRepository = tripRepository;
        this.memberRepository = memberRepository;
        this.billRepository = billRepository;
        this.billSplitRepository = billSplitRepository;
        this.settlementPaymentRepository = settlementPaymentRepository;
        this.splitService = splitService;
    }

    @GetMapping("/trips")
    public List<Trip> getTrips(@RequestParam(required = false) Long userId) {
        if (userId != null) {
            return tripRepository.findByOwnerUserIdOrOwnerUserIdIsNull(userId);
        }
        return tripRepository.findAll();
    }

    @PostMapping("/trips")
    public ResponseEntity<Trip> createTrip(@RequestBody Trip trip) {
        if (trip.getTripName() == null || trip.getTripName().trim().isEmpty()) {
            return ResponseEntity.badRequest().build();
        }
        trip.setTripName(trip.getTripName().trim());
        if (trip.getBudgetLimit() == null) trip.setBudgetLimit(0.0);
        return ResponseEntity.status(HttpStatus.CREATED).body(tripRepository.save(trip));
    }

    @PutMapping("/trips/{tripId}")
    public ResponseEntity<Trip> updateTrip(@PathVariable Long tripId, @RequestBody Trip updated) {
        return tripRepository.findById(tripId).map(existing -> {
            if (updated.getTripName() != null && !updated.getTripName().trim().isEmpty()) {
                existing.setTripName(updated.getTripName().trim());
            }
            existing.setDestination(updated.getDestination());
            existing.setBudgetLimit(updated.getBudgetLimit() != null ? updated.getBudgetLimit() : 0.0);
            existing.setStartDate(updated.getStartDate());
            existing.setEndDate(updated.getEndDate());
            return ResponseEntity.ok(tripRepository.save(existing));
        }).orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/trips/{tripId}")
    public ResponseEntity<Void> deleteTrip(@PathVariable Long tripId) {
        if (!tripRepository.existsById(tripId)) {
            return ResponseEntity.notFound().build();
        }
        tripRepository.deleteById(tripId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/trips/{tripId}/members")
    public List<Member> getMembers(@PathVariable Long tripId) {
        return memberRepository.findByTripId(tripId);
    }

    @PostMapping("/members")
    public ResponseEntity<Member> addMember(@RequestBody Member member) {
        if (member.getTripId() == null || member.getName() == null || member.getName().trim().isEmpty()) {
            return ResponseEntity.badRequest().build();
        }
        member.setName(member.getName().trim());
        return ResponseEntity.status(HttpStatus.CREATED).body(memberRepository.save(member));
    }

    @DeleteMapping("/members/{memberId}")
    public ResponseEntity<Void> deleteMember(@PathVariable Long memberId) {
        if (!memberRepository.existsById(memberId)) {
            return ResponseEntity.notFound().build();
        }
        memberRepository.deleteById(memberId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/trips/{tripId}/bills")
    public List<Map<String, Object>> getBills(@PathVariable Long tripId) {
        return splitService.getEnrichedBills(tripId);
    }

    @PostMapping("/bills")
    public ResponseEntity<?> addBill(@RequestBody Map<String, Object> payload) {
        try {
            Bill saved = splitService.saveBillWithSplits(payload);
            return ResponseEntity.status(HttpStatus.CREATED).body(saved);
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("error", "Invalid bill payload"));
        }
    }

    @PutMapping("/bills/{billId}")
    public ResponseEntity<?> updateBill(@PathVariable Long billId, @RequestBody Map<String, Object> payload) {
        if (!billRepository.existsById(billId)) {
            return ResponseEntity.notFound().build();
        }
        payload.put("id", billId);
        try {
            Bill saved = splitService.saveBillWithSplits(payload);
            return ResponseEntity.ok(saved);
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("error", "Invalid bill update payload"));
        }
    }

    @DeleteMapping("/bills/{billId}")
    public ResponseEntity<Void> deleteBill(@PathVariable Long billId) {
        if (!billRepository.existsById(billId)) {
            return ResponseEntity.notFound().build();
        }
        billSplitRepository.deleteByBillId(billId);
        billRepository.deleteById(billId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/trips/{tripId}/settlements")
    public List<Map<String, Object>> getSettlementHistory(@PathVariable Long tripId) {
        List<Member> members = memberRepository.findByTripId(tripId);
        Map<Long, String> names = members.stream().collect(Collectors.toMap(Member::getId, Member::getName));
        List<SettlementPayment> list = settlementPaymentRepository.findByTripIdOrderByPaidDateDescIdDesc(tripId);

        List<Map<String, Object>> out = new ArrayList<>();
        for (SettlementPayment sp : list) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", sp.getId());
            m.put("fromName", names.getOrDefault(sp.getFromMemberId(), "Member"));
            m.put("toName", names.getOrDefault(sp.getToMemberId(), "Member"));
            m.put("amount", sp.getAmount());
            m.put("paymentMode", sp.getPaymentMode());
            m.put("paidDate", sp.getPaidDate());
            out.add(m);
        }
        return out;
    }

    @PostMapping("/settlements")
    public ResponseEntity<SettlementPayment> recordSettlement(@RequestBody SettlementPayment sp) {
        if (sp.getTripId() == null || sp.getFromMemberId() == null || sp.getToMemberId() == null
                || sp.getAmount() == null || sp.getAmount() <= 0) {
            return ResponseEntity.badRequest().build();
        }
        if (sp.getPaidDate() == null) {
            sp.setPaidDate(LocalDate.now());
        }
        if (sp.getPaymentMode() == null || sp.getPaymentMode().isBlank()) {
            sp.setPaymentMode("UPI");
        }
        return ResponseEntity.status(HttpStatus.CREATED).body(settlementPaymentRepository.save(sp));
    }

    @DeleteMapping("/settlements/{id}")
    public ResponseEntity<Void> deleteSettlement(@PathVariable Long id) {
        if (!settlementPaymentRepository.existsById(id)) {
            return ResponseEntity.notFound().build();
        }
        settlementPaymentRepository.deleteById(id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/trips/{tripId}/summary")
    public Map<String, Object> getSummary(@PathVariable Long tripId) {
        return splitService.calculateSummary(tripId);
    }
}
