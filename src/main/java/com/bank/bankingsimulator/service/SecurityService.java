package com.bank.bankingsimulator.service;

import com.bank.bankingsimulator.dto.SecuritySettingsRequest;
import com.bank.bankingsimulator.dto.SecurityRequests;
import com.bank.bankingsimulator.dto.SecurityStateResponse;
import com.bank.bankingsimulator.entity.SecurityEvent;
import com.bank.bankingsimulator.entity.SecuritySettings;
import com.bank.bankingsimulator.entity.User;
import com.bank.bankingsimulator.entity.UserSession;
import com.bank.bankingsimulator.repository.SecurityEventRepository;
import com.bank.bankingsimulator.repository.SecuritySettingsRepository;
import com.bank.bankingsimulator.repository.UserRepository;
import com.bank.bankingsimulator.repository.UserSessionRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Optional;
import java.util.Set;

/**
 * ORDA Shield: защита входа от подбора, PIN, одноразовые коды (2FA), журнал событий, сессии и запреты операций.
 * Все проверки выполняются на сервере; фронтенд только показывает состояние и присылает действия.
 * (Идеи — журнал аудита и настройки Shield — взяты из справочного проекта, реализация написана заново.)
 */
@Service
public class SecurityService {

    public static final int OTP_MAX_ATTEMPTS = 3;
    private static final SecureRandom RANDOM = new SecureRandom();

    private final SecuritySettingsRepository settingsRepository;
    private final SecurityEventRepository eventRepository;
    private final UserSessionRepository sessionRepository;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final TransactionTemplate newTx;
    private final int maxLoginAttempts;
    private final int lockMinutes;
    private final int pinMaxAttempts;
    private final int pinLockMinutes;
    private final int otpTtlMinutes;

    public SecurityService(SecuritySettingsRepository settingsRepository, SecurityEventRepository eventRepository,
                           UserSessionRepository sessionRepository, UserRepository userRepository,
                           PasswordEncoder passwordEncoder, PlatformTransactionManager txManager,
                           @Value("${security.max-login-attempts:5}") int maxLoginAttempts,
                           @Value("${security.lock-minutes:15}") int lockMinutes,
                           @Value("${security.pin-max-attempts:5}") int pinMaxAttempts,
                           @Value("${security.pin-lock-minutes:5}") int pinLockMinutes,
                           @Value("${security.otp-ttl-minutes:5}") int otpTtlMinutes) {
        this.settingsRepository = settingsRepository;
        this.eventRepository = eventRepository;
        this.sessionRepository = sessionRepository;
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.newTx = new TransactionTemplate(txManager);
        this.newTx.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.maxLoginAttempts = maxLoginAttempts;
        this.lockMinutes = lockMinutes;
        this.pinMaxAttempts = pinMaxAttempts;
        this.pinLockMinutes = pinLockMinutes;
        this.otpTtlMinutes = otpTtlMinutes;
    }

    // ---------- вход: защита от подбора пароля ----------

    /** Проверка пароля при входе. Счётчик попыток и журнал сохраняются, даже когда вход отклонён. */
    public User checkLogin(String email, String rawPassword, String ip) {
        User user = userRepository.findByEmail(email).orElse(null);
        if (user == null) {
            throw new org.springframework.security.authentication.BadCredentialsException("Invalid email or password");
        }
        LocalDateTime now = LocalDateTime.now();
        if (user.getLockedUntil() != null && now.isBefore(user.getLockedUntil())) {
            event(user, "LOGIN_BLOCKED", "Вход отклонён: учётная запись временно заблокирована",
                    "До " + user.getLockedUntil().format(DateTimeFormatter.ofPattern("HH:mm")), "WARN", ip);
            throw new org.springframework.security.authentication.BadCredentialsException(
                    "Слишком много неверных попыток. Вход заблокирован до "
                            + user.getLockedUntil().format(DateTimeFormatter.ofPattern("HH:mm")));
        }
        if (!passwordEncoder.matches(rawPassword, user.getPasswordHash())) {
            int attempts = user.getFailedLoginAttempts() + 1;
            if (attempts >= maxLoginAttempts) {
                user.setFailedLoginAttempts(0);
                user.setLockedUntil(now.plusMinutes(lockMinutes));
                userRepository.save(user);
                event(user, "ACCOUNT_LOCKED", "Учётная запись заблокирована после неверных паролей",
                        "Попыток: " + maxLoginAttempts + ", блокировка на " + lockMinutes + " мин", "WARN", ip);
                throw new org.springframework.security.authentication.BadCredentialsException(
                        "Слишком много неверных попыток. Вход заблокирован на " + lockMinutes + " мин.");
            }
            user.setFailedLoginAttempts(attempts);
            userRepository.save(user);
            event(user, "LOGIN_FAILED", "Неверный пароль при входе",
                    "Осталось попыток: " + (maxLoginAttempts - attempts), "WARN", ip);
            throw new org.springframework.security.authentication.BadCredentialsException("Invalid email or password");
        }
        if (!user.isActive()) {
            throw new org.springframework.security.authentication.BadCredentialsException("User account is blocked");
        }
        if (user.getFailedLoginAttempts() != 0 || user.getLockedUntil() != null) {
            user.setFailedLoginAttempts(0);
            user.setLockedUntil(null);
            userRepository.save(user);
        }
        event(user, "LOGIN_SUCCESS", "Успешный вход в кабинет ORDA Digital", null, "INFO", ip);
        return user;
    }

