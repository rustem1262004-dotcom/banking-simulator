package com.bank.bankingsimulator.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/** DTO кредитов, договоров обучения, бонусов и уведомлений. Все деньги — BigDecimal (в JSON — числа с двумя знаками). */
public final class ProductDtos {

    private ProductDtos() {
    }

    // ---- платежи за услуги ----
    public record PaymentRequest(@NotNull(message = "Выберите счёт списания") Long accountId,
                                 @jakarta.validation.constraints.NotBlank(message = "Укажите поставщика") String providerId,
                                 String providerName,
                                 @jakarta.validation.constraints.NotBlank(message = "Укажите реквизит")
                                 @jakarta.validation.constraints.Size(max = 64, message = "Реквизит слишком длинный") String requisite,
                                 @NotNull(message = "Укажите сумму")
                                 @DecimalMin(value = "0.01", message = "Сумма платежа должна быть больше нуля")
                                 @Digits(integer = 17, fraction = 2, message = "Не больше двух знаков после запятой") BigDecimal amount,
                                 Long expenseCategoryId) {
    }

    public record PaymentResult(Long id, String uuid, LocalDateTime createdAt, String providerName, String requisite,
                                String accountNumber, String expenseCategoryName, BigDecimal amount, BigDecimal fee,
                                String status, BigDecimal newBalance) {
    }

    // ---- шаблоны платежей ----
    public record PaymentTemplateRequest(String title, String categoryId,
                                         @jakarta.validation.constraints.NotBlank(message = "Укажите поставщика") String providerId,
                                         @jakarta.validation.constraints.NotBlank(message = "Укажите реквизит")
                                         @jakarta.validation.constraints.Size(max = 64, message = "Реквизит слишком длинный") String requisite,
                                         @jakarta.validation.constraints.DecimalMin(value = "0", message = "Сумма не может быть отрицательной")
                                         @Digits(integer = 17, fraction = 2, message = "Не больше двух знаков после запятой") BigDecimal amount,
                                         Long expenseCategoryId) {
    }

    public record PaymentTemplateResponse(Long id, String title, String categoryId, String providerId, String requisite,
                                          BigDecimal amount, Long expenseCategoryId) {
    }

    // ---- уведомления ----
    public record NotificationResponse(Long id, String type, String titleText, String msgText, BigDecimal amount,
                                       String currency, String account, String actionHref, LocalDateTime createdAt,
                                       boolean read) {
    }

    // ---- кредиты ----
    public record CreditProgram(String id, String name, BigDecimal rate, BigDecimal maxAmount, int maxMonths) {
    }

    public record CreditApplyRequest(String programId, String programName,
                                     @NotNull(message = "Укажите сумму кредита")
                                     @DecimalMin(value = "0.01", message = "Сумма должна быть больше нуля")
                                     @Digits(integer = 17, fraction = 2, message = "Не больше двух знаков после запятой") BigDecimal amount,
                                     @NotNull(message = "Укажите срок") Integer months,
                                     @NotNull(message = "Выберите счёт зачисления") Long accountId) {
    }

    public record CreditPayRequest(@NotNull(message = "Выберите счёт списания") Long accountId, Boolean full) {
    }

    public record CreditResponse(Long id, String programName, BigDecimal rate, BigDecimal principal, BigDecimal remainingDebt,
                                 BigDecimal monthlyPayment, int monthsTotal, int monthsPaid, String status,
                                 LocalDate nextPaymentDate, LocalDateTime createdAt) {
    }

    public record CreditSummary(boolean hasActiveCredit, String productName, String productSubtitle,
                                BigDecimal remainingDebt, LocalDate nextPaymentDate) {
    }

    // ---- обучение ----
    public record EducationContractResponse(Long id, String institution, String contractNumber, String studentName,
                                            String semesterLabel, LocalDate dueDate, BigDecimal totalFee,
                                            BigDecimal paidAmount, String status) {
    }

    public record EducationPayRequest(@NotNull(message = "Выберите счёт списания") Long accountId,
                                      @NotNull(message = "Укажите сумму")
                                      @DecimalMin(value = "0.01", message = "Сумма должна быть больше нуля")
                                      @Digits(integer = 17, fraction = 2, message = "Не больше двух знаков после запятой") BigDecimal amount) {
    }

    public record EducationPayResult(EducationContractResponse contract, BigDecimal bonusEarned) {
    }

    // ---- бонусы ----
    public record BonusCategory(String id, String name, BigDecimal rate, boolean selected) {
    }

    public record BonusOffer(String id, String tag, String title, String description, String maxAmount,
                             String rateRange, String maxTerm, String gesv) {
    }

    public record BonusSummary(BigDecimal balanceBonuses, BigDecimal thisMonthEarned, BigDecimal cashbackRateDefault,
                               List<BonusCategory> categories, List<BonusOffer> offers) {
    }

    public record BonusRedeemRequest(@NotNull(message = "Выберите счёт зачисления") Long accountId) {
    }

    public record BonusRedeemResult(BigDecimal redeemed, String accountNumber) {
    }

    public record CreditCatalog(List<CreditProgram> cash, List<CreditProgram> mortgage, List<CreditProgram> auto) {
        public Map<String, List<CreditProgram>> asMap() {
            return Map.of("cash", cash, "mortgage", mortgage, "auto", auto);
        }
    }
}
