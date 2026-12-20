package com.bank.bankingsimulator.repository;

import com.bank.bankingsimulator.entity.BonusEntry;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public interface BonusEntryRepository extends JpaRepository<BonusEntry, Long> {
    @Query("select coalesce(sum(b.amount), 0) from BonusEntry b where b.user.id = :userId")
    BigDecimal balance(@Param("userId") Long userId);

    @Query("select coalesce(sum(b.amount), 0) from BonusEntry b where b.user.id = :userId and b.amount > 0 and b.createdAt >= :from")
    BigDecimal earnedSince(@Param("userId") Long userId, @Param("from") LocalDateTime from);
}
