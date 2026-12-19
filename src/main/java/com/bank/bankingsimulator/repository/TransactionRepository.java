package com.bank.bankingsimulator.repository;

import com.bank.bankingsimulator.entity.Transaction;
import com.bank.bankingsimulator.entity.TransactionStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.time.LocalDateTime;
import java.util.List;

public interface TransactionRepository extends JpaRepository<Transaction, Long> {

    List<Transaction> findByFromAccountIdOrToAccountIdOrderByCreatedAtDesc(Long fromId, Long toId);

    List<Transaction> findTop50ByOrderByCreatedAtDesc();

    // Исходящие переводы клиента, новые сверху: из них собираются «Недавние получатели».
    @Query("select t from Transaction t where t.fromAccount.user.id = :userId and t.status in :statuses "
            + "and t.type in :types order by t.createdAt desc, t.id desc")
    List<Transaction> findOutgoingByUser(@Param("userId") Long userId,
                                         @Param("types") List<com.bank.bankingsimulator.entity.TransactionType> types,
                                         @Param("statuses") List<TransactionStatus> statuses,
                                         org.springframework.data.domain.Pageable page);

    boolean existsByCategoryId(Long categoryId);

    List<com.bank.bankingsimulator.entity.Transaction> findByTypeAndStatusAndCreatedAtBefore(
            com.bank.bankingsimulator.entity.TransactionType type, TransactionStatus status, LocalDateTime before);

    // Сколько с карты счёта потрачено с начала суток: списания, переводы другим людям и комиссии.
    // Переводы между своими счетами (ta.user = владелец) и движение в накопления в лимит не входят.
    @Query("select coalesce(sum(t.amount), 0) from Transaction t left join t.toAccount ta left join ta.user tu "
            + "where t.fromAccount.id = :accountId and t.status in :statuses and t.createdAt >= :since "
            + "and t.type in :types and (ta is null or tu.id <> :ownerId)")
    java.math.BigDecimal sumSpentSince(@Param("accountId") Long accountId, @Param("ownerId") Long ownerId,
                                       @Param("types") List<com.bank.bankingsimulator.entity.TransactionType> types,
                                       @Param("statuses") List<TransactionStatus> statuses,
                                       @Param("since") LocalDateTime since);

    // РћРїРµСЂР°С†РёРё РІС‹Р±СЂР°РЅРЅРѕРіРѕ СЃС‡С‘С‚Р° Р·Р° РїРѕР»СѓРѕС‚РєСЂС‹С‚С‹Р№ РёРЅС‚РµСЂРІР°Р» [from, to).
    @Query("select t from Transaction t where t.status in :statuses and t.createdAt >= :from and t.createdAt < :to "
            + "and (t.fromAccount.id = :accountId or t.toAccount.id = :accountId) "
            + "order by t.createdAt asc, t.id asc")
    List<Transaction> findForAccountInPeriod(@Param("accountId") Long accountId,
                                             @Param("statuses") List<TransactionStatus> statuses,
                                             @Param("from") LocalDateTime from,
                                             @Param("to") LocalDateTime to);

    // Р’СЃРµ Р·Р°РІРµСЂС€С‘РЅРЅС‹Рµ РѕРїРµСЂР°С†РёРё СЃС‡С‘С‚Р°, РїРѕСЂСЏРґРѕРє РѕС‚ СЃС‚Р°СЂС‹С… Рє РЅРѕРІС‹Рј РЅСѓР¶РµРЅ РґР»СЏ РІС‹РїРёСЃРєРё.
    @Query("select t from Transaction t where t.status in :statuses "
            + "and (t.fromAccount.id = :accountId or t.toAccount.id = :accountId) "
            + "order by t.createdAt asc, t.id asc")
    List<Transaction> findCompletedForAccount(@Param("accountId") Long accountId,
                                              @Param("statuses") List<TransactionStatus> statuses);

    // Р Р°СЃС…РѕРґС‹ РїРѕ РєР°С‚РµРіРѕСЂРёРё, РІ РєРѕС‚РѕСЂС‹С… СЃС‡С‘С‚ РїРѕР»СЊР·РѕРІР°С‚РµР»СЏ СѓС‡Р°СЃС‚РІСѓРµС‚ РєР°Рє РёСЃС‚РѕС‡РЅРёРє РёР»Рё РїРѕР»СѓС‡Р°С‚РµР»СЊ.
    @Query("select t from Transaction t where t.status in :statuses and t.category.id = :categoryId "
            + "and t.createdAt >= :from and t.createdAt < :to "
            + "and (t.fromAccount.id in :accountIds or t.toAccount.id in :accountIds)")
    List<Transaction> findForAccountsAndCategoryInPeriod(@Param("accountIds") List<Long> accountIds,
                                                         @Param("categoryId") Long categoryId,
                                                         @Param("statuses") List<TransactionStatus> statuses,
                                                         @Param("from") LocalDateTime from,
                                                         @Param("to") LocalDateTime to);
}
