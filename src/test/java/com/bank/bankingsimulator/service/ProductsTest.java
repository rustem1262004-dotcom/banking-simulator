package com.bank.bankingsimulator.service;

import com.bank.bankingsimulator.dto.OperationRequest;
import com.bank.bankingsimulator.dto.ProductDtos;
import com.bank.bankingsimulator.entity.Account;
import com.bank.bankingsimulator.entity.User;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Кредиты, обучение, бонусы и уведомления: деньги — BigDecimal, ставки и проверки — на сервере. */
class ProductsTest extends BankingTestBase {

    @Autowired private CreditService credits;
    @Autowired private EducationService education;
    @Autowired private BonusService bonuses;
    @Autowired private BonusAccrual bonusAccrual;
    @Autowired private NotificationService notifications;
    @Autowired private TransactionService transactionService;
    @Autowired private CardService cardService;
    @Autowired private BudgetService budgetService;
    @Autowired private CategoryLookup categoryLookup;
    @Autowired private UserService userService;
    @Autowired private PaymentService paymentService;

    @Test
    @DisplayName("Профиль: имя обновляется и нормализуется, слишком короткое отклоняется")
    void updateProfile() {
        User anna = user("Анна");
        assertThat(userService.updateProfile(anna.getId(), "  Анна   Сериковна ").fullName()).isEqualTo("Анна Сериковна");
        assertThatThrownBy(() -> userService.updateProfile(anna.getId(), " А ")).hasMessageContaining("от 2 до 100");
    }
    @Autowired private PaymentTemplateService templateService;

    private ProductDtos.PaymentRequest pay(Long accountId, String provider, String amount) {
        return new ProductDtos.PaymentRequest(accountId, provider, "Поставщик", "12345", money(amount), null);
    }

    @Test
    @DisplayName("Платёж за услугу: комиссию считает сервер (0,5 %, минимум 100 ₸), клиентская «предварительная» комиссия не принимается")
    void paymentFeeIsServerSide() {
        User anna = user("Анна");
        Account acc = account(anna, "KZT", "100000.00");
        cardService.setDailyLimit(anna.getId(), cardOf(acc).getId(), money("5000000.00"));

        var free = paymentService.pay(anna.getId(), pay(acc.getId(), "activ", "1000.00"));
        assertThat(free.fee()).isEqualByComparingTo("0.00");
        var small = paymentService.pay(anna.getId(), pay(acc.getId(), "pdd", "1000.00")); // 0,5 % = 5 ₸ → минимум 100 ₸
        assertThat(small.fee()).isEqualByComparingTo("100.00");
        var big = paymentService.pay(anna.getId(), pay(acc.getId(), "ktzh", "40000.00")); // 0,5 % = 200 ₸
        assertThat(big.fee()).isEqualByComparingTo("200.00");
        assertThat(balance(acc)).isEqualByComparingTo("57700.00");
        // 100000 − 1000 − (1000 + 100) − (40000 + 200) = 57700
    }

    @Test
    @DisplayName("Платёж за услугу: чужой счёт, неизвестный поставщик, валютный счёт и лимит суммы отклоняются, при нехватке денег откат целиком")
    void paymentRejections() {
        User anna = user("Анна");
        User boris = user("Борис");
        Account acc = account(anna, "KZT", "1050.00");
        Account usd = account(anna, "USD", "500.00");
        Account foreign = account(boris, "KZT", "5000.00");

        assertThatThrownBy(() -> paymentService.pay(anna.getId(), pay(foreign.getId(), "activ", "100.00"))).hasMessageContaining("не найден");
        assertThatThrownBy(() -> paymentService.pay(anna.getId(), pay(acc.getId(), "nobody", "100.00"))).hasMessageContaining("Поставщик");
        assertThatThrownBy(() -> paymentService.pay(anna.getId(), pay(usd.getId(), "activ", "100.00"))).hasMessageContaining("в тенге");
        assertThatThrownBy(() -> paymentService.pay(anna.getId(), pay(acc.getId(), "activ", "3000000.00"))).hasMessageContaining("Максимальная");
        // 1000 + комиссия 100 > 1050: ни платёж, ни комиссия не проводятся
        assertThatThrownBy(() -> paymentService.pay(anna.getId(), pay(acc.getId(), "pdd", "1000.00"))).hasMessageContaining("Insufficient funds");
        assertThat(balance(acc)).isEqualByComparingTo("1050.00");
    }

