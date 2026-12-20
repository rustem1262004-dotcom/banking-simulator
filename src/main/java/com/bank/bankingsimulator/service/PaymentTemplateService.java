package com.bank.bankingsimulator.service;

import com.bank.bankingsimulator.dto.ProductDtos;
import com.bank.bankingsimulator.entity.PaymentTemplate;
import com.bank.bankingsimulator.repository.PaymentTemplateRepository;
import com.bank.bankingsimulator.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.RoundingMode;
import java.util.List;

/** Шаблоны платежей клиента: не больше 8, дубликат (поставщик + реквизит) не создаётся. */
@Service
public class PaymentTemplateService {

    static final int MAX_TEMPLATES = 8;

    private final PaymentTemplateRepository repository;
    private final UserRepository userRepository;

    public PaymentTemplateService(PaymentTemplateRepository repository, UserRepository userRepository) {
        this.repository = repository;
        this.userRepository = userRepository;
    }

    @Transactional(readOnly = true)
    public List<ProductDtos.PaymentTemplateResponse> list(Long userId) {
        return repository.findByUserIdOrderByCreatedAtDescIdDesc(userId).stream().map(this::toResponse).toList();
    }

    @Transactional
    public List<ProductDtos.PaymentTemplateResponse> create(Long userId, ProductDtos.PaymentTemplateRequest r) {
        String requisite = r.requisite().trim();
        List<PaymentTemplate> existing = repository.findByUserIdOrderByCreatedAtDescIdDesc(userId);
        boolean duplicate = existing.stream().anyMatch(t -> t.getProviderId().equals(r.providerId()) && t.getRequisite().equals(requisite));
        if (!duplicate) {
            PaymentTemplate t = new PaymentTemplate();
            t.setUser(userRepository.getReferenceById(userId));
            t.setTitle(r.title() == null || r.title().isBlank() ? "Мой шаблон" : r.title().trim());
            t.setCategoryId(r.categoryId());
            t.setProviderId(r.providerId());
            t.setRequisite(requisite);
            t.setAmount(r.amount() == null ? java.math.BigDecimal.ZERO.setScale(2) : r.amount().setScale(2, RoundingMode.HALF_UP));
            t.setExpenseCategoryId(r.expenseCategoryId());
            repository.saveAndFlush(t);
            for (int i = MAX_TEMPLATES - 1; i < existing.size(); i++) {
                repository.delete(existing.get(i)); // старые шаблоны сверх лимита удаляются
            }
        }
        return list(userId);
    }

    private ProductDtos.PaymentTemplateResponse toResponse(PaymentTemplate t) {
        return new ProductDtos.PaymentTemplateResponse(t.getId(), t.getTitle(), t.getCategoryId(), t.getProviderId(),
                t.getRequisite(), t.getAmount(), t.getExpenseCategoryId());
    }
}
