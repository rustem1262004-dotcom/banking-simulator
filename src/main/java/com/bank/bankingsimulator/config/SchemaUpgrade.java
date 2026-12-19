package com.bank.bankingsimulator.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import javax.sql.DataSource;
import java.sql.Connection;

/**
 * Разовое обновление схемы для баз, созданных до переводов в другой банк.
 * Hibernate (ddl-auto=update) создал transactions.type как MySQL enum('DEPOSIT','TRANSFER','WITHDRAWAL')
 * и сам такую колонку не меняет, поэтому новые типы EXTERNAL_TRANSFER и FEE не записались бы.
 * Колонка переводится в varchar(32); на новой базе и в тестах (H2) ничего не делает.
 */
@Component
@Order(0)
public class SchemaUpgrade implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(SchemaUpgrade.class);

    private final DataSource dataSource;
    private final JdbcTemplate jdbc;

    public SchemaUpgrade(DataSource dataSource, JdbcTemplate jdbc) {
        this.dataSource = dataSource;
        this.jdbc = jdbc;
    }

    /** Hibernate создал колонку как MySQL enum(...) и сам её не расширяет: переводим в varchar. */
    private void widenEnum(String column, String definition) {
        String columnType = jdbc.query(
                "select column_type from information_schema.columns "
                        + "where table_schema = database() and table_name = 'transactions' and column_name = ?",
                rs -> rs.next() ? rs.getString(1) : null, column);
        if (columnType != null && columnType.toLowerCase().startsWith("enum")) {
            jdbc.execute("alter table transactions modify column " + column + " " + definition);
            log.info("transactions.{}: {} -> {}", column, columnType, definition);
        }
    }

    @Override
    public void run(ApplicationArguments args) throws Exception {
        try (Connection connection = dataSource.getConnection()) {
            if (!connection.getMetaData().getDatabaseProductName().toLowerCase().contains("mysql")) {
                return;
            }
        }
        widenEnum("type", "varchar(32) not null");
        widenEnum("status", "varchar(16) not null"); // добавлен PENDING для международных переводов
    }
}
