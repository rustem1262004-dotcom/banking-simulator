package com.bank.bankingsimulator.service;

import com.bank.bankingsimulator.entity.Category;
import com.bank.bankingsimulator.entity.CategoryType;
import com.bank.bankingsimulator.repository.CategoryRepository;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Находит категорию расходов по названию или создаёт её (для платежей по кредитам и за обучение). */
@Component
public class CategoryLookup {

    private final CategoryRepository categoryRepository;

    public CategoryLookup(CategoryRepository categoryRepository) {
        this.categoryRepository = categoryRepository;
    }

    @Transactional
    public Long expenseId(String name) {
        return categoryRepository.findAll().stream()
                .filter(c -> c.getType() == CategoryType.EXPENSE && c.getName().equalsIgnoreCase(name))
                .findFirst()
                .orElseGet(() -> {
                    Category c = new Category();
                    c.setName(name);
                    c.setType(CategoryType.EXPENSE);
                    return categoryRepository.save(c);
                }).getId();
    }
}
