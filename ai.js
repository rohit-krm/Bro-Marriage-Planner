const AI_STATE = {
  open: false,
  busy: false,
  credits: 10,
  loadedUid: '',
  messages: [],
  reportCache: {} // in-memory Blob URLs per message index
};

const AI_RETENTION_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

function aiChatKey() {
  return `vivah27_ai_chat_${myUid() || 'anon'}`;
}

function pruneOldAiMessages(list) {
  const cutoff = Date.now() - AI_RETENTION_MS;
  return (Array.isArray(list) ? list : []).filter(m => {
    if (!m || (m.role !== 'user' && m.role !== 'model') || typeof m.text !== 'string') return false;
    if (!m.at) return true;
    const ts = Date.parse(m.at);
    return isNaN(ts) || ts >= cutoff;
  });
}

function ensureAiMessagesLoaded() {
  const uid = myUid() || 'anon';
  if (AI_STATE.loadedUid === uid) return;
  AI_STATE.loadedUid = uid;
  try {
    const raw = JSON.parse(localStorage.getItem(aiChatKey()) || '[]');
    const pruned = pruneOldAiMessages(raw);
    AI_STATE.messages = pruned.slice(-40);
    if (pruned.length !== (Array.isArray(raw) ? raw.length : 0)) {
      saveAiMessages();
    }
  } catch (e) {
    AI_STATE.messages = [];
  }
}

function saveAiMessages() {
  try {
    const pruned = pruneOldAiMessages(AI_STATE.messages).slice(-40);
    AI_STATE.messages = pruned;
    const rawStr = JSON.stringify(pruned);
    if (rawStr.length > 450000) {
      localStorage.setItem(aiChatKey(), JSON.stringify(pruned.slice(-16)));
    } else {
      localStorage.setItem(aiChatKey(), rawStr);
    }
  } catch (e) {}
}

function clearAiMessages() {
  Object.values(AI_STATE.reportCache).forEach(entry => {
    if (entry && entry.url) {
      try { URL.revokeObjectURL(entry.url); } catch (e) {}
    }
  });
  AI_STATE.reportCache = {};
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
  const base = stale ? 10 : Math.max(0, Number(row.ai_credits ?? 10));
  const bonus = stale ? 0 : Math.max(0, Number(row.bonus_credits ?? 0));
  AI_STATE.credits = base + bonus;
}

