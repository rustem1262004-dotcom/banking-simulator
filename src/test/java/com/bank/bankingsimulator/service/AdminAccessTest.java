package com.bank.bankingsimulator.service;

import com.bank.bankingsimulator.entity.Role;
import com.bank.bankingsimulator.entity.User;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Доступ к /api/admin/**: без входа 401, клиент (USER) 403, только ADMIN получает данные. Вход — настоящий, через /api/auth. */
@AutoConfigureMockMvc
class AdminAccessTest extends BankingTestBase {

    @Autowired private MockMvc mvc;

    private MockHttpSession login(String email, String password) throws Exception {
        MockHttpSession session = new MockHttpSession();
        mvc.perform(post("/api/auth/login").session(session).contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"" + email + "\",\"password\":\"" + password + "\"}")).andExpect(status().isOk());
        return session;
    }

    private void register(String email) throws Exception {
        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"" + email + "\",\"password\":\"Passw0rd!x\",\"confirmPassword\":\"Passw0rd!x\",\"fullName\":\"Тест\"}")).andExpect(status().is2xxSuccessful());
    }

    @Test
    @DisplayName("Админ-эндпоинты: аноним — 401, клиент — 403, администратор — 200 со сводкой и графиком")
    void onlyAdminSeesAdminApi() throws Exception {
        register("client-access@test.local");
        register("admin-access@test.local");
        User admin = userRepository.findByEmail("admin-access@test.local").orElseThrow();
        admin.setRole(Role.ADMIN);
        userRepository.save(admin);

        String[] urls = {"/api/admin/dashboard", "/api/admin/security-events", "/api/admin/support/tickets"};
        for (String url : urls) {
            mvc.perform(get(url)).andExpect(status().isUnauthorized());
        }
        MockHttpSession client = login("client-access@test.local", "Passw0rd!x");
        for (String url : urls) {
            mvc.perform(get(url).session(client)).andExpect(status().isForbidden());
        }
        mvc.perform(post("/api/admin/users/unlock-logins").session(client)).andExpect(status().isForbidden());

        MockHttpSession adminSession = login("admin-access@test.local", "Passw0rd!x");
        for (String url : urls) {
            mvc.perform(get(url).session(adminSession)).andExpect(status().isOk());
        }
        mvc.perform(get("/api/admin/dashboard").session(adminSession))
                .andExpect(jsonPath("$.flow.length()").value(6))
                .andExpect(jsonPath("$.stats.clientsCount").isNumber());
    }
}