    // ---------- журнал и сессии ----------

    public void event(User user, String type, String title, String details, String level, String ip) {
        SecurityEvent e = new SecurityEvent();
        e.setUser(user);
        e.setType(type);
        e.setTitle(cut(title, 160));
        e.setDetails(cut(details, 300));
        e.setLevel(level == null ? "INFO" : level);
        e.setIp(cut(ip, 64));
        eventRepository.save(e);
    }

    public void logClientEvent(Long userId, SecurityRequests.EventCreate request, String ip) {
        String type = request.type().trim().toUpperCase();
        if (!type.matches("[A-Z0-9_]{2,32}")) {
            throw new IllegalArgumentException("Неверный тип события");
        }
        String level = request.level() != null && Set.of("INFO", "OK", "WARN").contains(request.level()) ? request.level() : "INFO";
        event(getUser(userId), type, request.title().trim(), request.details(), level, ip);
    }

    public void registerSession(User user, String sessionId, String userAgent, String ip) {
        UserSession s = new UserSession();
        s.setId(sessionId);
        s.setUser(user);
        s.setDevice(describeDevice(userAgent));
        s.setIp(cut(ip, 64));
        s.setCreatedAt(LocalDateTime.now());
        s.setLastSeenAt(LocalDateTime.now());
        sessionRepository.save(s);
    }

    /** true, если сессия завершена из другого места. Заодно обновляет «последнюю активность» не чаще раза в минуту. */
    public boolean isRevokedAndTouch(String sessionId) {
        Optional<UserSession> found = sessionRepository.findById(sessionId);
        if (found.isEmpty()) {
            return false;
        }
        UserSession s = found.get();
        if (s.isRevoked()) {
            return true;
        }
        if (Duration.between(s.getLastSeenAt(), LocalDateTime.now()).toSeconds() >= 60) {
            s.setLastSeenAt(LocalDateTime.now());
            sessionRepository.save(s);
        }
        return false;
    }

    public void closeSession(String sessionId) {
        sessionRepository.findById(sessionId).ifPresent(s -> {
            s.setRevoked(true);
            sessionRepository.save(s);
        });
    }

    @Transactional
    public int terminateOtherSessions(Long userId, String currentSessionId, String ip) {
        List<UserSession> others = sessionRepository.findByUserIdAndRevokedFalseOrderByLastSeenAtDesc(userId).stream()
                .filter(s -> !s.getId().equals(currentSessionId)).toList();
        others.forEach(s -> s.setRevoked(true));
        sessionRepository.saveAll(others);
        event(getUser(userId), "SESSIONS_REVOKED", "Завершены сторонние активные сессии",
                "Закрыто сеансов: " + others.size(), "OK", ip);
        return others.size();
    }

    // ---------- состояние и настройки ----------

    @Transactional
    public SecuritySettings settingsOf(Long userId) {
        return settingsRepository.findById(userId).orElseGet(() -> {
            SecuritySettings s = new SecuritySettings();
            s.setUser(getUser(userId));
            return settingsRepository.save(s);
        });
    }

