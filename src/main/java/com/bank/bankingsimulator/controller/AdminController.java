package com.bank.bankingsimulator.controller;

import com.bank.bankingsimulator.dto.AdminAccountResponse;
import com.bank.bankingsimulator.dto.AdminSummaryResponse;
import com.bank.bankingsimulator.dto.AdminTransactionResponse;
import com.bank.bankingsimulator.dto.AdminUserResponse;
import com.bank.bankingsimulator.service.AdminService;
import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController
@RequestMapping("/api/admin")
public class AdminController {

    private final AdminService adminService;

    public AdminController(AdminService adminService) {
        this.adminService = adminService;
    }

    @GetMapping("/summary")
    public AdminSummaryResponse summary() {
        return adminService.summary();
    }

    @GetMapping("/users")
    public List<AdminUserResponse> users() {
        return adminService.users();
    }

    @GetMapping("/accounts")
    public List<AdminAccountResponse> accounts() {
        return adminService.accounts();
    }

    @GetMapping("/transactions")
    public List<AdminTransactionResponse> transactions() {
        return adminService.transactions();
    }

    @GetMapping("/dashboard")
    public com.bank.bankingsimulator.dto.AdminDashboardResponse dashboard() {
        return adminService.dashboard();
    }

    @GetMapping("/security-events")
    public List<com.bank.bankingsimulator.dto.AdminDashboardResponse.SecurityRow> securityEvents() {
        return adminService.securityEvents();
    }

    @PostMapping("/cards/{id}/block")
    public void blockCard(@PathVariable Long id) {
        adminService.setCardBlocked(id, true);
    }

    @PostMapping("/cards/{id}/unblock")
    public void unblockCard(@PathVariable Long id) {
        adminService.setCardBlocked(id, false);
    }

    @PutMapping("/cards/{id}/limit")
    public void cardLimit(@PathVariable Long id,
                          @jakarta.validation.Valid @RequestBody com.bank.bankingsimulator.dto.AdminDashboardResponse.CardLimitRequest body) {
        adminService.setCardLimit(id, body.dailyLimit());
    }

    @PostMapping("/users/unlock-logins")
    public java.util.Map<String, Integer> unlockLogins() {
        return java.util.Map.of("unlocked", adminService.unlockLogins());
    }

    @PostMapping("/accounts/{id}/block")
    public AdminAccountResponse block(@PathVariable Long id) {
        return adminService.setActive(id, false);
    }

    @PostMapping("/accounts/{id}/unblock")
    public AdminAccountResponse unblock(@PathVariable Long id) {
        return adminService.setActive(id, true);
    }

    @PostMapping("/users/{id}/block")
    public AdminUserResponse blockUser(@PathVariable Long id,
                                       @org.springframework.security.core.annotation.AuthenticationPrincipal Long adminId) {
        if (id.equals(adminId)) {
            throw new IllegalArgumentException("Нельзя заблокировать самого себя");
        }
        return adminService.setUserActive(id, false);
    }

    @PostMapping("/users/{id}/unblock")
    public AdminUserResponse unblockUser(@PathVariable Long id) {
        return adminService.setUserActive(id, true);
    }
}
