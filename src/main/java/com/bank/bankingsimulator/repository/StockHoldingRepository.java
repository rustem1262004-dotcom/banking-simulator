package com.bank.bankingsimulator.repository;

import com.bank.bankingsimulator.entity.StockHolding;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface StockHoldingRepository extends JpaRepository<StockHolding, Long> {
    List<StockHolding> findByUserIdOrderBySymbol(Long userId);

    Optional<StockHolding> findByUserIdAndSymbol(Long userId, String symbol);
}
