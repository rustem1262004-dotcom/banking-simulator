package com.bank.bankingsimulator.controller;

import com.bank.bankingsimulator.dto.StatementResponse;
import com.bank.bankingsimulator.service.StatementService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import java.time.LocalDate;

@RestController
@RequestMapping("/api/statements")
public class StatementController {

    private final StatementService statementService;

    public StatementController(StatementService statementService) {
        this.statementService = statementService;
    }

    @GetMapping
    public StatementResponse statement(@AuthenticationPrincipal Long userId,
                                       @RequestParam Long accountId,
                                       @RequestParam LocalDate from,
                                       @RequestParam LocalDate to) {
        return statementService.statement(userId, accountId, from, to);
    }
}
