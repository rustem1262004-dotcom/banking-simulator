package com.bank.bankingsimulator.service;

import com.bank.bankingsimulator.entity.Transaction;
import java.math.BigDecimal;

// Р—РЅР°С‡РµРЅРёРµ РѕРїРµСЂР°С†РёРё РѕС‚РЅРѕСЃРёС‚РµР»СЊРЅРѕ РІС‹Р±СЂР°РЅРЅРѕРіРѕ СЃС‡С‘С‚Р°: РїРѕРїРѕР»РЅРµРЅРёРµ РїРѕР»РѕР¶РёС‚РµР»СЊРЅРѕРµ, СЃРїРёСЃР°РЅРёРµ РѕС‚СЂРёС†Р°С‚РµР»СЊРЅРѕРµ.
public final class TransactionAmounts {

    private TransactionAmounts() {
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
