package com.bank.bankingsimulator.repository;

import com.bank.bankingsimulator.entity.InvestOperation;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface InvestOperationRepository extends JpaRepository<InvestOperation, Long> {
    List<InvestOperation> findTop100ByUserIdOrderByCreatedAtDescIdDesc(Long userId);
}
