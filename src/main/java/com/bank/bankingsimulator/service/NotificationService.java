package com.bank.bankingsimulator.service;

import com.bank.bankingsimulator.dto.BudgetResponse;
import com.bank.bankingsimulator.dto.ProductDtos;
import com.bank.bankingsimulator.entity.Notification;
import com.bank.bankingsimulator.repository.NotificationRepository;
import com.bank.bankingsimulator.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;

/** Уведомления клиента: создаются сервером при зачислениях и при приближении к лимиту бюджета. */
@Service
public class NotificationService {

    private static final int KEEP = 35;

    private final NotificationRepository repository;
    private final UserRepository userRepository;
    private final BudgetService budgetService;

    public NotificationService(NotificationRepository repository, UserRepository userRepository, BudgetService budgetService) {
        this.repository = repository;
        this.userRepository = userRepository;
        this.budgetService = budgetService;
    }

    /** Добавляет уведомление; с тем же smartKey (например, «лимит по категории за день») второе не создаётся. */
    @Transactional
    public void add(Long userId, String type, String title, String message, BigDecimal amount, String currency,
                    String account, String actionHref, String smartKey) {
        if (smartKey != null && repository.existsByUserIdAndSmartKey(userId, smartKey)) {
            return;
        }
        Notification n = new Notification();
        n.setUser(userRepository.getReferenceById(userId));
        n.setType(type);
        n.setTitle(cut(title, 120));
        n.setMessage(cut(message, 400));
        n.setAmount(amount);
        n.setCurrency(currency);
        n.setAccount(account);
        n.setActionHref(actionHref);
        n.setSmartKey(smartKey);
        repository.save(n);
        trim(userId);
    }

    @Transactional(readOnly = true)
    public List<ProductDtos.NotificationResponse> list(Long userId) {
        return repository.findTop35ByUserIdOrderByCreatedAtDescIdDesc(userId).stream()
                .map(n -> new ProductDtos.NotificationResponse(n.getId(), n.getType(), n.getTitle(), n.getMessage(), n.getAmount(),
                        n.getCurrency(), n.getAccount(), n.getActionHref(), n.getCreatedAt(), n.isRead()))
                .toList();
    }

    @Transactional
    public List<ProductDtos.NotificationResponse> markAllRead(Long userId) {
        repository.findByUserIdAndReadFalse(userId).forEach(n -> n.setRead(true));
        return list(userId);
    }

    @Transactional
    public void clear(Long userId) {
        repository.deleteByUserId(userId);
    }

    /** После расхода по категории: предупреждение при 75 % и 100 % месячного лимита (не чаще раза в день на категорию). */
    @Transactional
    public void checkBudget(Long userId, Long categoryId) {
        if (categoryId == null) {
            return;
        }
        String today = LocalDate.now().toString();
        for (BudgetResponse b : budgetService.get(userId, YearMonth.now().toString())) {
            if (!b.categoryId().equals(categoryId) || b.limit() == null || b.limit().signum() <= 0) {
                continue;
            }
            if (b.percent() >= 100) {
                add(userId, "WARN", "Лимит бюджета превышен", "Категория «" + b.categoryName() + "»: израсходовано " + b.percent() + "% лимита.",
                        BigDecimal.valueOf(b.percent()), "%", b.categoryName(), "/limits.html", "budget-over-" + categoryId + "-" + today);
            } else if (b.percent() >= 75) {
                add(userId, "INFO", "Приближение к лимиту", "Категория «" + b.categoryName() + "»: израсходовано " + b.percent() + "% лимита.",
                        BigDecimal.valueOf(b.percent()), "%", b.categoryName(), "/limits.html", "budget-warn-" + categoryId + "-" + today);
            }
        }
    }

    private void trim(Long userId) {
        if (repository.countByUserId(userId) > KEEP) {
            List<Notification> all = repository.findTop35ByUserIdOrderByCreatedAtDescIdDesc(userId);
            Long oldestKept = all.get(all.size() - 1).getId();
            repository.deleteByUserIdAndIdLessThan(userId, oldestKept);
        }
    }

    private static String cut(String s, int max) {
        return s == null ? "" : s.length() <= max ? s : s.substring(0, max);
    }
}