async function refreshAiCredits() {
  const uid = myUid();
  if (!uid) return;
  try {
    const { data: rpcData, error: rpcErr } = await sb.rpc('sync_user_ai_credits', { p_uid: uid });
    if (!rpcErr && Array.isArray(rpcData) && rpcData[0]) {
      syncCreditsFromProfile(rpcData[0]);
      if (APP.profile) Object.assign(APP.profile, rpcData[0]);
      updateProfileUi();
      syncHeaderMode(getActiveProject());
      return;
    }
  } catch (e) {}

  const { data } = await sb
    .from('users')
    .select('ai_credits, bonus_credits, ai_credits_date')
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
  if (typeof canUseAiSaathi === 'function' && !canUseAiSaathi()) {
    return showToast('Aapko AI Saathi chat ki anumati nahi hai');
  }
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

// ==========================================
// 1. TOKEN-OPTIMIZED & DETERMINISTIC CONTEXT BUILDER
// ==========================================
function buildEarlierChatSummary() {
  if (AI_STATE.messages.length <= 6) return '';
  const older = AI_STATE.messages.slice(-14, -6);
  return older.map(m => {
    const clean = parseAiReplyAndActions(m.text).cleanText.replace(/\s+/g, ' ').trim();
    const who = m.role === 'user' ? 'User' : 'AI';
    return `${who}: ${clean.slice(0, 95)}${clean.length > 95 ? '…' : ''}`;
  }).join(' | ');
}

function buildAiContextText(latestQuery) {
  const q = String(latestQuery || '').toLowerCase();
  const limited = typeof isLimitedUser === 'function' && isLimitedUser();
  const visPrjs = typeof visibleProjectsList === 'function' ? visibleProjectsList() : (APP.projects || []);
  const visTsks = typeof visibleTasksList === 'function' ? visibleTasksList() : (APP.tasks || []);
  const visPrjIds = new Set(visPrjs.map(p => p.project_id));
  const visTskIds = new Set(visTsks.map(t => t.task_id));

  const visPayments = limited
    ? (APP.payments || []).filter(p => (p.project_id && visPrjIds.has(p.project_id)) || (p.task_id && visTskIds.has(p.task_id)))
    : (APP.payments || []);
  const visFiles = limited
    ? (APP.files || []).filter(f => f.project_id && visPrjIds.has(f.project_id))
    : (APP.files || []);

  const tot = overallMoneyTotals();
  const prjMap = {};
  visPrjs.forEach(p => { prjMap[p.project_id] = p.naam; });

  const prjLines = visPrjs.map(p => {
    const m = projectMoneyTotals(p.project_id);
    return `- [${p.project_id}] ${p.naam} (${formatDayMon(p.tarikh) || 'no date'}): tay ${formatINR(m.budget)}, diya ${formatINR(m.paid)}, baaki ${formatINR(m.baaki)}`;
  });

  const paidByPerson = {};
  const paidByDate = {};
  visPayments.forEach(p => {
    const by = resolvePersonName(p.paid_by, p.paid_by_name) || 'Other';
    paidByPerson[by] = (paidByPerson[by] || 0) + (Number(p.amount) || 0);
    const dk = formatDayMon(p.paid_on) || p.paid_on || 'no-date';
    paidByDate[dk] = (paidByDate[dk] || 0) + (Number(p.amount) || 0);
  });
  const personSumLine = Object.entries(paidByPerson)
    .map(([k, v]) => `${k}: ${formatINR(v)}`)
    .join(', ');
  const dateSumLine = Object.entries(paidByDate)
    .slice(0, 15)
    .map(([k, v]) => `${k}: ${formatINR(v)}`)
    .join(', ');

  const tokens = q.split(/\s+/).filter(w => w.length >= 2);
  const scoreMatch = hay => {
    if (!tokens.length) return 0;
    const low = hay.toLowerCase();
    return tokens.reduce((acc, w) => acc + (low.includes(w) ? 1 : 0), 0);
  };

  const activeTasks = visTsks.filter(t => taskStage(t) !== 'Archive');
  const sortedTasks = activeTasks.slice().sort((a, b) => {
    const sa = scoreMatch(`${a.kaam} ${prjMap[a.project_id] || ''} ${a.tarikh || ''} ${a.note || ''}`);
    const sbScore = scoreMatch(`${b.kaam} ${prjMap[b.project_id] || ''} ${b.tarikh || ''} ${b.note || ''}`);
    return sbScore - sa;
  });

  const taskLines = sortedTasks.slice(0, 30).map(t => {
    const who = resolvePersonName(t.owner_id, t.owner_name) || 'unassigned';
    const paidT = typeof taskPaidSum === 'function' ? taskPaidSum(t.task_id) : 0;
    const stLbl = typeof stageDisplayLabel === 'function' ? stageDisplayLabel(taskStage(t)) : taskStage(t);
    const ov = (typeof isTaskOverdue === 'function' && isTaskOverdue(t)) ? ' [OVERDUE]' : '';
    const bud = t.budget ? `tay ${formatINR(t.budget)}, diya ${formatINR(paidT)}` : (paidT ? `diya ${formatINR(paidT)}` : '');
    return `- [${t.task_id}] ${t.kaam} | Prj: ${prjMap[t.project_id] || t.project_id} | Status: ${stLbl}${ov} | Date: ${formatDayMon(t.tarikh) || 'no date'} | Who: ${who}${bud ? ' | ' + bud : ''}`;
  });

  const sortedPays = visPayments.slice().sort((a, b) => {
    const sa = scoreMatch(`${a.paid_to || ''} ${a.paid_on || ''} ${prjMap[a.project_id] || ''}`);
    const sbScore = scoreMatch(`${b.paid_to || ''} ${b.paid_on || ''} ${prjMap[b.project_id] || ''}`);
    return sbScore - sa;
  });

  const payLines = sortedPays.slice(0, 25).map(p => {
    const by = resolvePersonName(p.paid_by, p.paid_by_name) || '—';
    return `- [${p.pay_id}] ${formatINR(p.amount)} (${formatDayMon(p.paid_on) || 'no date'}) | To: ${p.paid_to || 'kharch'} | By: ${by} | Prj: ${prjMap[p.project_id] || p.project_id || 'general'}`;
  });

  const fileLines = visFiles.slice(0, 20).map(f => {
    return `- [${f.file_id}] ${f.title || 'File'} | Prj: ${prjMap[f.project_id] || f.project_id}${f.task_id ? ' | Task: ' + f.task_id : ''}${f.payment_id ? ' | Pay: ' + f.payment_id : ''}`;
  });

  const guestList = (!limited && Array.isArray(APP.guests)) ? APP.guests : [];
  const gstBaaki = guestList.filter(g => (g.status || 'Baaki') === 'Baaki').length;
  const gstSent = guestList.filter(g => g.status === 'Bheja gaya').length;
  const gstConf = guestList.filter(g => g.status === 'Confirm').length;
  const guestLines = guestList.slice(0, 20).map(g => {
    return `- [${g.guest_id}] ${g.guest_name} (${[g.city, g.side].filter(Boolean).join(', ') || 'no city'}) | Status: ${g.status || 'Baaki'}`;
  });

  return [
    `Today IST: ${todayIstKey()} | Shaadi Date: ${APP.weddingDate || '2027-05-05'}`,
    `Exact Overall Budget: Tay ${formatINR(tot.budget)}, Diya ${formatINR(tot.paid)}, Baaki ${formatINR(tot.baaki)}`,
    personSumLine ? `Exact Diya By Person: ${personSumLine}` : '',
    dateSumLine ? `Exact Diya By Date: ${dateSumLine}` : '',
    prjLines.length ? `Projects:\n${prjLines.join('\n')}` : '',
    taskLines.length ? `Tasks (${activeTasks.length} total):\n${taskLines.join('\n')}` : '',
    payLines.length ? `Payments (${(APP.payments || []).length} total):\n${payLines.join('\n')}` : '',
    fileLines.length ? `Files/Receipts (${(APP.files || []).length} total):\n${fileLines.join('\n')}` : '',
    guestList.length ? `Guests: Total ${guestList.length}, Baaki ${gstBaaki}, Bheja gaya ${gstSent}, Confirm ${gstConf}\n${guestLines.join('\n')}` : ''
  ].filter(Boolean).join('\n\n');
}

// ==========================================
// 2. PARSE ACTION CHIPS, REPORT TAG & SAVE_NOTE TAG
// ==========================================
function parseAiReplyAndActions(rawText) {
  const actions = [];
  const navActions = [];
  let reportSpec = null;
  let saveNoteSpec = null;
  const cleanLines = [];

  const actRe = /^\[\[ACTION:([a-z_]+)\|([^|\]]+)\|([^\]]+)\]\]$/i;
  const navRe = /^\[\[NAV:([a-z_]+)\|([^\]]+)\]\]$/i;
  const repRe = /^\[\[REPORT:(\{.+\})\]\]$/i;
  const noteRe = /^\[\[SAVE_NOTE:(\{.+\})\]\]$/i;

  String(rawText || '').split(/\r?\n/).forEach(line => {
    const trimmed = line.trim();
    const mAct = trimmed.match(actRe);
    if (mAct) {
      actions.push({
        kind: mAct[1].toLowerCase(),
        targetId: mAct[2].trim(),
        label: mAct[3].trim()
      });
      return;
    }
    const mNav = trimmed.match(navRe);
    if (mNav) {
      navActions.push({
        target: mNav[1].toLowerCase().trim(),
        label: mNav[2].trim()
      });
      return;
    }
    const mRep = trimmed.match(repRe);
    if (mRep) {
      try { reportSpec = JSON.parse(mRep[1]); } catch (e) {}
      return;
    }
    const mNote = trimmed.match(noteRe);
    if (mNote) {
      try { saveNoteSpec = JSON.parse(mNote[1]); } catch (e) {}
      return;
    }
    cleanLines.push(line);
  });

  return {
    cleanText: cleanLines.join('\n').trim(),
    actions,
    navActions,
    reportSpec,
    saveNoteSpec
  };
}

