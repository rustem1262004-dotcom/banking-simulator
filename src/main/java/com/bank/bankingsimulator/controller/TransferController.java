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

    @GetMapping("/international/countries")
    public List<com.bank.bankingsimulator.dto.InternationalCountryResponse> internationalCountries() {
        return transferService.internationalCountries();
    }

    /** Курс, комиссия и итог для сводки; тот же расчёт, что и при самом переводе. */
    @GetMapping("/international/quote")
    public com.bank.bankingsimulator.dto.InternationalQuoteResponse internationalQuote(
            @RequestParam String country, @RequestParam String rail,
            @RequestParam(required = false) String currency, @RequestParam BigDecimal amount) {
        return transferService.quoteInternational(country, rail, currency, amount);
    }

    @PostMapping("/international")
    @ResponseStatus(HttpStatus.CREATED)
    public com.bank.bankingsimulator.dto.InternationalTransferResultResponse international(
            @AuthenticationPrincipal Long userId,
            @Valid @RequestBody com.bank.bankingsimulator.dto.InternationalTransferRequest request) {
        return transferService.transferInternational(userId, request);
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
