(() => {
  const TOKEN_KEY = 'piotr_cv_agent_bearer';
  const CHAT_FETCH_TIMEOUT_MS = 25000;

  const INTRO_TEXT =
    'Jestem agentem rekrutacyjnym Piotra — odpowiem na pytania zgodnie z jego zweryfikowanym CV i zrealizowanymi projektami.';
  const THINKING_LABEL = 'Analizuję profil...';
  const STARTER_CHIPS = [
    'Jakie jest doświadczenie Piotra?',
    'Które projekty działają na żywo, a które to prototypy?',
    'Jakie doświadczenie biznesowe i procesowe ma Piotr?',
    'Jaki jest jego realny stack i jak pracuje z AI?',
  ];

  let history = [];
  let busy = false;
  let activeTimers = [];

  const authView = document.getElementById('authView');
  const chatView = document.getElementById('chatView');
  const authForm = document.getElementById('authForm');
  const tokenInput = document.getElementById('tokenInput');
  const authSubmitBtn = document.getElementById('authSubmitBtn');
  const authError = document.getElementById('authError');
  const quotaBadge = document.getElementById('quotaBadge');
  const logoutBtn = document.getElementById('logoutBtn');
  const chatMessages = document.getElementById('chatMessages');
  const chatHeading = document.getElementById('chatHeading');
  const chatIntro = document.getElementById('chatIntro');
  const starterChips = document.getElementById('starterChips');
  const chatForm = document.getElementById('chatForm');
  const chatInput = document.getElementById('chatInput');
  const sendBtn = document.getElementById('sendBtn');
  const resetBtn = document.getElementById('resetBtn');
  const apiDocsBtn = document.getElementById('apiDocsBtn');
  const siteFooter = document.getElementById('siteFooter');
  const mobileMenuBtn = document.getElementById('mobileMenuBtn');
  const mobileMenuPopover = document.getElementById('mobileMenuPopover');
  const mobileQuotaItem = document.getElementById('mobileQuotaItem');
  const mobileApiBtn = document.getElementById('mobileApiBtn');
  const mobileLogoutBtn = document.getElementById('mobileLogoutBtn');
  const apiModal = document.getElementById('apiModal');
  const curlSnippet = document.getElementById('curlSnippet');
  const copyCurlBtn = document.getElementById('copyCurlBtn');

  function clearTypingTimers() {
    activeTimers.forEach(clearTimeout);
    activeTimers = [];
  }

  function getToken() {
    try {
      return sessionStorage.getItem(TOKEN_KEY) || '';
    } catch {
      return '';
    }
  }

  function setToken(tok) {
    try {
      if (tok) sessionStorage.setItem(TOKEN_KEY, tok);
      else sessionStorage.removeItem(TOKEN_KEY);
    } catch {}
  }

  function updateQuota(remaining, total) {
    if (typeof remaining === 'number' && typeof total === 'number') {
      quotaBadge.textContent = `${remaining} / ${total}`;
      quotaBadge.hidden = false;
      if (mobileQuotaItem) {
        mobileQuotaItem.textContent = `Limit: ${remaining} / ${total}`;
        mobileQuotaItem.hidden = false;
      }
    }
  }

  function scrollMessagesToBottom(force) {
    const dist = chatMessages.scrollHeight - chatMessages.scrollTop - chatMessages.clientHeight;
    if (force || dist < 96) {
      chatMessages.scrollTop = chatMessages.scrollHeight;
    }
  }

  function typeChars(el, text, charDelay = 22, charsPerTick = 2) {
    return new Promise((resolve) => {
      el.textContent = '';
      const textNode = document.createTextNode('');
      const caret = document.createElement('span');
      caret.className = 'ai-chat__caret';
      el.appendChild(textNode);
      el.appendChild(caret);

      let i = 0;
      function tick() {
        if (i >= text.length) {
          caret.remove();
          scrollMessagesToBottom(false);
          resolve();
          return;
        }
        const chunk = text.slice(i, i + charsPerTick);
        i += chunk.length;
        textNode.nodeValue += chunk;
        scrollMessagesToBottom(false);
        activeTimers.push(setTimeout(tick, charDelay));
      }
      tick();
    });
  }

  function normalizeChip(label) {
    return String(label || '')
      .toLowerCase()
      .replace(/[?!.,…:;„”"']/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function filterUnusedChips(list) {
    const used = new Set(history.filter((m) => m.role === 'user').map((m) => normalizeChip(m.content)));
    const seen = new Set();
    const out = [];
    for (const c of Array.isArray(list) ? list : []) {
      if (typeof c !== 'string' || !c.trim()) continue;
      const clean = c.trim().slice(0, 110);
      const key = normalizeChip(clean);
      if (!key || used.has(key) || seen.has(key)) continue;
      seen.add(key);
      out.push(clean);
      if (out.length >= 4) break;
    }
    return out;
  }

  function buildCurlExample() {
    const base = window.location.origin.startsWith('http')
      ? window.location.origin
      : 'https://cv.piotrsochnacki.pl';
    return `curl -X POST "${base}/api/chat" \\
  -H "Authorization: Bearer <EVAL_TOKEN>" \\
  -H "Content-Type: application/json" \\
  -d '{"message":"Jakie są mocne strony i ograniczenia Piotra?"}'`;
  }

  function renderChips(container, list) {
    container.innerHTML = '';
    const items = filterUnusedChips(list);
    items.forEach((label) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ai-chat__chip';
      btn.textContent = label;
      btn.addEventListener('click', () => {
        if (!busy) sendMessage(label);
      });
      container.appendChild(btn);
    });
  }

  function appendMsg(role, text, isError = false) {
    const el = document.createElement('div');
    el.className = `ai-chat__msg ai-chat__msg--${role}${isError ? ' ai-chat__msg--error' : ''}`;
    el.textContent = text;
    chatMessages.appendChild(el);
    scrollMessagesToBottom(true);
    return el;
  }

  function appendThinking() {
    const div = document.createElement('div');
    div.className = 'ai-chat__msg ai-chat__msg--ai ai-chat__thinking';
    div.innerHTML = `<span class="ai-chat__spinner" aria-hidden="true"></span><span>${THINKING_LABEL}</span>`;
    chatMessages.appendChild(div);
    scrollMessagesToBottom(true);
    return div;
  }

  function updateSendDisabled() {
    sendBtn.disabled = busy || !chatInput.value.trim();
  }

  function autoResize() {
    chatInput.style.height = 'auto';
    chatInput.style.height = Math.min(chatInput.scrollHeight, 130) + 'px';
  }

  function closeMobileMenu() {
    if (mobileMenuPopover) mobileMenuPopover.hidden = true;
    if (mobileMenuBtn) mobileMenuBtn.setAttribute('aria-expanded', 'false');
  }

  function showAuth(errorMessage = '') {
    clearTypingTimers();
    closeMobileMenu();
    authView.hidden = false;
    chatView.hidden = true;
    logoutBtn.hidden = true;
    quotaBadge.hidden = true;
    if (mobileLogoutBtn) mobileLogoutBtn.hidden = true;
    if (mobileQuotaItem) mobileQuotaItem.hidden = true;
    if (siteFooter) siteFooter.hidden = true;
    if (errorMessage) {
      authError.textContent = errorMessage;
      authError.hidden = false;
    } else {
      authError.hidden = true;
    }
    tokenInput.focus();
  }

  function resetChatSurface() {
    clearTypingTimers();
    history = [];
    chatView.classList.remove('is-active');
    resetBtn.hidden = true;
    chatMessages.querySelectorAll('.ai-chat__msg, .ai-chat__chips').forEach((n) => n.remove());
    chatHeading.hidden = false;
    chatIntro.hidden = false;
    chatIntro.textContent = '';
    renderChips(starterChips, STARTER_CHIPS);
    chatInput.value = '';
    autoResize();
    updateSendDisabled();
    typeChars(chatIntro, INTRO_TEXT, 24, 1);
  }

  function showChat(statusData) {
    authView.hidden = true;
    chatView.hidden = false;
    logoutBtn.hidden = false;
    if (mobileLogoutBtn) mobileLogoutBtn.hidden = false;
    authError.hidden = true;
    if (siteFooter) siteFooter.hidden = false;
    if (statusData) {
      updateQuota(statusData.remainingRequests, statusData.totalLimit);
    }
    resetChatSurface();
    chatInput.focus();
  }

  async function verifyAndEnter(token) {
    authSubmitBtn.disabled = true;
    authError.hidden = true;
    try {
      const res = await fetch('/api/status', {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setToken('');
        showAuth(data.error || `HTTP ${res.status}`);
        return false;
      }
      setToken(token);
      showChat(data);
      return true;
    } catch {
      showAuth('Błąd sieci podczas weryfikacji tokena.');
      return false;
    } finally {
      authSubmitBtn.disabled = false;
    }
  }

  async function fetchChatWithRetry(token, payload) {
    let lastRes = null;
    let lastData = null;

    for (let attempt = 0; attempt < 2; attempt++) {
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), CHAT_FETCH_TIMEOUT_MS) : null;
      try {
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
          signal: controller ? controller.signal : undefined,
        });
        const data = await res.json().catch(() => ({}));
        lastRes = res;
        lastData = data;
        // Backend already handles upstream retries and multi-model failover; do not auto-retry HTTP responses and burn extra KV quota
        return { res, data };
      } catch (err) {
        if (attempt === 1) throw err;
      } finally {
        if (timer) clearTimeout(timer);
      }
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 700));
      }
    }
    return { res: lastRes, data: lastData };
  }

  async function sendMessage(rawText) {
    const text = String(rawText || '').trim();
    const token = getToken();
    if (!text || busy || !token) return;

    busy = true;
    updateSendDisabled();
    clearTypingTimers();
    if (chatIntro) chatIntro.textContent = INTRO_TEXT;

    chatView.classList.add('is-active');
    resetBtn.hidden = false;
    starterChips.innerHTML = '';
    chatMessages.querySelectorAll('.ai-chat__chips').forEach((n) => n.remove());

    appendMsg('user', text);
    history.push({ role: 'user', content: text });
    chatInput.value = '';
    autoResize();

    const thinkingEl = appendThinking();

    try {
      const { res, data } = await fetchChatWithRetry(token, {
        messages: history.slice(-8),
      });

      thinkingEl.remove();

      if (!res) {
        appendMsg('ai', 'Błąd połączenia. Spróbuj ponownie.', true);
        return;
      }

      if (res.status === 401) {
        setToken('');
        showAuth(data?.error || 'Sesja wygasła lub nieprawidłowy token.');
        return;
      }

      if (!res.ok) {
        if (typeof data?.remainingRequests === 'number' && typeof data?.totalLimit === 'number') {
          updateQuota(data.remainingRequests, data.totalLimit);
        }
        appendMsg('ai', data?.error || `Error HTTP ${res.status}`, true);
        return;
      }

      const replyText = String(data?.reply || '').trim();
      history.push({ role: 'assistant', content: replyText });

      const aiEl = appendMsg('ai', '');
      await typeChars(aiEl, replyText, 18, 3);

      if (data?.meta) {
        updateQuota(data.meta.remainingRequests, data.meta.totalLimit);
      }

      const followups = filterUnusedChips(data?.suggestedFollowups);
      if (followups.length > 0) {
        const chipsWrap = document.createElement('div');
        chipsWrap.className = 'ai-chat__chips';
        renderChips(chipsWrap, followups);
        chatMessages.appendChild(chipsWrap);
      }
      scrollMessagesToBottom(true);
    } catch {
      thinkingEl.remove();
      appendMsg('ai', 'Błąd połączenia. Spróbuj ponownie.', true);
    } finally {
      busy = false;
      updateSendDisabled();
      chatInput.focus();
    }
  }

  authForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const tok = tokenInput.value.trim();
    if (!tok) return;
    await verifyAndEnter(tok);
    tokenInput.value = '';
  });

  chatForm.addEventListener('submit', (e) => {
    e.preventDefault();
    sendMessage(chatInput.value);
  });

  chatInput.addEventListener('input', () => {
    autoResize();
    updateSendDisabled();
  });

  chatInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage(chatInput.value);
    }
  });

  resetBtn.addEventListener('click', () => {
    if (busy) return;
    resetChatSurface();
    chatInput.focus();
  });

  logoutBtn.addEventListener('click', () => {
    setToken('');
    showAuth();
  });

  apiDocsBtn.addEventListener('click', () => {
    curlSnippet.textContent = buildCurlExample();
    apiModal.hidden = false;
  });

  if (mobileMenuBtn && mobileMenuPopover) {
    mobileMenuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = mobileMenuPopover.hidden;
      mobileMenuPopover.hidden = !willOpen;
      mobileMenuBtn.setAttribute('aria-expanded', String(willOpen));
    });

    document.addEventListener('click', (e) => {
      if (!mobileMenuPopover.hidden && !mobileMenuPopover.contains(e.target) && e.target !== mobileMenuBtn) {
        closeMobileMenu();
      }
    });
  }

  if (mobileApiBtn) {
    mobileApiBtn.addEventListener('click', () => {
      closeMobileMenu();
      curlSnippet.textContent = buildCurlExample();
      apiModal.hidden = false;
    });
  }

  if (mobileLogoutBtn) {
    mobileLogoutBtn.addEventListener('click', () => {
      closeMobileMenu();
      setToken('');
      showAuth();
    });
  }

  apiModal.querySelectorAll('[data-modal-close]').forEach((el) => {
    el.addEventListener('click', () => {
      apiModal.hidden = true;
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!apiModal.hidden) apiModal.hidden = true;
      closeMobileMenu();
    }
  });

  copyCurlBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(curlSnippet.textContent);
      const prev = copyCurlBtn.textContent;
      copyCurlBtn.textContent = 'Skopiowano!';
      setTimeout(() => {
        copyCurlBtn.textContent = prev;
      }, 1500);
    } catch {}
  });

  curlSnippet.textContent = buildCurlExample();
  const existing = getToken();
  if (existing) {
    verifyAndEnter(existing);
  } else {
    showAuth();
  }
})();