function openAiNavDialog(target, encodedLabel) {
  let label = '';
  try { label = decodeURIComponent(encodedLabel); } catch (e) { label = encodedLabel; }
  const t = String(target || '').toLowerCase();

  let title = 'Section kholein';
  let desc = 'Click below to jump directly to the full list.';
  let cta = 'Open List ›';
  if (t === 'hisaab') {
    title = 'Hisaab & Budget List';
    desc = 'Click here to open all Hisaab list with project-wise and date-wise transactions.';
    cta = 'Open All Hisaab List ›';
  } else if (t === 'kaam') {
    title = 'All Kaam (Tasks) List';
    desc = 'Click here to open the complete To Do & Pending tasks list.';
    cta = 'Open All Kaam List ›';
  } else if (t === 'projects') {
    title = 'All Projects';
    desc = 'Click here to view all wedding projects and progress.';
    cta = 'Open Projects ›';
  } else if (t === 'guests') {
    title = 'Nimantran (Guest) List';
    desc = 'Click here to open the full invitation list.';
    cta = 'Open Nimantran List ›';
  }

  openModal(`
    <div class="inv-modal-head">
      <h3 class="modal-title" style="margin:0;">${esc(label || title)}</h3>
      <button type="button" class="inv-modal-close" onclick="closeModal()" aria-label="Close">✕</button>
    </div>
    <div class="task-sub" style="margin:6px 0 14px; line-height:1.5;">${esc(desc)}</div>
    <div class="modal-actions" style="justify-content:space-between;">
      <button type="button" class="btn-ghost" onclick="closeModal()">Chat par rahein</button>
      <button type="button" class="btn-primary" onclick="executeAiNavJump('${esc(t)}')">${esc(cta)}</button>
    </div>
  `);
}

