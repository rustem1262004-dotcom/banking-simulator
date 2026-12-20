package com.bank.bankingsimulator.service;

import com.bank.bankingsimulator.dto.OperationRequest;
import com.bank.bankingsimulator.dto.ProductDtos;
import com.bank.bankingsimulator.entity.Account;
import com.bank.bankingsimulator.entity.EducationContract;
import com.bank.bankingsimulator.entity.User;
import com.bank.bankingsimulator.repository.AccountRepository;
import com.bank.bankingsimulator.repository.EducationContractRepository;
import com.bank.bankingsimulator.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/**
 * Договоры на обучение и проживание. В учебном банке нет внешнего вуза, поэтому при первом открытии раздела
 * клиенту автоматически создаются два демонстрационных договора (обучение и общежитие) на его имя.
 * Оплата — списание со счёта в тенге в одной транзакции с обновлением договора; бонусы начисляет общий механизм платежей.
 */
@Service
public class EducationService {

    private final EducationContractRepository contracts;
    private final AccountRepository accounts;
    private final UserRepository users;
    private final TransactionService transactionService;
    private final CategoryLookup categoryLookup;
    private final BonusAccrual bonusAccrual;

    public EducationService(EducationContractRepository contracts, AccountRepository accounts, UserRepository users,
                            TransactionService transactionService, CategoryLookup categoryLookup, BonusAccrual bonusAccrual) {
        this.contracts = contracts;
        this.accounts = accounts;
        this.users = users;
        this.transactionService = transactionService;
        this.categoryLookup = categoryLookup;
        this.bonusAccrual = bonusAccrual;
    }

    @Transactional
    public List<ProductDtos.EducationContractResponse> list(Long userId) {
        if (contracts.findByUserIdOrderByDueDateAscIdAsc(userId).isEmpty()) {
            User user = users.findById(userId).orElseThrow(() -> new IllegalArgumentException("User not found"));
            LocalDate today = LocalDate.now();
            create(user, "ORDA University · Факультет информационных технологий", "EDU-" + today.getYear() + "-" + userId + "-1",
                    "Семестр " + today.getYear() + "/" + (today.getYear() + 1), today.plusMonths(2), "350000.00");
            create(user, "Кампусное общежитие №2", "DORM-" + today.getYear() + "-" + userId + "-2",
                    "Проживание на семестр", today.plusMonths(1), "75000.00");
        }
        return contracts.findByUserIdOrderByDueDateAscIdAsc(userId).stream().map(this::toResponse).toList();
    }

    private void create(User user, String institution, String number, String semester, LocalDate due, String fee) {
        EducationContract c = new EducationContract();
        c.setUser(user);
        c.setInstitution(institution);
        c.setContractNumber(number);
        c.setStudentName(user.getFullName());
        c.setSemesterLabel(semester);
        c.setDueDate(due);
        c.setTotalFee(new BigDecimal(fee));
        c.setPaidAmount(BigDecimal.ZERO.setScale(2));
        contracts.save(c);
    }

    @Transactional
    public ProductDtos.EducationPayResult pay(Long userId, Long contractId, ProductDtos.EducationPayRequest request) {
        EducationContract contract = contracts.findByIdForUpdate(contractId).filter(c -> c.getUser().getId().equals(userId))
                .orElseThrow(() -> new IllegalArgumentException("Договор не найден."));
        BigDecimal left = contract.getTotalFee().subtract(contract.getPaidAmount());
        if (left.signum() <= 0) {
            throw new IllegalArgumentException("Договор уже полностью оплачен.");
        }
        BigDecimal amount = request.amount().setScale(2, java.math.RoundingMode.UNNECESSARY);
        if (amount.compareTo(left) > 0) {
            throw new IllegalArgumentException("Сумма больше остатка по договору (" + left.toPlainString() + " ₸).");
        }
        Account account = accounts.findById(request.accountId()).filter(a -> a.getUser().getId().equals(userId))
                .orElseThrow(() -> new IllegalArgumentException("Счёт не найден."));
        if (!"KZT".equals(account.getCurrency())) {
            throw new IllegalArgumentException("Обучение оплачивается со счёта в тенге.");
        }
        BigDecimal bonusBefore = bonusAccrual.balance(userId);
        transactionService.withdraw(userId, new OperationRequest(account.getId(), amount, categoryLookup.expenseId("Education"),
                "Оплата обучения: " + contract.getInstitution() + " (" + contract.getContractNumber() + ")", true));
        contract.setPaidAmount(contract.getPaidAmount().add(amount));
        contracts.save(contract);
        return new ProductDtos.EducationPayResult(toResponse(contract), bonusAccrual.balance(userId).subtract(bonusBefore));
    }

    private ProductDtos.EducationContractResponse toResponse(EducationContract c) {
        BigDecimal paid = c.getPaidAmount();
        String status = paid.compareTo(c.getTotalFee()) >= 0 ? "PAID" : paid.signum() > 0 ? "PARTIAL" : "UNPAID";
        return new ProductDtos.EducationContractResponse(c.getId(), c.getInstitution(), c.getContractNumber(), c.getStudentName(),
                c.getSemesterLabel(), c.getDueDate(), c.getTotalFee(), paid, status);
    }
}
