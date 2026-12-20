package com.bank.bankingsimulator.service;

import com.bank.bankingsimulator.dto.LoginRequest;
import com.bank.bankingsimulator.dto.RegisterRequest;
import com.bank.bankingsimulator.dto.UserResponse;
import com.bank.bankingsimulator.entity.Role;
import com.bank.bankingsimulator.entity.User;
import com.bank.bankingsimulator.repository.UserRepository;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import java.util.Set;

@Service
public class UserService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final SecurityService securityService;

    public UserService(UserRepository userRepository, PasswordEncoder passwordEncoder, SecurityService securityService) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.securityService = securityService;
    }

    public UserResponse register(RegisterRequest request) {
        if (!request.password().equals(request.confirmPassword())) {
            throw new IllegalArgumentException("Пароли не совпадают");
        }
        String email = request.email().trim().toLowerCase();
        if (userRepository.existsByEmail(email)) {
            throw new IllegalArgumentException("This email is already registered");
        }
        String language = request.language() != null && Set.of("kk", "ru", "en").contains(request.language())
                ? request.language() : "en";

        User user = new User();
        user.setEmail(email);
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setFullName(request.fullName().trim());
        user.setRole(Role.CUSTOMER);
        user.setLanguage(language);
        User saved = userRepository.save(user);
        // Учебный телефон для переводов «По номеру телефона» (зависит от id, поэтому после сохранения).
        saved.setPhone(DemoIdentifiers.phoneFor(saved.getId()));
        return toResponse(userRepository.save(saved));
    }

    public UserResponse authenticate(LoginRequest request) {
        return authenticate(request, null);
    }

    /** Вход с защитой от подбора: после N неверных паролей учётная запись блокируется, события пишутся в журнал. */
    public UserResponse authenticate(LoginRequest request, String ip) {
        return toResponse(securityService.checkLogin(request.email().trim().toLowerCase(), request.password(), ip));
    }

    public User entityOf(Long id) {
        return userRepository.findById(id).orElseThrow(() -> new IllegalArgumentException("User not found"));
    }

    public UserResponse getById(Long id) {
        return userRepository.findById(id)
                .map(this::toResponse)
                .orElseThrow(() -> new IllegalArgumentException("User not found"));
    }

    public UserResponse updateLanguage(Long id, String language) {
        User user = userRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("User not found"));
        String normalized = language != null ? language.trim().toLowerCase() : "en";
        if (!Set.of("kk", "ru", "en").contains(normalized)) {
            throw new IllegalArgumentException("Unsupported language");
        }
        user.setLanguage(normalized);
        return toResponse(userRepository.save(user));
    }

    public UserResponse updateProfile(Long id, String fullName) {
        User user = userRepository.findById(id).orElseThrow(() -> new IllegalArgumentException("User not found"));
        String clean = fullName == null ? "" : fullName.trim().replaceAll("\\s+", " ");
        if (clean.length() < 2 || clean.length() > 100) {
            throw new IllegalArgumentException("Имя — от 2 до 100 символов");
        }
        user.setFullName(clean);
        return toResponse(userRepository.save(user));
    }

    private UserResponse toResponse(User u) {
        return new UserResponse(u.getId(), u.getEmail(), u.getFullName(), u.getRole().name(), u.getLanguage());
    }
}
