package com.bank.bankingsimulator.config;

import com.bank.bankingsimulator.entity.Account;
import com.bank.bankingsimulator.entity.Card;
import com.bank.bankingsimulator.entity.User;
import com.bank.bankingsimulator.repository.AccountRepository;
import com.bank.bankingsimulator.repository.CardRepository;
import com.bank.bankingsimulator.repository.UserRepository;
import com.bank.bankingsimulator.service.DemoIdentifiers;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Дозаполняет реквизиты у данных, созданных до появления переводов по телефону и карте:
 * клиентам без телефона выдаёт учебный номер, счетам без карты — виртуальную карту,
 * картам без срока действия — срок на 4 года.
 * Новые клиенты и счета получают их сразу при регистрации и открытии счёта.
 */
@Component
public class DemoDataInitializer {

    private final UserRepository userRepository;
    private final AccountRepository accountRepository;
    private final CardRepository cardRepository;

    public DemoDataInitializer(UserRepository userRepository, AccountRepository accountRepository,
                               CardRepository cardRepository) {
        this.userRepository = userRepository;
        this.accountRepository = accountRepository;
        this.cardRepository = cardRepository;
    }

    @EventListener(ApplicationReadyEvent.class)
    @Transactional
    public void fillMissingIdentifiers() {
        for (User user : userRepository.findAll()) {
            if (user.getPhone() == null) {
                user.setPhone(DemoIdentifiers.phoneFor(user.getId()));
            }
        }
        for (Account account : accountRepository.findAll()) {
            Card card = cardRepository.findByAccountId(account.getId()).orElse(null);
            if (card == null) {
                card = new Card();
                card.setAccount(account);
                card.setNumber(DemoIdentifiers.cardNumberFor(account));
            }
            if (card.getExpiry() == null) {
                card.setExpiry(DemoIdentifiers.expiryFrom(java.time.LocalDate.now()));
            }
            cardRepository.save(card);
        }
    }
}