    @Transactional
    public SecurityStateResponse state(Long userId, String currentSessionId) {
        SecuritySettings s = settingsOf(userId);
        List<SecurityStateResponse.Event> log = eventRepository
                .findByUserIdOrderByCreatedAtDescIdDesc(userId, PageRequest.of(0, 40)).stream()
                .map(e -> new SecurityStateResponse.Event(e.getId(), e.getCreatedAt(), e.getType(), e.getTitle(), e.getDetails(), e.getLevel()))
                .toList();
        List<SecurityStateResponse.Session> sessions = sessionRepository
                .findByUserIdAndRevokedFalseOrderByLastSeenAtDesc(userId).stream()
                .map(x -> new SecurityStateResponse.Session(x.getId(), x.getDevice(), locationOf(x.getIp()), x.getLastSeenAt(),
                        x.getId().equals(currentSessionId)))
                .toList();
        return new SecurityStateResponse(s.isPinEnabled(), s.getPinHash() != null, s.isTwoFactorEnabled(),
                s.getTwoFactorThreshold(), s.getAutoLockMinutes(), s.isBlockOnlinePayments(), s.isBlockInternational(),
                s.getPasswordChangedAt(), log, sessions);
    }

    @Transactional
    public void updateSettings(Long userId, SecuritySettingsRequest r, String ip) {
        SecuritySettings s = settingsOf(userId);
        User user = s.getUser();
        if (r.pinCode() != null) {
            if (!r.pinCode().matches("\\d{4}")) {
                throw new IllegalArgumentException("PIN-код — ровно 4 цифры");
            }
            s.setPinHash(passwordEncoder.encode(r.pinCode()));
            s.setPinFailedAttempts(0);
            s.setPinLockedUntil(null);
            s.setPinEnabled(true);
            event(user, "PIN_CHANGED", "Обновлён 4-значный PIN-код экрана", "Параметры блокировки сохранены", "OK", ip);
        }
        if (r.pinEnabled() != null) {
            if (r.pinEnabled() && s.getPinHash() == null) {
                throw new IllegalArgumentException("Сначала задайте PIN-код");
            }
            s.setPinEnabled(r.pinEnabled());
        }
        if (r.twoFactorEnabled() != null && r.twoFactorEnabled() != s.isTwoFactorEnabled()) {
            s.setTwoFactorEnabled(r.twoFactorEnabled());
            event(user, "2FA_TOGGLE", r.twoFactorEnabled() ? "Включена 2FA-защита переводов" : "Отключена 2FA-защита переводов",
                    "Настройка OTP подтверждения", r.twoFactorEnabled() ? "OK" : "WARN", ip);
        }
        if (r.twoFactorThreshold() != null) {
            if (r.twoFactorThreshold().signum() < 0 || r.twoFactorThreshold().compareTo(new BigDecimal("1000000000")) > 0) {
                throw new IllegalArgumentException("Порог подтверждения — от 0 до 1 000 000 000");
            }
            s.setTwoFactorThreshold(r.twoFactorThreshold().setScale(2, RoundingMode.HALF_UP));
        }
        if (r.autoLockMinutes() != null) {
            if (r.autoLockMinutes() < 1 || r.autoLockMinutes() > 120) {
                throw new IllegalArgumentException("Автоблокировка — от 1 до 120 минут");
            }
            s.setAutoLockMinutes(r.autoLockMinutes());
        }
        if (r.blockOnlinePayments() != null && r.blockOnlinePayments() != s.isBlockOnlinePayments()) {
            s.setBlockOnlinePayments(r.blockOnlinePayments());
            event(user, "ONLINE_GUARD", r.blockOnlinePayments() ? "Интернет-платежи ограничены" : "Интернет-платежи разрешены",
                    "Контроль платежей за услуги", "INFO", ip);
        }
        if (r.blockInternational() != null && r.blockInternational() != s.isBlockInternational()) {
            s.setBlockInternational(r.blockInternational());
            event(user, "SWIFT_GUARD", r.blockInternational() ? "Заблокированы международные переводы" : "Разрешены международные переводы",
                    "Контроль трансграничных операций", "INFO", ip);
        }
        settingsRepository.save(s);
    }

    // ---------- PIN ----------

