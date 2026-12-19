package com.bank.bankingsimulator.service;

import com.bank.bankingsimulator.dto.AiDtos;
import com.bank.bankingsimulator.entity.Account;
import com.bank.bankingsimulator.entity.User;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import static org.assertj.core.api.Assertions.assertThat;

class AiAssistantServiceTest extends BankingTestBase {

    @Autowired private AiAssistantService ai;
    @Autowired private TransactionService transactionService;
    @Autowired private SecurityService securityService;

    private String ask(User u, String message, String lang) {
        return ai.answer(u.getId(), new AiDtos.Request(message, lang, null, null, null, false)).reply();
    }

    @Test
    @DisplayName("Баланс: ответ строится по счетам клиента из БД, суммы пересчитываются в тенге по серверному курсу")
    void balanceFromDatabase() {
        User anna = user("Анна");
        Account kzt = account(anna, "KZT", "150000.00");
        account(anna, "USD", "100.00");

        String reply = ask(anna, "Какой у меня баланс?", "ru");

        assertThat(reply).contains("150 000,00 ₸").contains("100,00 $").contains("196 302,00 ₸");
        assertThat(reply).contains(kzt.getNumber());
    }

    @Test
    @DisplayName("Данные других клиентов и клиентский «контекст» в ответ не попадают")
    void noForeignData() {
        User anna = user("Анна");
        User boris = user("Борис");
        account(anna, "KZT", "1000.00");
        account(boris, "KZT", "777777.00");

        AiDtos.Reply r = ai.answer(anna.getId(), new AiDtos.Request("сколько денег на счетах", "ru", null,
                java.util.Map.of("accounts", "777777.00"), null, false));

        assertThat(r.reply()).doesNotContain("777 777").contains("1 000,00 ₸");
        assertThat(r.ok()).isTrue();
        assertThat(r.model()).isEqualTo("claude-haiku");
    }

    @Test
    @DisplayName("Расходы и аудит: считаются из операций месяца, аудит советует включить 2FA и открыть вклад")
    void expensesAndAudit() {
        User anna = user("Анна");
        Account acc = account(anna, "KZT", "500000.00");
        var food = expenseCategory("Питание");
        transactionService.deposit(anna.getId(), new com.bank.bankingsimulator.dto.OperationRequest(acc.getId(), money("200000.00"), null, "Зарплата"));
        transactionService.withdraw(anna.getId(), new com.bank.bankingsimulator.dto.OperationRequest(acc.getId(), money("30000.00"), food.getId(), "Супермаркет"));

        assertThat(ask(anna, "Куда уходят мои расходы?", "ru")).contains("30 000,00 ₸").contains("Питание");
        String audit = ask(anna, "Проведи аудит", "ru");
        assertThat(audit).contains("Финансовый аудит").contains("Рекомендации").contains("2FA").contains("вклад");

        securityService.settingsOf(anna.getId());
        assertThat(ask(anna, "Run an audit", "en")).contains("Financial audit").contains("Recommendations");
    }

    @Test
    @DisplayName("Незнакомый вопрос даёт подсказку, список моделей содержит локальный движок")
    void fallbackAndModels() {
        User anna = user("Анна");
        assertThat(ask(anna, "расскажи анекдот", "ru")).contains("Попробуйте");
        assertThat(ai.models().models()).extracting(AiDtos.Model::id).containsExactly("claude-haiku");
    }
}
