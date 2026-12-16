package com.bank.bankingsimulator.service;

import com.bank.bankingsimulator.dto.CategoryResponse;
import com.bank.bankingsimulator.dto.CreateCategoryRequest;
import com.bank.bankingsimulator.dto.UpdateCategoryRequest;
import com.bank.bankingsimulator.entity.Category;
import com.bank.bankingsimulator.entity.CategoryType;
import com.bank.bankingsimulator.repository.BudgetLimitRepository;
import com.bank.bankingsimulator.repository.CategoryRepository;
import com.bank.bankingsimulator.repository.TransactionRepository;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.List;

@Service
public class CategoryService {

    private final CategoryRepository categoryRepository;
    private final BudgetLimitRepository budgetLimitRepository;
    private final TransactionRepository transactionRepository;

    public CategoryService(CategoryRepository categoryRepository, BudgetLimitRepository budgetLimitRepository,
                           TransactionRepository transactionRepository) {
        this.categoryRepository = categoryRepository;
        this.budgetLimitRepository = budgetLimitRepository;
        this.transactionRepository = transactionRepository;
    }

    @Transactional(readOnly = true)
    public List<CategoryResponse> findAll() {
        return categoryRepository.findAll(Sort.by("id")).stream().map(this::toResponse).toList();
    }

    @Transactional
    public CategoryResponse create(CreateCategoryRequest request) {
        Category category = new Category();
        category.setName(request.name().trim());
        category.setType(CategoryType.EXPENSE);
        return toResponse(categoryRepository.save(category));
    }

    @Transactional
    public CategoryResponse rename(Long id, UpdateCategoryRequest request) {
        Category category = categoryRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Category not found"));
        category.setName(request.name().trim());
        return toResponse(categoryRepository.save(category));
    }

    @Transactional
    public void delete(Long id) {
        Category category = categoryRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Category not found"));
        // РљР°С‚РµРіРѕСЂРёСЋ, РёСЃРїРѕР»СЊР·СѓРµРјСѓСЋ РІ РёСЃС‚РѕСЂРёРё, СѓРґР°Р»СЏС‚СЊ РЅРµР»СЊР·СЏ вЂ” РёРЅР°С‡Рµ РёСЃС‚РѕСЂРёСЏ РїРѕС‚РµСЂСЏРµС‚ РїРѕРґРїРёСЃСЊ.
        if (transactionRepository.existsByCategoryId(id)) {
            throw new IllegalArgumentException("Category is used by transactions");
        }
        budgetLimitRepository.deleteByCategoryId(id);
        categoryRepository.delete(category);
    }

    private CategoryResponse toResponse(Category category) {
        return new CategoryResponse(category.getId(), category.getName(), category.getType().name());
    }
}
