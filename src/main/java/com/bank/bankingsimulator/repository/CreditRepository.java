package com.bank.bankingsimulator.repository;

import com.bank.bankingsimulator.entity.Credit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public interface CreditRepository extends JpaRepository<Credit, Long> {
    List<Credit> findByUserIdOrderByCreatedAtDescIdDesc(Long userId);

    List<Credit> findByUserIdAndStatus(Long userId, String status);
}
