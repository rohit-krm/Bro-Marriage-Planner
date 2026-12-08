let prjNoteExpanded = false;
let bubbleHoldTimer = null;
let noteHoldTimer = null;
let pickerOwnerId = '';
let pickerOwnerName = '';

function draftKey(kind, id) {
  return `vivah27_draft_${myUid() || 'anon'}_${kind}_${id || 'new'}`;
}
function readDraft(kind, id, fallback) {
  const v = localStorage.getItem(draftKey(kind, id));
  return v == null ? (fallback || '') : v;
}
function writeDraft(kind, id, val) {
  const k = draftKey(kind, id);
  if (!val) localStorage.removeItem(k);
  else localStorage.setItem(k, val);
}
function clearDraft(kind, id) {
  localStorage.removeItem(draftKey(kind, id));
}

function applyFontSize(px) {
  APP.fontPx = Math.min(18, Math.max(14, px));
  document.documentElement.style.setProperty('--fs', APP.fontPx + 'px');
  localStorage.setItem(FS_KEY, String(APP.fontPx));
  const fv = document.getElementById('fontVal');
  if (fv) fv.innerText = String(APP.fontPx);
}

function stepFont(delta) { applyFontSize(APP.fontPx + delta); }
function toggleProfileMenu() { document.getElementById('profileMenu').classList.toggle('hidden'); }
function closeProfileMenu() { document.getElementById('profileMenu').classList.add('hidden'); }

function renderTypingLine() {
  const el = document.getElementById('typingLine');
  if (!el) return;
  const now = Date.now();
  const names = [];
  Object.keys(APP.typingByUser).forEach(k => {
    if (APP.typingByUser[k].exp <= now) delete APP.typingByUser[k];
    else names.push(APP.typingByUser[k].name);
  });
  if (!names.length) el.innerText = '';
  else if (names.length === 1) el.innerText = `${names[0]} type kar rahe hain...`;
  else el.innerText = `${names.length} log type kar rahe hain...`;
}

function ensureCsvMenuItem() {
  const syncBtn = document.getElementById('pmSyncBtn');
  if (!syncBtn) return null;
  let btn = document.getElementById('pmCsvBtn');
  if (!btn) {
    btn = document.createElement('button');
    btn.id = 'pmCsvBtn';
    btn.className = 'pm-item hidden';
    btn.innerText = 'CSV डाउनलोड';
    btn.onclick = ev => {
      ev.stopPropagation();
      closeProfileMenu();
      exportTasksCsv();
    };
    syncBtn.insertAdjacentElement('afterend', btn);
  }
  return btn;
}

function updateProfileUi() {
  const img = document.getElementById('profileImg');
  const init = document.getElementById('profileInitial');
  const loggedIn = Boolean(APP.session && APP.profile);
  document.getElementById('pmLogoutBtn').classList.toggle('hidden', !loggedIn);
  document.getElementById('pmSyncBtn').classList.toggle('hidden', !loggedIn);
  const csvBtn = ensureCsvMenuItem();
  if (csvBtn) csvBtn.classList.toggle('hidden', APP.authState !== 'ready');

  if (loggedIn && APP.profile.dp) {
    img.src = APP.profile.dp;
    img.classList.remove('hidden');
    init.classList.add('hidden');
  } else {
    img.classList.add('hidden');
    init.classList.remove('hidden');
    init.innerText = loggedIn ? (firstName(APP.profile.name)[0] || 'M').toUpperCase() : 'V';
  }
  document.getElementById('pmName').innerText = loggedIn ? APP.profile.name : 'Vivah 2027';
  document.getElementById('pmEmail').innerText = loggedIn ? APP.profile.email : 'लॉगिन ज़रूरी है';
  updateOnlineUi();
}

function updateOnlineUi() {
  const badge = document.getElementById('onlineBadge');
  const box = document.getElementById('pmOnline');
  const me = myUid();
  const others = (APP.onlineNames || []).filter(u => typeof u === 'string' || u.uid !== me);
  if (APP.authState === 'ready' && others.length > 0) {
    badge.innerText = String(others.length);
    badge.classList.remove('hidden');
    const items = others.map(u => {
      const name = typeof u === 'string' ? u : u.name;
      const dp = typeof u === 'string' ? '' : (u.dp || '');
      const av = dp
        ? `<img class="online-av" src="${esc(dp)}" alt="" />`
        : `<span class="online-av">${esc((name[0] || 'M').toUpperCase())}</span>`;
      return `<div class="online-row">${av}<span class="online-name">${esc(name)}</span><span class="live-dot"></span></div>`;
    }).join('');
    box.innerHTML = `<div style="margin-bottom:4px;">Online (${others.length})</div>${items}`;
    box.classList.remove('hidden');
  } else {
    badge.classList.add('hidden');
    box.classList.add('hidden');
  }
}

function showToast(msg) {
  let el = document.getElementById('syncToast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'syncToast';
    el.className = 'sync-toast';
    document.body.appendChild(el);
  }
  el.innerText = msg;
  el.classList.remove('hidden');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.add('hidden'), 1800);
}

async function manualRefresh() {
  const btn = document.getElementById('pmSyncBtn');
  if (btn) btn.innerHTML = '<span>रिफ्रेश हो रहा है...</span><span class="mini-spin"></span>';
  try {
    if (APP.session) await bootSession(APP.session, false);
    closeProfileMenu();
    showToast('अपडेट हो गया');
  } catch (e) {
    showToast('सिंक नहीं हो पाया');
  } finally {
    if (btn) btn.innerHTML = '<span>रिफ्रेश करें</span>';
  }
}

function getActiveProject() { return APP.projects.find(p => p.project_id === APP.projectId) || null; }

function goHome() {
  if (APP.authState !== 'ready') return;
  APP.projectId = null; APP.focusTaskId = null; APP.subTab = 'task';
  prjNoteExpanded = false;
  syncUrl(); syncTypingChannel(); renderAll(); armHomeGuard();
}

function openProject(pid, tab, taskId) {
  APP.projectId = pid; APP.focusTaskId = taskId || null; APP.subTab = tab || 'task';
  prjNoteExpanded = false;
  syncUrl(); syncTypingChannel(); renderAll();
}

function switchSubTab(tab) {
  APP.subTab = tab; APP.focusTaskId = null;
  syncUrl(); syncTypingChannel(); renderProjectView();
}

function switchHomeTab(tab) {
  APP.homeTab = tab === 'kaam' ? 'kaam' : 'projects';
  renderHomeView();
}

function switchTaskScope(scope) {
  APP.taskScope = scope === 'all' ? 'all' : 'mine';
  renderHomeView();
}

function focusTask(taskId) {
  APP.focusTaskId = taskId;
  syncUrl();
}

async function shareCurrent() {
  const prj = getActiveProject();
  const url = location.origin + currentRoutePath();
  const title = prj ? prj.naam : APP.appName;
  if (navigator.share) {
    try { await navigator.share({ title, url }); return; } catch (e) {}
  }
  if (navigator.clipboard && navigator.clipboard.writeText) {
    try { await navigator.clipboard.writeText(url); } catch (e) {}
  }
  window.open('https://wa.me/?text=' + encodeURIComponent(`${title} — ${url}`), '_blank', 'noopener');
}

