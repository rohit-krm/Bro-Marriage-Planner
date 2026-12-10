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
  if (typeof ACTIVITY_STATE !== 'undefined') ACTIVITY_STATE.open = false;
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
  const prjMap = {};
  (APP.projects || []).forEach(p => { prjMap[p.project_id] = p.naam; });

  const prjLines = (APP.projects || []).map(p => {
    const m = projectMoneyTotals(p.project_id);
    return `- [${p.project_id}] ${p.naam} (${formatDayMon(p.tarikh) || 'no date'}): tay ${formatINR(m.budget)}, diya ${formatINR(m.paid)}, baaki ${formatINR(m.baaki)}`;
  });

  const taskLines = (APP.tasks || [])
    .filter(t => taskStage(t) !== 'Archive')
    .slice(0, 35)
    .map(t => {
      const who = resolvePersonName(t.owner_id, t.owner_name) || 'unassigned';
      const paidT = typeof taskPaidSum === 'function' ? taskPaidSum(t.task_id) : 0;
      const bud = t.budget ? `tay ${formatINR(t.budget)}, diya ${formatINR(paidT)}` : (paidT ? `diya ${formatINR(paidT)}` : '');
      return `- [${t.task_id}] ${t.kaam} | Project: ${prjMap[t.project_id] || t.project_id} | Stage: ${taskStage(t)} | Date: ${formatDayMon(t.tarikh) || 'no date'} | Who: ${who}${bud ? ' | ' + bud : ''}`;
    });

  const payLines = (APP.payments || []).slice(0, 25).map(p => {
    const by = resolvePersonName(p.paid_by, p.paid_by_name) || '—';
    return `- [${p.pay_id}] ${formatINR(p.amount)} (${formatDayMon(p.paid_on) || 'no date'}) | To: ${p.paid_to || 'kharch'} | By: ${by} | Project: ${prjMap[p.project_id] || p.project_id || 'general'}`;
  });

  const fileLines = (APP.files || []).slice(0, 30).map(f => {
    return `- [${f.file_id}] ${f.title || 'File'} | Project: ${prjMap[f.project_id] || f.project_id}${f.task_id ? ' | Task: ' + f.task_id : ''}${f.payment_id ? ' | Pay: ' + f.payment_id : ''}`;
  });

  const guestList = Array.isArray(APP.guests) ? APP.guests : [];
  const gstBaaki = guestList.filter(g => (g.status || 'Baaki') === 'Baaki').length;
  const gstSent = guestList.filter(g => g.status === 'Bheja gaya').length;
  const gstConf = guestList.filter(g => g.status === 'Confirm').length;
  const guestLines = guestList.slice(0, 35).map(g => {
    return `- [${g.guest_id}] ${g.guest_name} (${[g.city, g.side].filter(Boolean).join(', ') || 'no city'}) | Status: ${g.status || 'Baaki'}`;
  });

  return [
    `Shaadi date: ${APP.weddingDate || '2027-05-05'}`,
    `Overall Budget: tay ${formatINR(tot.budget)}, diya ${formatINR(tot.paid)}, baaki ${formatINR(tot.baaki)}`,
    prjLines.length ? `Projects:\n${prjLines.join('\n')}` : '',
    taskLines.length ? `Tasks:\n${taskLines.join('\n')}` : '',
    payLines.length ? `Payments/Hisaab:\n${payLines.join('\n')}` : '',
    fileLines.length ? `Files/Receipts:\n${fileLines.join('\n')}` : '',
    guestList.length ? `Guests Summary: Total ${guestList.length}, Baaki ${gstBaaki}, Bheja gaya ${gstSent}, Confirm ${gstConf}\nGuests:\n${guestLines.join('\n')}` : ''
  ].filter(Boolean).join('\n\n');
}

function parseAiReplyAndActions(rawText) {
  const actions = [];
  const cleanLines = [];
  const re = /^\[\[ACTION:([a-z_]+)\|([^|\]]+)\|([^\]]+)\]\]$/i;

  String(rawText || '').split(/\r?\n/).forEach(line => {
    const trimmed = line.trim();
    const m = trimmed.match(re);
    if (m) {
      actions.push({
        kind: m[1].toLowerCase(),
        targetId: m[2].trim(),
        label: m[3].trim()
      });
    } else {
      cleanLines.push(line);
    }
  });

  return {
    cleanText: cleanLines.join('\n').trim(),
    actions
  };
}

