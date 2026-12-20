package com.bank.bankingsimulator.service;

/** Загрузка текста по URL. Вынесено в интерфейс, чтобы тесты подставляли свои ответы и не ходили в интернет. */
@FunctionalInterface
public interface RatesFetcher {

    String get(String url) throws Exception;
}
