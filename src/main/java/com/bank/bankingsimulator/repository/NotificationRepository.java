package com.bank.bankingsimulator.repository;

import com.bank.bankingsimulator.entity.Notification;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public interface NotificationRepository extends JpaRepository<Notification, Long> {
    List<Notification> findTop35ByUserIdOrderByCreatedAtDescIdDesc(Long userId);

    boolean existsByUserIdAndSmartKey(Long userId, String smartKey);

    List<Notification> findByUserIdAndReadFalse(Long userId);

    void deleteByUserId(Long userId);

    long countByUserId(Long userId);

    void deleteByUserIdAndIdLessThan(Long userId, Long id);
}