function openAiTaskSummaryModal(taskId) {
  const t = (APP.tasks || []).find(x => x.task_id === taskId);
  if (!t) return showToast('Task nahi mila');
  const prj = (APP.projects || []).find(p => p.project_id === t.project_id);
  const st = taskStage(t);
  const ownerNm = resolvePersonName(t.owner_id, t.owner_name) || '—';
  const dateTxt = t.tarikh ? (formatDayMon(t.tarikh) || formatDateIN(t.tarikh)) : 'तारीख़ तय नहीं';
  const budgetNum = t.budget != null && t.budget !== '' ? Number(t.budget) : 0;
  const paidNum = typeof taskPaidSum === 'function' ? taskPaidSum(t.task_id) : 0;
  const baakiNum = Math.max(0, budgetNum - paidNum);
  const files = typeof projectFilesFor === 'function' ? projectFilesFor(t.project_id, t.task_id) : [];

  const stBadgeCls = st === 'Ho gaya'
    ? 'tsk-st-done'
    : (st === 'Pakka' ? 'tsk-st-pakka' : (st === 'Archive' ? 'tsk-st-arch' : 'tsk-st-raay'));

  openModal(`
    <div class="inv-modal-head">
      <span class="task-page-prj" style="margin:0;">${esc(prj ? prj.naam : t.project_id)}</span>
      <button type="button" class="inv-modal-close" onclick="closeModal()" aria-label="Close">✕</button>
    </div>
    <h3 class="modal-title" style="margin-bottom:8px;">${esc(t.kaam)}</h3>

    <div class="tsk-meta-chips" style="margin-top:0; margin-bottom:10px;">
      <span class="tsk-st-chip ${stBadgeCls}">${esc(st)}</span>
      <span class="tsk-info-chip">📅 ${esc(dateTxt)}</span>
      <span class="tsk-info-chip">👤 ${esc(ownerNm)}</span>
    </div>

    ${t.note ? `<div class="tsk-note-box" style="margin-top:0; margin-bottom:10px;">${esc(t.note)}</div>` : ''}

    <div class="money-ro-grid three-cols" style="margin-bottom:10px;">
      <div class="money-ro">
        <div class="money-ro-lbl">तय</div>
        <div class="money-ro-val">${formatINR(budgetNum)}</div>
      </div>
      <div class="money-ro">
        <div class="money-ro-lbl">दिया</div>
        <div class="money-ro-val" style="color:var(--ok);">${formatINR(paidNum)}</div>
      </div>
      <div class="money-ro">
        <div class="money-ro-lbl">बाकी</div>
        <div class="money-ro-val" style="color:${baakiNum > 0 ? 'var(--no)' : 'var(--ink)'};">${formatINR(baakiNum)}</div>
      </div>
    </div>

    ${files.length ? `<div class="task-sub" style="margin-bottom:8px;">📎 संलग्न पर्चियाँ: <b>${files.length}</b></div>` : ''}

    <div class="modal-actions" style="justify-content:space-between;">
      <button type="button" class="btn-ghost" onclick="closeModal()">चैट पर रहें</button>
      <button type="button" class="btn-primary"
        onclick="closeModal(); AI_STATE.open=false; openTaskPage('${esc(t.project_id)}', '${esc(t.task_id)}', false)">टास्क खोलें ›</button>
    </div>
  `);
}

