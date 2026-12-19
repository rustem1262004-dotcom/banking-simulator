package com.bank.bankingsimulator.repository;

import com.bank.bankingsimulator.entity.SupportTicket;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface SupportTicketRepository extends JpaRepository<SupportTicket, Long> {
    List<SupportTicket> findByUserIdOrderByCreatedAtDescIdDesc(Long userId);

    List<SupportTicket> findAllByOrderByCreatedAtDescIdDesc();

    long countByStatus(String status);

    long countByUserIdAndCreatedAtAfter(Long userId, java.time.LocalDateTime after);
}
