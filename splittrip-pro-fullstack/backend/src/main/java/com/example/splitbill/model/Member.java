package com.example.splitbill.model;

import jakarta.persistence.*;

@Entity
@Table(name = "members")
public class Member {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "trip_id", nullable = false)
    private Long tripId;

    @Column(name = "name", nullable = false, length = 80)
    private String name;

    @Column(name = "phone_or_upi", length = 80)
    private String phoneOrUpi;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Long getTripId() { return tripId; }
    public void setTripId(Long tripId) { this.tripId = tripId; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getPhoneOrUpi() { return phoneOrUpi; }
    public void setPhoneOrUpi(String phoneOrUpi) { this.phoneOrUpi = phoneOrUpi; }
}
