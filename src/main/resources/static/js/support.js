import { renderShell, showGlobalNotice, refreshNotificationsBadge } from './layout.js';
import { t } from './i18n.js';
import { getCurrentUser, submitSupportTicket, getMySupportTickets, addSupportTicketMessage } from './api.js';
import { escapeHtml, formatDateTime } from './utils.js';

const TICKET_STATUS = { OPEN: ['ui.ticketOpen', 'orda-pill--gold'], ANSWERED: ['ui.ticketAnswered', 'orda-pill--success'], CLOSED: ['ui.ticketClosed', 'orda-pill--blue'] };

const rootEl = document.getElementById('support-content-root');

const state = {
  user: null,
  submitting: false,
  error: '',
  lastTicket: null,
  tickets: [],
};

const AKTAU_MAPS_URL = 'https://www.google.com/maps/search/?api=1&query=43.681229,51.169135';

function renderPage() {
  document.title = t('support.pageTitle');
  renderShell({
    activeNavId: 'support',
    user: state.user,
    onLanguageChange: () => renderPage(),
  });
  refreshNotificationsBadge();

  const topics = Array.isArray(t('support.topics')) ? t('support.topics') : [];
  const quickCards = Array.isArray(t('support.quickCards')) ? t('support.quickCards') : [];
  const faqItems = Array.isArray(t('support.faq')) ? t('support.faq') : [];
  const scheduleCards = Array.isArray(t('support.scheduleCards')) ? t('support.scheduleCards') : [];

  rootEl.innerHTML = `
    <div class="orda-page-header">
      <div class="orda-page-header-left">
        <a href="/index.html" class="orda-back-btn" aria-label="Home">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
        </a>
        <div>
          <h1 class="orda-page-title">${escapeHtml(t('support.title'))}</h1>
          <p class="orda-page-subtitle">${escapeHtml(t('support.subtitle'))}</p>
        </div>
      </div>
    </div>

    <div class="orda-promo-banner" style="margin-bottom:24px;">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:18px;flex-wrap:wrap;">
        <div>
          <span class="orda-pill orda-pill--gold" style="margin-bottom:10px;">${escapeHtml(t('support.branchTag'))}</span>
          <h2 style="margin:6px 0 8px;font-size:24px;font-weight:700;">${escapeHtml(t('support.branchAddress'))}</h2>
          <p style="margin:0;font-size:14px;color:rgba(255,255,255,0.82);">
            ${escapeHtml(t('support.branchContacts'))}
          </p>
        </div>
        <a href="${AKTAU_MAPS_URL}" target="_blank" rel="noopener noreferrer" class="orda-btn-gold" id="sup-find-branch-btn">${escapeHtml(t('support.findMapBtn'))}</a>
      </div>
    </div>

    <section class="orda-card" id="schedule" style="margin-bottom:24px;">
      <div class="orda-card-head" style="margin-bottom:14px;">
        <div>
          <h2 class="orda-card-title" style="margin-bottom:2px;">${escapeHtml(t('support.scheduleTitle'))}</h2>
          <div style="font-size:13px;color:var(--orda-text-secondary);">${escapeHtml(t('support.scheduleSub'))}</div>
        </div>
        <span class="orda-pill orda-pill--blue">43.6812° N, 51.1691° E</span>
      </div>
      <div class="orda-schedule-grid">
        ${scheduleCards
          .map(
            (card) => `
          <div class="orda-schedule-item">
            <div style="font-weight:700;font-size:14px;color:var(--orda-text);margin-bottom:6px;">${escapeHtml(card.title)}</div>
            <div style="font-size:13px;font-weight:600;color:var(--orda-blue);margin-bottom:6px;">${escapeHtml(card.hours)}</div>
            <div style="font-size:12.5px;color:var(--orda-text-secondary);line-height:1.5;">${escapeHtml(card.note)}</div>
          </div>
        `
          )
          .join('')}
      </div>
    </section>

    ${state.tickets.length ? `
    <section class="orda-card" id="my-tickets" style="margin-bottom:24px;">
      <h2 class="orda-card-title">${escapeHtml(t('ui.myTickets'))}</h2>
      <div style="display:flex;flex-direction:column;gap:10px;">
        ${state.tickets.map((x) => `
          <div style="border:1px solid var(--orda-border);border-radius:12px;padding:12px 14px;background:var(--orda-field-bg);">
            <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:6px;">
              <strong style="font-size:13.5px;">${escapeHtml(x.id)} · ${escapeHtml(x.topic)}</strong>
              <span class="orda-pill ${(TICKET_STATUS[x.status] || TICKET_STATUS.OPEN)[1]}">${escapeHtml(t((TICKET_STATUS[x.status] || TICKET_STATUS.OPEN)[0]))}</span>
            </div>
            <div style="font-size:12px;color:var(--orda-text-muted);margin-bottom:6px;">${escapeHtml(formatDateTime(x.createdAt))}</div>
            <div style="display:flex;flex-direction:column;gap:6px;">
              ${(x.messages.length ? x.messages : [{ author: 'CLIENT', text: x.message }]).map((m) => m.author === 'ADMIN'
                ? `<div class="orda-gold-callout"><strong>${escapeHtml(t('ui.bankReply'))}:</strong> ${escapeHtml(m.text)}</div>`
                : `<div style="font-size:13px;color:var(--orda-text-secondary);"><strong>${escapeHtml(t('ui.you'))}:</strong> ${escapeHtml(m.text)}</div>`).join('')}
            </div>
            ${x.status !== 'CLOSED' ? `<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;">
              <input class="orda-input" style="flex:1;min-width:160px;height:36px;" maxlength="1000" placeholder="${escapeHtml(t('ui.addMessage'))}" data-ticket-msg="${x.dbId}" />
              <button type="button" class="orda-btn-secondary" style="height:36px;font-size:12.5px;" data-ticket-send="${x.dbId}">${escapeHtml(t('ui.send'))}</button>
            </div>` : ''}
          </div>`).join('')}
      </div>
    </section>` : ''}

    <div class="orda-grid-2" style="margin-bottom:24px;">
      <section class="orda-card">
        <h2 class="orda-card-title">${escapeHtml(t('support.writeTitle'))}</h2>

        ${state.error ? `<div class="orda-alert orda-alert--error">${escapeHtml(state.error)}</div>` : ''}

        ${
          state.lastTicket
            ? `<div class="orda-gold-callout" style="margin-bottom:16px;">
                <strong>${escapeHtml(t('support.ticketSuccess', { id: state.lastTicket.id, topic: state.lastTicket.topic }))}</strong><br/>
                ${escapeHtml(t('support.ticketOperatorNote'))}
              </div>`
            : ''
        }

        <form id="support-ticket-form" novalidate>
          <div class="orda-field">
            <label class="orda-label" for="sup-topic-select">${escapeHtml(t('support.topicLabel'))}</label>
            <select class="orda-select" id="sup-topic-select">
              ${topics.map((topic) => `<option value="${escapeHtml(topic)}">${escapeHtml(topic)}</option>`).join('')}
            </select>
          </div>

          <div class="orda-field">
            <label class="orda-label" for="sup-message-input">${escapeHtml(t('support.messageLabel'))}</label>
            <textarea class="orda-input" id="sup-message-input" style="height:112px;padding:12px 14px;resize:vertical;" placeholder="${escapeHtml(t('support.messagePlaceholder'))}"></textarea>
          </div>

          <button type="submit" class="orda-btn-primary" id="sup-submit-btn" ${state.submitting ? 'disabled' : ''}>
            ${escapeHtml(state.submitting ? t('support.submittingBtn') : t('support.submitBtn'))}
          </button>
        </form>
      </section>

      <div style="display:flex;flex-direction:column;gap:18px;">
        <section class="orda-card">
          <h2 class="orda-card-title">${escapeHtml(t('support.aboutTitle'))}</h2>
          <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;">
            ${quickCards
              .map(
                (card) => `
              <a href="${escapeHtml(card.href)}" class="orda-provider-btn">
                <div>
                  <div class="orda-provider-title">${escapeHtml(card.title)}</div>
                  <div class="orda-provider-fee">${escapeHtml(card.sub)}</div>
                </div>
                <span>→</span>
              </a>
            `
              )
              .join('')}
          </div>
        </section>

        <section class="orda-card">
          <h2 class="orda-card-title">${escapeHtml(t('support.faqTitle'))}</h2>
          <div style="display:flex;flex-direction:column;gap:10px;">
            ${faqItems
              .map(
                (item) => `
                <details style="border:1px solid var(--orda-border);border-radius:12px;padding:12px 14px;background:var(--orda-field-bg);">
                  <summary style="cursor:pointer;font-weight:600;font-size:13.5px;color:var(--orda-text);">${escapeHtml(item.q)}</summary>
                  <p style="margin:8px 0 0;font-size:13px;color:var(--orda-text-secondary);line-height:1.5;">${escapeHtml(item.a)}</p>
                </details>
              `
              )
              .join('')}
          </div>
        </section>
      </div>
    </div>
  `;

  document.querySelectorAll('[data-ticket-send]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-ticket-send');
      const input = document.querySelector(`[data-ticket-msg="${id}"]`);
      const text = (input?.value || '').trim();
      if (!text) return;
      btn.disabled = true;
      try {
        await addSupportTicketMessage(id, text);
        state.tickets = await getMySupportTickets().catch(() => state.tickets);
        renderPage();
      } catch (err) {
        showGlobalNotice(err.message);
        btn.disabled = false;
      }
    });
  });

  document.getElementById('support-ticket-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (state.submitting) return;
    const topic = document.getElementById('sup-topic-select').value;
    const message = document.getElementById('sup-message-input').value;
    state.error = '';
    state.submitting = true;
    renderPage();

    try {
      const ticket = await submitSupportTicket({ topic, message });
      state.lastTicket = ticket;
      state.tickets = await getMySupportTickets().catch(() => state.tickets);
      await refreshNotificationsBadge();
      showGlobalNotice(t('support.noticeSent', { id: ticket.id }));
    } catch (err) {
      state.error = err.message || 'Error';
    } finally {
      state.submitting = false;
      renderPage();
    }
  });
}

async function init() {
  renderShell({
    activeNavId: 'support',
    user: { fullName: '', initials: '' },
    onLanguageChange: () => renderPage(),
  });
  try {
    const user = await getCurrentUser();
    state.user = user;
    state.tickets = await getMySupportTickets().catch(() => []);
    renderPage();
    if (window.location.hash === '#schedule') {
      setTimeout(() => document.getElementById('schedule')?.scrollIntoView({ behavior: 'smooth' }), 60);
    }
  } catch (err) {
    rootEl.innerHTML = `<div class="orda-card"><div class="orda-alert orda-alert--error">${escapeHtml(err.message)}</div></div>`;
  }
}

window.addEventListener('hashchange', () => {
  if (window.location.hash === '#schedule') {
    document.getElementById('schedule')?.scrollIntoView({ behavior: 'smooth' });
  }
});

init();