function executeAiAction(kind, encodedId, encodedLabel) {
  let id = '';
  let label = '';
  try { id = decodeURIComponent(encodedId); } catch (e) { id = encodedId; }
  try { label = decodeURIComponent(encodedLabel); } catch (e) { label = encodedLabel; }

  if (kind === 'task') {
    openAiTaskSummaryModal(id);
    return;
  }

  if (kind === 'file') {
    const f = (APP.files || []).find(x => x.file_id === id);
    if (!f) return showToast('File nahi mili');
    if (typeof openFileLightbox === 'function') openFileLightbox(f.file_id);
    return;
  }

  if (kind === 'payment') {
    const p = (APP.payments || []).find(x => x.pay_id === id);
    if (!p) return showToast('Hisaab entry nahi mili');
    if (typeof openPaymentDetailModal === 'function') openPaymentDetailModal(p.pay_id);
    return;
  }

  if (kind === 'guest') {
    const g = (APP.guests || []).find(x => x.guest_id === id);
    if (!g) return showToast('Guest nahi mila');
    if (typeof openGuestDetailModal === 'function') openGuestDetailModal(g.guest_id);
    return;
  }

  if (kind === 'add_task') {
    const prj = (APP.projects || []).find(p => p.project_id === id) || APP.projects[0];
    if (!prj) return showToast('Pehle project banayein');
    AI_STATE.open = false;
    openProject(prj.project_id, 'task');
    setTimeout(() => {
      if (typeof openAddTaskModal === 'function') {
        openAddTaskModal(encodeURIComponent(label), true);
      }
    }, 60);
    return;
  }

  if (kind === 'project') {
    const prj = (APP.projects || []).find(p => p.project_id === id);
    if (!prj) return showToast('Project nahi mila');
    AI_STATE.open = false;
    openProject(prj.project_id, 'task');
  }
}

function actionIconForKind(kind) {
  if (kind === 'file') return '🖼️';
  if (kind === 'payment') return '💰';
  if (kind === 'guest') return '📲';
  if (kind === 'add_task') return '＋';
  return '📋';
}

function formatAiReplyHtml(text) {
  return esc(text)
    .replace(/^#{1,3}\s+(.+)$/gm, '<b>$1</b>')
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/(^|[^\w])\*([^*\n]+)\*/g, '$1<b>$2</b>')
    .replace(/^\*\s+/gm, '• ')
    .replace(/\n/g, '<br>');
}

async function copyAiBubbleText(idx) {
  const m = AI_STATE.messages[idx];
  if (!m) return;
  const { cleanText } = parseAiReplyAndActions(m.text);
  if (navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(cleanText);
      showToast('Copy ho gaya');
    } catch (e) {}
  }
}

function useAiPrompt(text) {
  const inp = document.getElementById('aiInp');
  if (!inp || AI_STATE.busy || AI_STATE.credits <= 0) return;
  inp.value = text;
  autoGrowInput(inp);
  sendAiMessage();
}

