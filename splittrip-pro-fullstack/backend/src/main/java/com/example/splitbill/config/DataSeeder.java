package com.example.splitbill.config;

import com.example.splitbill.model.*;
import com.example.splitbill.repository.*;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDate;
import java.util.HexFormat;

@Component
public class DataSeeder implements CommandLineRunner {

    private final UserRepository userRepo;
    private final TripRepository tripRepo;
    private final MemberRepository memberRepo;
    private final BillRepository billRepo;
    private final BillSplitRepository billSplitRepo;

    public DataSeeder(UserRepository userRepo, TripRepository tripRepo,
                      MemberRepository memberRepo, BillRepository billRepo,
                      BillSplitRepository billSplitRepo) {
        this.userRepo = userRepo;
        this.tripRepo = tripRepo;
        this.memberRepo = memberRepo;
        this.billRepo = billRepo;
        this.billSplitRepo = billSplitRepo;
    }

    @Override
    public void run(String... args) throws Exception {
        if (userRepo.count() == 0) {
            User demo = new User();
            demo.setFullName("Demo Organizer");
            demo.setEmail("demo@splitbill.com");
            demo.setPasswordHash(hashPassword("demo123"));
            demo = userRepo.save(demo);

            Trip trip = new Trip();
            trip.setOwnerUserId(demo.getId());
            trip.setTripName("Goa Beach & Fort Trip");
            trip.setDestination("Goa");
            trip.setBudgetLimit(15000.0);
            trip.setStartDate(LocalDate.now().minusDays(2));
            trip.setEndDate(LocalDate.now().plusDays(2));
            trip = tripRepo.save(trip);

            Member m1 = new Member();
            m1.setTripId(trip.getId());
            m1.setName("Karthik");
            m1.setPhoneOrUpi("karthik@okaxis");
            m1 = memberRepo.save(m1);

            Member m2 = new Member();
            m2.setTripId(trip.getId());
            m2.setName("Priya");
            m2.setPhoneOrUpi("priya@oksbi");
            m2 = memberRepo.save(m2);

            Member m3 = new Member();
            m3.setTripId(trip.getId());
            m3.setName("Arun");
            m3.setPhoneOrUpi("arun@okicici");
            m3 = memberRepo.save(m3);

            Bill b1 = new Bill();
            b1.setTripId(trip.getId());
            b1.setPaidById(m1.getId());
            b1.setDescription("Airport Cab & Fuel");
            b1.setCategory("Travel");
            b1.setSplitType("EQUAL");
            b1.setAmount(2400.0);
            b1.setBillDate(LocalDate.now().minusDays(1));
            b1.setNotes("Split equally among all 3");
            b1 = billRepo.save(b1);

            for (Member m : new Member[]{m1, m2, m3}) {
                BillSplit bs = new BillSplit();
                bs.setBillId(b1.getId());
                bs.setMemberId(m.getId());
                bs.setShareAmount(800.0);
                billSplitRepo.save(bs);
            }

            Bill b2 = new Bill();
            b2.setTripId(trip.getId());
            b2.setPaidById(m2.getId());
            b2.setDescription("Baga Beach Dinner & Drinks");
            b2.setCategory("Food");
            b2.setSplitType("CUSTOM");
            b2.setAmount(1800.0);
            b2.setBillDate(LocalDate.now());
            b2.setNotes("Custom split: Karthik 700, Priya 600, Arun 500");
            b2 = billRepo.save(b2);

            BillSplit s1 = new BillSplit(); s1.setBillId(b2.getId()); s1.setMemberId(m1.getId()); s1.setShareAmount(700.0);
            BillSplit s2 = new BillSplit(); s2.setBillId(b2.getId()); s2.setMemberId(m2.getId()); s2.setShareAmount(600.0);
            BillSplit s3 = new BillSplit(); s3.setBillId(b2.getId()); s3.setMemberId(m3.getId()); s3.setShareAmount(500.0);
            billSplitRepo.save(s1);
            billSplitRepo.save(s2);
            billSplitRepo.save(s3);
        }
    }

    public static String hashPassword(String raw) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(raw.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (Exception e) {
            return raw;
        }
    }
}
