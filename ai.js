const AI_STATE = {
  open: false,
  busy: false,
  credits: 10,
  loadedUid: '',
  messages: []
};

function aiChatKey() {
  return `vivah27_ai_chat_${myUid() || 'anon'}`;
}

function ensureAiMessagesLoaded() {
  const uid = myUid() || 'anon';
  if (AI_STATE.loadedUid === uid) return;
  AI_STATE.loadedUid = uid;
  try {
    const raw = JSON.parse(localStorage.getItem(aiChatKey()) || '[]');
    AI_STATE.messages = Array.isArray(raw)
      ? raw.filter(m => m && (m.role === 'user' || m.role === 'model') && typeof m.text === 'string')
      : [];
  } catch (e) {
    AI_STATE.messages = [];
  }
}

function saveAiMessages() {
  try {
    localStorage.setItem(aiChatKey(), JSON.stringify(AI_STATE.messages.slice(-40)));
  } catch (e) {}
}

function clearAiMessages() {
  AI_STATE.messages = [];
  try { localStorage.removeItem(aiChatKey()); } catch (e) {}
  renderAll();
}

function todayIstKey() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: IST }).format(new Date());
}

function syncCreditsFromProfile(row) {
  if (!row) return;
  const today = todayIstKey();
  const stale = row.ai_credits_date && String(row.ai_credits_date).slice(0, 10) < today;
  AI_STATE.credits = stale ? 10 : Math.max(0, Number(row.ai_credits ?? 10));
}

async function refreshAiCredits() {
  const uid = myUid();
  if (!uid) return;
  const { data } = await sb
    .from('users')
    .select('ai_credits, ai_credits_date')
    .eq('id', uid)
    .maybeSingle();
  if (data) syncCreditsFromProfile(data);
  updateProfileUi();
  syncHeaderMode(getActiveProject());
}

function ensureAiMenuItem() {
  const syncBtn = document.getElementById('pmSyncBtn');
  if (!syncBtn) return null;
  let btn = document.getElementById('pmAiBtn');
  if (!btn) {
    btn = document.createElement('button');
    btn.id = 'pmAiBtn';
    btn.className = 'pm-item hidden';
    btn.innerHTML = '<span>AI Saathi</span><span class="ai-menu-pill" id="pmAiCredits">10</span>';
    btn.onclick = ev => {
      ev.stopPropagation();
      closeProfileMenu();
      openAiSaathi();
    };
    syncBtn.insertAdjacentElement('beforebegin', btn);
  }
  const pill = document.getElementById('pmAiCredits');
  if (pill) pill.innerText = String(AI_STATE.credits);
  return btn;
}

function openAiSaathi() {
  if (APP.authState !== 'ready') return;
  if (typeof ADMIN_STATE !== 'undefined') ADMIN_STATE.open = false;
  ensureAiMessagesLoaded();
  AI_STATE.open = true;
  refreshAiCredits();
  renderAll();
  scrollAiBottom();
  setTimeout(() => {
    const inp = document.getElementById('aiInp');
    if (inp && AI_STATE.credits > 0) inp.focus();
  }, 40);
}

function closeAiSaathi() {
  AI_STATE.open = false;
  renderAll();
}

function buildAiContextText() {
  const tot = overallMoneyTotals();
  const prjLines = APP.projects.slice(0, 10).map(p => {
    const m = projectMoneyTotals(p.project_id);
    return `- ${p.naam} (${formatDayMon(p.tarikh) || 'no date'}): tay ${formatINR(m.budget)}, diya ${formatINR(m.paid)}`;
  });
  const pending = approvedPendingTasks().slice(0, 10).map(t =>
    `- ${t.kaam} (${formatDayMon(t.tarikh) || 'no date'}, ${resolvePersonName(t.owner_id, t.owner_name) || 'unassigned'})`
  );
  return [
    `Shaadi date: ${APP.weddingDate || '2027-05-05'}`,
    `Budget: tay ${formatINR(tot.budget)}, diya ${formatINR(tot.paid)}, baaki ${formatINR(tot.baaki)}`,
    prjLines.length ? `Projects:\n${prjLines.join('\n')}` : '',
    pending.length ? `Pakke pending kaam:\n${pending.join('\n')}` : ''
  ].filter(Boolean).join('\n');
}

function formatAiReplyHtml(text) {
  return esc(text)
    .replace(/^#{1,3}\s+(.+)$/gm, '<b>$1</b>')
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/(^|[^\w])\*([^*\n]+)\*/g, '$1<b>$2</b>')
    .replace(/^\*\s+/gm, '• ')
    .replace(/\n/g, '<br>');
}

function useAiPrompt(text) {
  const inp = document.getElementById('aiInp');
  if (!inp || AI_STATE.busy || AI_STATE.credits <= 0) return;
  inp.value = text;
  autoGrowInput(inp);
  sendAiMessage();
}

