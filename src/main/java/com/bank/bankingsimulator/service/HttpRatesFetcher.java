package com.bank.bankingsimulator.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import javax.net.ssl.SSLContext;
import javax.net.ssl.TrustManagerFactory;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.time.Duration;

/**
 * GET-запрос к публичному источнику курсов: без ключей, короткие таймауты, только HTTP 200, проверка сертификата включена.
 * На Windows дополнительно используется системное хранилище корневых сертификатов (Windows-ROOT): на машинах,
 * где антивирус или прокси подменяет TLS своим корневым сертификатом, JDK его не знает и обрывает соединение.
 */
@Component
public class HttpRatesFetcher implements RatesFetcher {

    private static final Logger log = LoggerFactory.getLogger(HttpRatesFetcher.class);

    private final HttpClient http = buildClient();

    /** Общий HTTP-клиент с системным хранилищем сертификатов (используется и клиентом OpenRouter). */
    public static HttpClient buildClient() {
        HttpClient.Builder builder = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3));
        if (System.getProperty("os.name", "").toLowerCase().contains("windows")) {
            try {
                KeyStore windowsRoots = KeyStore.getInstance("Windows-ROOT");
                windowsRoots.load(null, null);
                TrustManagerFactory factory = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm());
                factory.init(windowsRoots);
                SSLContext context = SSLContext.getInstance("TLS");
                context.init(null, factory.getTrustManagers(), null);
                builder.sslContext(context);
            } catch (Exception e) {
                log.warn("Не удалось подключить хранилище сертификатов Windows: {}", e.getMessage());
            }
        }
        return builder.build();
    }

    @Override
    public String get(String url) throws Exception {
        HttpRequest request = HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(4))
                .header("User-Agent", "ORDA-Digital-Learning-Project").GET().build();
        HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        if (response.statusCode() != 200) {
            throw new IllegalStateException("HTTP " + response.statusCode());
        }
        return response.body();
    }
}