function executeAiNavJump(target) {
  closeModal();
  AI_STATE.open = false;
  const t = String(target || '').toLowerCase();
  if (t === 'hisaab') {
    switchHomeTab('hisaab');
  } else if (t === 'kaam') {
    APP.kaamViewMode = 'tasks';
    switchHomeTab('kaam');
  } else if (t === 'guests') {
    APP.kaamViewMode = 'guests';
    switchHomeTab('kaam');
  } else {
    switchHomeTab('projects');
  }
}

// ==========================================
// 3. CRISP FULL-BLEED IN-CHAT IMAGE / PDF REPORT RENDERER
// ==========================================
function buildAiReportHtml(spec) {
  const isSquare = String(spec.shape || '').toLowerCase() === 'square';
  const widthPx = isSquare ? 600 : 680;
  const minHeightCss = isSquare ? 'min-height:600px;' : '';
  const metrics = Array.isArray(spec.metrics) ? spec.metrics.slice(0, 4) : [];
  const headers = Array.isArray(spec.headers) ? spec.headers : [];
  const rows = Array.isArray(spec.rows) ? spec.rows.slice(0, 14) : [];

  const metricCells = metrics.map(m => `
    <div style="background:#FFF8F1; border:1px solid #EBD9C5; border-radius:10px; padding:10px 12px; min-width:0;">
      <div style="font-size:12px; font-weight:700; color:#5B6270;">${esc(m.label || '')}</div>
      <div style="font-size:17px; font-weight:800; color:#881337; margin-top:3px; word-break:break-word;">${esc(m.value || '')}</div>
    </div>
  `).join('');

  const thHtml = headers.map((h, i) => `
    <th style="padding:9px 11px; text-align:${i === headers.length - 1 ? 'right' : 'left'}; font-size:12px; font-weight:800; color:#5B6270; border-bottom:1.5px solid #E4DFD7; background:#FAF8F5;">${esc(h)}</th>
  `).join('');

  const trHtml = rows.map(r => {
    const cells = Array.isArray(r) ? r : [String(r)];
    return `
      <tr>
        ${cells.map((c, i) => `
          <td style="padding:9px 11px; text-align:${i === cells.length - 1 ? 'right' : 'left'}; font-size:13px; font-weight:${i === cells.length - 1 ? '800' : '600'}; color:#18181B; border-bottom:1px solid #EFECE6;">${esc(c)}</td>
        `).join('')}
      </tr>
    `;
  }).join('');

  return `
    <div id="aiRepRenderRoot" style="width:${widthPx}px; ${minHeightCss} margin:0; background:#FFFFFF; color:#18181B; font-family:'Plus Jakarta Sans',system-ui,sans-serif; padding:22px; box-sizing:border-box; display:flex; flex-direction:column; justify-content:space-between; border:2px solid #881337;">
      <div>
        <div style="background:linear-gradient(135deg,#680D28 0%,#9E1F3B 60%,#C97A16 100%); color:#FFFFFF; border-radius:14px; padding:16px 18px; margin-bottom:14px;">
          <div style="font-size:11px; font-weight:700; opacity:0.9; letter-spacing:0.04em;">${esc(APP.appName || 'VIVAH 2027')} · AI SAATHI</div>
          <div style="font-size:21px; font-weight:800; margin-top:4px; line-height:1.25;">${esc(spec.title || 'Summary Report')}</div>
          ${spec.subtitle ? `<div style="font-size:13px; opacity:0.92; margin-top:4px;">${esc(spec.subtitle)}</div>` : ''}
        </div>

        ${metrics.length ? `
          <div style="display:grid; grid-template-columns:repeat(${Math.min(3, metrics.length)}, 1fr); gap:8px; margin-bottom:14px;">
            ${metricCells}
          </div>
        ` : ''}

        ${rows.length ? `
          <table style="width:100%; border-collapse:collapse; border:1px solid #E4DFD7; border-radius:10px; overflow:hidden;">
            ${headers.length ? `<thead><tr>${thHtml}</tr></thead>` : ''}
            <tbody>${trHtml}</tbody>
          </table>
        ` : ''}
      </div>

      <div style="margin-top:16px; padding-top:10px; border-top:1px dashed #E4DFD7; display:flex; justify-content:space-between; font-size:12px; color:#5B6270; font-weight:700;">
        <span>${esc(spec.footer || 'Vivah 2027 · Family Planner')}</span>
        <span>${esc(formatDateIN(todayIstKey()))}</span>
      </div>
    </div>
  `;
}

