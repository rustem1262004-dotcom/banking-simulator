package com.bank.bankingsimulator.service;

import com.bank.bankingsimulator.repository.UserRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Регистрация через /api/auth/register: пароль и подтверждение должны совпадать (проверка на сервере). */
@AutoConfigureMockMvc
class RegistrationTest extends BankingTestBase {

    @Autowired private MockMvc mvc;
    @Autowired private UserRepository users;

    private String body(String email, String password, String confirm) {
        String c = confirm == null ? "" : ",\"confirmPassword\":\"" + confirm + "\"";
        return "{\"email\":\"" + email + "\",\"password\":\"" + password + "\",\"fullName\":\"Айгерим Серик\"" + c + "}";
    }

    @Test
    @DisplayName("Пароли совпадают: 201, пользователь создан")
    void matching() throws Exception {
        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(body("match@test.local", "Passw0rd!x", "Passw0rd!x")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.email").value("match@test.local"));
        assertThat(users.existsByEmail("match@test.local")).isTrue();
    }

    @Test
    @DisplayName("Пароли не совпадают: 400 «Пароли не совпадают», пользователь не создан")
    void mismatch() throws Exception {
        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(body("mismatch@test.local", "Passw0rd!x", "Passw0rd!y")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("Пароли не совпадают"));
        assertThat(users.existsByEmail("mismatch@test.local")).isFalse();
    }

    @Test
    @DisplayName("Пароль без цифры или без буквы: 400 с понятным сообщением, пользователь не создан")
    void passwordNeedsLetterAndDigit() throws Exception {
        for (String bad : new String[] {"abcdefgh", "12345678", "!!!!????"}) {
            mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                            .content(body("weak@test.local", bad, bad)))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.error").value("Пароль должен содержать хотя бы одну букву и одну цифру"));
        }
        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(body("weak@test.local", "short1", "short1")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("Password must be at least 8 characters"));
        assertThat(users.existsByEmail("weak@test.local")).isFalse();
    }

    @Test
    @DisplayName("Без confirmPassword: 400, пользователь не создан")
    void missingConfirmation() throws Exception {
        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(body("missing@test.local", "Passw0rd!x", null)))
                .andExpect(status().isBadRequest());
        assertThat(users.existsByEmail("missing@test.local")).isFalse();
    }

    @Test
    @DisplayName("Регистрация без различия регистра: Passw0rd и passw0rd — разные пароли")
    void caseSensitive() throws Exception {
        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(body("case@test.local", "Passw0rd!x", "passw0rd!x")))
                .andExpect(status().isBadRequest());
    }
}