function getCountdownParts() {
  const target = new Date(APP.weddingDate || '2027-05-05T00:00:00+05:30').getTime();
  const diff = Math.max(0, target - Date.now());
  return {
    days: Math.floor(diff / 86400000),
    hours: Math.floor((diff / 3600000) % 24),
    mins: Math.floor((diff / 60000) % 60),
    secs: Math.floor((diff / 1000) % 60)
  };
}

function startCountdownLoop() {
  if (APP.timer) clearInterval(APP.timer);
  const paint = () => {
    const p = getCountdownParts();
    const dEl = document.getElementById('heroDays');
    const hEl = document.getElementById('heroHms');
    if (dEl) dEl.innerText = `${p.days} Din Baaki`;
    if (hEl) hEl.innerText = `${String(p.hours).padStart(2,'0')}h : ${String(p.mins).padStart(2,'0')}m : ${String(p.secs).padStart(2,'0')}s`;
  };
  paint();
  APP.timer = setInterval(paint, 1000);
}

function formatINR(n) {
  return '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');
}

function projectMoneyLabel(pid) {
  let budgetSum = 0;
  let paidSum = 0;
  APP.tasks.filter(t => t.project_id === pid).forEach(t => {
    if (t.budget != null && t.budget !== '') budgetSum += Number(t.budget) || 0;
    if (t.paid != null && t.paid !== '') paidSum += Number(t.paid) || 0;
  });
  if (!budgetSum && !paidSum) return '';
  return `${formatINR(paidSum)} / ${formatINR(budgetSum)}`;
}

function syncHeaderMode(prj) {
  const bar = document.getElementById('topBar');
  const brand = document.getElementById('homeBrand');
  const slot = document.getElementById('prjHeaderSlot');
  const shareBtn = document.getElementById('hdrShareBtn');
  if (prj && APP.authState === 'ready') {
    bar.classList.add('in-project');
    brand.classList.add('hidden');
    slot.classList.remove('hidden');
    shareBtn.classList.remove('hidden');
    document.getElementById('hdrPrjTitle').innerText = prj.naam;
    document.getElementById('hdrPrjSub').innerText = [
      prj.project_id,
      formatDateIN(prj.tarikh),
      projectMoneyLabel(prj.project_id)
    ].filter(Boolean).join(' • ');
  } else {
    bar.classList.remove('in-project');
    brand.classList.remove('hidden');
    slot.classList.add('hidden');
    shareBtn.classList.add('hidden');
  }
}

function weddingRingsHtml() {
  return `
    <div class="mandala-spin">
      <svg width="40" height="40" viewBox="0 0 40 40" fill="none" aria-hidden="true">
        <circle cx="16" cy="21" r="9" stroke="#881337" stroke-width="2.6"></circle>
        <circle cx="24" cy="21" r="9" stroke="#D97706" stroke-width="2.6"></circle>
        <polygon points="16,8 19,12 13,12" fill="#D97706"></polygon>
      </svg>
    </div>
  `;
}

function renderGateView() {
  const gate = document.getElementById('gateView');
  if (APP.authState === 'checking') {
    gate.innerHTML = `<div class="gate-card">${weddingRingsHtml()}<h2 class="gate-title">तैयारी हो रही है...</h2><p class="gate-sub">खाता जांचा जा रहा है</p></div>`;
    return;
  }
  if (APP.authState === 'pending') {
    gate.innerHTML = `
      <div class="gate-card">
        <div class="clock-badge">
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
            <circle cx="12" cy="12" r="9"></circle>
            <line class="clock-hand-hr" x1="12" y1="12" x2="12" y2="8"></line>
            <line class="clock-hand-min" x1="12" y1="12" x2="16" y2="12"></line>
          </svg>
        </div>
        <h2 class="gate-title">अप्रूवल पेंडिंग है</h2>
        <p class="gate-sub">1–2 घंटे में पेज रिफ्रेश करें — मंजूरी मिलते ही खुल जाएगा।</p>
        <div class="gate-actions">
          <button class="btn-primary" onclick="bootSession(APP.session, true)">रिफ्रेश करें</button>
          <button class="btn-ghost" onclick="logoutAccount()">Sign out</button>
        </div>
      </div>
    `;
    return;
  }
  gate.innerHTML = `
    <div class="gate-card">
      ${weddingRingsHtml()}
      <h2 class="gate-title">Vivah 2027</h2>
      <p class="gate-sub">सिर्फ परिवार के लिए — आगे बढ़ने के लिए लॉगिन करें।</p>
      <button class="btn-primary" onclick="loginWithGoogle()">Google से लॉगिन</button>
    </div>
  `;
}

function syncBottomNav(show) {
  let nav = document.getElementById('homeBottomNav');
  if (!show) {
    if (nav) nav.classList.add('hidden');
    return;
  }
  if (!nav) {
    nav = document.createElement('nav');
    nav.id = 'homeBottomNav';
    nav.className = 'bottom-nav';
    document.body.appendChild(nav);
  }
  const due7 = next7DaysPakkaCount();
  nav.classList.remove('hidden');
  nav.innerHTML = `
    <button class="bnav-btn ${APP.homeTab === 'projects' ? 'active' : ''}" onclick="switchHomeTab('projects')">
      <span class="bnav-ic">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path>
        </svg>
      </span>
      <span>Projects</span>
    </button>
    <button class="bnav-btn ${APP.homeTab === 'kaam' ? 'active' : ''}" onclick="switchHomeTab('kaam')">
      <span class="bnav-ic">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <polyline points="9 11 12 14 22 4"></polyline>
          <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path>
        </svg>
        ${due7 > 0 ? `<span class="due-badge">${due7}</span>` : ''}
      </span>
      <span>Kaam</span>
    </button>
  `;
}

function renderAll() {
  const gate = document.getElementById('gateView');
  const home = document.getElementById('homeView');
  const prjView = document.getElementById('projectView');
  if (APP.authState !== 'ready') {
    syncHeaderMode(null);
    syncBottomNav(false);
    home.classList.add('hidden');
    prjView.classList.add('hidden');
    gate.classList.remove('hidden');
    renderGateView();
    return;
  }
  gate.classList.add('hidden');
  const prj = getActiveProject();
  syncHeaderMode(prj);
  if (prj) {
    syncBottomNav(false);
    home.classList.add('hidden');
    prjView.classList.remove('hidden');
    renderProjectView();
  } else {
    prjView.classList.add('hidden');
    home.classList.remove('hidden');
    renderHomeView();
  }
}

function todayIsoIN() {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: IST }).formatToParts(new Date());
  const get = t => (parts.find(p => p.type === t) || {}).value || '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

