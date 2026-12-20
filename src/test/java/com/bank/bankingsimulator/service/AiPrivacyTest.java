package com.bank.bankingsimulator.service;

import com.bank.bankingsimulator.dto.AiDtos;
import com.bank.bankingsimulator.entity.Account;
import com.bank.bankingsimulator.entity.User;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;

/** Внешней модели уходят только обезличенные суммы; ответ модели возвращается клиенту, а модель указана в ответе. */
class AiPrivacyTest extends BankingTestBase {

    private static final AtomicReference<String> RECEIVED = new AtomicReference<>();
    private static HttpServer stub;

    @DynamicPropertySource
    static void openRouterStub(DynamicPropertyRegistry registry) throws Exception {
        stub = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        stub.createContext("/chat", ex -> {
            RECEIVED.set(new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            byte[] out = "{\"choices\":[{\"message\":{\"content\":\"Ответ модели\"}}]}".getBytes(StandardCharsets.UTF_8);
            ex.sendResponseHeaders(200, out.length);
            ex.getResponseBody().write(out);
            ex.close();
        });
        stub.start();
        registry.add("ai.openrouter.api-key", () -> "test-key");
        registry.add("ai.openrouter.model", () -> "stub/model");
        registry.add("ai.openrouter.url", () -> "http://127.0.0.1:" + stub.getAddress().getPort() + "/chat");
    }

    @AfterAll
    static void stopStub() {
        stub.stop(0);
    }

    @Autowired private AiAssistantService ai;

    @Test
    @DisplayName("Во внешнюю модель уходят суммы клиента, но не его ФИО, email, номера счетов и чужие данные")
    void externalModelGetsNoPersonalData() {
        User secret = user("Секретнов Иван");
        Account acc = account(secret, "KZT", "123456.00");
        User other = user("Посторонний Пётр");
        account(other, "KZT", "999888.00");

        AiDtos.Reply reply = ai.answer(secret.getId(), new AiDtos.Request("Сколько у меня денег?", "ru", null, null, null, false));

        assertThat(reply.reply()).isEqualTo("Ответ модели");
        assertThat(reply.model()).isEqualTo("stub/model");
        String sent = RECEIVED.get();
        assertThat(sent).contains("123 456,00");
        assertThat(sent).doesNotContain("Секретнов").doesNotContain(secret.getEmail()).doesNotContain(acc.getNumber())
                .doesNotContain("999 888").doesNotContain("Посторонний").doesNotContain("test-key");
    }
}
