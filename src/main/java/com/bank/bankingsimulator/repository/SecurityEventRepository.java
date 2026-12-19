package com.bank.bankingsimulator.repository;

import com.bank.bankingsimulator.entity.SecurityEvent;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface SecurityEventRepository extends JpaRepository<SecurityEvent, Long> {
    List<SecurityEvent> findByUserIdOrderByCreatedAtDescIdDesc(Long userId, Pageable pageable);
}