function addDaysIso(iso, days) {
  const dt = new Date(iso + 'T00:00:00Z');
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function approvedPendingTasks() {
  return APP.tasks
    .filter(t => taskStage(t) === 'Pakka')
    .slice()
    .sort((a, b) => String(a.tarikh || '9999-99-99').localeCompare(String(b.tarikh || '9999-99-99')));
}

function overduePakkaTasks() {
  const today = todayIsoIN();
  return approvedPendingTasks().filter(t => t.tarikh && String(t.tarikh).slice(0, 10) < today);
}

function next7DaysPakkaCount() {
  const today = todayIsoIN();
  const limit = addDaysIso(today, 7);
  return approvedPendingTasks().filter(t => {
    const d = String(t.tarikh || '').slice(0, 10);
    return d && d >= today && d <= limit;
  }).length;
}

function openOverdueView() {
  APP.homeTab = 'kaam';
  APP.taskScope = 'all';
  renderHomeView();
}

function renderHomeKaamHtml() {
  const prjMap = {};
  APP.projects.forEach(p => { prjMap[p.project_id] = p.naam; });
  const today = todayIsoIN();
  const allPakka = approvedPendingTasks();
  const list = APP.taskScope === 'mine' ? allPakka.filter(t => t.owner_id === myUid()) : allPakka;

  const rows = list.map(t => {
    const d = String(t.tarikh || '').slice(0, 10);
    const over = d && d < today;
    const datePart = d
      ? `<span class="${over ? 'date-over' : ''}">${esc(formatDateIN(d))}</span>`
      : '<span>तारीख नहीं</span>';
    return `
      <button class="rec-row" onclick="openProject('${t.project_id}', 'task', '${t.task_id}')">
        <div style="min-width:0; flex:1;">
          <div class="rec-name">${esc(t.kaam)}</div>
          <div class="rec-sub"><span class="prj-tag">${esc(prjMap[t.project_id] || t.project_id)}</span> • ${datePart}</div>
          ${t.note ? `<div class="task-meta-note">${esc(t.note)}</div>` : ''}
        </div>
        <div class="rec-right">
          ${ownerAvatarHtml(t.owner_id, t.owner_name)}
          <span class="rec-chev">›</span>
        </div>
      </button>
    `;
  }).join('');

  const emptyMsg = APP.taskScope === 'mine'
    ? 'आपके हिस्से अभी कोई पक्का काम नहीं है।'
    : 'अभी कोई पक्का काम बाकी नहीं है।';

  return `
    <div class="list-head">
      <h2 class="list-title">पक्के काम</h2>
      <div class="scope-pills">
        <button class="tab-pill ${APP.taskScope === 'mine' ? 'active' : ''}" onclick="switchTaskScope('mine')">Mere</button>
        <button class="tab-pill ${APP.taskScope === 'all' ? 'active' : ''}" onclick="switchTaskScope('all')">Sab</button>
      </div>
    </div>
    <div class="recycler">${rows || `<div class="empty-state">${emptyMsg}</div>`}</div>
  `;
}

function renderHomeView() {
  const home = document.getElementById('homeView');
  home.classList.add('has-bnav');
  syncBottomNav(true);

  const p = getCountdownParts();
  const overdueN = overduePakkaTasks().length;
  const overdueHtml = overdueN > 0
    ? `<button class="overdue-bar" onclick="openOverdueView()"><span>${overdueN} काम की तारीख़ निकल गई</span><span>देखें ›</span></button>`
    : '';

  let bodyHtml = '';
  if (APP.homeTab === 'kaam') {
    bodyHtml = renderHomeKaamHtml();
  } else {
    const rows = APP.projects.map(pr => {
      const count = APP.tasks.filter(t => t.project_id === pr.project_id).length;
      const sub = [pr.project_id, formatDateIN(pr.tarikh)].filter(Boolean).join(' • ');
      return `
        <button class="rec-row" onclick="openProject('${pr.project_id}', 'task')">
          <div>
            <div class="rec-name">${esc(pr.naam)}</div>
            <div class="rec-sub">${esc(sub)}</div>
          </div>
          <div class="rec-right">
            <span class="rec-badge">${count} kaam</span>
            <span class="rec-chev">›</span>
          </div>
        </button>
      `;
    }).join('');

    bodyHtml = `
      <div class="list-head">
        <h2 class="list-title">Projects</h2>
        <button class="btn-primary" onclick="openAddProjectModal()">+ Project</button>
      </div>
      <div class="recycler">${rows || '<div class="empty-state">Abhi koi project nahi hai.</div>'}</div>
    `;
  }

  home.innerHTML = `
    <div class="home-inner">
      <div class="hero-cd">
        <div class="hero-date">${esc(formatDateIN(APP.weddingDate) || '05-05-2027')}</div>
        <div id="heroDays" class="hero-days">${p.days} Din Baaki</div>
        <div id="heroHms" class="hero-hms">${String(p.hours).padStart(2,'0')}h : ${String(p.mins).padStart(2,'0')}m : ${String(p.secs).padStart(2,'0')}s</div>
      </div>
      ${overdueHtml}
      ${bodyHtml}
    </div>
  `;
}

function renderProjectNoteStrip(prj) {
  const txt = String(prj.note || '').trim();
  const label = txt || 'प्रोजेक्ट का नोट जोड़ें (वेन्यू, संदर्भ...)';
  return `
    <div class="prj-note-strip">
      <div class="prj-note-inner">
        <div class="prj-note-txt ${prjNoteExpanded ? '' : 'clamp'}" onclick="togglePrjNote()">${esc(label)}</div>
        <button class="prj-note-edit" onclick="openEditProjectNoteModal()">${txt ? 'बदलें' : '+ नोट'}</button>
      </div>
    </div>
  `;
}

function togglePrjNote() { prjNoteExpanded = !prjNoteExpanded; renderProjectView(); }

function openEditProjectNoteModal() {
  const prj = getActiveProject();
  if (!prj) return;
  openModal(`
    <h3 class="modal-title">${esc(prj.naam)} — नोट</h3>
    <textarea id="mPrjNote" class="modal-inp" rows="4" placeholder="वेन्यू या खास बात...">${esc(prj.note || '')}</textarea>
    <div class="modal-actions">
      <button class="btn-ghost" onclick="closeModal()">Cancel</button>
      <button class="btn-primary" onclick="saveProjectNote()">Save</button>
    </div>
  `);
}

async function saveProjectNote() {
  const prj = getActiveProject();
  if (!prj) return;
  const note = document.getElementById('mPrjNote').value.trim();
  closeModal();
  prj.note = note;
  saveCache();
  renderProjectView();
  const { error } = await sb.from('projects').update({ note }).eq('project_id', prj.project_id);
  if (error) showToast('Note save nahi hua');
}

function renderProjectView() {
  const view = document.getElementById('projectView');
  const prj = getActiveProject();
  if (!prj) return goHome();
  syncHeaderMode(prj);

  let actionBtn = '';
  if (APP.subTab === 'task') actionBtn = `<button class="btn-primary" onclick="openAddTaskModal()">+ Kaam</button>`;
  if (APP.subTab === 'notes') actionBtn = `<button class="btn-primary" onclick="openNoteEditor()">+ Note</button>`;

  let body = '';
  if (APP.subTab === 'task') body = renderProjectNoteStrip(prj) + renderTasksHtml(prj.project_id);
  else if (APP.subTab === 'notes') body = renderNotesHtml(prj.project_id);
  else body = renderChatHtml(prj.project_id);

  view.innerHTML = `
    <div class="sub-bar">
      <div class="sub-inner">
        <div class="tab-pills">
          <button class="tab-pill ${APP.subTab === 'task' ? 'active' : ''}" onclick="switchSubTab('task')">Kaam</button>
          <button class="tab-pill ${APP.subTab === 'chat' ? 'active' : ''}" onclick="switchSubTab('chat')">Charcha</button>
          <button class="tab-pill ${APP.subTab === 'notes' ? 'active' : ''}" onclick="switchSubTab('notes')">Notes</button>
        </div>
        ${actionBtn}
      </div>
    </div>
    ${body}
  `;

  if (APP.subTab === 'chat') {
    const inp = document.getElementById('chatInp');
    if (inp) {
      inp.value = readDraft('chat', prj.project_id, '');
      autoGrowChatInput(inp);
    }
    const box = document.getElementById('chatScroll');
    if (box) box.scrollTop = box.scrollHeight;
    renderTypingLine();
  }
}

function taskStage(t) {
  if (t.stage === 'Raay' || t.stage === 'Pakka' || t.stage === 'Ho gaya') return t.stage;
  return t.pakka ? 'Pakka' : 'Raay';
}

function stageOrder(st) {
  if (st === 'Raay') return 0;
  if (st === 'Pakka') return 1;
  return 2;
}

function stageClass(st) {
  if (st === 'Pakka') return 'stage-pakka';
  if (st === 'Ho gaya') return 'stage-done';
  return 'stage-raay';
}

function ownerAvatarHtml(ownerId, ownerName) {
  if (ownerId) {
    const m = APP.members.find(x => x.id === ownerId);
    if (m) {
      const nm = firstName(m.name);
      if (m.dp) return `<img class="owner-av" src="${esc(m.dp)}" alt="${esc(nm)}" title="${esc(nm)}" />`;
      return `<span class="owner-av" title="${esc(nm)}">${esc((nm[0] || 'M').toUpperCase())}</span>`;
    }
  }
  const extra = String(ownerName || '').trim();
  if (!extra) return '';
  return `<span class="owner-av" title="${esc(extra)}">${esc(extra[0].toUpperCase())}</span>`;
}

function renderTasksHtml(pid) {
  const list = APP.tasks
    .filter(t => t.project_id === pid)
    .slice()
    .sort((a, b) => {
      const diff = stageOrder(taskStage(a)) - stageOrder(taskStage(b));
      if (diff !== 0) return diff;
      return String(a.tarikh || '9999-99-99').localeCompare(String(b.tarikh || '9999-99-99'));
    });

  const totalMem = Math.max(1, APP.members.length);
  if (!list.length) return '<div class="empty-state">Abhi koi kaam nahi hai.</div>';

  const rows = list.map(t => {
    const st = taskStage(t);
    const likes = Array.isArray(t.tick_by) ? t.tick_by : [];
    const liked = likes.includes(myUid());
    const pct = Math.min(100, Math.round((likes.length / totalMem) * 100));
    const dateShort = formatShortDate(t.tarikh);
    const metaLine = (dateShort || t.note) ? `
      <div class="task-meta-line">
        ${dateShort ? `<span class="task-meta-date-short">${esc(dateShort)}</span>` : ''}
        ${dateShort && t.note ? '<span>·</span>' : ''}
        ${t.note ? `<span class="task-meta-note-inline">${esc(t.note)}</span>` : ''}
      </div>` : '';

    const rightSlot = st === 'Pakka'
      ? taskCountdownHtml(t.tarikh)
      : (st === 'Ho gaya' ? `<span class="task-cd muted">हो गया</span>` : `
        <div class="like-wrap">
          <button class="thumb-btn ${liked ? 'liked' : ''}" onclick="toggleTaskLike('${t.task_id}')" aria-label="Like">
            <span>👍</span>
            ${likes.length ? `<span class="thumb-badge">${likes.length}</span>` : ''}
          </button>
          <button class="like-ring" style="--pct:${pct}%" onclick="showLikersModal('${t.task_id}')" title="किसने पसंद किया">
            <span class="like-ring-in">${likes.length}/${totalMem}</span>
          </button>
        </div>`);

    return `
      <div class="task-row ${st === 'Pakka' ? 'pakka' : ''} ${st === 'Ho gaya' ? 'stage-done' : ''} ${APP.focusTaskId === t.task_id ? 'focused' : ''}">
        <div class="task-main" onclick="focusTask('${t.task_id}'); openEditTaskModal('${t.task_id}')">
          <span class="stage-pill ${stageClass(st)}">${esc(st)}</span>
          <div class="task-body-col">
            <div class="task-title">${esc(t.kaam)}</div>
            ${metaLine}
          </div>
          ${ownerAvatarHtml(t.owner_id, t.owner_name)}
        </div>
        ${rightSlot}
      </div>
    `;
  }).join('');

  return `<div class="ws-body"><div class="task-list">${rows}</div></div>`;
}

function noteAuthorAvatar(note) {
  const m = note.updated_by ? APP.members.find(x => x.id === note.updated_by) : null;
  const nm = firstName((m && m.name) || note.updated_by_name || 'Member');
  if (m && m.dp) return `<img class="note-av" src="${esc(m.dp)}" alt="" />`;
  return `<span class="note-av">${esc((nm[0] || 'M').toUpperCase())}</span>`;
}

function startNoteHold(noteId) {
  clearNoteHold();
  noteHoldTimer = setTimeout(() => openNotePinModal(noteId), 520);
}
function clearNoteHold() {
  if (noteHoldTimer) { clearTimeout(noteHoldTimer); noteHoldTimer = null; }
}

function renderNotesHtml(pid) {
  const list = (APP.notesByProject[pid] || []).slice().sort((a, b) => {
    if (Boolean(b.pinned) !== Boolean(a.pinned)) return b.pinned ? 1 : -1;
    return String(b.updated_at || '').localeCompare(String(a.updated_at || ''));
  });
  if (!list.length) return '<div class="empty-state">अभी कोई नोट नहीं है।</div>';

  const cards = list.map(n => {
    const who = firstName(n.updated_by_name || 'Member');
    const stamp = [formatDateIN(n.updated_at), timeLabelFromIso(n.updated_at)].filter(Boolean).join(' · ');
    return `
      <div class="note-card ${n.pinned ? 'pinned' : ''}"
        onclick="openNoteReader('${n.note_id}')"
        oncontextmenu="event.preventDefault(); openNotePinModal('${n.note_id}')"
        ontouchstart="startNoteHold('${n.note_id}')"
        ontouchend="clearNoteHold()"
        ontouchmove="clearNoteHold()">
        <div class="note-head">
          <div class="note-title">${n.pinned ? '📌 ' : ''}${esc(n.title)}</div>
          <div class="note-meta-right">
            ${noteAuthorAvatar(n)}
            <span>Last updated · ${esc(who)}${stamp ? ' · ' + esc(stamp) : ''}</span>
          </div>
        </div>
        ${n.body ? `<div class="note-body">${esc(n.body)}</div>` : ''}
      </div>
    `;
  }).join('');

  return `<div class="ws-body"><div class="note-list">${cards}</div></div>`;
}

function openNoteReader(noteId) {
  const pid = APP.projectId;
  const note = (APP.notesByProject[pid] || []).find(n => n.note_id === noteId);
  if (!note) return;
  const who = firstName(note.updated_by_name || 'Member');
  const stamp = [formatDateIN(note.updated_at), timeLabelFromIso(note.updated_at)].filter(Boolean).join(' · ');

  openModal(`
    <div class="note-dlg">
      <div class="note-dlg-head">
        <h3 class="modal-title" style="margin-bottom:4px;">${note.pinned ? '📌 ' : ''}${esc(note.title)}</h3>
        <div class="task-sub">Last updated · ${esc(who)}${stamp ? ' · ' + esc(stamp) : ''}</div>
      </div>
      <div class="note-dlg-scroll">
        <div class="note-full-body" style="margin:0;">${esc(note.body || '—')}</div>
      </div>
      <div class="modal-actions" style="justify-content:space-between; flex-shrink:0;">
        <button class="btn-ghost" onclick="togglePinNote('${note.note_id}')">${note.pinned ? 'Unpin' : 'Pin'}</button>
        <div style="display:flex; gap:8px;">
          <button class="btn-ghost" onclick="closeModal()">Band</button>
          <button class="btn-primary" onclick="openNoteEditor('${note.note_id}')">बदलें</button>
        </div>
      </div>
    </div>
  `);
}

function openNotePinModal(noteId) {
  const pid = APP.projectId;
  const note = (APP.notesByProject[pid] || []).find(n => n.note_id === noteId);
  if (!note) return;
  openModal(`
    <h3 class="modal-title">${esc(note.title)}</h3>
    <div class="task-sub">${note.pinned ? 'पिन हटाएं?' : 'ऊपर पिन करें? (एक बार में 1 नोट पिन रहता है)'}</div>
    <div class="modal-actions">
      <button class="btn-ghost" onclick="closeModal()">Cancel</button>
      <button class="btn-primary" onclick="closeModal(); togglePinNote('${note.note_id}')">${note.pinned ? 'Unpin' : 'Pin'}</button>
    </div>
  `);
}

async function togglePinNote(noteId) {
  const pid = APP.projectId;
  const list = APP.notesByProject[pid] || [];
  const note = list.find(n => n.note_id === noteId);
  if (!note) return;
  const nextPin = !note.pinned;

  list.forEach(n => {
    n.pinned = n.note_id === noteId ? nextPin : false;
  });
  saveCache();
  closeModal();
  renderProjectView();

  if (nextPin) {
    await sb.from('notes').update({ pinned: false }).eq('project_id', pid).neq('note_id', noteId);
  }
  const { error } = await sb.from('notes').update({ pinned: nextPin }).eq('note_id', noteId);
  if (error) showToast('Pin save nahi hua');
}

function saveNoteDraft(noteId) {
  const keyId = noteId || (APP.projectId + '_new');
  const title = (document.getElementById('mNoteTitle')?.value || '');
  const body = (document.getElementById('mNoteBody')?.value || '');
  writeDraft('note_t', keyId, title);
  writeDraft('note_b', keyId, body);
}

function openNoteEditor(noteId) {
  const pid = APP.projectId;
  if (!pid) return;
  const note = noteId ? (APP.notesByProject[pid] || []).find(n => n.note_id === noteId) : null;
  const keyId = noteId || (pid + '_new');
  const draftTitle = readDraft('note_t', keyId, note ? note.title : '');
  const draftBody = readDraft('note_b', keyId, note ? note.body : '');

  openModal(`
    <h3 class="modal-title">${note ? 'नोट बदलें' : 'नया नोट'}</h3>
    <input id="mNoteTitle" class="modal-inp" value="${esc(draftTitle)}"
      oninput="saveNoteDraft('${note ? note.note_id : ''}')"
      placeholder="शीर्षक (जैसे टेंट, गाड़ी)" />
    <textarea id="mNoteBody" class="modal-inp" rows="6"
      oninput="saveNoteDraft('${note ? note.note_id : ''}')"
      placeholder="पूरी बात लिखें...">${esc(draftBody)}</textarea>
    <div class="modal-actions" style="justify-content:${note ? 'space-between' : 'flex-end'};">
      ${note ? `<button class="btn-ghost" style="color:var(--no);" onclick="confirmDeleteNote('${note.note_id}')">हटाएं</button>` : ''}
      <div style="display:flex; gap:8px;">
        <button class="btn-ghost" onclick="closeModal()">Cancel</button>
        <button class="btn-primary" onclick="saveNoteItem('${note ? note.note_id : ''}')">Save</button>
      </div>
    </div>
  `);
}

async function saveNoteItem(noteId) {
  const pid = APP.projectId;
  if (!pid) return;
  const title = document.getElementById('mNoteTitle').value.trim();
  const body = document.getElementById('mNoteBody').value.trim();
  if (!title) return;
  const keyId = noteId || (pid + '_new');
  clearDraft('note_t', keyId);
  clearDraft('note_b', keyId);
  closeModal();

  const who = firstName(APP.profile && APP.profile.name);
  if (noteId) {
    const existing = (APP.notesByProject[pid] || []).find(n => n.note_id === noteId);
    const payload = { title, body, updated_by: myUid(), updated_by_name: who };
    upsertNoteLocal({
      note_id: noteId, project_id: pid, pinned: Boolean(existing && existing.pinned),
      ...payload, updated_at: new Date().toISOString()
    });
    saveCache();
    renderProjectView();
    const { error } = await sb.from('notes').update(payload).eq('note_id', noteId);
    if (error) showToast('Note fail: ' + (error.message || 'error'));
    return;
  }

  const newId = nextCode(allNotesFlat(), 'note_id', 'NTE-', 2);
  const row = { note_id: newId, project_id: pid, title, body, pinned: false, updated_by: myUid(), updated_by_name: who };
  upsertNoteLocal({ ...row, updated_at: new Date().toISOString() });
  saveCache();
  renderProjectView();
  const { error } = await sb.from('notes').insert(row);
  if (error) showToast('Note save nahi hua');
}

function confirmDeleteNote(noteId) {
  const pid = APP.projectId;
  const note = (APP.notesByProject[pid] || []).find(n => n.note_id === noteId);
  if (!note) return;
  openModal(`
    <h3 class="modal-title">नोट हटाएं?</h3>
    <div class="task-sub"><b>${esc(note.title)}</b> हट जाएगा।</div>
    <div class="modal-actions">
      <button class="btn-ghost" onclick="openNoteEditor('${noteId}')">नहीं</button>
      <button class="btn-primary" onclick="deleteNoteNow('${noteId}')">हाँ, हटाएं</button>
    </div>
  `);
}

async function deleteNoteNow(noteId) {
  const pid = APP.projectId;
  clearDraft('note_t', noteId);
  clearDraft('note_b', noteId);
  closeModal();
  if (pid) APP.notesByProject[pid] = (APP.notesByProject[pid] || []).filter(n => n.note_id !== noteId);
  saveCache();
  renderProjectView();
  const { error } = await sb.from('notes').delete().eq('note_id', noteId);
  if (error) showToast('Delete nahi hua');
}

async function toggleTaskLike(taskId) {
  const t = APP.tasks.find(x => x.task_id === taskId);
  if (!t) return;
  const uid = myUid();
  const cur = Array.isArray(t.tick_by) ? t.tick_by : [];
  const next = cur.includes(uid) ? cur.filter(x => x !== uid) : cur.concat(uid);
  t.tick_by = next;
  saveCache();
  renderProjectView();
  const { error } = await sb.from('tasks').update({ tick_by: next }).eq('task_id', taskId);
  if (error) showToast('Like save nahi hua');
}

function showLikersModal(taskId) {
  const t = APP.tasks.find(x => x.task_id === taskId);
  if (!t) return;
  const likes = Array.isArray(t.tick_by) ? t.tick_by : [];
  const total = Math.max(1, APP.members.length);
  const items = likes.map(uid => {
    const m = APP.members.find(x => x.id === uid);
    const name = m ? firstName(m.name) : 'Member';
    const dp = m && m.dp ? m.dp : '';
    const av = dp
      ? `<img class="online-av" src="${esc(dp)}" alt="" />`
      : `<span class="online-av">${esc((name[0] || 'M').toUpperCase())}</span>`;
    return `<div class="liker-row">${av}<span>${esc(name)}</span></div>`;
  }).join('');

  openModal(`
    <h3 class="modal-title">${esc(t.kaam)}</h3>
    <div class="task-sub" style="margin-bottom:8px;">👍 ${likes.length} / ${total} सहमत</div>
    ${items || '<div class="empty-state" style="padding:12px 0;">अभी किसी ने लाइक नहीं किया।</div>'}
    <div class="modal-actions"><button class="btn-primary" onclick="closeModal()">Band</button></div>
  `);
}

function initOwnerPicker(ownerId, ownerName) {
  pickerOwnerId = ownerId || '';
  pickerOwnerName = ownerId ? '' : (ownerName || '');
}

function renderOwnerPickerHtml() {
  const isOther = !pickerOwnerId && Boolean(pickerOwnerName);
  const chips = APP.members.map(m => {
    const nm = firstName(m.name);
    const av = m.dp
      ? `<img class="owner-chip-av" src="${esc(m.dp)}" alt="" />`
      : `<span class="owner-chip-av">${esc((nm[0] || 'M').toUpperCase())}</span>`;
    return `<button type="button" class="owner-chip ${pickerOwnerId === m.id ? 'active' : ''}" onclick="selectOwnerMember('${m.id}')">${av}<span>${esc(nm)}</span></button>`;
  }).join('');

  return `
    <div id="ownerPicker" class="owner-picker">
      <button type="button" class="owner-chip ${!pickerOwnerId && !isOther ? 'active' : ''}" onclick="selectOwnerMember('')">कोई नहीं</button>
      ${chips}
      <button type="button" class="owner-chip ${isOther ? 'active' : ''}" onclick="selectOwnerOther()">अन्य</button>
    </div>
    <input id="ownerOtherInp" class="modal-inp ${isOther ? '' : 'hidden'}" value="${esc(pickerOwnerName)}"
      oninput="pickerOwnerName = this.value" placeholder="नाम लिखें..." />
  `;
}

function selectOwnerMember(id) {
  pickerOwnerId = id || '';
  pickerOwnerName = '';
  refreshOwnerPicker();
}

function selectOwnerOther() {
  pickerOwnerId = '';
  pickerOwnerName = pickerOwnerName || ' ';
  refreshOwnerPicker();
  const inp = document.getElementById('ownerOtherInp');
  if (inp) {
    if (inp.value === ' ') inp.value = '';
    pickerOwnerName = inp.value;
    inp.focus();
  }
}

function refreshOwnerPicker() {
  const el = document.getElementById('ownerPicker');
  if (!el) return;
  const wrap = el.parentElement;
  if (wrap) wrap.innerHTML = renderOwnerPickerHtml();
}

function memberOptionsHtml(selectedId) {
  const opts = APP.members.map(m =>
    `<option value="${esc(m.id)}" ${m.id === selectedId ? 'selected' : ''}>${esc(firstName(m.name))}</option>`
  ).join('');
  return `<option value="">कोई नहीं</option>${opts}`;
}

function togglePaiseBox() {
  const box = document.getElementById('paiseBox');
  const mark = document.getElementById('paiseMark');
  if (!box) return;
  const hidden = box.classList.toggle('hidden');
  if (mark) mark.innerText = hidden ? '▸' : '▾';
}

function openEditTaskModal(taskId) {
  const t = APP.tasks.find(x => x.task_id === taskId);
  if (!t) return;
  const st = taskStage(t);
  const hasMoney = (t.budget != null && t.budget !== '') || (t.paid != null && t.paid !== '') || Boolean(t.paid_by);
  initOwnerPicker(t.owner_id, t.owner_name);

  openModal(`
    <h3 class="modal-title">काम अपडेट करें</h3>
    <input id="eTskTitle" class="modal-inp" value="${esc(t.kaam)}" placeholder="काम" />
    <div class="paise-grid">
      <div>
        <label class="modal-lbl">स्टेज</label>
        <select id="eTskStage" class="modal-sel">
          <option value="Raay" ${st === 'Raay' ? 'selected' : ''}>Raay</option>
          <option value="Pakka" ${st === 'Pakka' ? 'selected' : ''}>Pakka</option>
          <option value="Ho gaya" ${st === 'Ho gaya' ? 'selected' : ''}>Ho gaya</option>
        </select>
      </div>
      <div>
        <label class="modal-lbl">तारीख</label>
        <input id="eTskDate" type="date" class="modal-inp" value="${esc(t.tarikh || '')}" />
      </div>
    </div>
    <label class="modal-lbl">ज़िम्मेदार</label>
    <div>${renderOwnerPickerHtml()}</div>
    <textarea id="eTskNote" class="modal-inp grow-inp" rows="1" oninput="autoGrowInput(this)" placeholder="नोट">${esc(t.note || '')}</textarea>
    <button type="button" class="paise-toggle" onclick="togglePaiseBox()">
      <span>Paise</span>
      <span id="paiseMark">${hasMoney ? '▾' : '▸'}</span>
    </button>
    <div id="paiseBox" class="${hasMoney ? '' : 'hidden'}">
      <div class="paise-grid">
        <div>
          <label class="modal-lbl">तय रकम (₹)</label>
          <input id="eTskBudget" type="number" min="0" class="modal-inp" value="${t.budget ?? ''}" placeholder="40000" />
        </div>
        <div>
          <label class="modal-lbl">दिया (₹)</label>
          <input id="eTskPaid" type="number" min="0" class="modal-inp" value="${t.paid ?? ''}" placeholder="5000" />
        </div>
      </div>
      <label class="modal-lbl">किसने दिया</label>
      <select id="eTskPaidBy" class="modal-sel">${memberOptionsHtml(t.paid_by)}</select>
    </div>
    <div class="modal-actions" style="justify-content:space-between;">
      <button class="btn-ghost" style="color:var(--no);" onclick="confirmDeleteTask('${t.task_id}')">हटाएं</button>
      <div style="display:flex; gap:8px;">
        <button class="btn-ghost" onclick="closeModal()">Cancel</button>
        <button class="btn-primary" onclick="saveEditedTask('${t.task_id}')">Save</button>
      </div>
    </div>
  `);
  autoGrowInput(document.getElementById('eTskNote'));
}

async function saveEditedTask(taskId) {
  const t = APP.tasks.find(x => x.task_id === taskId);
  if (!t) return;
  const kaam = document.getElementById('eTskTitle').value.trim();
  if (!kaam) return;
  const stage = document.getElementById('eTskStage').value;
  const tarikh = document.getElementById('eTskDate').value || null;
  const owner_id = pickerOwnerId || null;
  const owner_name = owner_id ? '' : (document.getElementById('ownerOtherInp')?.value || '').trim();
  const note = document.getElementById('eTskNote').value.trim();
  const bRaw = document.getElementById('eTskBudget').value;
  const pRaw = document.getElementById('eTskPaid').value;
  const budget = bRaw === '' ? null : Number(bRaw);
  const paid = pRaw === '' ? null : Number(pRaw);
  const paid_by = document.getElementById('eTskPaidBy').value || null;
  const pakka = stage !== 'Raay';

  closeModal();
  Object.assign(t, { kaam, stage, pakka, tarikh, owner_id, owner_name, note, budget, paid, paid_by });
  saveCache();
  renderProjectView();

  const { error } = await sb.from('tasks')
    .update({ kaam, stage, pakka, tarikh, owner_id, owner_name, note, budget, paid, paid_by })
    .eq('task_id', taskId);
  if (error) showToast('Update fail: ' + (error.message || 'error'));
}

function confirmDeleteTask(taskId) {
  const t = APP.tasks.find(x => x.task_id === taskId);
  if (!t) return;
  openModal(`
    <h3 class="modal-title">काम हटाएं?</h3>
    <div class="task-sub"><b>${esc(t.kaam)}</b> लिस्ट से हट जाएगा।</div>
    <div class="modal-actions">
      <button class="btn-ghost" onclick="openEditTaskModal('${taskId}')">नहीं</button>
      <button class="btn-primary" onclick="deleteTaskNow('${taskId}')">हाँ, हटाएं</button>
    </div>
  `);
}

async function deleteTaskNow(taskId) {
  closeModal();
  APP.tasks = APP.tasks.filter(x => x.task_id !== taskId);
  if (APP.focusTaskId === taskId) APP.focusTaskId = null;
  saveCache();
  renderProjectView();
  const { error } = await sb.from('tasks').delete().eq('task_id', taskId);
  if (error) showToast('Delete nahi hua');
}

function openBubbleActionMenu(encoded) {
  let txt = '';
  try { txt = decodeURIComponent(encoded); } catch (e) {}
  const clean = txt.replace(/\s+/g, ' ').trim();
  openModal(`
    <h3 class="modal-title">संदेश से काम</h3>
    <div class="task-sub">${esc(clean)}</div>
    <div class="modal-actions">
      <button class="btn-ghost" onclick="closeModal()">Cancel</button>
      <button class="btn-primary" onclick="openAddTaskModal('${encodeURIComponent(clean)}', true)">काम में जोड़ें</button>
    </div>
  `);
}

function startBubbleHold(encoded) {
  clearBubbleHold();
  bubbleHoldTimer = setTimeout(() => openBubbleActionMenu(encoded), 520);
}
function clearBubbleHold() {
  if (bubbleHoldTimer) { clearTimeout(bubbleHoldTimer); bubbleHoldTimer = null; }
}

function buildChatInnerHtml(pid) {
  const prj = APP.projects.find(p => p.project_id === pid);
  const title = (prj && prj.naam) || 'इस प्रोजेक्ट';
  const msgs = APP.chatByProject[pid] || [];
  let lastDay = '';
  const items = msgs.map(m => {
    const senderFirst = firstName(m.naam);
    const mine = m.user_id ? m.user_id === myUid() : senderFirst.toLowerCase() === firstName(APP.profile && APP.profile.name).toLowerCase();
    const dpUrl = m.dp || (mine && APP.profile ? APP.profile.dp : '');
    const avHtml = dpUrl
      ? `<img class="msg-av" src="${esc(dpUrl)}" alt="" />`
      : `<span class="msg-av">${esc((senderFirst[0] || 'M').toUpperCase())}</span>`;
    const dk = dateKeyFromIso(m.created_at);
    let sep = '';
    if (dk && dk !== lastDay) {
      lastDay = dk;
      sep = `<div class="day-sep">${esc(dayPillLabel(dk))}</div>`;
    }
    const encMsg = encodeURIComponent(String(m.message || ''));
    return `
      ${sep}
      <div class="msg-row ${mine ? 'mine' : ''}">
        <div class="msg-bubble"
          ontouchstart="startBubbleHold('${encMsg}')"
          ontouchend="clearBubbleHold()"
          ontouchmove="clearBubbleHold()">
          <button type="button" class="msg-chev" onclick="openBubbleActionMenu('${encMsg}')" title="विकल्प">▾</button>
          <div class="msg-sender">${avHtml}<span class="msg-who">${esc(senderFirst)}</span></div>
          <div class="msg-text">${esc(m.message)}</div>
          <div class="msg-time">${esc(timeLabelFromIso(m.created_at))}</div>
        </div>
      </div>
    `;
  }).join('');

  return `<div class="chat-intro">${esc(title)} पर सब लोग अपनी राय लिख सकते हैं।</div>${items}`;
}

function autoGrowInput(el) {
  if (!el) return;
  el.style.height = 'auto';
  const cs = getComputedStyle(el);
  const maxH = parseFloat(cs.maxHeight) || 110;
  const nextH = Math.min(el.scrollHeight, maxH);
  el.style.height = nextH + 'px';
  el.style.overflowY = el.scrollHeight > maxH ? 'auto' : 'hidden';
}

function autoGrowChatInput(el) { autoGrowInput(el); }

function handleChatKey(ev, pid) {
  const isTouch = window.matchMedia('(pointer: coarse)').matches;
  if (!isTouch && ev.key === 'Enter' && !ev.shiftKey) {
    ev.preventDefault();
    submitChat(pid);
  }
}

function renderChatHtml(pid) {
  return `
    <div class="chat-wrap">
      <div id="chatScroll" class="chat-scroll">
        <div id="chatInner" class="chat-inner">${buildChatInnerHtml(pid)}</div>
      </div>
      <div id="typingLine" class="typing-line"></div>
      <div class="chat-bar">
        <textarea id="chatInp" class="inp chat-inp" rows="1" placeholder="Sandesh likhein..."
          oninput="autoGrowChatInput(this); writeDraft('chat', '${pid}', this.value); notifyTyping(true)"
          onblur="notifyTyping(false)"
          onkeydown="handleChatKey(event, '${pid}')"></textarea>
        <button class="btn-primary" onclick="submitChat('${pid}')">Bhejein</button>
      </div>
    </div>
  `;
}

function patchChatMessages(pid) {
  const inner = document.getElementById('chatInner');
  const box = document.getElementById('chatScroll');
  if (!inner || !box) return;
  const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 90;
  inner.innerHTML = buildChatInnerHtml(pid);
  if (nearBottom) box.scrollTop = box.scrollHeight;
}

async function submitChat(pid) {
  const inp = document.getElementById('chatInp');
  const text = (inp && inp.value || '').trim();
  if (!text || !APP.profile) return;
  inp.value = '';
  clearDraft('chat', pid);
  autoGrowChatInput(inp);
  notifyTyping(false);

  const tmpId = 'TMP_' + Date.now();
  const sender = firstName(APP.profile.name);
  APP.chatByProject[pid] = (APP.chatByProject[pid] || []).concat({
    msg_id: tmpId, project_id: pid, user_id: myUid(),
    naam: sender, dp: APP.profile.dp || '', message: text, created_at: new Date().toISOString()
  });
  saveCache();
  patchChatMessages(pid);
  const box = document.getElementById('chatScroll');
  if (box) box.scrollTop = box.scrollHeight;

  const { data, error } = await sb.from('chat').insert({
    project_id: pid, user_id: myUid(), naam: sender, dp: APP.profile.dp || '', message: text
  }).select().single();

  if (error) {
    APP.chatByProject[pid] = (APP.chatByProject[pid] || []).filter(m => m.msg_id !== tmpId);
    saveCache();
    patchChatMessages(pid);
    showToast('Save fail: ' + (error.message || 'access check'));
    return;
  }

  if (data) {
    APP.chatByProject[pid] = (APP.chatByProject[pid] || [])
      .filter(m => m.msg_id !== tmpId && String(m.msg_id) !== String(data.msg_id))
      .concat(data);
    saveCache();
    patchChatMessages(pid);
  }
}

function openAddProjectModal() {
  openModal(`
    <h3 class="modal-title">Naya Project</h3>
    <input id="mPrjName" class="modal-inp" placeholder="Naam (jaise Baarat, Card)" />
    <input id="mPrjDate" type="date" class="modal-inp" />
    <textarea id="mPrjNote" class="modal-inp" rows="2" placeholder="नोट (ज़रूरी हो तो)"></textarea>
    <div class="modal-actions">
      <button class="btn-ghost" onclick="closeModal()">Cancel</button>
      <button class="btn-primary" onclick="saveNewProject()">Save</button>
    </div>
  `);
}

async function saveNewProject() {
  const naam = document.getElementById('mPrjName').value.trim();
  const tarikh = document.getElementById('mPrjDate').value || null;
  const note = (document.getElementById('mPrjNote').value || '').trim();
  if (!naam) return;
  closeModal();
  const project_id = nextCode(APP.projects, 'project_id', 'PRJ-', 2);
  const row = { project_id, naam, tarikh, note, status: 'Active' };
  const { error } = await sb.from('projects').insert(row);
  if (error) return showToast('Project save nahi hua');
  APP.projects.push(row);
  saveCache();
  openProject(project_id, 'task');
}

const MON_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatShortDate(val) {
  const m = String(val || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return formatDateIN(val);
  const mon = MON_SHORT[Number(m[2]) - 1] || m[2];
  return `${Number(m[3])} ${mon}`;
}

function taskCountdownHtml(tarikh) {
  const d = String(tarikh || '').slice(0, 10);
  if (!d) return `<span class="task-cd muted">तारीख़ नहीं</span>`;
  const today = todayIsoIN();
  const diff = Math.round((new Date(d + 'T00:00:00Z') - new Date(today + 'T00:00:00Z')) / 86400000);
  if (diff === 0) return `<span class="task-cd over">आज</span>`;
  if (diff > 0) return `<span class="task-cd">${diff} दिन बाकी</span>`;
  return `<span class="task-cd over">${Math.abs(diff)} दिन निकले</span>`;
}

function openAddTaskModal(prefillTitle, isEncoded) {
  let title = prefillTitle || '';
  if (isEncoded) {
    try { title = decodeURIComponent(title); } catch (e) {}
  }
  initOwnerPicker('', '');

  openModal(`
    <h3 class="modal-title">Naya Kaam</h3>
    <input id="mTskTitle" class="modal-inp" value="${esc(title)}" placeholder="Kaam (jaise 20 Bolero, DJ)" />
    <label class="modal-lbl">तारीख</label>
    <input id="mTskDate" type="date" class="modal-inp" />
    <label class="modal-lbl">ज़िम्मेदार</label>
    <div>${renderOwnerPickerHtml()}</div>
    <textarea id="mTskNote" class="modal-inp grow-inp" rows="1" oninput="autoGrowInput(this)" placeholder="Note"></textarea>
    <div class="modal-actions">
      <button class="btn-ghost" onclick="closeModal()">Cancel</button>
      <button class="btn-primary" onclick="saveNewTask()">Save</button>
    </div>
  `);
}

async function saveNewTask() {
  const kaam = document.getElementById('mTskTitle').value.trim();
  const tarikh = document.getElementById('mTskDate').value || null;
  const owner_id = pickerOwnerId || null;
  const owner_name = owner_id ? '' : (document.getElementById('ownerOtherInp')?.value || '').trim();
  const note = document.getElementById('mTskNote').value.trim();
  if (!kaam || !APP.projectId) return;
  closeModal();
  const task_id = nextCode(APP.tasks, 'task_id', 'TSK-', 2);
  const row = {
    task_id, project_id: APP.projectId, kaam, tarikh, owner_id, owner_name, note,
    stage: 'Raay', pakka: false, tick_by: [], cross_by: [],
    budget: null, paid: null, paid_by: null
  };
  const { error } = await sb.from('tasks').insert(row);
  if (error) return showToast('Kaam save nahi hua');
  APP.tasks.push(row);
  saveCache();
  renderProjectView();
}

function openModal(html) {
  document.getElementById('modalCard').innerHTML = html;
  document.getElementById('modalBackdrop').classList.remove('hidden');
}

function closeModal() {
  document.getElementById('modalBackdrop').classList.add('hidden');
}

function esc(s) {
  return String(s || '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function syncVisualViewport() {
  if (!window.visualViewport) return;
  document.documentElement.style.setProperty('--vvh', window.visualViewport.height + 'px');
  window.scrollTo(0, 0);
  if (APP.subTab === 'chat') {
    const box = document.getElementById('chatScroll');
    if (box) box.scrollTop = box.scrollHeight;
  }
}

let allowExitOnce = false;

function armHomeGuard() {
  if (APP.authState === 'ready' && !APP.projectId && !(history.state && history.state.vivahGuard)) {
    history.pushState({ vivahGuard: true }, '', '/');
  }
}

function openExitConfirm() {
  openModal(`
    <h3 class="modal-title">ऐप बंद करें?</h3>
    <div class="task-sub">क्या आप सच में बंद करना चाहते हैं?</div>
    <div class="modal-actions">
      <button class="btn-ghost" onclick="closeModal()">नहीं</button>
      <button class="btn-primary" onclick="confirmExitApp()">हाँ</button>
    </div>
  `);
}

function confirmExitApp() {
  closeModal();
  allowExitOnce = true;
  history.back();
}

document.addEventListener('click', ev => {
  const wrap = document.querySelector('.profile-wrap');
  if (wrap && !wrap.contains(ev.target)) closeProfileMenu();
});
document.addEventListener('pointerdown', armHomeGuard, { passive: true });

window.addEventListener('popstate', () => {
  if (allowExitOnce) {
    allowExitOnce = false;
    return;
  }
  if (APP.authState !== 'ready') return;
  const { pid } = parseRoute(location.pathname);
  if (!pid && !APP.projectId) {
    history.pushState({ vivahGuard: true }, '', '/');
    openExitConfirm();
    return;
  }
  applyRoute(location.pathname);
  syncTypingChannel();
  renderAll();
  armHomeGuard();
});

if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', syncVisualViewport);
  window.visualViewport.addEventListener('scroll', () => window.scrollTo(0, 0));
  syncVisualViewport();
}
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
setInterval(renderTypingLine, 1200);
initApp();
