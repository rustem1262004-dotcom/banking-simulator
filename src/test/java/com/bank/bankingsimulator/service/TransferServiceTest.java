package com.bank.bankingsimulator.service;

import com.bank.bankingsimulator.dto.RecentRecipientResponse;
import com.bank.bankingsimulator.dto.TransferCreateRequest;
import com.bank.bankingsimulator.dto.TransferResultResponse;
import com.bank.bankingsimulator.entity.Account;
import com.bank.bankingsimulator.entity.Card;
import com.bank.bankingsimulator.entity.Role;
import com.bank.bankingsimulator.entity.Transaction;
import com.bank.bankingsimulator.entity.TransactionType;
import com.bank.bankingsimulator.entity.TransferMethod;
import com.bank.bankingsimulator.entity.User;
import com.bank.bankingsimulator.repository.AccountRepository;
import com.bank.bankingsimulator.repository.BudgetLimitRepository;
import com.bank.bankingsimulator.repository.CardRepository;
import com.bank.bankingsimulator.repository.TransactionRepository;
import com.bank.bankingsimulator.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.math.BigDecimal;
import java.util.Comparator;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Переводы пятью способами на H2 (см. src/test/resources). Тесты не транзакционные:
 * каждый вызов сервиса фиксируется или откатывается сам, балансы перечитываются из базы.
 */
@SpringBootTest
class TransferServiceTest {

    @Autowired private TransferService transferService;
    @Autowired private UserRepository userRepository;
    @Autowired private AccountRepository accountRepository;
    @Autowired private CardRepository cardRepository;
    @Autowired private TransactionRepository transactionRepository;
    @Autowired private BudgetLimitRepository budgetLimitRepository;

    private User aigerim;
    private User daniyar;
    private Account aigerimKzt;
    private Account daniyarKzt;

    @BeforeEach
    void setUp() {
        transactionRepository.deleteAll();
        budgetLimitRepository.deleteAll();
        cardRepository.deleteAll();
        accountRepository.deleteAll();
        userRepository.deleteAll();

        aigerim = user("Айгерим Сапарова", "+77000000001");
        daniyar = user("Данияр Касымов", "+77000000002");
        aigerimKzt = account(aigerim, "ACC10000001", "KZT", "60000.00");
        daniyarKzt = account(daniyar, "ACC20000002", "KZT", "1000.00");
    }

    // ---------- обязательные сценарии ----------

    @Test
    @DisplayName("По телефону: деньги приходят на основной счёт получателя в той же валюте")
    void transferByPhoneCreditsRecipient() {
        account(daniyar, "ACC20000003", "USD", "0.00"); // другой валюты — не должен быть выбран

        TransferResultResponse result = transferService.transfer(aigerim.getId(),
                request(TransferMethod.PHONE, aigerimKzt, "8 (700) 000-00-02", "25000.00"));

        assertThat(balance(aigerimKzt)).isEqualByComparingTo("35000.00");
        assertThat(balance(daniyarKzt)).isEqualByComparingTo("26000.00");
        assertThat(result.fee()).isEqualByComparingTo("0.00");
        assertThat(result.recipientName()).isEqualTo("Данияр Касымов");
        Transaction saved = transactionRepository.findAll().getFirst();
        assertThat(saved.getType()).isEqualTo(TransactionType.TRANSFER);
        assertThat(saved.getChannel()).isEqualTo(TransferMethod.PHONE);
        assertThat(saved.getCounterparty()).isEqualTo("+77000000002");
    }

    @Test
    @DisplayName("Недостаточно средств: ошибка на русском, ничего не списано и не записано")
    void insufficientFundsChangesNothing() {
        assertThatThrownBy(() -> transferService.transfer(aigerim.getId(),
                request(TransferMethod.PHONE, aigerimKzt, "+77000000002", "60000.01")))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessage("Недостаточно средств на выбранном счёте");

        assertThat(balance(aigerimKzt)).isEqualByComparingTo("60000.00");
        assertThat(balance(daniyarKzt)).isEqualByComparingTo("1000.00");
        assertThat(transactionRepository.count()).isZero();
    }