    @Test
    @DisplayName("Шаблоны платежей: хранятся в БД, дубликат не создаётся, не больше 8, чужие недоступны")
    void paymentTemplates() {
        User anna = user("Анна");
        User boris = user("Борис");
        for (int i = 0; i < 10; i++) {
            templateService.create(anna.getId(), new ProductDtos.PaymentTemplateRequest("Шаблон " + i, "mobile", "activ", "70100000" + i, money("500.00"), null));
        }
        templateService.create(anna.getId(), new ProductDtos.PaymentTemplateRequest("Повтор", "mobile", "activ", "701000009", money("1.00"), null));

        var list = templateService.list(anna.getId());
        assertThat(list).hasSize(8);
        assertThat(list.get(0).requisite()).isEqualTo("701000009");
        assertThat(list.get(0).title()).isEqualTo("Шаблон 9");
        assertThat(templateService.list(boris.getId())).isEmpty();
    }

    private ProductDtos.CreditApplyRequest apply(String id, String amount, int months, Long accountId) {
        return new ProductDtos.CreditApplyRequest(id, null, money(amount), months, accountId);
    }

    @Test
    @DisplayName("Кредит: ставка берётся из каталога сервера, платёж — аннуитет, сумма зачисляется на счёт одной операцией")
    void applyCredit() {
        User anna = user("Анна");
        Account acc = account(anna, "KZT", "0.00");

        ProductDtos.CreditResponse c = credits.apply(anna.getId(), apply("student-edu", "1200000.00", 12, acc.getId()));

        assertThat(c.rate()).isEqualByComparingTo("11.5");
        assertThat(c.monthlyPayment()).isEqualByComparingTo("106338.07");
        assertThat(c.remainingDebt()).isEqualByComparingTo("1200000.00");
        assertThat(balance(acc)).isEqualByComparingTo("1200000.00");
        var summary = credits.summary(anna.getId());
        assertThat(summary.hasActiveCredit()).isTrue();
        assertThat(summary.remainingDebt()).isEqualByComparingTo("1200000.00");
        assertThat(summary.nextPaymentDate()).isEqualTo(java.time.LocalDate.now().plusMonths(1));
    }

    @Test
    @DisplayName("Кредит: сумма, срок, валюта счёта, чужой счёт и общий потолок долга проверяются сервером")
    void creditRejections() {
        User anna = user("Анна");
        User boris = user("Борис");
        Account acc = account(anna, "KZT", "0.00");
        Account usd = account(anna, "USD", "0.00");
        Account foreign = account(boris, "KZT", "0.00");

        assertThatThrownBy(() -> credits.apply(anna.getId(), apply("student-edu", "5000.00", 12, acc.getId()))).hasMessageContaining("Минимальная");
        assertThatThrownBy(() -> credits.apply(anna.getId(), apply("student-edu", "9000000.00", 12, acc.getId()))).hasMessageContaining("максимум");
        assertThatThrownBy(() -> credits.apply(anna.getId(), apply("student-edu", "100000.00", 2, acc.getId()))).hasMessageContaining("Срок");
        assertThatThrownBy(() -> credits.apply(anna.getId(), apply("student-edu", "100000.00", 99, acc.getId()))).hasMessageContaining("Срок");
        assertThatThrownBy(() -> credits.apply(anna.getId(), apply("student-edu", "100000.00", 12, usd.getId()))).hasMessageContaining("в тенге");
        assertThatThrownBy(() -> credits.apply(anna.getId(), apply("student-edu", "100000.00", 12, foreign.getId()))).hasMessageContaining("счёт");
        assertThatThrownBy(() -> credits.apply(anna.getId(), apply("nope", "100000.00", 12, acc.getId()))).hasMessageContaining("не найдена");
        for (int i = 0; i < 5; i++) { // 5 × 9 000 000 = 45 000 000
            credits.apply(anna.getId(), apply("mortgage-std", "9000000.00", 120, acc.getId()));
        }
        assertThatThrownBy(() -> credits.apply(anna.getId(), apply("mortgage-std", "9000000.00", 120, acc.getId()))).hasMessageContaining("50 000 000");
    }

