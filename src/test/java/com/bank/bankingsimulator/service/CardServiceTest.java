package com.bank.bankingsimulator.service;

import com.bank.bankingsimulator.dto.CardResponse;
import com.bank.bankingsimulator.dto.OperationRequest;
import com.bank.bankingsimulator.dto.TransferCreateRequest;
import com.bank.bankingsimulator.dto.TransferRequest;
import com.bank.bankingsimulator.entity.Account;
import com.bank.bankingsimulator.entity.Card;
import com.bank.bankingsimulator.entity.CardStatus;
import com.bank.bankingsimulator.entity.TransferMethod;
import com.bank.bankingsimulator.entity.User;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.access.AccessDeniedException;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Заморозка карты и дневной лимит проверяются на сервере при списании, переводе и платеже. */
class CardServiceTest extends BankingTestBase {

    @Autowired private CardService cardService;
    @Autowired private TransactionService transactionService;
    @Autowired private TransferService transferService;

    @Test
    @DisplayName("Заморозка карты: списание и переводы запрещены, после разморозки работают, пополнение всегда доступно")
    void frozenCardBlocksSpending() {
        User anna = user("Анна");
        User boris = user("Борис");
        Account annaAcc = account(anna, "KZT", "50000.00");
        Account annaSecond = account(anna, "KZT", "0.00");
        Account borisAcc = account(boris, "KZT", "0.00");
        Card card = cardOf(annaAcc);

        CardResponse frozen = cardService.setStatus(anna.getId(), card.getId(), "FROZEN");
        assertThat(frozen.status()).isEqualTo("FROZEN");

        assertThatThrownBy(() -> transactionService.withdraw(anna.getId(),
                new OperationRequest(annaAcc.getId(), money("1000.00"), null, "платёж")))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("заморожена");
        assertThatThrownBy(() -> transactionService.transfer(anna.getId(),
                new TransferRequest(annaAcc.getId(), annaSecond.getId(), money("1000.00"), null, null)))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("заморожена");
        assertThatThrownBy(() -> transferService.transfer(anna.getId(), new TransferCreateRequest(
                TransferMethod.ACCOUNT, annaAcc.getId(), null, borisAcc.getNumber(), money("1000.00"), null)))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("заморожена");
        assertThat(balance(annaAcc)).isEqualByComparingTo("50000.00");
        assertThat(balance(borisAcc)).isEqualByComparingTo("0.00");

        // Деньги на замороженную карту принимать можно.
        transactionService.deposit(anna.getId(), new OperationRequest(annaAcc.getId(), money("500.00"), null, "взнос"));
        assertThat(balance(annaAcc)).isEqualByComparingTo("50500.00");

        cardService.setStatus(anna.getId(), card.getId(), "ACTIVE");
        transactionService.withdraw(anna.getId(), new OperationRequest(annaAcc.getId(), money("1000.00"), null, "платёж"));
        assertThat(balance(annaAcc)).isEqualByComparingTo("49500.00");
    }

    @Test
    @DisplayName("Дневной лимит: расходы выше лимита отклоняются, переводы между своими счетами в лимит не входят")
    void dailyLimitIsEnforced() {
        User anna = user("Анна");
        User boris = user("Борис");
        Account annaAcc = account(anna, "KZT", "100000.00");
        Account annaSecond = account(anna, "KZT", "0.00");
        Account borisAcc = account(boris, "KZT", "0.00");
        Card card = cardOf(annaAcc);

        CardResponse limited = cardService.setDailyLimit(anna.getId(), card.getId(), money("5000.00"));
        assertThat(limited.dailyLimit()).isEqualByComparingTo("5000.00");

        transactionService.withdraw(anna.getId(), new OperationRequest(annaAcc.getId(), money("3000.00"), null, "кафе"));
        assertThatThrownBy(() -> transferService.transfer(anna.getId(), new TransferCreateRequest(
                TransferMethod.ACCOUNT, annaAcc.getId(), null, borisAcc.getNumber(), money("2500.00"), null)))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("лимит");
        assertThat(balance(borisAcc)).isEqualByComparingTo("0.00");

        // Ровно до лимита — можно; свои счета лимитом не ограничены.
        transferService.transfer(anna.getId(), new TransferCreateRequest(
                TransferMethod.ACCOUNT, annaAcc.getId(), null, borisAcc.getNumber(), money("2000.00"), null));
        transactionService.transfer(anna.getId(),
                new TransferRequest(annaAcc.getId(), annaSecond.getId(), money("40000.00"), null, null));
        assertThat(balance(annaSecond)).isEqualByComparingTo("40000.00");
        assertThat(cardService.list(anna.getId()).stream()
                .filter(c -> c.id().equals(card.getId())).findFirst().orElseThrow().spentToday())
                .isEqualByComparingTo("5000.00");
    }

    @Test
    @DisplayName("Чужую карту нельзя заморозить или изменить лимит")
    void foreignCardIsProtected() {
        User anna = user("Анна");
        User boris = user("Борис");
        Card borisCard = cardOf(account(boris, "KZT", "10.00"));

        assertThatThrownBy(() -> cardService.setStatus(anna.getId(), borisCard.getId(), "FROZEN"))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> cardService.setDailyLimit(anna.getId(), borisCard.getId(), money("2000.00")))
                .isInstanceOf(AccessDeniedException.class);
        assertThat(cardRepository.findById(borisCard.getId()).orElseThrow().getStatus()).isEqualTo(CardStatus.ACTIVE);
        assertThatThrownBy(() -> cardService.setStatus(boris.getId(), borisCard.getId(), "BROKEN"))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
