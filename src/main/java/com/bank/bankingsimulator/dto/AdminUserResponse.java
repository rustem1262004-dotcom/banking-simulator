package com.bank.bankingsimulator.dto;

public record AdminUserResponse(Long id, String fullName, String email, String role, long accountsCount, String status) {
}
