package com.bank.bankingsimulator.repository;

import com.bank.bankingsimulator.entity.UserSession;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface UserSessionRepository extends JpaRepository<UserSession, String> {
    List<UserSession> findByUserIdAndRevokedFalseOrderByLastSeenAtDesc(Long userId);
}
