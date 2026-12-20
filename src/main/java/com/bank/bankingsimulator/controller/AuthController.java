package com.bank.bankingsimulator.controller;

import com.bank.bankingsimulator.dto.LoginRequest;
import com.bank.bankingsimulator.dto.RegisterRequest;
import com.bank.bankingsimulator.dto.UpdateLanguageRequest;
import com.bank.bankingsimulator.dto.UserResponse;
import com.bank.bankingsimulator.service.UserService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final UserService userService;

    private final com.bank.bankingsimulator.service.SecurityService securityService;

    public AuthController(UserService userService, com.bank.bankingsimulator.service.SecurityService securityService) {
        this.userService = userService;
        this.securityService = securityService;
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    public UserResponse register(@Valid @RequestBody RegisterRequest request) {
        return userService.register(request);
    }

    @PostMapping("/login")
    public UserResponse login(@Valid @RequestBody LoginRequest request,
                              HttpServletRequest httpRequest, HttpServletResponse httpResponse) {
        UserResponse user = userService.authenticate(request, httpRequest.getRemoteAddr());

        UsernamePasswordAuthenticationToken auth = new UsernamePasswordAuthenticationToken(
                user.id(), null, List.of(new SimpleGrantedAuthority("ROLE_" + user.role())));
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(auth);
        SecurityContextHolder.setContext(context);

        if (httpRequest.getSession(false) != null) {
            httpRequest.changeSessionId();
        }
        new HttpSessionSecurityContextRepository().saveContext(context, httpRequest, httpResponse);
        securityService.registerSession(userService.entityOf(user.id()), httpRequest.getSession().getId(),
                httpRequest.getHeader("User-Agent"), httpRequest.getRemoteAddr());
        return user;
    }

    @PostMapping("/logout")
    public void logout(HttpServletRequest request) {
        SecurityContextHolder.clearContext();
        HttpSession session = request.getSession(false);
        if (session != null) {
            securityService.closeSession(session.getId());
            session.invalidate();
        }
    }

    @GetMapping("/me")
    public UserResponse me(@AuthenticationPrincipal Long userId) {
        return userService.getById(userId);
    }

    @PutMapping("/profile")
    public UserResponse updateProfile(@AuthenticationPrincipal Long userId,
                                      @Valid @RequestBody com.bank.bankingsimulator.dto.UpdateProfileRequest request) {
        return userService.updateProfile(userId, request.fullName());
    }

    @PutMapping("/language")
    public UserResponse updateLanguage(@AuthenticationPrincipal Long userId,
                                       @Valid @RequestBody UpdateLanguageRequest request) {
        return userService.updateLanguage(userId, request.language());
    }
}