async function generateAiReportAsset(msgIdx, spec) {
  if (!spec || AI_STATE.reportCache[msgIdx]?.busy || AI_STATE.reportCache[msgIdx]?.url) return;
  AI_STATE.reportCache[msgIdx] = { busy: true };

  if (typeof loadHtml2PdfLib !== 'function') {
    AI_STATE.reportCache[msgIdx] = { error: true };
    return;
  }

  let host = null;
  try {
    const html2pdf = await loadHtml2PdfLib();
    const isPdf = String(spec.format || '').toLowerCase() === 'pdf';
    const isSquare = String(spec.shape || '').toLowerCase() === 'square';
    const widthPx = isSquare ? 600 : 680;

    // Place at (0,0) behind app UI so html2canvas captures exact full width with zero left-offset clipping
    host = document.createElement('div');
    host.style.cssText = `position:fixed; left:0; top:0; width:${widthPx}px; margin:0; padding:0; z-index:-1; pointer-events:none; background:#FFFFFF;`;
    host.innerHTML = buildAiReportHtml(spec);
    document.body.appendChild(host);

    const rootEl = host.querySelector('#aiRepRenderRoot');

    if (isPdf) {
      const pdfBlob = await html2pdf().set({
        margin: [8, 8, 8, 8],
        filename: 'report.pdf',
        image: { type: 'jpeg', quality: 0.96 },
        html2canvas: {
          scale: 2, x: 0, y: 0, scrollX: 0, scrollY: 0,
          width: widthPx, windowWidth: widthPx, useCORS: true, logging: false, backgroundColor: '#FFFFFF'
        },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
      }).from(rootEl).outputPdf('blob');

      host.remove();
      host = null;
      const url = URL.createObjectURL(pdfBlob);
      AI_STATE.reportCache[msgIdx] = {
        url,
        blob: pdfBlob,
        isPdf: true,
        filename: `Vivah2027_Report_${Date.now()}.pdf`
      };
    } else {
      const canvas = await html2pdf().set({
        html2canvas: {
          scale: 2, x: 0, y: 0, scrollX: 0, scrollY: 0,
          width: widthPx, windowWidth: widthPx, useCORS: true, logging: false, backgroundColor: '#FFFFFF'
        }
      }).from(rootEl).toCanvas().get('canvas');

      const pngBlob = await new Promise(res => canvas.toBlob(b => res(b), 'image/png'));
      host.remove();
      host = null;
      const url = URL.createObjectURL(pngBlob);
      AI_STATE.reportCache[msgIdx] = {
        url,
        blob: pngBlob,
        isPdf: false,
        filename: `Vivah2027_Report_${Date.now()}.png`
      };
    }

    if (AI_STATE.open) {
      const aiBox = document.getElementById('aiScroll');
      const prevTop = aiBox ? aiBox.scrollTop : 0;
      renderAll();
      // Preserve exact scroll position on the newly generated card without jumping back up
      const nextBox = document.getElementById('aiScroll');
      if (nextBox) {
        if (msgIdx === AI_STATE.messages.length - 1) scrollAiToLatestAnswerTop();
        else nextBox.scrollTop = prevTop;
      }
    }
  } catch (e) {
    if (host) host.remove();
    AI_STATE.reportCache[msgIdx] = { error: true };
    if (AI_STATE.open) renderAll();
  }
}