    @Test
    @DisplayName("Неизвестный получатель по телефону, карте и счёту отклоняется")
    void unknownRecipientIsRejected() {
        assertThatThrownBy(() -> transferService.transfer(aigerim.getId(),
                request(TransferMethod.PHONE, aigerimKzt, "+77009999999", "100.00")))
                .hasMessage("Клиент ORDA с таким номером телефона не найден");
        assertThatThrownBy(() -> transferService.transfer(aigerim.getId(),
                request(TransferMethod.CARD, aigerimKzt, "4400 0000 0000 0000", "100.00")))
                .hasMessage("Карта ORDA с таким номером не найдена");
        assertThatThrownBy(() -> transferService.transfer(aigerim.getId(),
                request(TransferMethod.ACCOUNT, aigerimKzt, "ACC99999999", "100.00")))
                .hasMessage("Счёт получателя не найден");

        assertThat(balance(aigerimKzt)).isEqualByComparingTo("60000.00");
        assertThat(transactionRepository.count()).isZero();
    }

    @Test
    @DisplayName("В другой банк: списываются сумма и комиссия 0,5%, внутри ORDA ничего не зачисляется")
    void externalTransferDebitsAmountPlusFee() {
        TransferResultResponse result = transferService.transfer(aigerim.getId(),
                request(TransferMethod.EXTERNAL, aigerimKzt, "5169 4931 2345 6789", "25000.00"));

        assertThat(result.fee()).isEqualByComparingTo("125.00");
        assertThat(result.total()).isEqualByComparingTo("25125.00");
        assertThat(balance(aigerimKzt)).isEqualByComparingTo("34875.00"); // 60 000 − 25 125
        assertThat(balance(daniyarKzt)).isEqualByComparingTo("1000.00");

        List<Transaction> records = transactionRepository.findAll().stream()
                .sorted(Comparator.comparing(Transaction::getId)).toList();
        assertThat(records).extracting(Transaction::getType)
                .containsExactly(TransactionType.EXTERNAL_TRANSFER, TransactionType.FEE);
        assertThat(records.get(0).getAmount()).isEqualByComparingTo("25000.00");
        assertThat(records.get(0).getToAccount()).isNull();
        assertThat(records.get(1).getAmount()).isEqualByComparingTo("125.00");
    }

    @Test
    @DisplayName("Откат: ошибка при зачислении получателю не меняет баланс отправителя")
    void failedCreditRollsBackDebit() {
        // decimal(19,2) вмещает не больше 99 999 999 999 999 999,99: зачисление ещё 1,00 БД отвергнет
        // уже после списания у отправителя, и @Transactional должна откатить всё.
        daniyarKzt.setBalance(new BigDecimal("99999999999999999.99"));
        accountRepository.save(daniyarKzt);

        assertThatThrownBy(() -> transferService.transfer(aigerim.getId(),
                request(TransferMethod.PHONE, aigerimKzt, "+77000000002", "1.00")))
                .isInstanceOf(RuntimeException.class);

        assertThat(balance(aigerimKzt)).isEqualByComparingTo("60000.00");
        assertThat(balance(daniyarKzt)).isEqualByComparingTo("99999999999999999.99");
        assertThat(transactionRepository.count()).isZero();
    }

    // ---------- остальные способы и правила ----------

    @Test
    @DisplayName("По номеру карты ORDA и по номеру счёта получатель находится, комиссии нет")
    void transferByCardAndByAccount() {
        transferService.transfer(aigerim.getId(), request(TransferMethod.CARD, aigerimKzt, "4400 4300 2000 0002", "500.00"));
        transferService.transfer(aigerim.getId(), request(TransferMethod.ACCOUNT, aigerimKzt, " acc20000002 ", "250.00"));

        assertThat(balance(aigerimKzt)).isEqualByComparingTo("59250.00");
        assertThat(balance(daniyarKzt)).isEqualByComparingTo("1750.00");
    }

    @Test
    @DisplayName("Между своими: на тот же счёт и на чужой счёт нельзя, в другую валюту — тоже")
    void ownTransferRules() {
        Account aigerimUsd = account(aigerim, "ACC10000002", "USD", "10.00");
        Account aigerimSavings = account(aigerim, "ACC10000003", "KZT", "0.00");

        assertThatThrownBy(() -> transferService.transfer(aigerim.getId(), own(aigerimKzt, aigerimKzt, "10.00")))
                .hasMessage("Нельзя перевести на тот же счёт");
        assertThatThrownBy(() -> transferService.transfer(aigerim.getId(), own(aigerimKzt, daniyarKzt, "10.00")))
                .hasMessage("Между своими счетами можно переводить только на свой счёт");
        assertThatThrownBy(() -> transferService.transfer(aigerim.getId(), own(aigerimKzt, aigerimUsd, "10.00")))
                .hasMessage("Счета должны быть в одной валюте");

        transferService.transfer(aigerim.getId(), own(aigerimKzt, aigerimSavings, "10000.00"));
        assertThat(balance(aigerimKzt)).isEqualByComparingTo("50000.00");
        assertThat(balance(aigerimSavings)).isEqualByComparingTo("10000.00");
    }