function sendIconSvg() {
  return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <line x1="22" y1="2" x2="11" y2="13"></line>
    <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
  </svg>`;
}

function renderAiSaathiView() {
  ensureAiMessagesLoaded();
  const outOfCredits = AI_STATE.credits <= 0;
  const chips = !AI_STATE.messages.length && !outOfCredits ? `
    <div class="ai-starters">
      <button type="button" class="ai-chip" onclick="useAiPrompt('Is hafte kya sabse pehle niptana chahiye?')">Is hafte ki priority</button>
      <button type="button" class="ai-chip" onclick="useAiPrompt('Abhi tak ke budget ka short review do')">Budget review</button>
      <button type="button" class="ai-chip" onclick="useAiPrompt('Abhi tak kaun-kaun si parchi aur receipt upload hui hain?')">Uploaded receipts</button>
      <button type="button" class="ai-chip" onclick="useAiPrompt('Nimantran list ka abhi kya status hai?')">Guest status</button>
    </div>` : '';

  const clearBar = AI_STATE.messages.length ? `
    <div style="display:flex; justify-content:space-between; align-items:center;">
      <span class="day-sep" style="margin:0;">Aaj</span>
      <button type="button" class="btn-ghost" style="padding:5px 11px; font-size:0.76rem;" onclick="clearAiMessages()">चैट साफ़ करें</button>
    </div>` : '';

  const bubbles = AI_STATE.messages.map((m, idx) => {
    const isUser = m.role === 'user';
    const stamp = m.at ? timeLabelFromIso(m.at) : '';
    if (isUser) {
      return `
        <div class="ai-row user">
          <div class="ai-bubble user-card">
            <div>${esc(m.text)}</div>
            <div class="ai-b-foot">
              <span>${esc(stamp)}</span>
              <span style="color:#15803D; font-weight:800;">✓✓</span>
            </div>
          </div>
        </div>
      `;
    }

    const { cleanText, actions } = parseAiReplyAndActions(m.text);
    const actionBtnsHtml = actions.length ? `
      <div class="ai-act-row">
        ${actions.map(a => `
          <button type="button" class="ai-act-chip"
            onclick="executeAiAction('${esc(a.kind)}', '${encodeURIComponent(a.targetId)}', '${encodeURIComponent(a.label)}')">
            <span>${actionIconForKind(a.kind)}</span>
            <span>${esc(a.label)}</span>
            <span>›</span>
          </button>
        `).join('')}
      </div>
    ` : '';

    return `
      <div class="ai-row bot" data-ai-msg-idx="${idx}">
        <div class="ai-bubble bot-card">
          <div class="ai-bot-tag">✦ AI Saathi</div>
          <div>${formatAiReplyHtml(cleanText)}</div>
          ${actionBtnsHtml}
          <div class="ai-b-foot bot-foot">
            <button type="button" class="ai-copy-btn" onclick="copyAiBubbleText(${idx})">⧉ कॉपी करें</button>
            <span>${esc(stamp)}</span>
          </div>
        </div>
      </div>
    `;
  }).join('');

  const typing = AI_STATE.busy ? `
    <div class="ai-row bot">
      <div class="ai-bubble bot-card">
        <div class="ai-bot-tag">✦ AI Saathi</div>
        <div class="ai-typing" style="padding:4px 2px;"><span></span><span></span><span></span></div>
      </div>
    </div>` : '';

  return `
    <div class="ai-wrap">
      <div id="aiScroll" class="ai-scroll">
        <div class="ai-inner">
          ${clearBar}
          ${!AI_STATE.messages.length ? `
            <div class="ai-welcome">
              <div class="ai-welcome-title">AI Saathi</div>
              <div class="ai-welcome-sub">Kaam, hisaab, receipt khojna ya naya kaam jodna — seedha poochhein.</div>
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
          placeholder="${outOfCredits ? 'क्रेडिट 0 — कल दुबारा ट्राई करें' : 'Type here...'}"
          onfocus="onAiInputFocus()"
          oninput="autoGrowInput(this)"
          onkeydown="handleAiKey(event)"></textarea>
        <button id="aiSendBtn" type="button" class="btn-primary send-ic-btn"
          ${outOfCredits || AI_STATE.busy ? 'disabled' : ''}
          aria-label="Send"
          onclick="sendAiMessage()">${sendIconSvg()}</button>
      </div>
    </div>
  `;
}

function handleAiKey(ev) {
  if (ev.key === 'Enter' && !ev.shiftKey) {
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

  AI_STATE.messages.push({ role: 'user', text, at: new Date().toISOString() });
  saveAiMessages();
  AI_STATE.busy = true;
  renderAll();
  scrollAiBottom();
  const inpWhileBusy = document.getElementById('aiInp');
  if (inpWhileBusy && AI_STATE.credits > 0) inpWhileBusy.focus();

  let gotReply = false;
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
      AI_STATE.messages.push({ role: 'model', text: data.reply, at: new Date().toISOString() });
      saveAiMessages();
      gotReply = true;
    }
  } catch (e) {
    AI_STATE.messages.pop();
    saveAiMessages();
    showToast('Network issue — credit nahi kata');
  } finally {
    AI_STATE.busy = false;
    updateProfileUi();
    renderAll();
    if (gotReply) scrollAiToLatestAnswerTop();
    else scrollAiBottom();
    const nextInp = document.getElementById('aiInp');
    if (nextInp && AI_STATE.credits > 0) nextInp.focus();
  }
}

function onAiInputFocus() {
  scrollAiBottom();
  setTimeout(scrollAiBottom, 160);
  setTimeout(scrollAiBottom, 340);
}

function scrollAiBottom() {
  const box = document.getElementById('aiScroll');
  if (box) box.scrollTop = box.scrollHeight;
}

function scrollAiToLatestAnswerTop() {
  const box = document.getElementById('aiScroll');
  if (!box) return;
  const rows = box.querySelectorAll('.ai-row.bot');
  const lastBot = rows[rows.length - 1];
  if (!lastBot) {
    box.scrollTop = box.scrollHeight;
    return;
  }
  const topTarget = Math.max(0, lastBot.offsetTop - 16);
  box.scrollTop = topTarget;
}
