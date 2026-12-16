package com.bank.bankingsimulator.controller;

import java.math.BigDecimal;
import java.math.MathContext;
import java.math.RoundingMode;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/loans")
public class LoanEstimateController {

    private static final long MIN_AMOUNT = 1_500_000;
    private static final long MAX_AMOUNT = 10_000_000;
    private static final int MAX_MONTHS = 84;

    // Номинальная ставка 12,6% годовых соответствует 1,05% в месяц.
    private static final BigDecimal MONTHLY_RATE = new BigDecimal("0.0105");
    private static final MathContext PRECISION = MathContext.DECIMAL128;

    @GetMapping("/car/estimate")
    public Estimate estimate(
            @RequestParam("principal") long principal,
            @RequestParam("months") int months) {

        if (principal < MIN_AMOUNT || principal > MAX_AMOUNT
                || months < 1 || months > MAX_MONTHS) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Invalid loan amount or term");
        }

        BigDecimal amount = BigDecimal.valueOf(principal);
        BigDecimal growth = BigDecimal.ONE.add(MONTHLY_RATE).pow(months, PRECISION);

        BigDecimal monthly = amount.multiply(MONTHLY_RATE)
                .multiply(growth, PRECISION)
                .divide(growth.subtract(BigDecimal.ONE), PRECISION);

        BigDecimal total = monthly.multiply(BigDecimal.valueOf(months));
        return new Estimate(inTenge(monthly), inTenge(total));
    }

    private static BigDecimal inTenge(BigDecimal value) {
        return value.setScale(0, RoundingMode.HALF_UP);
    }

    public record Estimate(BigDecimal monthlyPayment, BigDecimal totalPayment) {}
}
