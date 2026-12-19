package com.bank.bankingsimulator.repository;

import com.bank.bankingsimulator.entity.InvestBalance;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface InvestBalanceRepository extends JpaRepository<InvestBalance, Long> {

    List<InvestBalance> findByUserId(Long userId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select b from InvestBalance b where b.user.id = :userId and b.currency = :currency")
    Optional<InvestBalance> lock(@Param("userId") Long userId, @Param("currency") String currency);
}
