package com.bank.bankingsimulator.service;

import com.bank.bankingsimulator.entity.Transaction;
import java.math.BigDecimal;

// Р—РЅР°С‡РµРЅРёРµ РѕРїРµСЂР°С†РёРё РѕС‚РЅРѕСЃРёС‚РµР»СЊРЅРѕ РІС‹Р±СЂР°РЅРЅРѕРіРѕ СЃС‡С‘С‚Р°: РїРѕРїРѕР»РЅРµРЅРёРµ РїРѕР»РѕР¶РёС‚РµР»СЊРЅРѕРµ, СЃРїРёСЃР°РЅРёРµ РѕС‚СЂРёС†Р°С‚РµР»СЊРЅРѕРµ.
public final class TransactionAmounts {

    private TransactionAmounts() {
    }

    /**
     * Перемещение собственных денег клиента: перевод между его счетами или движение в/из вклада и копилки.
     * Это не доход и не расход, поэтому в отчёты и бюджет оно не попадает.
     */
    public static boolean isOwnMovement(Transaction transaction) {
        if (transaction.getType() == com.bank.bankingsimulator.entity.TransactionType.SAVINGS
                || transaction.getType() == com.bank.bankingsimulator.entity.TransactionType.INVEST) {
            return true;
        }
        return transaction.getType() == com.bank.bankingsimulator.entity.TransactionType.TRANSFER
                && transaction.getFromAccount() != null && transaction.getToAccount() != null
                && transaction.getFromAccount().getUser().getId().equals(transaction.getToAccount().getUser().getId());
    }

    public static BigDecimal signed(Transaction transaction, Long accountId) {
        boolean incoming = transaction.getToAccount() != null
                && accountId.equals(transaction.getToAccount().getId());
        boolean outgoing = transaction.getFromAccount() != null
                && accountId.equals(transaction.getFromAccount().getId());
        if (incoming && !outgoing) {
            return transaction.getAmount();
        }
        if (outgoing && !incoming) {
            return transaction.getAmount().negate();
        }
        // РџРµСЂРµРІРѕРґ РЅР° С‚РѕС‚ Р¶Рµ СЃС‡С‘С‚ РЅРµ РјРµРЅСЏРµС‚ РѕСЃС‚Р°С‚РѕРє.
        return BigDecimal.ZERO;
    }
}
