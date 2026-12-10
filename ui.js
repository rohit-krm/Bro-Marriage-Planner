const INITIAL_CLEAN_PATH = location.pathname.replace(/^\/+|\/+$/g, '');
if (INITIAL_CLEAN_PATH === 'admin' && typeof ADMIN_STATE !== 'undefined') {
  ADMIN_STATE.open = true;
}
if (INITIAL_CLEAN_PATH === 'activity' && typeof ACTIVITY_STATE !== 'undefined') {
  ACTIVITY_STATE.open = true;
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

function editBtnHtml(label) {
  return `${editIconSvg()}<span>${esc(label || 'लिखें')}</span>`;
}

function ensureCsvMenuItem() {
  const syncBtn = document.getElementById('pmSyncBtn');
  if (!syncBtn) return null;
  let btn = document.getElementById('pmCsvBtn');
  if (!btn) {
    btn = document.createElement('button');
    btn.id = 'pmCsvBtn';
    btn.className = 'pm-item hidden';
    btn.innerText = 'रिपोर्ट एक्सपोर्ट';
    btn.onclick = ev => {
      ev.stopPropagation();
      closeProfileMenu();
      if (typeof openExportModal === 'function') openExportModal();
      else exportTasksCsv();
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

  if (typeof ensureAiMenuItem === 'function') {
    const aiBtn = ensureAiMenuItem();
    if (aiBtn) aiBtn.classList.toggle('hidden', APP.authState !== 'ready');
    const pill = document.getElementById('pmAiCredits');
    if (pill && typeof AI_STATE !== 'undefined') {
      pill.innerText = String(AI_STATE.credits);
    }
  }

  if (typeof ensureAdminMenuItem === 'function') {
    const admBtn = ensureAdminMenuItem();
    if (admBtn) admBtn.classList.toggle('hidden', APP.authState !== 'ready' || !isAdminUser());
  }

  const csvBtn = ensureCsvMenuItem();
  if (csvBtn) csvBtn.classList.toggle('hidden', APP.authState !== 'ready');

  if (typeof ensureActivityMenuItem === 'function') {
    const actBtn = ensureActivityMenuItem();
    if (actBtn) actBtn.classList.toggle('hidden', APP.authState !== 'ready');
  }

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

function setBtnBusy(btn, busy, busyLabel) {
  if (!btn) return;
  if (busy) {
    if (!btn.dataset.origHtml) btn.dataset.origHtml = btn.innerHTML;
    btn.disabled = true;
    btn.classList.add('btn-spin');
    const lbl = busyLabel ? `<span>${esc(busyLabel)}</span>` : '';
    btn.innerHTML = `<span class="mini-spin"></span>${lbl}`;
  } else {
    btn.disabled = false;
    btn.classList.remove('btn-spin');
    if (btn.dataset.origHtml) {
      btn.innerHTML = btn.dataset.origHtml;
      delete btn.dataset.origHtml;
    }
  }
}

async function manualRefresh() {
  const btn = document.getElementById('pmSyncBtn');
  if (btn) btn.innerHTML = '<span>रिफ्रेश हो रहा है...</span><span class="mini-spin"></span>';
  try {
    if (APP.session) await bootSession(APP.session, false);
    if (typeof refreshAiCredits === 'function') await refreshAiCredits();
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
  if (typeof ADMIN_STATE !== 'undefined' && ADMIN_STATE.open) {
    closeAdminPortal(true);
    return;
  }
  if (typeof ACTIVITY_STATE !== 'undefined' && ACTIVITY_STATE.open) {
    closeActivityLog(true);
    return;
  }
  if (typeof AI_STATE !== 'undefined' && AI_STATE.open) {
    closeAiSaathi();
    return;
  }
  if (APP.projectId && APP.subTab === 'task' && APP.focusTaskId) {
    closeTaskPage();
    return;
  }
  TASK_PAGE_MONEY_OPEN = false;
  TASK_PAGE_FOCUS_OWNER = false;
  APP.projectId = null;
  APP.focusTaskId = null;
  APP.subTab = 'task';
  syncUrl(true);
  syncTypingChannel();
  renderAll();
  armHomeGuard();
}

function openProject(pid, tab, taskId) {
  if (typeof ADMIN_STATE !== 'undefined' && ADMIN_STATE.open) {
    if (typeof stopAdminPreviewAudio === 'function') stopAdminPreviewAudio();
    ADMIN_STATE.open = false;
  }
  if (typeof ACTIVITY_STATE !== 'undefined') ACTIVITY_STATE.open = false;
  if (typeof AI_STATE !== 'undefined') AI_STATE.open = false;
  TASK_PAGE_MONEY_OPEN = false;
  TASK_PAGE_FOCUS_OWNER = false;
  APP.projectId = pid;
  APP.focusTaskId = taskId || null;
  APP.subTab = tab || 'task';
  syncUrl(true);
  syncTypingChannel();
  renderAll();
}

function openTaskPage(pid, taskId, openMoney, focusOwner) {
  if (typeof ADMIN_STATE !== 'undefined' && ADMIN_STATE.open) {
    if (typeof stopAdminPreviewAudio === 'function') stopAdminPreviewAudio();
    ADMIN_STATE.open = false;
  }
  if (typeof ACTIVITY_STATE !== 'undefined') ACTIVITY_STATE.open = false;
  if (typeof AI_STATE !== 'undefined') AI_STATE.open = false;
  TASK_PAGE_MONEY_OPEN = Boolean(openMoney);
  TASK_PAGE_FOCUS_OWNER = Boolean(focusOwner);
  TASK_PAGE_EDIT_MODE = Boolean(focusOwner);
  APP.projectId = pid;
  APP.subTab = 'task';
  APP.focusTaskId = taskId;
  syncUrl(true);
  syncTypingChannel();
  renderAll();
}

function closeTaskPage() {
  TASK_PAGE_MONEY_OPEN = false;
  TASK_PAGE_FOCUS_OWNER = false;
  TASK_PAGE_EDIT_MODE = false;
  APP.focusTaskId = null;
  syncUrl(true);
  renderProjectView();
}

function switchSubTab(tab) {
  TASK_PAGE_MONEY_OPEN = false;
  TASK_PAGE_FOCUS_OWNER = false;
  APP.subTab = tab;
  APP.focusTaskId = null;
  syncUrl(false);
  syncTypingChannel();
  renderProjectView();
}

function switchHomeTab(tab) {
  if (typeof ADMIN_STATE !== 'undefined' && ADMIN_STATE.open) {
    if (typeof stopAdminPreviewAudio === 'function') stopAdminPreviewAudio();
    ADMIN_STATE.open = false;
  }
  if (typeof ACTIVITY_STATE !== 'undefined') ACTIVITY_STATE.open = false;
  if (typeof AI_STATE !== 'undefined') AI_STATE.open = false;
  APP.homeTab = ['home', 'projects', 'kaam', 'hisaab'].includes(tab) ? tab : 'home';
  syncUrl(false);
  syncHeaderMode(null);
  renderHomeView();
}

function switchKaamViewMode(mode) {
  APP.kaamViewMode = mode === 'guests' ? 'guests' : 'tasks';
  syncHeaderMode(null);
  renderHomeView();
}

function focusTask(taskId) { APP.focusTaskId = taskId; syncUrl(true); }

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

function formatINR(n) { return '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN'); }

function projectSeqLabel(projectId, idx) {
  const m = String(projectId || '').match(/(\d+)$/);
  const n = m ? Number(m[1]) : (idx + 1);
  return String(n).padStart(2, '0');
}

function clipText(s, max) {
  const str = String(s || '').trim();
  return str.length > max ? str.slice(0, max - 1) + '…' : str;
}

function rootHeaderTitle() {
  if (APP.homeTab === 'projects') return 'Projects';
  if (APP.homeTab === 'kaam') return APP.kaamViewMode === 'guests' ? 'निमंत्रण सूची' : 'Kaam';
  if (APP.homeTab === 'hisaab') return 'Hisaab';
  return APP.appName;
}

function filterIconSvg() {
  return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"></polygon>
  </svg>`;
}

function ensureHeaderActionBtn() {
  const prof = document.querySelector('.profile-wrap');
  if (!prof) return null;
  let btn = document.getElementById('hdrCtxBtn');
  if (!btn) {
    btn = document.createElement('button');
    btn.id = 'hdrCtxBtn';
    btn.type = 'button';
    btn.className = 'hdr-act-btn hidden';
    prof.parentElement.insertBefore(btn, prof);
  }
  return btn;
}

function syncHeaderAction(prj) {
  const btn = ensureHeaderActionBtn();
  if (!btn) return;
  if (APP.authState !== 'ready') {
    btn.classList.add('hidden');
    return;
  }

  // Inside a project: show context '+ Add' button in top-right (replaces Share)
  if (prj) {
    const focused = APP.subTab === 'task' && APP.focusTaskId;
    if (focused || APP.subTab === 'chat') {
      btn.classList.add('hidden');
      return;
    }
    btn.classList.remove('hidden');
    if (APP.subTab === 'task') {
      btn.innerHTML = '<span>+ Kaam</span>';
      btn.title = 'नया काम जोड़ें';
      btn.onclick = () => openAddTaskModal();
    } else if (APP.subTab === 'notes') {
      btn.innerHTML = '<span>+ Note</span>';
      btn.title = 'नया नोट लिखें';
      btn.onclick = () => openNoteEditor();
    } else if (APP.subTab === 'hisaab') {
      btn.innerHTML = '<span>+ खर्च</span>';
      btn.title = 'नया खर्च जोड़ें';
      btn.onclick = () => openAddPaymentModal(prj.project_id, '');
    } else if (APP.subTab === 'files') {
      btn.innerHTML = '<span>+ File</span>';
      btn.title = 'पर्ची / रसीद अपलोड करें';
      btn.onclick = () => {
        if (typeof openFileUploadPicker === 'function') {
          openFileUploadPicker({ projectId: prj.project_id });
        }
      };
    } else {
      btn.classList.add('hidden');
    }
    return;
  }

  // Sub-pages (Admin / Activity): Back button is now uniform on top-left
  if ((typeof ADMIN_STATE !== 'undefined' && ADMIN_STATE.open) ||
      (typeof ACTIVITY_STATE !== 'undefined' && ACTIVITY_STATE.open)) {
    btn.classList.add('hidden');
    return;
  }

  // AI Saathi page: Back button is on top-left; show credits pill on top-right
  if (typeof AI_STATE !== 'undefined' && AI_STATE.open) {
    btn.classList.remove('hidden');
    btn.innerHTML = `<span>${AI_STATE.credits} credits</span>`;
    btn.title = 'बचे क्रेडिट';
    btn.onclick = () => {
      if (AI_STATE.credits <= 0) {
        showToast('आपका क्रेडिट ख़त्म हो चुका है, कृपया कल दुबारा ट्राई करें।');
      } else {
        showToast(`${AI_STATE.credits} credits बाकी हैं`);
      }
    };
    return;
  }

  // Home Dashboard: show quick '✦ AI' launcher pill next to DP
  if (APP.homeTab === 'home') {
    btn.classList.remove('hidden');
    btn.innerHTML = '<span>✦ AI</span>';
    btn.title = 'AI Saathi खोलें';
    btn.onclick = () => {
      if (typeof openAiSaathi === 'function') openAiSaathi();
    };
    return;
  }

  if (APP.homeTab === 'projects') {
    btn.classList.remove('hidden');
    btn.innerHTML = '<span>+ प्रोजेक्ट जोड़ें</span>';
    btn.title = 'नया प्रोजेक्ट';
    btn.onclick = () => openAddProjectModal();
    return;
  }
  if (APP.homeTab === 'kaam') {
    btn.classList.remove('hidden');
    if (APP.kaamViewMode === 'guests') {
      btn.innerHTML = '<span>+ नाम जोड़ें</span>';
      btn.title = 'नया अतिथि जोड़ें';
      btn.onclick = () => {
        if (typeof openGuestFormModal === 'function') openGuestFormModal('');
      };
      return;
    }
    const lbl = KAAM_SORT === 'me_first' ? 'मेरा पहले' : 'तारीख़';
    btn.innerHTML = `${filterIconSvg()}<span>${lbl}</span>`;
    btn.title = 'क्रम बदलें';
    btn.onclick = () => openKaamSortModal();
    return;
  }
  if (APP.homeTab === 'hisaab') {
    btn.classList.remove('hidden');
    btn.innerHTML = '<span>+ खर्च जोड़ें</span>';
    btn.title = 'नया खर्च';
    btn.onclick = () => openAddPaymentModal('', '');
    return;
  }
  btn.classList.add('hidden');
}

function syncHeaderMode(prj) {
  const bar = document.getElementById('topBar');
  const brand = document.getElementById('homeBrand');
  const slot = document.getElementById('prjHeaderSlot');
  const shareBtn = document.getElementById('hdrShareBtn');

  if (shareBtn) shareBtn.classList.add('hidden');

  // Uniform circular '<' Back button for Admin Portal, Activity Log, and AI Saathi
  if (typeof ADMIN_STATE !== 'undefined' && ADMIN_STATE.open && APP.authState === 'ready') {
    bar.classList.add('in-project');
    brand.classList.add('hidden');
    slot.classList.remove('hidden');
    document.getElementById('hdrPrjTitle').innerText = 'एडमिन पोर्टल';
    document.getElementById('hdrPrjSub').innerText = APP.appName;
    syncHeaderAction(null);
    return;
  }

  if (typeof ACTIVITY_STATE !== 'undefined' && ACTIVITY_STATE.open && APP.authState === 'ready') {
    bar.classList.add('in-project');
    brand.classList.add('hidden');
    slot.classList.remove('hidden');
    document.getElementById('hdrPrjTitle').innerText = 'एक्टिविटी लॉग';
    document.getElementById('hdrPrjSub').innerText = APP.appName;
    syncHeaderAction(null);
    return;
  }

  if (typeof AI_STATE !== 'undefined' && AI_STATE.open && APP.authState === 'ready') {
    bar.classList.add('in-project');
    brand.classList.add('hidden');
    slot.classList.remove('hidden');
    document.getElementById('hdrPrjTitle').innerText = 'AI Saathi';
    document.getElementById('hdrPrjSub').innerText = APP.appName;
    syncHeaderAction(null);
    return;
  }

  document.getElementById('appTitle').innerText = rootHeaderTitle();

  if (prj && APP.authState === 'ready') {
    bar.classList.add('in-project');
    brand.classList.add('hidden');
    slot.classList.remove('hidden');
    const focused = APP.subTab === 'task' && APP.focusTaskId
      ? APP.tasks.find(t => t.task_id === APP.focusTaskId && t.project_id === prj.project_id)
      : null;
    if (focused) {
      document.getElementById('hdrPrjTitle').innerText = 'Task: ' + clipText(focused.kaam, 24);
      document.getElementById('hdrPrjSub').innerText = 'Project: ' + prj.naam;
    } else {
      document.getElementById('hdrPrjTitle').innerText = prj.naam;
      document.getElementById('hdrPrjSub').innerText = formatDayMon(prj.tarikh) || '';
    }
  } else {
    bar.classList.remove('in-project');
    brand.classList.remove('hidden');
    slot.classList.add('hidden');
  }
  syncHeaderAction(prj);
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
  if (!show) { if (nav) nav.classList.add('hidden'); return; }
  if (!nav) {
    nav = document.createElement('nav');
    nav.id = 'homeBottomNav';
    nav.className = 'bottom-nav';
    document.body.appendChild(nav);
  }
  const due7 = next7DaysPakkaCount();
  nav.classList.remove('hidden');
  nav.innerHTML = `
    <button class="bnav-btn ${APP.homeTab === 'home' ? 'active' : ''}" onclick="switchHomeTab('home')">
      <span class="bnav-ic">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M3 10.5 12 3l9 7.5"></path>
          <path d="M5 9.5V20h14V9.5"></path>
        </svg>
      </span>
      <span>Home</span>
    </button>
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
    <button class="bnav-btn ${APP.homeTab === 'hisaab' ? 'active' : ''}" onclick="switchHomeTab('hisaab')">
      <span class="bnav-ic">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M6 4h12"></path>
          <path d="M6 9h12"></path>
          <path d="M9 4c3 0 5 2 5 5s-2 5-5 5H6l9 7"></path>
        </svg>
      </span>
      <span>Hisaab</span>
    </button>
  `;
}

let _initialDeepRouteHandled = false;

function renderAll() {
  const gate = document.getElementById('gateView');
  const home = document.getElementById('homeView');
  const prjView = document.getElementById('projectView');
  if (APP.authState !== 'ready') {
    syncHeaderMode(null); syncBottomNav(false);
    home.classList.add('hidden'); prjView.classList.add('hidden');
    gate.classList.remove('hidden'); renderGateView();
    return;
  }
  gate.classList.add('hidden');

  if (!_initialDeepRouteHandled) {
    _initialDeepRouteHandled = true;
    if (typeof ADMIN_STATE !== 'undefined' && ADMIN_STATE.open && isAdminUser()) {
      openAdminPortal(true);
      return;
    }
    if (typeof ACTIVITY_STATE !== 'undefined' && ACTIVITY_STATE.open) {
      openActivityLog(true);
      return;
    }
  }

  if (typeof ADMIN_STATE !== 'undefined' && ADMIN_STATE.open) {
    if (!isAdminUser()) {
      ADMIN_STATE.open = false;
    } else {
      if (location.pathname !== '/admin') {
        history.replaceState({ admin: true }, '', '/admin');
      }
      syncHeaderMode(null);
      syncBottomNav(false);
      prjView.classList.add('hidden');
      home.classList.remove('hidden', 'has-bnav');
      home.style.padding = '0';
      home.style.display = 'flex';
      home.style.flexDirection = 'column';
      home.innerHTML = renderAdminPortalView();
      return;
    }
  }

  if (typeof ACTIVITY_STATE !== 'undefined' && ACTIVITY_STATE.open) {
    if (location.pathname !== '/activity') {
      history.replaceState({ activity: true }, '', '/activity');
    }
    syncHeaderMode(null);
    syncBottomNav(false);
    prjView.classList.add('hidden');
    home.classList.remove('hidden', 'has-bnav');
    home.style.padding = '0';
    home.style.display = 'flex';
    home.style.flexDirection = 'column';
    home.innerHTML = renderActivityLogView();
    return;
  }

  if (typeof AI_STATE !== 'undefined' && AI_STATE.open) {
    syncHeaderMode(null);
    syncBottomNav(false);
    prjView.classList.add('hidden');
    home.classList.remove('hidden', 'has-bnav');
    home.style.padding = '0';
    home.style.display = '';
    home.style.flexDirection = '';
    home.innerHTML = renderAiSaathiView();
    return;
  }

  home.style.padding = '';
  home.style.display = '';
  home.style.flexDirection = '';

  const prj = getActiveProject();
  syncHeaderMode(prj);
  if (prj) {
    syncBottomNav(false);
    home.classList.add('hidden'); prjView.classList.remove('hidden');
    renderProjectView();
  } else {
    prjView.classList.add('hidden'); home.classList.remove('hidden');
    renderHomeView();
  }
}

function getPublicInviteUrl() {
  return `${location.origin}/invite`;
}

function buildInviteQrSvg(url) {
  if (typeof qrcode !== 'function') return '';
  const qr = qrcode(0, 'M');
  qr.addData(url);
  qr.make();
  return qr.createSvgTag(6, 2);
}

function qrIconSvg() {
  return `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <rect x="3" y="3" width="7" height="7" rx="1"></rect>
    <rect x="14" y="3" width="7" height="7" rx="1"></rect>
    <rect x="3" y="14" width="7" height="7" rx="1"></rect>
    <path d="M14 14h3v3h-3z"></path>
    <path d="M17 17h4v4h-4z"></path>
    <path d="M14 20h1"></path>
  </svg>`;
}

function externalLinkIconSvg() {
  return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path>
    <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path>
  </svg>`;
}

function shareIconSvg() {
  return `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <circle cx="18" cy="5" r="3"></circle>
    <circle cx="6" cy="12" r="3"></circle>
    <circle cx="18" cy="19" r="3"></circle>
    <line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line>
    <line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line>
  </svg>`;
}

function renderInviteStripHtml() {
  const url = getPublicInviteUrl();
  return `
    <div class="invite-strip">
      <button type="button" class="invite-strip-qr" onclick="openInviteQrModal()">
        ${qrIconSvg()}
        <span>Open QR</span>
      </button>
      <a class="invite-strip-open" href="${esc(url)}" target="_blank" rel="noopener">
        ${externalLinkIconSvg()}
        <span>Invite Link</span>
      </a>
      <button type="button" class="invite-strip-share" onclick="shareInviteLink()" title="लिंक शेयर करें">
        ${shareIconSvg()}
        <span>Share</span>
      </button>
    </div>
  `;
}

function openInviteQrModal() {
  const url = getPublicInviteUrl();
  const svg = buildInviteQrSvg(url);
  openModal(`
    <div class="inv-modal-head">
      <h3 class="modal-title" style="margin:0;">शादी निमंत्रण QR</h3>
      <button type="button" class="inv-modal-close" onclick="closeModal()" aria-label="बंद करें">✕</button>
    </div>
    <div class="invite-qr-box">${svg || '<div class="empty-state">QR लोड नहीं हुआ</div>'}</div>
    <div class="inv-modal-foot">
      <a class="inv-url-pill" href="${esc(url)}" target="_blank" rel="noopener">${esc(url)}</a>
      <button type="button" class="invite-strip-share" onclick="shareInviteLink()" title="लिंक शेयर करें">
        ${shareIconSvg()}
        <span>Share</span>
      </button>
    </div>
  `);
}

async function shareInviteLink() {
  const url = getPublicInviteUrl();
  const title = 'विवाह निमंत्रण · 05 मई 2027';
  if (navigator.share) {
    try { await navigator.share({ title, url }); return; } catch (e) {}
  }
  if (navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(url);
      showToast('लिंक कॉपी हो गया');
      return;
    } catch (e) {}
  }
  window.open('https://wa.me/?text=' + encodeURIComponent(`${title}\n${url}`), '_blank', 'noopener');
}

function openOverdueView() { KAAM_SORT = 'date'; APP.kaamViewMode = 'tasks'; switchHomeTab('kaam'); }

function renderHomeDashboardHtml() {
  const p = getCountdownParts();
  const tot = overallMoneyTotals();
  const pakkaPending = approvedPendingTasks().length;
  const raayCount = APP.tasks.filter(t => taskStage(t) === 'Raay').length;
  const due7 = next7DaysPakkaCount();
  const overdueN = overduePakkaTasks().length;
  const overdueHtml = overdueN > 0
    ? `<button class="overdue-bar" onclick="openOverdueView()"><span>${overdueN} काम की तारीख़ निकल गई</span><span>देखें ›</span></button>`
    : '';

  return `
    <div class="hero-cd">
      <div class="hero-date">${esc(formatDateIN(APP.weddingDate) || '05-05-2027')}</div>
      <div id="heroDays" class="hero-days">${p.days} Din Baaki</div>
      <div id="heroHms" class="hero-hms">${String(p.hours).padStart(2,'0')}h : ${String(p.mins).padStart(2,'0')}m : ${String(p.secs).padStart(2,'0')}s</div>
    </div>
    ${renderInviteStripHtml()}
    ${overdueHtml}
    <div class="home-stats" onclick="switchHomeTab('hisaab')" style="cursor:pointer;">
      <div class="stat-card stat-bud">
        <span class="stat-lbl">तय</span>
        <span class="stat-num">${formatINR(tot.budget)}</span>
      </div>
      <div class="stat-card stat-paid">
        <span class="stat-lbl">दिया</span>
        <span class="stat-num">${formatINR(tot.paid)}</span>
      </div>
      <div class="stat-card stat-due">
        <span class="stat-lbl">बाकी</span>
        <span class="stat-num">${formatINR(tot.baaki)}</span>
      </div>
    </div>
    <div class="home-stats">
      <div class="stat-card" onclick="switchHomeTab('projects')" style="cursor:pointer;">
        <span class="stat-ic">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path>
          </svg>
        </span>
        <span class="stat-num">${APP.projects.length}</span>
        <span class="stat-lbl">Projects</span>
      </div>
      <div class="stat-card" onclick="APP.kaamViewMode='tasks'; switchHomeTab('kaam')" style="cursor:pointer;">
        <span class="stat-ic">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polyline points="9 11 12 14 22 4"></polyline>
            <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path>
          </svg>
        </span>
        <span class="stat-inline">
          <span class="stat-num">${pakkaPending}</span>
          ${raayCount > 0 ? `<span class="stat-sub-it">${raayCount} तय बाकी</span>` : ''}
        </span>
        <span class="stat-lbl">कुल काम</span>
      </div>
      <div class="stat-card" onclick="APP.kaamViewMode='tasks'; switchHomeTab('kaam')" style="cursor:pointer;">
        <span class="stat-ic">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9"></circle>
            <polyline points="12 7 12 12 15 14"></polyline>
          </svg>
        </span>
        <span class="stat-num">${due7}</span>
        <span class="stat-lbl">इस हफ़्ते काम</span>
      </div>
    </div>
    <div class="quick-row">
      <button type="button" class="quick-btn" onclick="openQuickTaskModal()">+ काम</button>
      <button type="button" class="quick-btn" onclick="openAddPaymentModal('', '')">+ खर्च</button>
    </div>
  `;
}

function renderHomeView() {
  const home = document.getElementById('homeView');
  home.style.padding = '';
  home.style.display = '';
  home.style.flexDirection = '';
  home.classList.add('has-bnav');
  syncBottomNav(true);
  syncHeaderMode(null);

  let bodyHtml = '';
  if (APP.homeTab === 'home') {
    bodyHtml = renderHomeDashboardHtml();
  } else if (APP.homeTab === 'kaam') {
    const isGuests = APP.kaamViewMode === 'guests';
    const guestCnt = Array.isArray(APP.guests) ? APP.guests.length : 0;
    const switchBar = `
      <div class="an-filter-bar" style="margin-bottom:12px;">
        <button type="button" class="tab-pill ${!isGuests ? 'active' : ''}" onclick="switchKaamViewMode('tasks')">सभी काम</button>
        <button type="button" class="tab-pill ${isGuests ? 'active' : ''}" onclick="switchKaamViewMode('guests')">निमंत्रण सूची (${guestCnt})</button>
      </div>
    `;
    const innerBody = isGuests
      ? (typeof renderHomeGuestsHtml === 'function' ? renderHomeGuestsHtml() : '<div class="empty-state">लोड हो रहा है...</div>')
      : renderHomeKaamHtml();
    bodyHtml = switchBar + innerBody;
  } else if (APP.homeTab === 'hisaab') {
    bodyHtml = renderHomeHisaabHtml();
  } else {
    const rows = APP.projects.map((pr, idx) => {
      const seq = projectSeqLabel(pr.project_id, idx);
      const dateShort = formatDayMon(pr.tarikh);
      const money = projectMoneyTotals(pr.project_id);
      const noteText = String(pr.note || '').trim();
      const raayN = APP.tasks.filter(t => t.project_id === pr.project_id && taskStage(t) === 'Raay').length;

      const sideMeta = money.hasMoney
        ? `<span class="prj-money-chip">${esc(shortRupee(money.paid))} / ${esc(shortRupee(money.budget))}</span>`
        : (noteText ? `<span class="task-meta-note-inline">${esc(noteText)}</span>` : '');

      const raayChip = raayN > 0 ? `<span class="prj-raay-chip">${raayN} राय</span>` : '';
      const ringClass = money.pct >= 100 ? 'prj-ring full' : 'prj-ring';
      const rightHtml = money.hasMoney
        ? `${raayChip}<div class="${ringClass}" style="--pct:${money.pct}%"><span class="prj-ring-in">${money.pct}%</span></div>`
        : `${raayChip}<span class="rec-chev">›</span>`;

      return `
        <button class="rec-row" onclick="openProject('${pr.project_id}', 'task')">
          <div class="prj-left">
            <div class="prj-folder" aria-hidden="true">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path>
              </svg>
              <span class="prj-num">${esc(seq)}</span>
            </div>
            <div style="min-width:0; flex:1;">
              <div class="rec-name">${esc(pr.naam)}</div>
              <div class="task-meta-line">
                ${dateShort ? `<span class="task-meta-date-short">${esc(dateShort)}</span>` : ''}
                ${dateShort && sideMeta ? '<span>·</span>' : ''}
                ${sideMeta}
              </div>
            </div>
          </div>
          <div class="rec-right">${rightHtml}</div>
        </button>
      `;
    }).join('');

    bodyHtml = `<div class="recycler">${rows || '<div class="empty-state">Abhi koi project nahi hai.</div>'}</div>`;
  }

  home.innerHTML = `<div class="home-inner">${bodyHtml}</div>`;
}

function renderProjectView() {
  const view = document.getElementById('projectView');
  const prj = getActiveProject();
  if (!prj) return goHome();
  syncHeaderMode(prj);

  const focusedTask = APP.subTab === 'task' && APP.focusTaskId
    ? APP.tasks.find(t => t.task_id === APP.focusTaskId && t.project_id === prj.project_id)
    : null;

  if (focusedTask) {
    view.innerHTML = renderTaskDetailPageHtml(prj, focusedTask);
    if (TASK_PAGE_FOCUS_OWNER) {
      TASK_PAGE_FOCUS_OWNER = false;
      PICK.ownerOpen = true;
      PICK.ownerId = '';
      PICK.ownerName = ' ';
      refreshPickerMount('owner');
      const inp = document.getElementById('ownerCustomInp');
      if (inp) { inp.value = ''; PICK.ownerName = ''; inp.focus(); }
    }
    return;
  }

  let body = '';
  if (APP.subTab === 'task') body = renderTasksHtml(prj.project_id);
  else if (APP.subTab === 'notes') body = renderNotesHtml(prj.project_id);
  else if (APP.subTab === 'hisaab') body = renderProjectHisaabHtml(prj.project_id);
  else if (APP.subTab === 'files') {
    body = typeof renderProjectFilesHtml === 'function'
      ? renderProjectFilesHtml(prj.project_id)
      : '<div class="empty-state">Files लोड हो रहा है...</div>';
  } else {
    body = renderChatHtml(prj.project_id);
  }

  view.innerHTML = `
    <div class="sub-bar">
      <div class="sub-inner" style="overflow-x:auto;">
        <div class="tab-pills">
          <button class="tab-pill ${APP.subTab === 'task' ? 'active' : ''}" onclick="switchSubTab('task')">Kaam</button>
          <button class="tab-pill ${APP.subTab === 'chat' ? 'active' : ''}" onclick="switchSubTab('chat')">Chat</button>
          <button class="tab-pill ${APP.subTab === 'notes' ? 'active' : ''}" onclick="switchSubTab('notes')">Notes</button>
          <button class="tab-pill ${APP.subTab === 'hisaab' ? 'active' : ''}" onclick="switchSubTab('hisaab')">Hisaab</button>
          <button class="tab-pill ${APP.subTab === 'files' ? 'active' : ''}" onclick="switchSubTab('files')">Files</button>
        </div>
      </div>
    </div>
    ${body}
  `;

  if (APP.subTab === 'chat') {
    const inp = document.getElementById('chatInp');
    if (inp) { inp.value = readDraft('chat', prj.project_id, ''); autoGrowChatInput(inp); }
    const box = document.getElementById('chatScroll');
    if (box) box.scrollTop = box.scrollHeight;
    renderTypingLine();
  }
}

function openAddProjectModal() {
  openModal(`
    <h3 class="modal-title">Naya Project</h3>
    <input id="mPrjName" class="modal-inp" placeholder="Naam (jaise Baarat, Card)" />
    <input id="mPrjDate" type="date" class="modal-inp" />
    <textarea id="mPrjNote" class="modal-inp" rows="2" placeholder="नोट (ज़रूरी हो तो)"></textarea>
    <div class="modal-actions">
      <button class="btn-ghost" onclick="closeModal()">बंद करें</button>
      <button id="saveNewPrjBtn" class="btn-primary" onclick="saveNewProject()">Save</button>
    </div>
  `);
}

async function saveNewProject() {
  const naam = document.getElementById('mPrjName').value.trim();
  const tarikh = document.getElementById('mPrjDate').value || null;
  const note = (document.getElementById('mPrjNote').value || '').trim();
  if (!naam) return;
  const btn = document.getElementById('saveNewPrjBtn');
  setBtnBusy(btn, true, 'सेव...');
  const project_id = nextCode(APP.projects, 'project_id', 'PRJ-', 2);
  const row = { project_id, naam, tarikh, note, status: 'Active' };
  const { error } = await sb.from('projects').insert(row);
  setBtnBusy(btn, false);
  if (error) return showToast('Project save nahi hua');
  APP.projects.push(row);
  if (typeof logActivity === 'function') {
    logActivity({ projectId: project_id, projectName: naam, actionType: 'project_add', summary: `नया प्रोजेक्ट जोड़ा: ${naam}` });
  }
  saveCache();
  closeModal();
  showToast('Saved');
  openProject(project_id, 'task');
}

function openModal(html) {
  document.getElementById('modalCard').innerHTML = html;
  document.getElementById('modalBackdrop').classList.remove('hidden');
}
function closeModal() { document.getElementById('modalBackdrop').classList.add('hidden'); }

function esc(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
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

function syncVisualViewport() {
  if (!window.visualViewport) return;
  document.documentElement.style.setProperty('--vvh', window.visualViewport.height + 'px');
  window.scrollTo(0, 0);
  if (typeof AI_STATE !== 'undefined' && AI_STATE.open) {
    const aiBox = document.getElementById('aiScroll');
    if (aiBox) aiBox.scrollTop = aiBox.scrollHeight;
  } else if (APP.subTab === 'chat') {
    const box = document.getElementById('chatScroll');
    if (box) box.scrollTop = box.scrollHeight;
  }
}

let allowExitOnce = false;
function armHomeGuard() {
  if ((typeof ADMIN_STATE !== 'undefined' && ADMIN_STATE.open) ||
      (typeof ACTIVITY_STATE !== 'undefined' && ACTIVITY_STATE.open) ||
      (typeof AI_STATE !== 'undefined' && AI_STATE.open)) return;
  if (APP.authState === 'ready' && !APP.projectId && !(history.state && history.state.vivahGuard)) {
    history.pushState({ vivahGuard: true }, '', '/' + (APP.homeTab || 'home'));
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
function confirmExitApp() { closeModal(); allowExitOnce = true; history.back(); }

document.addEventListener('click', ev => {
  const wrap = document.querySelector('.profile-wrap');
  if (wrap && !wrap.contains(ev.target)) closeProfileMenu();
});
document.addEventListener('pointerdown', armHomeGuard, { passive: true });
window.addEventListener('popstate', () => {
  if (allowExitOnce) { allowExitOnce = false; return; }
  if (APP.authState !== 'ready') return;

  const clean = location.pathname.replace(/^\/+|\/+$/g, '');
  if (clean === 'admin' && typeof ADMIN_STATE !== 'undefined' && isAdminUser()) {
    openAdminPortal(false);
    return;
  }
  if (typeof ADMIN_STATE !== 'undefined' && ADMIN_STATE.open && clean !== 'admin') {
    closeAdminPortal(false);
    return;
  }
  if (clean === 'activity' && typeof ACTIVITY_STATE !== 'undefined') {
    openActivityLog(false);
    return;
  }
  if (typeof ACTIVITY_STATE !== 'undefined' && ACTIVITY_STATE.open && clean !== 'activity') {
    closeActivityLog(false);
    return;
  }

  const { pid } = parseRoute(location.pathname);
  if (!pid && !APP.projectId) {
    history.pushState({ vivahGuard: true }, '', '/' + (APP.homeTab || 'home'));
    openExitConfirm();
    return;
  }
  TASK_PAGE_MONEY_OPEN = false;
  TASK_PAGE_FOCUS_OWNER = false;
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
  window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => {}); });
}
setInterval(renderTypingLine, 1200);
initApp();
