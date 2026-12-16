package com.bank.bankingsimulator.dto;

import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import jakarta.validation.ValidatorFactory;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.math.BigDecimal;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

/** Server-side validation of the transfer request: the rules behind HTTP 400 answers. */
class TransferRequestValidationTest {

    private static ValidatorFactory factory;
    private static Validator validator;

    @BeforeAll
    static void createValidator() {
        factory = Validation.buildDefaultValidatorFactory();
        validator = factory.getValidator();
    }

    @AfterAll
    static void closeValidator() {
        factory.close();
    }

    @ParameterizedTest(name = "amount {0} is accepted")
    @ValueSource(strings = {"0.01", "1", "250.75", "99999999999999999.99"})
    @DisplayName("Positive amounts with at most two decimals are valid")
    void validAmounts(String amount) {
        assertThat(validate(new BigDecimal(amount))).isEmpty();
    }

    @ParameterizedTest(name = "amount {0} is rejected")
    @ValueSource(strings = {"0", "0.00", "-5", "-0.01"})
    @DisplayName("Zero and negative amounts are rejected")
    void nonPositiveAmountsAreRejected(String amount) {
        assertThat(messages(new BigDecimal(amount))).contains("Amount must be greater than 0");
    }

    @Test
    @DisplayName("More than two decimal places is rejected")
    void tooManyDecimalsAreRejected() {
        assertThat(messages(new BigDecimal("10.005"))).contains("Amount must have at most 2 decimal places");
    }

    @Test
    @DisplayName("Missing accounts and amount are all reported")
    void missingFieldsAreRejected() {
        Set<ConstraintViolation<TransferRequest>> violations =
                validator.validate(new TransferRequest(null, null, null, null, null));
        assertThat(violations).extracting(ConstraintViolation::getMessage).containsExactlyInAnyOrder(
                "Source account is required", "Destination account is required", "Amount is required");
    }

    private Set<ConstraintViolation<TransferRequest>> validate(BigDecimal amount) {
        return validator.validate(new TransferRequest(1L, 2L, amount, null, null));
    }

    private java.util.List<String> messages(BigDecimal amount) {
        return validate(amount).stream().map(ConstraintViolation::getMessage).toList();
    }
}
