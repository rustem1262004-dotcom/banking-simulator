package com.bank.bankingsimulator.service;

import com.bank.bankingsimulator.dto.CardResponse;
import com.bank.bankingsimulator.entity.Account;
import com.bank.bankingsimulator.entity.Card;
import com.bank.bankingsimulator.entity.CardStatus;
import com.bank.bankingsimulator.entity.TransactionStatus;
import com.bank.bankingsimulator.entity.TransactionType;
import com.bank.bankingsimulator.repository.AccountRepository;
import com.bank.bankingsimulator.repository.CardRepository;
import com.bank.bankingsimulator.repository.TransactionRepository;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.List;

/**
 * Карты клиента: список, заморозка, дневной лимит. Те же правила применяются на сервере
 * при списаниях, переводах и платежах (см. {@link #assertCanSpend}).
 */
@Service
public class CardService {

    private static final List<TransactionType> SPENDING_TYPES = List.of(
            TransactionType.WITHDRAWAL, TransactionType.TRANSFER, TransactionType.EXTERNAL_TRANSFER,
            TransactionType.INTERNATIONAL_TRANSFER, TransactionType.FEE);

    private final CardRepository cardRepository;
    private final AccountRepository accountRepository;
    private final TransactionRepository transactionRepository;

    public CardService(CardRepository cardRepository, AccountRepository accountRepository,
                       TransactionRepository transactionRepository) {
        this.cardRepository = cardRepository;
        this.accountRepository = accountRepository;
        this.transactionRepository = transactionRepository;
    }

    @Transactional(readOnly = true)
    public List<CardResponse> list(Long userId) {
        return accountRepository.findByUserId(userId).stream()
                .map(a -> cardRepository.findByAccountId(a.getId()).orElse(null))
                .filter(c -> c != null)
                .map(this::toResponse)
                .toList();
    }

    /**
     * Полный номер карты: отдаётся только владельцу и только по отдельному запросу при показе на экране.
     * Чужая карта — AccessDeniedException (403), несуществующая — 404.
     */
    @Transactional(readOnly = true)
    public String fullNumber(Long userId, Long cardId) {
        Card card = cardRepository.findById(cardId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Карта не найдена"));
        if (!card.getAccount().getUser().getId().equals(userId)) {
            throw new AccessDeniedException("Эта карта вам не принадлежит");
        }
        return card.getNumber();
    }

    @Transactional
    public CardResponse setStatus(Long userId, Long cardId, String status) {
        Card card = owned(userId, cardId);
        if (card.getStatus() == CardStatus.BLOCKED) {
            throw new IllegalArgumentException("Карта заблокирована банком. Снять блокировку может только администратор");
        }
        CardStatus next;
        try {
            next = CardStatus.valueOf(status.trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("Неизвестный статус карты: допустимы ACTIVE и FROZEN");
        }
        if (next == CardStatus.BLOCKED) {
            throw new IllegalArgumentException("Блокировать карту от имени банка может только администратор");
        }
        card.setStatus(next);
        return toResponse(cardRepository.save(card));
    }

    @Transactional
    public CardResponse setDailyLimit(Long userId, Long cardId, BigDecimal limit) {
        Card card = owned(userId, cardId);
        card.setDailyLimit(limit.setScale(2, RoundingMode.HALF_UP));
        return toResponse(cardRepository.save(card));
    }

    /**
     * Проверка перед любым расходом со счёта. Замороженная карта блокирует всё; дневной лимит
     * проверяется, только если деньги уходят другому человеку или из банка ({@code countsAgainstLimit}).
     * Счёт без карты не ограничивается.
     */
    @Transactional(readOnly = true)
    public void assertCanSpend(Account account, BigDecimal amount, boolean countsAgainstLimit) {
        Card card = cardRepository.findByAccountId(account.getId()).orElse(null);
        if (card == null) {
            return;
        }
        if (card.getStatus() == CardStatus.BLOCKED) {
            throw new IllegalArgumentException("Карта заблокирована банком: операции по счёту недоступны");
        }
        if (card.getStatus() == CardStatus.FROZEN) {
            throw new IllegalArgumentException("Карта заморожена: операции по счёту недоступны");
        }
        if (countsAgainstLimit) {
            BigDecimal spent = spentToday(account);
            if (spent.add(amount).compareTo(card.getDailyLimit()) > 0) {
                throw new IllegalArgumentException("Превышен дневной лимит по карте: " + card.getDailyLimit().toPlainString());
            }
        }
    }

    private BigDecimal spentToday(Account account) {
        return transactionRepository.sumSpentSince(account.getId(), account.getUser().getId(), SPENDING_TYPES,
                TransactionStatus.EFFECTIVE, LocalDate.now().atStartOfDay());
    }

    private Card owned(Long userId, Long cardId) {
        Card card = cardRepository.findById(cardId)
                .orElseThrow(() -> new IllegalArgumentException("Карта не найдена"));
        if (!card.getAccount().getUser().getId().equals(userId)) {
            throw new AccessDeniedException("Эта карта вам не принадлежит");
        }
        return card;
    }

    private CardResponse toResponse(Card c) {
        String number = c.getNumber();
        return new CardResponse(c.getId(), c.getAccount().getId(), c.getAccount().getNumber(),
                number.substring(number.length() - 4), c.getExpiry(), c.getStatus().name(),
                c.getDailyLimit(), spentToday(c.getAccount()));
    }
}