    /** Проверка PIN экрана. Неверные попытки считаются и блокируют проверку на время; результат сохраняется всегда. */
    public String verifyPin(Long userId, String pin, String ip) {
        return newTx.execute(status -> {
            SecuritySettings s = settingsRepository.lockByUserId(userId).orElseGet(() -> settingsOf(userId));
            if (!s.isPinEnabled() || s.getPinHash() == null) {
                return null;
            }
            LocalDateTime now = LocalDateTime.now();
            if (s.getPinLockedUntil() != null && now.isBefore(s.getPinLockedUntil())) {
                return "Слишком много неверных PIN. Повторите после " + s.getPinLockedUntil().format(DateTimeFormatter.ofPattern("HH:mm"));
            }
            if (pin != null && passwordEncoder.matches(pin.trim(), s.getPinHash())) {
                s.setPinFailedAttempts(0);
                s.setPinLockedUntil(null);
                settingsRepository.save(s);
                return null;
            }
            int attempts = s.getPinFailedAttempts() + 1;
            String message;
            if (attempts >= pinMaxAttempts) {
                s.setPinFailedAttempts(0);
                s.setPinLockedUntil(now.plusMinutes(pinLockMinutes));
                message = "Слишком много неверных PIN. Проверка заблокирована на " + pinLockMinutes + " мин.";
                event(s.getUser(), "PIN_LOCKED", "PIN-проверка заблокирована после неверных попыток", null, "WARN", ip);
            } else {
                s.setPinFailedAttempts(attempts);
                message = "Неверный PIN-код. Осталось попыток: " + (pinMaxAttempts - attempts);
                event(s.getUser(), "PIN_FAILED", "Неверный PIN-код экрана", "Осталось попыток: " + (pinMaxAttempts - attempts), "WARN", ip);
            }
            settingsRepository.save(s);
            return message;
        });
    }

    // ---------- пароль ----------

    @Transactional
    public void changePassword(Long userId, String currentPassword, String newPassword, String currentSessionId, String ip) {
        User user = getUser(userId);
        if (!passwordEncoder.matches(currentPassword, user.getPasswordHash())) {
            newTx.executeWithoutResult(st -> event(user, "PWD_FAIL", "Неверный текущий пароль при попытке смены", null, "WARN", ip));
            throw new IllegalArgumentException("Текущий пароль указан неверно.");
        }
        if (newPassword.length() < 8) {
            throw new IllegalArgumentException("Новый пароль должен содержать минимум 8 символов.");
        }
        if (passwordEncoder.matches(newPassword, user.getPasswordHash())) {
            throw new IllegalArgumentException("Новый пароль должен отличаться от текущего.");
        }
        user.setPasswordHash(passwordEncoder.encode(newPassword));
        userRepository.save(user);
        settingsOf(userId).setPasswordChangedAt(LocalDateTime.now());
        sessionRepository.findByUserIdAndRevokedFalseOrderByLastSeenAtDesc(userId).stream()
                .filter(s -> !s.getId().equals(currentSessionId)).forEach(s -> {
                    s.setRevoked(true);
                    sessionRepository.save(s);
                });
        event(user, "PWD_CHANGED", "Пароль входа успешно обновлён", "Остальные сессии завершены", "OK", ip);
    }

    // ---------- одноразовые коды (2FA) ----------

    /** Выдаёт код подтверждения. В учебном проекте SMS нет, поэтому код возвращается в ответе. */
    public SecurityRequests.OtpIssued issueOtp(Long userId, String ip) {
        return newTx.execute(status -> {
            SecuritySettings s = settingsRepository.lockByUserId(userId).orElseGet(() -> settingsOf(userId));
            if (!s.isTwoFactorEnabled()) {
                throw new IllegalArgumentException("2FA выключена: код подтверждения не нужен");
            }
            String code = String.format("%06d", RANDOM.nextInt(1_000_000));
            s.setOtpHash(passwordEncoder.encode(code));
            s.setOtpExpiresAt(LocalDateTime.now().plusMinutes(otpTtlMinutes));
            s.setOtpAttempts(0);
            settingsRepository.save(s);
            event(s.getUser(), "OTP_SENT", "Выдан одноразовый код подтверждения", "Действует " + otpTtlMinutes + " мин.", "INFO", ip);
            return new SecurityRequests.OtpIssued(code, otpTtlMinutes * 60);
        });
    }

