package com.bank.bankingsimulator.repository;

import com.bank.bankingsimulator.entity.PaymentTemplate;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PaymentTemplateRepository extends JpaRepository<PaymentTemplate, Long> {

    List<PaymentTemplate> findByUserIdOrderByCreatedAtDescIdDesc(Long userId);
}
