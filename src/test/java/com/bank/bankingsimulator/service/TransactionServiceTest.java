package com.bank.bankingsimulator.service;

import com.bank.bankingsimulator.dto.OperationRequest;
import com.bank.bankingsimulator.dto.RecipientTransferRequest;
import com.bank.bankingsimulator.dto.TransactionResponse;
import com.bank.bankingsimulator.dto.TransferRequest;
import com.bank.bankingsimulator.entity.Account;
import com.bank.bankingsimulator.entity.Role;
import com.bank.bankingsimulator.entity.User;
import com.bank.bankingsimulator.repository.AccountRepository;
import com.bank.bankingsimulator.repository.BudgetLimitRepository;
import com.bank.bankingsimulator.repository.CardRepository;
import com.bank.bankingsimulator.repository.TransactionRepository;
import com.bank.bankingsimulator.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.access.AccessDeniedException;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Integration tests of money operations against an in-memory H2 database (see src/test/resources).
 * The test methods are deliberately NOT @Transactional: every service call commits or rolls back
 * on its own, and balances are re-read from the database afterwards, so rollback is really checked.
 */
@SpringBootTest
class TransactionServiceTest {

    private static final String NO_FUNDS = "Insufficient funds";

    @Autowired private TransactionService transactionService;
    @Autowired private UserRepository userRepository;
    @Autowired private AccountRepository accountRepository;
    @Autowired private TransactionRepository transactionRepository;
    @Autowired private BudgetLimitRepository budgetLimitRepository;
    @Autowired private CardRepository cardRepository;

    private User alice;
    private User bob;

    @BeforeEach
    void cleanDatabase() {
        transactionRepository.deleteAll();
        budgetLimitRepository.deleteAll();
        cardRepository.deleteAll();
        accountRepository.deleteAll();
        userRepository.deleteAll();
        alice = user("alice@test.local");
        bob = user("bob@test.local");
    }

    // ---------- transfer between own accounts ----------

    @Test
    @DisplayName("Transfer moves money between accounts and records a COMPLETED transaction")
    void transferMovesMoneyAndRecordsTransaction() {
        Account from = account(alice, "KZT", "1000.00");
        Account to = account(alice, "KZT", "50.00");

        TransactionResponse result = transactionService.transfer(alice.getId(),
                new TransferRequest(from.getId(), to.getId(), money("250.75"), null, "Rent"));

        assertThat(balance(from)).isEqualByComparingTo("749.25");
        assertThat(balance(to)).isEqualByComparingTo("300.75");
        assertThat(result.type()).isEqualTo("TRANSFER");
        assertThat(result.status()).isEqualTo("COMPLETED");
        assertThat(result.uuid()).isNotBlank();
        assertThat(result.createdAt()).isNotNull();
        assertThat(transactionRepository.count()).isEqualTo(1);
    }

    @Test
    @DisplayName("Boundary: transferring the whole balance is allowed and leaves exactly 0.00")
    void transferOfWholeBalanceLeavesZero() {
        Account from = account(alice, "KZT", "100.00");
        Account to = account(alice, "KZT", "0.00");

        transactionService.transfer(alice.getId(), new TransferRequest(from.getId(), to.getId(), money("100.00"), null, null));

        assertThat(balance(from)).isEqualByComparingTo("0.00");
        assertThat(balance(to)).isEqualByComparingTo("100.00");
    }

    @Test
    @DisplayName("Boundary: one cent more than the balance is rejected and nothing changes")
    void transferWithInsufficientFundsChangesNothing() {
        Account from = account(alice, "KZT", "100.00");
        Account to = account(alice, "KZT", "10.00");

        assertThatThrownBy(() -> transactionService.transfer(alice.getId(),
                new TransferRequest(from.getId(), to.getId(), money("100.01"), null, null)))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining(NO_FUNDS);

        assertThat(balance(from)).isEqualByComparingTo("100.00");
        assertThat(balance(to)).isEqualByComparingTo("10.00");
        assertThat(transactionRepository.count()).isZero();
    }

    @Test
    @DisplayName("Atomicity: a failure after the debit rolls back both balances")
    void failureAfterDebitRollsBackWholeTransfer() {
        Account from = account(alice, "KZT", "500.00");
        Account to = account(alice, "KZT", "0.00");
        long unknownCategoryId = 999_999L;

        // The service changes both balances first and fails only when it records the transaction
        // (the category does not exist). @Transactional must undo the already applied changes.
        assertThatThrownBy(() -> transactionService.transfer(alice.getId(),
                new TransferRequest(from.getId(), to.getId(), money("200.00"), unknownCategoryId, null)))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Category not found");

        assertThat(balance(from)).isEqualByComparingTo("500.00");
        assertThat(balance(to)).isEqualByComparingTo("0.00");
        assertThat(transactionRepository.count()).isZero();
    }

    @Test
    @DisplayName("Transfer to the same account is rejected")
    void transferToSameAccountIsRejected() {
        Account account = account(alice, "KZT", "100.00");

        assertThatThrownBy(() -> transactionService.transfer(alice.getId(),
                new TransferRequest(account.getId(), account.getId(), money("10.00"), null, null)))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("same account");

        assertThat(balance(account)).isEqualByComparingTo("100.00");
    }

    @Test
    @DisplayName("Security: a user cannot transfer from someone else's account")
    void transferFromForeignAccountIsDenied() {
        Account bobs = account(bob, "KZT", "1000.00");
        Account alices = account(alice, "KZT", "0.00");

        assertThatThrownBy(() -> transactionService.transfer(alice.getId(),
                new TransferRequest(bobs.getId(), alices.getId(), money("500.00"), null, null)))
                .isInstanceOf(AccessDeniedException.class);

        assertThat(balance(bobs)).isEqualByComparingTo("1000.00");
        assertThat(balance(alices)).isEqualByComparingTo("0.00");
    }

