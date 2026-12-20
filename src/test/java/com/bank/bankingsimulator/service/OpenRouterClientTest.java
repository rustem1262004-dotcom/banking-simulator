package com.bank.bankingsimulator.service;

import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;

/** Клиент OpenRouter против локального сервера-заглушки: в интернет и к реальному ключу тест не обращается. */
class OpenRouterClientTest {

    private HttpServer server(int status, String body, AtomicReference<String> auth, AtomicReference<String> payload) throws Exception {
        HttpServer s = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        s.createContext("/chat", ex -> {
            auth.set(ex.getRequestHeaders().getFirst("Authorization"));
            payload.set(new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            byte[] out = body.getBytes(StandardCharsets.UTF_8);
            ex.sendResponseHeaders(status, out.length);
            ex.getResponseBody().write(out);
            ex.close();
        });
        s.start();
        return s;
    }

    @Test
    @DisplayName("Ключ уходит только в заголовок Authorization, ответ модели извлекается из choices[0].message.content")
    void sendsKeyInHeaderAndParsesReply() throws Exception {
        var auth = new AtomicReference<String>();
        var payload = new AtomicReference<String>();
        HttpServer s = server(200, "{\"choices\":[{\"message\":{\"content\":\" Привет из модели \"}}]}", auth, payload);
        try {
            OpenRouterClient client = new OpenRouterClient("test-key-123", "some/model", "http://127.0.0.1:" + s.getAddress().getPort() + "/chat");
            assertThat(client.configured()).isTrue();
            assertThat(client.chat("system", "вопрос")).contains("Привет из модели");
            assertThat(auth.get()).isEqualTo("Bearer test-key-123");
            assertThat(payload.get()).contains("some/model").contains("вопрос").doesNotContain("test-key-123");
        } finally {
            s.stop(0);
        }
    }

    @Test
    @DisplayName("Ошибка сервера, мусор в ответе или пустой ключ — empty, помощник отвечает локальным движком")
    void failuresGiveEmpty() throws Exception {
        var a = new AtomicReference<String>();
        var p = new AtomicReference<String>();
        HttpServer failing = server(500, "{\"error\":\"boom\"}", a, p);
        HttpServer garbage = server(200, "not json", a, p);
        try {
            assertThat(new OpenRouterClient("k", "m", "http://127.0.0.1:" + failing.getAddress().getPort() + "/chat").chat("s", "u")).isEmpty();
            assertThat(new OpenRouterClient("k", "m", "http://127.0.0.1:" + garbage.getAddress().getPort() + "/chat").chat("s", "u")).isEmpty();
            assertThat(new OpenRouterClient("  ", "m", "http://127.0.0.1:1/chat").configured()).isFalse();
            assertThat(new OpenRouterClient("", "m", "http://127.0.0.1:1/chat").chat("s", "u")).isEmpty();
        } finally {
            failing.stop(0);
            garbage.stop(0);
        }
    }
}