function renderAiSaathiView() {
  ensureAiMessagesLoaded();
  const outOfCredits = AI_STATE.credits <= 0;
  const chips = !AI_STATE.messages.length && !outOfCredits ? `
    <div class="ai-starters">
      <button type="button" class="ai-chip" onclick="useAiPrompt('Is hafte kya sabse pehle niptana chahiye?')">Is hafte ki priority</button>
      <button type="button" class="ai-chip" onclick="useAiPrompt('Abhi tak ke budget ka short review do')">Budget review</button>
      <button type="button" class="ai-chip" onclick="useAiPrompt('Halwai aur tent se puchhne wale 5 zaroori sawal batao')">Vendor checklist</button>
    </div>` : '';

  const clearBar = AI_STATE.messages.length ? `
    <div style="display:flex; justify-content:flex-end;">
      <button type="button" class="btn-ghost" style="padding:5px 11px; font-size:0.78rem;" onclick="clearAiMessages()">चैट साफ़ करें</button>
    </div>` : '';

  const bubbles = AI_STATE.messages.map(m => `
    <div class="ai-row ${m.role === 'user' ? 'user' : 'bot'}">
      <div class="ai-bubble">${m.role === 'user' ? esc(m.text) : formatAiReplyHtml(m.text)}</div>
    </div>
  `).join('');

  const typing = AI_STATE.busy ? `
    <div class="ai-row bot">
      <div class="ai-bubble ai-typing"><span></span><span></span><span></span></div>
    </div>` : '';

  return `
    <div class="ai-wrap">
      <div id="aiScroll" class="ai-scroll">
        <div class="ai-inner">
          ${clearBar}
          ${!AI_STATE.messages.length ? `
            <div class="ai-welcome">
              <div class="ai-welcome-title">AI Saathi</div>
              <div class="ai-welcome-sub">Vendor negotiation, checklist, ya budget — seedha poochhein.</div>
              ${chips}
            </div>` : ''}
          ${bubbles}
          ${typing}
        </div>
      </div>
      ${outOfCredits ? `<div class="ai-exhausted">आपका क्रेडिट ख़त्म हो चुका है, कृपया कल दुबारा ट्राई करें।</div>` : ''}
      <div class="ai-bar">
        <textarea id="aiInp" class="inp chat-inp" rows="1"
          ${outOfCredits ? 'disabled' : ''}
          placeholder="${outOfCredits ? 'क्रेडिट 0 — कल दुबारा ट्राई करें' : 'Kuchh bhi poochhein...'}"
          oninput="autoGrowInput(this)"
          onkeydown="handleAiKey(event)"></textarea>
        <button id="aiSendBtn" type="button" class="btn-primary"
          ${outOfCredits || AI_STATE.busy ? 'disabled' : ''}
          onclick="sendAiMessage()">Bhejein</button>
      </div>
    </div>
  `;
}

function handleAiKey(ev) {
  const isTouch = window.matchMedia('(pointer: coarse)').matches;
  if (!isTouch && ev.key === 'Enter' && !ev.shiftKey) {
    ev.preventDefault();
    sendAiMessage();
  }
}

async function sendAiMessage() {
  ensureAiMessagesLoaded();
  if (AI_STATE.busy) return;
  if (AI_STATE.credits <= 0) {
    return showToast('आपका क्रेडिट ख़त्म हो चुका है, कृपया कल दुबारा ट्राई करें।');
  }
  const inp = document.getElementById('aiInp');
  const text = (inp && inp.value || '').trim();
  if (!text) return;

  AI_STATE.messages.push({ role: 'user', text });
  saveAiMessages();
  AI_STATE.busy = true;
  renderAll();
  scrollAiBottom();

  try {
    const token = APP.session && APP.session.access_token;
    const res = await fetch('/api/ai', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token || ''}`
      },
      body: JSON.stringify({
        history: AI_STATE.messages.slice(-10),
        context: buildAiContextText()
      })
    });
    const data = await res.json().catch(() => ({}));
    if (typeof data.credits === 'number') AI_STATE.credits = Math.max(0, data.credits);

    if (!res.ok) {
      AI_STATE.messages.pop();
      saveAiMessages();
      showToast(data.error || 'Jawab nahi mil paaya');
    } else {
      AI_STATE.messages.push({ role: 'model', text: data.reply });
      saveAiMessages();
    }
  } catch (e) {
    AI_STATE.messages.pop();
    saveAiMessages();
    showToast('Network issue — credit nahi kata');
  } finally {
    AI_STATE.busy = false;
    updateProfileUi();
    renderAll();
    scrollAiBottom();
    const nextInp = document.getElementById('aiInp');
    if (nextInp && AI_STATE.credits > 0) nextInp.focus();
  }
}

function scrollAiBottom() {
  const box = document.getElementById('aiScroll');
  if (box) box.scrollTop = box.scrollHeight;
}
