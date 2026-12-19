package com.bank.bankingsimulator.repository;

import com.bank.bankingsimulator.entity.SecurityEvent;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface SecurityEventRepository extends JpaRepository<SecurityEvent, Long> {
    long countByLevelAndCreatedAtAfter(String level, java.time.LocalDateTime after);

    List<SecurityEvent> findTop100ByOrderByCreatedAtDescIdDesc();

    List<SecurityEvent> findByUserIdOrderByCreatedAtDescIdDesc(Long userId, Pageable pageable);
}
