package com.bank.bankingsimulator.controller;

import com.bank.bankingsimulator.dto.MonthlyReportResponse;
import com.bank.bankingsimulator.service.ReportService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/reports")
public class ReportController {

    private final ReportService reportService;

    public ReportController(ReportService reportService) {
        this.reportService = reportService;
    }

    @GetMapping("/monthly")
    public MonthlyReportResponse monthly(@AuthenticationPrincipal Long userId,
                                         @RequestParam Long accountId,
                                         @RequestParam String month) {
        return reportService.monthly(userId, accountId, month);
    }
}
