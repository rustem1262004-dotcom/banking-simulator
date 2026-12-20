package com.bank.bankingsimulator.repository;

import com.bank.bankingsimulator.entity.TicketMessage;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface TicketMessageRepository extends JpaRepository<TicketMessage, Long> {

    List<TicketMessage> findByTicketIdOrderByCreatedAtAscIdAsc(Long ticketId);

    List<TicketMessage> findByTicketIdInOrderByCreatedAtAscIdAsc(List<Long> ticketIds);

    boolean existsByTicketId(Long ticketId);

    long countByTicketUserIdAndAuthorRoleAndCreatedAtAfter(Long userId, String authorRole, java.time.LocalDateTime after);
}