    @Test
    @DisplayName("Платёж по кредиту: проценты покрываются первыми, остаток падает, полное погашение закрывает кредит")
    void payCredit() {
        User anna = user("Анна");
        Account acc = account(anna, "KZT", "0.00");
        cardService.setDailyLimit(anna.getId(), cardOf(acc).getId(), money("50000000.00"));
        ProductDtos.CreditResponse c = credits.apply(anna.getId(), apply("student-edu", "1200000.00", 12, acc.getId()));

        ProductDtos.CreditResponse after = credits.pay(anna.getId(), c.id(), acc.getId(), false);
        // проценты за месяц: 1 200 000 × 11,5 % / 12 = 11 500,00; платёж 106 338,07 → долг уменьшился на 94 838,07
        assertThat(after.remainingDebt()).isEqualByComparingTo("1105161.93");
        assertThat(after.monthsPaid()).isEqualTo(1);
        assertThat(balance(acc)).isEqualByComparingTo(new BigDecimal("1200000.00").subtract(c.monthlyPayment()));

        // для полного погашения нужны остаток 1 105 161,93 + проценты за месяц 10 591,14; докладываем деньги на счёт
        transactionService.deposit(anna.getId(), new OperationRequest(acc.getId(), money("50000.00"), null, "Пополнение"));
        ProductDtos.CreditResponse paid = credits.pay(anna.getId(), c.id(), acc.getId(), true);
        assertThat(balance(acc)).isEqualByComparingTo(new BigDecimal("1200000.00").subtract(c.monthlyPayment()).add(new BigDecimal("50000.00")).subtract(new BigDecimal("1115753.07")).toPlainString());
        assertThat(paid.status()).isEqualTo("PAID");
        assertThat(paid.remainingDebt()).isEqualByComparingTo("0");
        assertThat(credits.summary(anna.getId()).hasActiveCredit()).isFalse();
        assertThatThrownBy(() -> credits.pay(anna.getId(), c.id(), acc.getId(), false)).hasMessageContaining("погашен");
    }

    @Test
    @DisplayName("Платёж по кредиту: без денег на счёте ничего не меняется (откат), чужой кредит недоступен")
    void payCreditRollback() {
        User anna = user("Анна");
        User boris = user("Борис");
        Account acc = account(anna, "KZT", "0.00");
        Account empty = account(anna, "KZT", "0.00");
        ProductDtos.CreditResponse c = credits.apply(anna.getId(), apply("student-edu", "1200000.00", 12, acc.getId()));

        assertThatThrownBy(() -> credits.pay(anna.getId(), c.id(), empty.getId(), false)).hasMessageContaining("Insufficient funds");
        assertThat(credits.list(anna.getId()).get(0).remainingDebt()).isEqualByComparingTo("1200000.00");
        assertThat(credits.list(anna.getId()).get(0).monthsPaid()).isZero();
        assertThatThrownBy(() -> credits.pay(boris.getId(), c.id(), acc.getId(), false)).hasMessageContaining("не найден");
    }

    @Test
    @DisplayName("Обучение: демонстрационные договоры создаются один раз, оплата списывает деньги и обновляет остаток")
    void educationPayment() {
        User anna = user("Анна");
        Account acc = account(anna, "KZT", "500000.00");
        cardService.setDailyLimit(anna.getId(), cardOf(acc).getId(), money("5000000.00"));

        var list = education.list(anna.getId());
        assertThat(list).hasSize(2);
        assertThat(education.list(anna.getId())).hasSize(2);
        var tuition = list.stream().filter(c -> c.totalFee().compareTo(new BigDecimal("350000")) == 0).findFirst().orElseThrow();
        assertThat(tuition.status()).isEqualTo("UNPAID");
        assertThat(tuition.studentName()).isEqualTo("Анна");

        var result = education.pay(anna.getId(), tuition.id(), new ProductDtos.EducationPayRequest(acc.getId(), money("100000.00")));
        assertThat(result.contract().paidAmount()).isEqualByComparingTo("100000.00");
        assertThat(result.contract().status()).isEqualTo("PARTIAL");
        assertThat(balance(acc)).isEqualByComparingTo("400000.00");
        assertThat(result.bonusEarned()).isEqualByComparingTo("1000.00"); // базовый кэшбэк 1 % (категория образования не выбрана)

        assertThatThrownBy(() -> education.pay(anna.getId(), tuition.id(), new ProductDtos.EducationPayRequest(acc.getId(), money("300000.00"))))
                .hasMessageContaining("больше остатка");
        assertThatThrownBy(() -> education.pay(anna.getId(), tuition.id(), new ProductDtos.EducationPayRequest(acc.getId(), money("999999.00"))))
                .hasMessageContaining("больше остатка");
    }