    /**
     * Политика ORDA Shield для перевода: запрет международных, 2FA от порога суммы. Возвращает текст ошибки или null.
     * Выполняется в отдельной транзакции, чтобы счётчик неверных кодов и журнал не откатывались вместе с переводом.
     */
    public String authorizeTransfer(Long userId, boolean international, boolean ownAccounts, BigDecimal total,
                                    String otpCode, String ip) {
        return newTx.execute(status -> {
            SecuritySettings s = settingsRepository.lockByUserId(userId).orElseGet(() -> settingsOf(userId));
            if (international && s.isBlockInternational()) {
                event(s.getUser(), "BLOCKED_INTL", "Заблокирована попытка международного перевода",
                        "Ограничение включено в Центре безопасности", "WARN", ip);
                return "Международные переводы заблокированы настройками ORDA Shield. Разрешите их в разделе «Защита».";
            }
            boolean needOtp = s.isTwoFactorEnabled() && !ownAccounts
                    && (international || total.compareTo(s.getTwoFactorThreshold()) >= 0);
            if (!needOtp) {
                return null;
            }
            if (otpCode == null || otpCode.isBlank()) {
                return "Требуется код подтверждения (2FA). Запросите код в ORDA Shield.";
            }
            if (s.getOtpHash() == null || s.getOtpExpiresAt() == null || LocalDateTime.now().isAfter(s.getOtpExpiresAt())) {
                return "Код подтверждения истёк или не запрошен. Запросите новый.";
            }
            if (!passwordEncoder.matches(otpCode.trim(), s.getOtpHash())) {
                int attempts = s.getOtpAttempts() + 1;
                if (attempts >= OTP_MAX_ATTEMPTS) {
                    s.setOtpHash(null);
                    s.setOtpExpiresAt(null);
                    s.setOtpAttempts(0);
                } else {
                    s.setOtpAttempts(attempts);
                }
                settingsRepository.save(s);
                event(s.getUser(), "2FA_FAIL", "Отклонён неверный 2FA OTP-код",
                        "Сумма: " + total.toPlainString(), "WARN", ip);
                return attempts >= OTP_MAX_ATTEMPTS
                        ? "Неверный код. Попытки исчерпаны, запросите новый код."
                        : "Неверный код подтверждения. Осталось попыток: " + (OTP_MAX_ATTEMPTS - attempts);
            }
            s.setOtpHash(null); // код одноразовый
            s.setOtpExpiresAt(null);
            s.setOtpAttempts(0);
            settingsRepository.save(s);
            event(s.getUser(), international ? "TRANSFER_SWIFT" : "TRANSFER_VERIFIED",
                    international ? "Подтверждён международный перевод" : "Подтверждён крупный перевод (2FA)",
                    "Сумма: " + total.toPlainString(), "OK", ip);
            return null;
        });
    }

    public boolean isOnlinePaymentsBlocked(Long userId) {
        return settingsRepository.findById(userId).map(SecuritySettings::isBlockOnlinePayments).orElse(false);
    }

    // ---------- вспомогательное ----------

    private User getUser(Long userId) {
        return userRepository.findById(userId).orElseThrow(() -> new IllegalArgumentException("User not found"));
    }

    private static String cut(String s, int max) {
        return s == null ? null : (s.length() > max ? s.substring(0, max) : s);
    }

    private static String locationOf(String ip) {
        if (ip == null || ip.isBlank()) {
            return "—";
        }
        return ip.equals("127.0.0.1") || ip.equals("0:0:0:0:0:0:0:1") || ip.equals("::1") ? "Локальная сеть (localhost)" : ip;
    }

    static String describeDevice(String ua) {
        if (ua == null || ua.isBlank()) {
            return "Неизвестное устройство";
        }
        String browser = ua.contains("Edg/") ? "Edge" : ua.contains("OPR/") ? "Opera" : ua.contains("Firefox/") ? "Firefox"
                : ua.contains("Chrome/") ? "Chrome" : ua.contains("Safari/") ? "Safari" : "Браузер";
        String os = ua.contains("Windows") ? "Windows" : ua.contains("Android") ? "Android"
                : ua.contains("iPhone") || ua.contains("iPad") ? "iOS" : ua.contains("Mac OS") ? "macOS"
                : ua.contains("Linux") ? "Linux" : "ОС неизвестна";
        return browser + " · " + os;
    }
}
