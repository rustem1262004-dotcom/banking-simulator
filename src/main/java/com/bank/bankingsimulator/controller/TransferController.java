package com.bank.bankingsimulator.controller;

import com.bank.bankingsimulator.dto.RecentRecipientResponse;
import com.bank.bankingsimulator.dto.TransferCreateRequest;
import com.bank.bankingsimulator.dto.TransferQuoteResponse;
import com.bank.bankingsimulator.dto.TransferResultResponse;
import com.bank.bankingsimulator.dto.TransferTariffResponse;
import com.bank.bankingsimulator.entity.TransferMethod;
import com.bank.bankingsimulator.service.TransferService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.List;

/** Переводы пятью способами. Старые /api/transactions/transfer* продолжают работать как раньше. */
@RestController
@RequestMapping("/api/transfers")
public class TransferController {

    private final TransferService transferService;

    public TransferController(TransferService transferService) {
        this.transferService = transferService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public TransferResultResponse transfer(@AuthenticationPrincipal Long userId,
                                           @Valid @RequestBody TransferCreateRequest request) {
        return transferService.transfer(userId, request);
    }

    /** Комиссия и итог для сводки на странице; тот же расчёт, что и при переводе. */
    @GetMapping("/fee")
    public TransferQuoteResponse fee(@RequestParam TransferMethod method, @RequestParam BigDecimal amount) {
        return transferService.quote(method, amount);
    }

    @GetMapping("/tariffs")
    public List<TransferTariffResponse> tariffs() {
        return transferService.tariffs();
    }

    @GetMapping("/recent")
    public List<RecentRecipientResponse> recent(@AuthenticationPrincipal Long userId) {
        return transferService.recentRecipients(userId);
    }
}