    @Test
    @DisplayName("Бонусы: выбранная категория даёт повышенный кэшбэк, обмен 1:1 зачисляет деньги и обнуляет бонусный счёт")
    void bonusesAccrueAndRedeem() {
        User anna = user("Анна");
        Account acc = account(anna, "KZT", "500000.00");
        cardService.setDailyLimit(anna.getId(), cardOf(acc).getId(), money("5000000.00"));
        var tuition = education.list(anna.getId()).get(0);

        bonuses.toggle(anna.getId(), "cat-edu"); // образование: 5 %
        education.pay(anna.getId(), tuition.id(), new ProductDtos.EducationPayRequest(acc.getId(), money("10000.00")));
        assertThat(bonusAccrual.balance(anna.getId())).isEqualByComparingTo("500.00");

        // обычный платёж по неизвестной категории — базовые 1 %
        transactionService.withdraw(anna.getId(), new OperationRequest(acc.getId(), money("10000.00"), null, "Магазин", true));
        assertThat(bonusAccrual.balance(anna.getId())).isEqualByComparingTo("600.00");
        // снятие наличных (не онлайн-платёж) бонусов не даёт
        transactionService.withdraw(anna.getId(), new OperationRequest(acc.getId(), money("10000.00"), null, "Наличные"));
        assertThat(bonusAccrual.balance(anna.getId())).isEqualByComparingTo("600.00");

        var summary = bonuses.summary(anna.getId());
        assertThat(summary.balanceBonuses()).isEqualByComparingTo("600.00");
        assertThat(summary.categories()).filteredOn(c -> c.id().equals("cat-edu")).allMatch(c -> c.selected());

        BigDecimal before = balance(acc);
        var redeemed = bonuses.redeem(anna.getId(), acc.getId());
        assertThat(redeemed.redeemed()).isEqualByComparingTo("600.00");
        assertThat(balance(acc)).isEqualByComparingTo(before.add(new BigDecimal("600.00")));
        assertThat(bonusAccrual.balance(anna.getId())).isEqualByComparingTo("0");
        assertThatThrownBy(() -> bonuses.redeem(anna.getId(), acc.getId())).hasMessageContaining("Нет доступных бонусов");
        assertThatThrownBy(() -> bonuses.toggle(anna.getId(), "cat-unknown")).hasMessageContaining("не найдена");
    }

    @Test
    @DisplayName("Уведомления: зачисление и входящий перевод попадают получателю, предупреждение о лимите — раз в день")
    void notificationsAreCreated() {
        User anna = user("Анна");
        User boris = user("Борис");
        Account a = account(anna, "KZT", "100000.00");
        Account b = account(boris, "KZT", "0.00");
        cardService.setDailyLimit(anna.getId(), cardOf(a).getId(), money("5000000.00"));

        transactionService.deposit(anna.getId(), new OperationRequest(a.getId(), money("5000.00"), null, "Пополнение"));
        transactionService.transferToRecipient(anna.getId(), new com.bank.bankingsimulator.dto.RecipientTransferRequest(a.getId(), b.getNumber(), money("1000.00"), "Привет"));

        var annaList = notifications.list(anna.getId());
        assertThat(annaList).extracting(ProductDtos.NotificationResponse::titleText).contains("Зачисление на счёт");
        var borisList = notifications.list(boris.getId());
        assertThat(borisList).hasSize(1);
        assertThat(borisList.get(0).titleText()).isEqualTo("Входящий перевод");
        assertThat(borisList.get(0).amount()).isEqualByComparingTo("1000.00");

        // лимит бюджета на категорию 1000 ₸, тратим 800 → 80 % (INFO), потом ещё 300 → 110 % (WARN); повтор в тот же день не плодится
        Long food = categoryLookup.expenseId("Food");
        budgetService.save(anna.getId(), new com.bank.bankingsimulator.dto.BudgetUpdateRequest(java.time.YearMonth.now().toString(),
                java.util.List.of(new com.bank.bankingsimulator.dto.BudgetLimitRequest(food, money("1000.00")))));
        transactionService.withdraw(anna.getId(), new OperationRequest(a.getId(), money("800.00"), food, "Продукты"));
        transactionService.withdraw(anna.getId(), new OperationRequest(a.getId(), money("50.00"), food, "Ещё продукты"));
        transactionService.withdraw(anna.getId(), new OperationRequest(a.getId(), money("300.00"), food, "Ещё"));
        transactionService.withdraw(anna.getId(), new OperationRequest(a.getId(), money("10.00"), food, "Ещё"));
        var smart = notifications.list(anna.getId()).stream().filter(n -> n.titleText().contains("лимит")|| n.titleText().contains("Лимит")).toList();
        assertThat(smart).extracting(ProductDtos.NotificationResponse::type).containsExactlyInAnyOrder("INFO", "WARN");

        assertThat(notifications.markAllRead(anna.getId())).allMatch(ProductDtos.NotificationResponse::read);
        notifications.clear(anna.getId());
        assertThat(notifications.list(anna.getId())).isEmpty();
    }
}
