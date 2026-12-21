package com.bank.bankingsimulator.config;

import org.apache.catalina.connector.Connector;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.tomcat.servlet.TomcatServletWebServerFactory;
import org.springframework.boot.web.server.WebServerFactoryCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Второй (обычный http) порт сервера.
 *
 * Камера в браузере телефона работает только по защищённому адресу https, поэтому для мобильного
 * приложения сервер слушает https (server.port + server.ssl.* в application-local.properties).
 * Чтобы сайт на ноутбуке по-прежнему открывался по http://localhost:8080, здесь добавляется
 * дополнительный http-порт. Если orda.http-port не задан (как в тестах), ничего не меняется.
 */
@Configuration
public class HttpPortConfig {

    @Bean
    public WebServerFactoryCustomizer<TomcatServletWebServerFactory> extraHttpPort(
            @Value("${orda.http-port:0}") int httpPort) {
        return factory -> {
            if (httpPort > 0) {
                Connector connector = new Connector(TomcatServletWebServerFactory.DEFAULT_PROTOCOL);
                connector.setPort(httpPort);
                factory.addAdditionalConnectors(connector);
            }
        };
    }
}
