package com.bank.bankingsimulator.controller;

import com.bank.bankingsimulator.dto.ProductDtos;
import com.bank.bankingsimulator.service.BonusService;
import com.bank.bankingsimulator.service.CreditService;
import com.bank.bankingsimulator.service.EducationService;
import com.bank.bankingsimulator.service.NotificationService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/** Кредиты, обучение, бонусы и уведомления клиента (/api/credits, /api/education, /api/bonuses, /api/notifications). */
@RestController
@RequestMapping("/api")
public class ProductController {

    private final CreditService credits;
    private final EducationService education;
    private final BonusService bonuses;
    private final NotificationService notifications;
    private final com.bank.bankingsimulator.service.PaymentTemplateService templates;
    private final com.bank.bankingsimulator.service.PaymentService payments;

    public ProductController(CreditService credits, EducationService education, BonusService bonuses, NotificationService notifications,
                             com.bank.bankingsimulator.service.PaymentTemplateService templates,
                             com.bank.bankingsimulator.service.PaymentService payments) {
        this.templates = templates;
        this.payments = payments;
        this.credits = credits;
        this.education = education;
        this.bonuses = bonuses;
        this.notifications = notifications;
    }

    // ---- платежи за услуги ----
    @PostMapping("/payments")
    @ResponseStatus(HttpStatus.CREATED)
    public ProductDtos.PaymentResult pay(@AuthenticationPrincipal Long userId, @Valid @RequestBody ProductDtos.PaymentRequest request) {
        return payments.pay(userId, request);
    }

    // ---- шаблоны платежей ----
    @GetMapping("/payment-templates")
    public List<ProductDtos.PaymentTemplateResponse> templatesList(@AuthenticationPrincipal Long userId) {
        return templates.list(userId);
    }

    @PostMapping("/payment-templates")
    @ResponseStatus(HttpStatus.CREATED)
    public List<ProductDtos.PaymentTemplateResponse> templateCreate(@AuthenticationPrincipal Long userId,
                                                                    @Valid @RequestBody ProductDtos.PaymentTemplateRequest request) {
        return templates.create(userId, request);
    }

    // ---- кредиты ----
    @GetMapping("/credits/programs")
    public Map<String, List<ProductDtos.CreditProgram>> programs() {
        return credits.programs().asMap();
    }

    @GetMapping("/credits/summary")
    public ProductDtos.CreditSummary creditSummary(@AuthenticationPrincipal Long userId) {
        return credits.summary(userId);
    }

    @GetMapping("/credits")
    public List<ProductDtos.CreditResponse> myCredits(@AuthenticationPrincipal Long userId) {
        return credits.list(userId);
    }

    @PostMapping("/credits/apply")
    @ResponseStatus(HttpStatus.CREATED)
    public ProductDtos.CreditResponse apply(@AuthenticationPrincipal Long userId, @Valid @RequestBody ProductDtos.CreditApplyRequest request) {
        return credits.apply(userId, request);
    }

    @PostMapping("/credits/{id}/pay")
    public ProductDtos.CreditResponse pay(@AuthenticationPrincipal Long userId, @PathVariable Long id,
                                          @Valid @RequestBody ProductDtos.CreditPayRequest request) {
        return credits.pay(userId, id, request.accountId(), Boolean.TRUE.equals(request.full()));
    }

    // ---- обучение ----
    @GetMapping("/education/contracts")
    public List<ProductDtos.EducationContractResponse> contracts(@AuthenticationPrincipal Long userId) {
        return education.list(userId);
    }

    @PostMapping("/education/contracts/{id}/pay")
    public ProductDtos.EducationPayResult payContract(@AuthenticationPrincipal Long userId, @PathVariable Long id,
                                                      @Valid @RequestBody ProductDtos.EducationPayRequest request) {
        return education.pay(userId, id, request);
    }

    // ---- бонусы ----
    @GetMapping("/bonuses")
    public ProductDtos.BonusSummary bonusSummary(@AuthenticationPrincipal Long userId) {
        return bonuses.summary(userId);
    }

    @PutMapping("/bonuses/categories/{id}/toggle")
    public ProductDtos.BonusSummary toggleBonus(@AuthenticationPrincipal Long userId, @PathVariable String id) {
        return bonuses.toggle(userId, id);
    }

    @PostMapping("/bonuses/redeem")
    public ProductDtos.BonusRedeemResult redeem(@AuthenticationPrincipal Long userId, @Valid @RequestBody ProductDtos.BonusRedeemRequest request) {
        return bonuses.redeem(userId, request.accountId());
    }

    // ---- уведомления ----
    @GetMapping("/notifications")
    public List<ProductDtos.NotificationResponse> notificationsList(@AuthenticationPrincipal Long userId) {
        return notifications.list(userId);
    }

    @PutMapping("/notifications/read-all")
    public List<ProductDtos.NotificationResponse> readAll(@AuthenticationPrincipal Long userId) {
        return notifications.markAllRead(userId);
    }

    @DeleteMapping("/notifications")
    public Map<String, Boolean> clear(@AuthenticationPrincipal Long userId) {
        notifications.clear(userId);
        return Map.of("ok", true);
    }
}
