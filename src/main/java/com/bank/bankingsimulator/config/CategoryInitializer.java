package com.bank.bankingsimulator.config;

import com.bank.bankingsimulator.entity.Category;
import com.bank.bankingsimulator.entity.CategoryType;
import com.bank.bankingsimulator.repository.CategoryRepository;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import java.util.List;

@Component
public class CategoryInitializer {

    private final CategoryRepository categoryRepository;

    public CategoryInitializer(CategoryRepository categoryRepository) {
        this.categoryRepository = categoryRepository;
    }

    // Р—Р°РїРѕР»РЅСЏРµРј СЃРїСЂР°РІРѕС‡РЅРёРє С‚РѕР»СЊРєРѕ РїСЂРё РїРµСЂРІРѕРј Р·Р°РїСѓСЃРєРµ, РєРѕРіРґР° С‚Р°Р±Р»РёС†Р° РєР°С‚РµРіРѕСЂРёР№ РїСѓСЃС‚Р°.
    @EventListener(ApplicationReadyEvent.class)
    @Transactional
    public void seedDefaults() {
        if (categoryRepository.count() > 0) {
            return;
        }
        for (String name : List.of("Food", "Transport", "Entertainment", "Utilities")) {
            save(name, CategoryType.EXPENSE);
        }
        for (String name : List.of("Salary", "Freelance")) {
            save(name, CategoryType.INCOME);
        }
    }

    private void save(String name, CategoryType type) {
        Category category = new Category();
        category.setName(name);
        category.setType(type);
        categoryRepository.save(category);
    }
}
