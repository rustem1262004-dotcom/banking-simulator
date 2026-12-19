package com.bank.bankingsimulator.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;

/** Имитация подтверждения банка-получателя: PENDING → COMPLETED через заданное число минут. */
@Component
public class InternationalSettlementJob {

    private final TransferService transferService;
    private final long settleMinutes;

    public InternationalSettlementJob(TransferService transferService,
                                      @Value("${transfer.international.settle-minutes:2}") long settleMinutes) {
        this.transferService = transferService;
        this.settleMinutes = settleMinutes;
    }

    @Scheduled(fixedDelayString = "${transfer.international.settle-check-ms:30000}", initialDelayString = "${transfer.international.settle-check-ms:30000}")
    public void settle() {
        transferService.settleInternationalDue(LocalDateTime.now().minusMinutes(settleMinutes));
    }
}
