package com.bank.bankingsimulator.repository;

import com.bank.bankingsimulator.entity.EducationContract;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public interface EducationContractRepository extends JpaRepository<EducationContract, Long> {
    List<EducationContract> findByUserIdOrderByDueDateAscIdAsc(Long userId);

    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from EducationContract c where c.id = :id")
    java.util.Optional<EducationContract> findByIdForUpdate(@Param("id") Long id);
}