async function downloadOrShareAiReport(msgIdx, shareMode) {
  const entry = AI_STATE.reportCache[msgIdx];
  if (!entry || !entry.blob) return showToast('Report taiyar ho rahi hai...');

  if (shareMode && navigator.share && navigator.canShare) {
    try {
      const fileObj = new File([entry.blob], entry.filename, {
        type: entry.isPdf ? 'application/pdf' : 'image/png'
      });
      if (navigator.canShare({ files: [fileObj] })) {
        await navigator.share({ files: [fileObj], title: 'Vivah 2027 Report' });
        return;
      }
    } catch (e) {}
  }

  const a = document.createElement('a');
  a.href = entry.url;
  a.download = entry.filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  showToast('Download shuru ho gaya');
}

// ==========================================
// 4. SAVE AI CONCLUSION AS PROJECT NOTE (WITHOUT JUMPING SCROLL)
// ==========================================
async function saveAiSuggestedNote(msgIdx) {
  const m = AI_STATE.messages[msgIdx];
  if (!m) return;
  const { saveNoteSpec } = parseAiReplyAndActions(m.text);
  if (!saveNoteSpec) return;

  const pid = saveNoteSpec.project_id && APP.projects.some(p => p.project_id === saveNoteSpec.project_id)
    ? saveNoteSpec.project_id
    : (APP.projects[0] && APP.projects[0].project_id);
  if (!pid) return showToast('Koi project nahi mila');

  const prj = APP.projects.find(p => p.project_id === pid);
  const stamp = `${formatDateIN(todayIstKey())} · ${timeLabelFromIso(new Date().toISOString())}`;
  const title = String(saveNoteSpec.title || 'AI Saathi Summary').trim();
  const body = `${String(saveNoteSpec.body || '').trim()}\n\n— AI Saathi charcha (${stamp})`;

  const newId = nextCode(allNotesFlat(), 'note_id', 'NTE-', 2);
  const who = firstName(APP.profile && APP.profile.name);
  const row = {
    note_id: newId,
    project_id: pid,
    title,
    body,
    pinned: false,
    updated_by: myUid() || null,
    updated_by_name: who
  };

  const { error } = await sb.from('notes').insert(row);
  if (error) return showToast('Note save nahi hua: ' + (error.message || 'error'));

  if (typeof upsertNoteLocal === 'function') {
    upsertNoteLocal({ ...row, updated_at: new Date().toISOString() });
  }
  m.noteSavedPrj = prj ? prj.naam : pid;
  saveAiMessages();
  saveCache();

  // Preserve current scroll position so chat does not jump to earlier messages
  const box = document.getElementById('aiScroll');
  const savedScroll = box ? box.scrollTop : 0;
  renderAll();
  const nextBox = document.getElementById('aiScroll');
  if (nextBox) nextBox.scrollTop = savedScroll;

  showToast(`"${prj ? prj.naam : pid}" ke Notes mein save ho gaya`);
}