    @Test
    @DisplayName("В другой банк нельзя перевести на карту ORDA")
    void externalToOrdaCardIsRejected() {
        assertThatThrownBy(() -> transferService.transfer(aigerim.getId(),
                request(TransferMethod.EXTERNAL, aigerimKzt, "4400430020000002", "100.00")))
                .hasMessage("Это карта ORDA — выберите способ «По номеру карты»");
    }

    @ParameterizedTest(name = "{0} {1} ₸ → комиссия {2} ₸")
    @CsvSource({
            "EXTERNAL, 25000.00, 125.00",   // 0,5 %
            "EXTERNAL, 1000.00, 100.00",    // 5 ₸ < минимума 100 ₸
            "EXTERNAL, 20000.00, 100.00",   // ровно граница: 0,5 % = 100 ₸
            "EXTERNAL, 33333.33, 166.67",   // округление HALF_UP до копеек
            "PHONE, 25000.00, 0.00",
            "OWN, 25000.00, 0.00"
    })
    @DisplayName("calculateFee: 0,5 % для другого банка, минимум 100 ₸, остальные способы бесплатно")
    void calculateFee(TransferMethod method, String amount, String expectedFee) {
        assertThat(transferService.calculateFee(method, new BigDecimal(amount))).isEqualByComparingTo(expectedFee);
    }

    @Test
    @DisplayName("Недавние получатели: уникальные, новые сверху, без своих счетов")
    void recentRecipients() {
        User asem = user("Асем Ермекова", "+77000000003");
        account(asem, "ACC30000003", "KZT", "0.00");
        Account aigerimSavings = account(aigerim, "ACC10000003", "KZT", "0.00");

        transferService.transfer(aigerim.getId(), request(TransferMethod.PHONE, aigerimKzt, "+77000000002", "10.00"));
        transferService.transfer(aigerim.getId(), own(aigerimKzt, aigerimSavings, "10.00"));
        transferService.transfer(aigerim.getId(), request(TransferMethod.ACCOUNT, aigerimKzt, "ACC30000003", "10.00"));
        transferService.transfer(aigerim.getId(), request(TransferMethod.CARD, aigerimKzt, "4400430020000002", "10.00"));
        transferService.transfer(aigerim.getId(), request(TransferMethod.EXTERNAL, aigerimKzt, "5169493123456789", "1000.00"));

        List<RecentRecipientResponse> recent = transferService.recentRecipients(aigerim.getId());
        assertThat(recent).extracting(RecentRecipientResponse::name)
                .containsExactly("Карта •••• 6789", "Данияр К.", "Асем Е.");
        assertThat(recent.get(1).method()).isEqualTo("CARD");
        assertThat(recent.get(1).initials()).isEqualTo("ДК");
        assertThat(transferService.recentRecipients(daniyar.getId())).isEmpty();
    }

    // ---------- helpers ----------

    private TransferCreateRequest request(TransferMethod method, Account from, String recipient, String amount) {
        return new TransferCreateRequest(method, from.getId(), null, recipient, new BigDecimal(amount), null);
    }

    private TransferCreateRequest own(Account from, Account to, String amount) {
        return new TransferCreateRequest(TransferMethod.OWN, from.getId(), to.getId(), null, new BigDecimal(amount), null);
    }

    private User user(String name, String phone) {
        User user = new User();
        user.setEmail(phone.substring(1) + "@test.local");
        user.setPasswordHash("not-a-real-hash");
        user.setFullName(name);
        user.setRole(Role.CUSTOMER);
        user.setPhone(phone);
        return userRepository.save(user);
    }

    private Account account(User owner, String number, String currency, String balance) {
        Account account = new Account();
        account.setUser(owner);
        account.setName("Счёт " + currency);
        account.setCurrency(currency);
        account.setNumber(number);
        account.setBalance(new BigDecimal(balance));
        Account saved = accountRepository.save(account);
        Card card = new Card();
        card.setAccount(saved);
        card.setNumber(DemoIdentifiers.cardNumberFor(saved));
        cardRepository.save(card);
        return saved;
    }

    private BigDecimal balance(Account account) {
        return accountRepository.findById(account.getId()).orElseThrow().getBalance();
    }
}
