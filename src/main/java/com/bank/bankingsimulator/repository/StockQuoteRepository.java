package com.bank.bankingsimulator.repository;

import com.bank.bankingsimulator.entity.StockQuote;
import org.springframework.data.jpa.repository.JpaRepository;

public interface StockQuoteRepository extends JpaRepository<StockQuote, String> {
}
