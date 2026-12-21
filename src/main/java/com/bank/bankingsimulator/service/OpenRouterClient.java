package com.bank.bankingsimulator.service;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Тонкий клиент OpenRouter (chat completions). Ключ берётся только из настроек сервера
 * (ai.openrouter.api-key в application-local.properties или переменная окружения OPENROUTER_API_KEY)
 * и никогда не уходит в браузер. Если ключа нет или запрос не удался — возвращается empty,
 * и AiAssistantService отвечает локальным движком.
 */
@Component
public class OpenRouterClient {

    private static final Logger log = LoggerFactory.getLogger(OpenRouterClient.class);

    private final String apiKey;
    private final String model;
    private final String url;
    private final ObjectMapper mapper = new ObjectMapper();
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();

    public OpenRouterClient(@Value("${ai.openrouter.api-key:}") String apiKey,
                            @Value("${ai.openrouter.model:openai/gpt-4o-mini}") String model,
                            @Value("${ai.openrouter.url:https://openrouter.ai/api/v1/chat/completions}") String url) {
        this.apiKey = apiKey == null ? "" : apiKey.trim();
        this.model = model;
        this.url = url;
    }

    public boolean configured() {
        return !apiKey.isEmpty();
    }

    public String model() {
        return model;
    }

    public Optional<String> chat(String system, String user) {
        if (!configured()) {
            return Optional.empty();
        }
        try {
            String body = mapper.writeValueAsString(Map.of(
                    "model", model,
                    "max_tokens", 600,
                    "messages", List.of(Map.of("role", "system", "content", system), Map.of("role", "user", "content", user))));
            HttpRequest request = HttpRequest.newBuilder(URI.create(url))
                    .timeout(Duration.ofSeconds(25))
                    .header("Authorization", "Bearer " + apiKey)
                    .header("Content-Type", "application/json")
                    .header("X-Title", "ORDA Digital")
                    .POST(HttpRequest.BodyPublishers.ofString(body))
                    .build();
            HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200) {
                log.warn("OpenRouter вернул HTTP {}", response.statusCode());
                return Optional.empty();
            }
            JsonNode text = mapper.readTree(response.body()).path("choices").path(0).path("message").path("content");
            return text.isTextual() && !text.asText().isBlank() ? Optional.of(text.asText().trim()) : Optional.empty();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return Optional.empty();
        } catch (Exception e) {
            log.warn("OpenRouter недоступен: {}", e.getClass().getSimpleName());
            return Optional.empty();
        }
    }
}