// ==========================================
// 5. ACTION HANDLERS & UI RENDERING
// ==========================================
function openAiTaskSummaryModal(taskId) {
  const t = (APP.tasks || []).find(x => x.task_id === taskId);
  if (!t) return showToast('Task nahi mila');
  const prj = (APP.projects || []).find(p => p.project_id === t.project_id);
  const st = taskStage(t);
  const stLbl = typeof stageDisplayLabel === 'function' ? stageDisplayLabel(st) : st;
  const ownerNm = resolvePersonName(t.owner_id, t.owner_name) || '—';
  const dateTxt = t.tarikh ? (formatDayMon(t.tarikh) || formatDateIN(t.tarikh)) : 'Tarikh tay nahi';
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
      <span class="tsk-st-chip ${stBadgeCls}">${esc(stLbl)}</span>
      <span class="tsk-info-chip">📅 ${esc(dateTxt)}</span>
      <span class="tsk-info-chip">👤 ${esc(ownerNm)}</span>
    </div>

    ${t.note ? `<div class="tsk-note-box" style="margin-top:0; margin-bottom:10px;">${esc(t.note)}</div>` : ''}

    <div class="money-ro-grid three-cols" style="margin-bottom:10px;">
      <div class="money-ro">
        <div class="money-ro-lbl">Tay</div>
        <div class="money-ro-val">${formatINR(budgetNum)}</div>
      </div>
      <div class="money-ro">
        <div class="money-ro-lbl">Diya</div>
        <div class="money-ro-val" style="color:var(--ok);">${formatINR(paidNum)}</div>
      </div>
      <div class="money-ro">
        <div class="money-ro-lbl">Baaki</div>
        <div class="money-ro-val" style="color:${baakiNum > 0 ? 'var(--no)' : 'var(--ink)'};">${formatINR(baakiNum)}</div>
      </div>
    </div>

    ${files.length ? `<div class="task-sub" style="margin-bottom:8px;">📎 Sanlagn parchiyan: <b>${files.length}</b></div>` : ''}

    <div class="modal-actions" style="justify-content:space-between;">
      <button type="button" class="btn-ghost" onclick="closeModal()">Chat par rahein</button>
      <button type="button" class="btn-primary"
        onclick="closeModal(); AI_STATE.open=false; openTaskPage('${esc(t.project_id)}', '${esc(t.task_id)}', false)">Task kholein ›</button>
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
  const lines = String(text || '').split(/\r?\n/);
  const out = [];
  let i = 0;

  const isPipeRow = s => (s.match(/\|/g) || []).length >= 2;
  const isSepRow = s => /^[\s|:-]+$/.test(s) && s.includes('-');
  const parseCells = row => row.replace(/^\||\|$/g, '').split('|').map(c => c.trim());

  while (i < lines.length) {
    const cur = lines[i].trim();
    const nxt = (lines[i + 1] || '').trim();
    if (isPipeRow(cur) && isSepRow(nxt)) {
      const headers = parseCells(cur);
      i += 2;
      const bodyRows = [];
      while (i < lines.length && isPipeRow(lines[i].trim())) {
        bodyRows.push(parseCells(lines[i].trim()));
        i++;
      }
      const ths = headers.map((h, idx) =>
        `<th style="text-align:${idx === headers.length - 1 ? 'right' : 'left'};">${esc(h)}</th>`
      ).join('');
      const fmtCell = raw => esc(raw || '—')
        .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
        .replace(/(^|[^\w])\*([^*\n]+)\*/g, '$1<b>$2</b>');
      const trs = bodyRows.map(r => `
        <tr>${headers.map((_, idx) =>
          `<td class="${idx === 0 ? 'ai-tbl-first' : ''}" style="text-align:${idx === headers.length - 1 ? 'right' : 'left'};">${fmtCell(r[idx])}</td>`
        ).join('')}</tr>
      `).join('');
      out.push(`<div class="ai-md-tbl-wrap"><table class="ai-md-tbl"><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table></div>`);
      continue;
    }

    const formattedLine = esc(lines[i])
      .replace(/^#{1,3}\s+(.+)$/, '<div class="ai-sec-hd">$1</div>')
      .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
      .replace(/(^|[^\w])\*([^*\n]+)\*/g, '$1<b>$2</b>')
      .replace(/^[-*]\s+/, '• ');
    out.push(formattedLine);
    i++;
  }

  return out.join('<br>').replace(/(<br>)+(<div class="ai-md-tbl-wrap">)/g, '$2').replace(/(<\/div>)(<br>)+/g, '$1');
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

function downloadIconSvg() {
  return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
    <polyline points="7 10 12 15 17 10"></polyline>
    <line x1="12" y1="15" x2="12" y2="3"></line>
  </svg>`;
}

function renderAiReportCardHtml(idx, spec) {
  if (!spec) return '';
  const cached = AI_STATE.reportCache[idx];
  if (!cached) {
    setTimeout(() => generateAiReportAsset(idx, spec), 30);
    return `<div class="ai-rep-box"><span class="mini-spin"></span><span>Report card ban raha hai...</span></div>`;
  }
  if (cached.busy) {
    return `<div class="ai-rep-box"><span class="mini-spin"></span><span>Report card ban raha hai...</span></div>`;
  }
  if (cached.error || !cached.url) {
    return `<div class="ai-rep-box" style="color:var(--no);">Report generate nahi ho payi.</div>`;
  }

  const shareSvg = typeof shareIconSvg === 'function' ? shareIconSvg() : '↗';
  return `
    <div class="ai-rep-card">
      ${cached.isPdf
        ? `<div class="ai-rep-pdf-badge">📄 ${esc(spec.title || 'Report.pdf')} (A4 PDF)</div>`
        : `<img src="${esc(cached.url)}" alt="${esc(spec.title || 'Report')}" class="ai-rep-img" onclick="window.open('${esc(cached.url)}','_blank')" />`}
      <div class="ai-rep-actions">
        <button type="button" class="ai-rep-ic-btn" onclick="downloadOrShareAiReport(${idx}, false)" title="Download" aria-label="Download">${downloadIconSvg()}</button>
        <button type="button" class="ai-rep-ic-btn" onclick="downloadOrShareAiReport(${idx}, true)" title="Share" aria-label="Share">${shareSvg}</button>
      </div>
    </div>
  `;
}

function renderAiSaathiView() {
  ensureAiMessagesLoaded();
  const outOfCredits = AI_STATE.credits <= 0;
  const chips = !AI_STATE.messages.length && !outOfCredits ? `
    <div class="ai-starters">
      <button type="button" class="ai-chip" onclick="useAiPrompt('Is hafte kya sabse pehle niptana chahiye?')">Is hafte ki priority</button>
      <button type="button" class="ai-chip" onclick="useAiPrompt('Sare hisaab ka ek square image report bana ke do')">Hisaab Square Image</button>
      <button type="button" class="ai-chip" onclick="useAiPrompt('Abhi tak kaun-kaun si parchi aur receipt upload hui hain?')">Uploaded receipts</button>
      <button type="button" class="ai-chip" onclick="useAiPrompt('Nimantran list ka abhi kya status hai?')">Guest status</button>
    </div>` : '';

  const clearBar = AI_STATE.messages.length ? `
    <div style="display:flex; justify-content:space-between; align-items:center;">
      <span class="day-sep" style="margin:0;">Aaj · 30 din auto-clean</span>
      <button type="button" class="btn-ghost" style="padding:5px 11px; font-size:0.76rem;" onclick="clearAiMessages()">Chat saaf karein</button>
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

    const { cleanText, actions, navActions, reportSpec, saveNoteSpec } = parseAiReplyAndActions(m.text);
    const reportHtml = renderAiReportCardHtml(idx, reportSpec);

    const navBtnsHtml = navActions.length ? `
      <div class="ai-act-row">
        ${navActions.map(n => `
          <button type="button" class="ai-nav-chip"
            onclick="openAiNavDialog('${esc(n.target)}', '${encodeURIComponent(n.label)}')">
            <span>📂</span>
            <span>${esc(n.label)}</span>
            <span>›</span>
          </button>
        `).join('')}
      </div>
    ` : '';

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

    const noteSuggestHtml = saveNoteSpec ? `
      <div class="ai-act-row">
        ${m.noteSavedPrj
          ? `<span class="tsk-st-chip tsk-st-done">✓ "${esc(m.noteSavedPrj)}" Notes mein save ho gaya</span>`
          : `<button type="button" class="ai-note-save-chip" onclick="saveAiSuggestedNote(${idx})">📝 "${esc(saveNoteSpec.title || 'Summary')}" ko Notes mein save karein</button>`}
      </div>
    ` : '';

    return `
      <div class="ai-row bot" data-ai-msg-idx="${idx}">
        <div class="ai-bubble bot-card">
          <div class="ai-bot-tag">✦ AI Saathi</div>
          <div>${formatAiReplyHtml(cleanText)}</div>
          ${reportHtml}
          ${navBtnsHtml}
          ${actionBtnsHtml}
          ${noteSuggestHtml}
          <div class="ai-b-foot bot-foot">
            <button type="button" class="ai-copy-btn" onclick="copyAiBubbleText(${idx})">⧉ Copy</button>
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
              <div class="ai-welcome-sub">Exact hisaab, image/PDF report banana, receipt khojna ya conclusion ko project note mein save karna — seedha poochhein.</div>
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
          placeholder="${outOfCredits ? 'Credit 0 — kal dubara try karein' : 'Type here...'}"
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

async function getFreshAccessToken() {
  if (!sb) return (APP.session && APP.session.access_token) || '';
  try {
    const { data } = await sb.auth.getSession();
    if (data && data.session && data.session.access_token) {
      APP.session = data.session;
      return data.session.access_token;
    }
    const { data: ref } = await sb.auth.refreshSession();
    if (ref && ref.session && ref.session.access_token) {
      APP.session = ref.session;
      return ref.session.access_token;
    }
  } catch (e) {}
  return (APP.session && APP.session.access_token) || '';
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
    let token = await getFreshAccessToken();
    const payloadStr = JSON.stringify({
      history: AI_STATE.messages.slice(-6),
      summary: buildEarlierChatSummary(),
      context: buildAiContextText(text)
    });

    let res = await fetch('/api/ai', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: payloadStr
    });

    // Auto-refresh token once on 401 so user never sees "Session expire ho gaya" unexpectedly
    if (res.status === 401 && sb) {
      const { data: ref } = await sb.auth.refreshSession();
      if (ref && ref.session && ref.session.access_token) {
        APP.session = ref.session;
        token = ref.session.access_token;
        res = await fetch('/api/ai', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: payloadStr
        });
      }
    }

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
