package com.bank.bankingsimulator.repository;

import com.bank.bankingsimulator.entity.BonusChoice;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public interface BonusChoiceRepository extends JpaRepository<BonusChoice, Long> {
    List<BonusChoice> findByUserId(Long userId);

    java.util.Optional<BonusChoice> findByUserIdAndCategoryCode(Long userId, String categoryCode);
}
