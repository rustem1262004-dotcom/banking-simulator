package com.bank.bankingsimulator.controller;

import com.bank.bankingsimulator.dto.SecurityRequests;
import com.bank.bankingsimulator.dto.SecuritySettingsRequest;
import com.bank.bankingsimulator.dto.SecurityStateResponse;
import com.bank.bankingsimulator.service.SecurityService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/** Страница «Защита»: состояние, настройки ORDA Shield, PIN, смена пароля, журнал, сессии, одноразовые коды. */
@RestController
@RequestMapping("/api/security")
public class SecurityController {

    private final SecurityService securityService;

    public SecurityController(SecurityService securityService) {
        this.securityService = securityService;
    }

    private static String sessionId(HttpServletRequest request) {
        HttpSession s = request.getSession(false);
        return s == null ? null : s.getId();
    }

    @GetMapping
    public SecurityStateResponse state(@AuthenticationPrincipal Long userId, HttpServletRequest request) {
        return securityService.state(userId, sessionId(request));
    }

    @PutMapping("/settings")
    public SecurityStateResponse update(@AuthenticationPrincipal Long userId,
                                        @RequestBody SecuritySettingsRequest body, HttpServletRequest request) {
        securityService.updateSettings(userId, body, request.getRemoteAddr());
        return securityService.state(userId, sessionId(request));
    }

    @PostMapping("/pin/verify")
    public Map<String, Boolean> verifyPin(@AuthenticationPrincipal Long userId,
                                          @Valid @RequestBody SecurityRequests.PinVerify body, HttpServletRequest request) {
        String error = securityService.verifyPin(userId, body.pin(), request.getRemoteAddr());
        if (error != null) {
            throw new IllegalArgumentException(error);
        }
        return Map.of("ok", true);
    }

    @PostMapping("/password")
    public Map<String, Boolean> changePassword(@AuthenticationPrincipal Long userId,
                                               @Valid @RequestBody SecurityRequests.PasswordChange body,
                                               HttpServletRequest request) {
        securityService.changePassword(userId, body.currentPassword(), body.newPassword(),
                sessionId(request), request.getRemoteAddr());
        return Map.of("ok", true);
    }

    @PostMapping("/events")
    @ResponseStatus(HttpStatus.CREATED)
    public void logEvent(@AuthenticationPrincipal Long userId,
                         @Valid @RequestBody SecurityRequests.EventCreate body, HttpServletRequest request) {
        securityService.logClientEvent(userId, body, request.getRemoteAddr());
    }

    @PostMapping("/sessions/terminate-others")
    public Map<String, Integer> terminateOthers(@AuthenticationPrincipal Long userId, HttpServletRequest request) {
        return Map.of("closed", securityService.terminateOtherSessions(userId, sessionId(request), request.getRemoteAddr()));
    }

    @PostMapping("/otp")
    public SecurityRequests.OtpIssued issueOtp(@AuthenticationPrincipal Long userId, HttpServletRequest request) {
        return securityService.issueOtp(userId, request.getRemoteAddr());
    }
}
