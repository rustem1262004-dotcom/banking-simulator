package com.bank.bankingsimulator.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Полный номер карты: только владельцу, по отдельному запросу; чужая карта — 403, несуществующая — 404, без входа — 401. */
@AutoConfigureMockMvc
class CardNumberAccessTest extends BankingTestBase {

    @Autowired private MockMvc mvc;

    private MockHttpSession registerAndLogin(String email) throws Exception {
        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"" + email + "\",\"password\":\"Passw0rd!x\",\"confirmPassword\":\"Passw0rd!x\",\"fullName\":\"Тест\"}"))
                .andExpect(status().is2xxSuccessful());
        MockHttpSession session = new MockHttpSession();
        mvc.perform(post("/api/auth/login").session(session).contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"" + email + "\",\"password\":\"Passw0rd!x\"}")).andExpect(status().isOk());
        return session;
    }

    private long firstCardId(MockHttpSession session) throws Exception {
        mvc.perform(post("/api/accounts").session(session).contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"Основной\",\"currency\":\"KZT\",\"initialDeposit\":0}")).andExpect(status().is2xxSuccessful());
        String body = mvc.perform(get("/api/cards").session(session)).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("\"id\":(\\d+)").matcher(body);
        assertThat(m.find()).isTrue();
        return Long.parseLong(m.group(1));
    }

    @Test
    @DisplayName("Номер карты: владелец получает 16 цифр без кэширования, чужой — 403, несуществующая карта — 404, аноним — 401")
    void fullNumberOnlyForOwner() throws Exception {
        MockHttpSession owner = registerAndLogin("card-owner@test.local");
        MockHttpSession stranger = registerAndLogin("card-stranger@test.local");
        long cardId = firstCardId(owner);

        // список карт полного номера не содержит
        String list = mvc.perform(get("/api/cards").session(owner)).andReturn().getResponse().getContentAsString();
        assertThat(list).doesNotContain("\"number\"");

        mvc.perform(get("/api/cards/" + cardId + "/number").session(owner))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", org.hamcrest.Matchers.containsString("no-store")))
                .andExpect(jsonPath("$.number").value(org.hamcrest.Matchers.matchesPattern("\\d{16}")));

        mvc.perform(get("/api/cards/" + cardId + "/number").session(stranger)).andExpect(status().isForbidden());
        mvc.perform(get("/api/cards/999999/number").session(owner)).andExpect(status().isNotFound());
        mvc.perform(get("/api/cards/" + cardId + "/number")).andExpect(status().isUnauthorized());
    }
}
