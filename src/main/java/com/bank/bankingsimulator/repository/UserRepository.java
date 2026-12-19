package com.bank.bankingsimulator.repository;

import com.bank.bankingsimulator.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long> {
    Optional<User> findByEmail(String email);
    boolean existsByEmail(String email);
    java.util.List<User> findByLockedUntilAfter(java.time.LocalDateTime now);
    Optional<User> findByPhone(String phone);
}
