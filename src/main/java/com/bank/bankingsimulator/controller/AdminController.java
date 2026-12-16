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

    @PostMapping("/accounts/{id}/block")
    public AdminAccountResponse block(@PathVariable Long id) {
        return adminService.setActive(id, false);
    }

    @PostMapping("/accounts/{id}/unblock")
    public AdminAccountResponse unblock(@PathVariable Long id) {
        return adminService.setActive(id, true);
    }

    @PostMapping("/users/{id}/block")
    public AdminUserResponse blockUser(@PathVariable Long id) {
        return adminService.setUserActive(id, false);
    }

    @PostMapping("/users/{id}/unblock")
    public AdminUserResponse unblockUser(@PathVariable Long id) {
        return adminService.setUserActive(id, true);
    }
}