    @Test
    @DisplayName("Transfer between accounts in different currencies is rejected")
    void transferBetweenDifferentCurrenciesIsRejected() {
        Account kzt = account(alice, "KZT", "1000.00");
        Account usd = account(alice, "USD", "0.00");

        assertThatThrownBy(() -> transactionService.transfer(alice.getId(),
                new TransferRequest(kzt.getId(), usd.getId(), money("100.00"), null, null)))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("same currency");

        assertThat(balance(kzt)).isEqualByComparingTo("1000.00");
    }

    @Test
    @DisplayName("Transfer to a blocked account is rejected and the sender keeps the money")
    void transferToBlockedAccountIsRejected() {
        Account from = account(alice, "KZT", "1000.00");
        Account blocked = account(alice, "KZT", "0.00");
        blocked.setActive(false);
        accountRepository.save(blocked);

        assertThatThrownBy(() -> transactionService.transfer(alice.getId(),
                new TransferRequest(from.getId(), blocked.getId(), money("100.00"), null, null)))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("blocked");

        assertThat(balance(from)).isEqualByComparingTo("1000.00");
    }

    // ---------- transfer to another client by account number ----------

    @Test
    @DisplayName("Transfer to another client by account number credits the recipient")
    void transferToRecipientByNumber() {
        Account from = account(alice, "KZT", "300.00");
        Account bobs = account(bob, "KZT", "0.00");

        TransactionResponse result = transactionService.transferToRecipient(alice.getId(),
                new RecipientTransferRequest(from.getId(), "  " + bobs.getNumber() + " ", money("120.00"), null));

        assertThat(balance(from)).isEqualByComparingTo("180.00");
        assertThat(balance(bobs)).isEqualByComparingTo("120.00");
        assertThat(result.description()).isEqualTo("Transfer to ORDA client");
    }

    @Test
    @DisplayName("Transfer to an unknown account number is rejected")
    void transferToUnknownRecipientIsRejected() {
        Account from = account(alice, "KZT", "300.00");

        assertThatThrownBy(() -> transactionService.transferToRecipient(alice.getId(),
                new RecipientTransferRequest(from.getId(), "ACC00000000", money("10.00"), null)))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Recipient account not found");

        assertThat(balance(from)).isEqualByComparingTo("300.00");
    }

    // ---------- deposit and withdrawal ----------

    @Test
    @DisplayName("Withdrawal of more than the balance is rejected; a valid one is applied")
    void withdrawalChecksBalance() {
        Account account = account(alice, "KZT", "50.00");

        assertThatThrownBy(() -> transactionService.withdraw(alice.getId(),
                new OperationRequest(account.getId(), money("50.01"), null, null)))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining(NO_FUNDS);
        assertThat(balance(account)).isEqualByComparingTo("50.00");

        transactionService.withdraw(alice.getId(), new OperationRequest(account.getId(), money("20.00"), null, null));
        transactionService.deposit(alice.getId(), new OperationRequest(account.getId(), money("5.50"), null, null));
        assertThat(balance(account)).isEqualByComparingTo("35.50");
        assertThat(transactionRepository.count()).isEqualTo(2);
    }

    // ---------- concurrency ----------

    @Test
    @DisplayName("Concurrency: parallel transfers never overdraw the account")
    void parallelTransfersNeverOverdraw() throws Exception {
        Account from = account(alice, "KZT", "50.00");
        Account to = account(alice, "KZT", "0.00");
        int attempts = 10; // 10 x 10.00 against a balance of 50.00: exactly 5 may succeed

        ExecutorService pool = Executors.newFixedThreadPool(attempts);
        CountDownLatch start = new CountDownLatch(1);
        AtomicInteger succeeded = new AtomicInteger();
        List<Future<?>> futures = new ArrayList<>();
        try {
            for (int i = 0; i < attempts; i++) {
                Callable<Void> task = () -> {
                    start.await();
                    try {
                        transactionService.transfer(alice.getId(),
                                new TransferRequest(from.getId(), to.getId(), money("10.00"), null, null));
                        succeeded.incrementAndGet();
                    } catch (IllegalArgumentException expected) {
                        // insufficient funds for the late transfers
                    }
                    return null;
                };
                futures.add(pool.submit(task));
            }
            start.countDown();
            for (Future<?> future : futures) {
                future.get();
            }
        } finally {
            pool.shutdownNow();
        }

        assertThat(succeeded.get()).isEqualTo(5);
        assertThat(balance(from)).isEqualByComparingTo("0.00");
        assertThat(balance(to)).isEqualByComparingTo("50.00");
        assertThat(transactionRepository.count()).isEqualTo(5);
    }

    // ---------- helpers ----------

    private User user(String email) {
        User user = new User();
        user.setEmail(email);
        user.setPasswordHash("not-a-real-hash");
        user.setFullName(email);
        user.setRole(Role.CUSTOMER);
        return userRepository.save(user);
    }

    private Account account(User owner, String currency, String balance) {
        Account account = new Account();
        account.setUser(owner);
        account.setName("Test " + currency);
        account.setCurrency(currency);
        account.setNumber("ACC" + (10_000_000 + accountRepository.count() + System.nanoTime() % 80_000_000));
        account.setBalance(money(balance));
        return accountRepository.save(account);
    }

    private BigDecimal balance(Account account) {
        return accountRepository.findById(account.getId()).orElseThrow().getBalance();
    }

    private static BigDecimal money(String value) {
        return new BigDecimal(value);
    }
}
