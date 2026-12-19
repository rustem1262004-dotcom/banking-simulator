package com.bank.bankingsimulator.repository;

import com.bank.bankingsimulator.entity.SecuritySettings;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface SecuritySettingsRepository extends JpaRepository<SecuritySettings, Long> {

    /** Блокировка строки: одноразовый код нельзя использовать в двух запросах одновременно. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from SecuritySettings s where s.userId = :userId")
    Optional<SecuritySettings> lockByUserId(@Param("userId") Long userId);
}
