package com.example.splitbill.service;

import com.example.splitbill.model.*;
import com.example.splitbill.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class SplitService {

    private final TripRepository tripRepository;
    private final MemberRepository memberRepository;
    private final BillRepository billRepository;
    private final BillSplitRepository billSplitRepository;
    private final SettlementPaymentRepository settlementPaymentRepository;

    public SplitService(TripRepository tripRepository,
                        MemberRepository memberRepository,
                        BillRepository billRepository,
                        BillSplitRepository billSplitRepository,
                        SettlementPaymentRepository settlementPaymentRepository) {
        this.tripRepository = tripRepository;
        this.memberRepository = memberRepository;
        this.billRepository = billRepository;
        this.billSplitRepository = billSplitRepository;
        this.settlementPaymentRepository = settlementPaymentRepository;
    }

    @Transactional
    public Bill saveBillWithSplits(Map<String, Object> payload) {
        Long id = payload.get("id") != null ? Long.valueOf(payload.get("id").toString()) : null;
        Long tripId = Long.valueOf(payload.get("tripId").toString());
        Long paidById = Long.valueOf(payload.get("paidById").toString());
        String description = payload.get("description").toString().trim();
        String category = payload.getOrDefault("category", "Food").toString();
        String splitType = payload.getOrDefault("splitType", "EQUAL").toString().toUpperCase();
        Double amount = Double.valueOf(payload.get("amount").toString());
        LocalDate billDate = LocalDate.parse(payload.get("billDate").toString());
        String notes = payload.get("notes") != null ? payload.get("notes").toString().trim() : "";

        Bill bill = (id != null) ? billRepository.findById(id).orElse(new Bill()) : new Bill();
        bill.setTripId(tripId);
        bill.setPaidById(paidById);
        bill.setDescription(description);
        bill.setCategory(category);
        bill.setSplitType(splitType);
        bill.setAmount(round2(amount));
        bill.setBillDate(billDate);
        bill.setNotes(notes);
        bill = billRepository.save(bill);

        billSplitRepository.deleteByBillId(bill.getId());

        List<Member> tripMembers = memberRepository.findByTripId(tripId);
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> customSplits = (List<Map<String, Object>>) payload.get("splits");

        if ("CUSTOM".equals(splitType) && customSplits != null && !customSplits.isEmpty()) {
            for (Map<String, Object> item : customSplits) {
                Long memberId = Long.valueOf(item.get("memberId").toString());
                double share = round2(Double.parseDouble(item.get("shareAmount").toString()));
                if (share > 0) {
                    BillSplit bs = new BillSplit();
                    bs.setBillId(bill.getId());
                    bs.setMemberId(memberId);
                    bs.setShareAmount(share);
                    billSplitRepository.save(bs);
                }
            }
        } else {
            List<Long> participantIds = new ArrayList<>();
            if (customSplits != null && !customSplits.isEmpty()) {
                for (Map<String, Object> item : customSplits) {
                    participantIds.add(Long.valueOf(item.get("memberId").toString()));
                }
            } else {
                for (Member m : tripMembers) {
                    participantIds.add(m.getId());
                }
            }
            if (!participantIds.isEmpty()) {
                double baseShare = Math.floor((amount / participantIds.size()) * 100.0) / 100.0;
                double remainder = round2(amount - (baseShare * participantIds.size()));
                for (int i = 0; i < participantIds.size(); i++) {
                    double share = (i == 0) ? round2(baseShare + remainder) : baseShare;
                    BillSplit bs = new BillSplit();
                    bs.setBillId(bill.getId());
                    bs.setMemberId(participantIds.get(i));
                    bs.setShareAmount(share);
                    billSplitRepository.save(bs);
                }
            }
        }
        return bill;
    }

    public List<Map<String, Object>> getEnrichedBills(Long tripId) {
        List<Bill> bills = billRepository.findByTripIdOrderByBillDateDescIdDesc(tripId);
        List<Member> members = memberRepository.findByTripId(tripId);
        Map<Long, String> memberNames = members.stream()
                .collect(Collectors.toMap(Member::getId, Member::getName));

        List<Long> billIds = bills.stream().map(Bill::getId).toList();
        Map<Long, List<BillSplit>> splitsByBill = billIds.isEmpty()
                ? Map.of()
                : billSplitRepository.findByBillIdIn(billIds).stream()
                .collect(Collectors.groupingBy(BillSplit::getBillId));

        List<Map<String, Object>> result = new ArrayList<>();
        for (Bill b : bills) {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("id", b.getId());
            row.put("tripId", b.getTripId());
            row.put("paidById", b.getPaidById());
            row.put("paidByName", memberNames.getOrDefault(b.getPaidById(), "Unknown"));
            row.put("description", b.getDescription());
            row.put("category", b.getCategory());
            row.put("splitType", b.getSplitType());
            row.put("amount", b.getAmount());
            row.put("billDate", b.getBillDate());
            row.put("notes", b.getNotes());
            row.put("splits", splitsByBill.getOrDefault(b.getId(), List.of()));
            result.add(row);
        }
        return result;
    }

    public Map<String, Object> calculateSummary(Long tripId) {
        Trip trip = tripRepository.findById(tripId).orElse(null);
        List<Member> members = memberRepository.findByTripId(tripId);
        List<Bill> bills = billRepository.findByTripIdOrderByBillDateDescIdDesc(tripId);
        List<SettlementPayment> payments = settlementPaymentRepository.findByTripIdOrderByPaidDateDescIdDesc(tripId);

        Map<String, Object> response = new LinkedHashMap<>();
        double budgetLimit = (trip != null && trip.getBudgetLimit() != null) ? trip.getBudgetLimit() : 0.0;
        double totalAmount = round2(bills.stream().mapToDouble(Bill::getAmount).sum());

        Map<String, Double> categoryTotals = new LinkedHashMap<>();
        for (Bill b : bills) {
            String cat = b.getCategory() != null ? b.getCategory() : "Other";
            categoryTotals.put(cat, round2(categoryTotals.getOrDefault(cat, 0.0) + b.getAmount()));
        }

        if (members.isEmpty()) {
            response.put("totalAmount", totalAmount);
            response.put("budgetLimit", budgetLimit);
            response.put("budgetRemaining", round2(budgetLimit - totalAmount));
            response.put("categoryTotals", categoryTotals);
            response.put("balances", List.of());
            response.put("settlements", List.of());
            return response;
        }

        Map<Long, Double> paidMap = new HashMap<>();
        Map<Long, Double> owedShareMap = new HashMap<>();
        for (Member m : members) {
            paidMap.put(m.getId(), 0.0);
            owedShareMap.put(m.getId(), 0.0);
        }

        List<Long> billIds = bills.stream().map(Bill::getId).toList();
        Map<Long, List<BillSplit>> splitsByBill = billIds.isEmpty()
                ? Map.of()
                : billSplitRepository.findByBillIdIn(billIds).stream()
                .collect(Collectors.groupingBy(BillSplit::getBillId));

        for (Bill b : bills) {
            paidMap.put(b.getPaidById(), paidMap.getOrDefault(b.getPaidById(), 0.0) + b.getAmount());
            List<BillSplit> splits = splitsByBill.get(b.getId());
            if (splits != null && !splits.isEmpty()) {
                for (BillSplit s : splits) {
                    owedShareMap.put(s.getMemberId(), owedShareMap.getOrDefault(s.getMemberId(), 0.0) + s.getShareAmount());
                }
            } else {
                double eq = b.getAmount() / members.size();
                for (Member m : members) {
                    owedShareMap.put(m.getId(), owedShareMap.get(m.getId()) + eq);
                }
            }
        }

        Map<Long, Double> settledPaidOut = new HashMap<>();
        Map<Long, Double> settledReceived = new HashMap<>();
        for (Member m : members) {
            settledPaidOut.put(m.getId(), 0.0);
            settledReceived.put(m.getId(), 0.0);
        }
        for (SettlementPayment sp : payments) {
            settledPaidOut.put(sp.getFromMemberId(), settledPaidOut.getOrDefault(sp.getFromMemberId(), 0.0) + sp.getAmount());
            settledReceived.put(sp.getToMemberId(), settledReceived.getOrDefault(sp.getToMemberId(), 0.0) + sp.getAmount());
        }

        List<Map<String, Object>> balances = new ArrayList<>();
        List<PersonBalance> debtors = new ArrayList<>();
        List<PersonBalance> creditors = new ArrayList<>();

        for (Member m : members) {
            double paid = round2(paidMap.getOrDefault(m.getId(), 0.0));
            double share = round2(owedShareMap.getOrDefault(m.getId(), 0.0));
            double adjustedNet = round2((paid - share) + settledPaidOut.get(m.getId()) - settledReceived.get(m.getId()));

            Map<String, Object> row = new LinkedHashMap<>();
            row.put("memberId", m.getId());
            row.put("memberName", m.getName());
            row.put("phoneOrUpi", m.getPhoneOrUpi());
            row.put("paid", paid);
            row.put("share", share);
            row.put("netBalance", adjustedNet);
            balances.add(row);

            if (adjustedNet < -0.01) {
                debtors.add(new PersonBalance(m.getId(), m.getName(), m.getPhoneOrUpi(), Math.abs(adjustedNet)));
            } else if (adjustedNet > 0.01) {
                creditors.add(new PersonBalance(m.getId(), m.getName(), m.getPhoneOrUpi(), adjustedNet));
            }
        }

        List<Map<String, Object>> settlements = new ArrayList<>();
        int i = 0, j = 0;
        while (i < debtors.size() && j < creditors.size()) {
            PersonBalance debtor = debtors.get(i);
            PersonBalance creditor = creditors.get(j);
            double settleAmt = round2(Math.min(debtor.amount, creditor.amount));

            if (settleAmt > 0) {
                Map<String, Object> item = new LinkedHashMap<>();
                item.put("fromMemberId", debtor.id);
                item.put("from", debtor.name);
                item.put("toMemberId", creditor.id);
                item.put("to", creditor.name);
                item.put("toUpi", creditor.upi);
                item.put("amount", settleAmt);
                settlements.add(item);
            }

            debtor.amount = round2(debtor.amount - settleAmt);
            creditor.amount = round2(creditor.amount - settleAmt);

            if (debtor.amount <= 0.01) i++;
            if (creditor.amount <= 0.01) j++;
        }

        response.put("totalAmount", totalAmount);
        response.put("budgetLimit", budgetLimit);
        response.put("budgetRemaining", round2(budgetLimit - totalAmount));
        response.put("categoryTotals", categoryTotals);
        response.put("balances", balances);
        response.put("settlements", settlements);
        return response;
    }

    private double round2(double v) {
        return Math.round(v * 100.0) / 100.0;
    }

    private static class PersonBalance {
        Long id;
        String name;
        String upi;
        double amount;
        PersonBalance(Long id, String name, String upi, double amount) {
            this.id = id;
            this.name = name;
            this.upi = upi;
            this.amount = amount;
        }
    }
}
