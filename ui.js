function canAccessGuestsTab() {
  if (typeof isAdminUser === 'function' && isAdminUser()) return true;
  const r = String((APP.profile && (APP.profile.status || APP.profile.role)) || '').trim().toLowerCase();
  if (r === 'viewer' || r === 'limited' || r === 'pending') return false;
  return Boolean(APP.profile && APP.profile.can_access_guests);
}

function isAppOffline() {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

function pulseOfflineBar(customMsg) {
  const bar = document.getElementById('offlineBanner');
  if (!bar) return;
  bar.classList.remove('hidden');
  if (customMsg) bar.innerText = customMsg;
  bar.classList.remove('offline-flash');
  void bar.offsetWidth;
  bar.classList.add('offline-flash');
  clearTimeout(bar._resetT);
  bar._resetT = setTimeout(() => {
    if (isAppOffline()) bar.innerText = 'You are offline';
  }, 2200);
}

function requireOnlineAction(msg) {
  if (!isAppOffline()) return true;
  pulseOfflineBar(msg || 'You are offline — internet aane par edit hoga');
  return false;
}

function syncOfflineBanner() {
  const frame = document.querySelector('.app-frame');
  if (!frame) return;
  let bar = document.getElementById('offlineBanner');
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'offlineBanner';
    bar.className = 'offline-bar hidden';
    bar.innerText = 'You are offline';
    frame.insertBefore(bar, frame.firstChild);
  }
  const off = isAppOffline();
  bar.classList.toggle('hidden', !off);
  if (off) bar.innerText = 'You are offline';
}

window.addEventListener('online', () => {
  syncOfflineBanner();
  showToast('Back online');
  if (APP.session) bootSession(APP.session, false);
});
window.addEventListener('offline', () => {
  syncOfflineBanner();
});

function openOnlineMemberWhatsApp(uid) {
  const pool = (APP.allUsers && APP.allUsers.length) ? APP.allUsers : (APP.members || []);
  const u = pool.find(x => x.id === uid);
  const rawPhone = (u && u.phone) ? String(u.phone).replace(/\D/g, '') : '';
  if (!rawPhone) {
    showToast('WhatsApp par baat karne ke liye mobile number jodein');
    return;
  }
  const waNum = rawPhone.length === 10 ? '91' + rawPhone : rawPhone;
  closeProfileMenu();
  window.open(`https://wa.me/${waNum}`, '_blank', 'noopener');
}

function sortProjectsList(list) {
  return (Array.isArray(list) ? list : []).slice().sort((a, b) => {
    const hasOa = a.sort_order != null && a.sort_order !== '';
    const hasOb = b.sort_order != null && b.sort_order !== '';
    if (hasOa && hasOb && Number(a.sort_order) !== Number(b.sort_order)) {
      return Number(a.sort_order) - Number(b.sort_order);
    }
    if (hasOa !== hasOb) return hasOa ? -1 : 1;
    const da = String(a.tarikh || '9999-99-99').slice(0, 10);
    const db = String(b.tarikh || '9999-99-99').slice(0, 10);
    if (da !== db) return da.localeCompare(db);
    return String(a.project_id || '').localeCompare(String(b.project_id || ''));
  });
}

let _prjHoldTimer = null;
let _prjHoldTriggered = false;

function startProjectHold(pid) {
  _prjHoldTriggered = false;
  clearTimeout(_prjHoldTimer);
  _prjHoldTimer = setTimeout(() => {
    _prjHoldTriggered = true;
    openProjectQuickSummaryModal(pid);
  }, 480);
}

function cancelProjectHold() {
  clearTimeout(_prjHoldTimer);
}

function handleProjectRowClick(pid) {
  if (_prjHoldTriggered) {
    _prjHoldTriggered = false;
    return;
  }
  openProject(pid, 'task');
}

function openProjectQuickSummaryModal(pid) {
  const prj = (APP.projects || []).find(p => p.project_id === pid);
  if (!prj) return;
  const dateTxt = prj.tarikh ? (formatDayMon(prj.tarikh) || formatDateIN(prj.tarikh)) : 'Tarikh tay nahi';
  const money = typeof projectMoneyTotals === 'function'
    ? projectMoneyTotals(pid)
    : { budget: 0, paid: 0, baaki: 0, hasMoney: false };
  const pTasks = (APP.tasks || []).filter(t => t.project_id === pid && taskStage(t) !== 'Archive');
  const undN = pTasks.filter(t => taskStage(t) === 'Raay').length;
  const todoN = pTasks.filter(t => taskStage(t) === 'Pakka').length;
  const doneN = pTasks.filter(t => taskStage(t) === 'Ho gaya').length;

  openModal(`
    <div class="inv-modal-head">
      <span class="task-page-prj" style="margin:0;">📅 ${esc(dateTxt)}</span>
      <button type="button" class="inv-modal-close" onclick="closeModal()" aria-label="Close">✕</button>
    </div>
    <h3 class="modal-title" style="margin-bottom:10px; line-height:1.35;">${esc(prj.naam)}</h3>

    <div class="money-ro-grid three-cols" style="margin-bottom:8px;">
      <div class="money-ro">
        <div class="money-ro-lbl">Tay</div>
        <div class="money-ro-val">${formatINR(money.budget)}</div>
      </div>
      <div class="money-ro">
        <div class="money-ro-lbl">Diya</div>
        <div class="money-ro-val" style="color:var(--ok);">${formatINR(money.paid)}</div>
      </div>
      <div class="money-ro">
        <div class="money-ro-lbl">Baaki</div>
        <div class="money-ro-val" style="color:${money.baaki > 0 ? 'var(--no)' : 'var(--ink)'};">${formatINR(money.baaki)}</div>
      </div>
    </div>

    <div class="money-ro-grid three-cols" style="margin-bottom:10px;">
      <div class="money-ro" style="background:#FFFBEB; border-color:#FDE68A;">
        <div class="money-ro-lbl">Undecided</div>
        <div class="money-ro-val" style="color:#92400E;">${undN}</div>
      </div>
      <div class="money-ro" style="background:#FDF2F4; border-color:#FBCFE8;">
        <div class="money-ro-lbl">To Do</div>
        <div class="money-ro-val" style="color:var(--accent);">${todoN}</div>
      </div>
      <div class="money-ro" style="background:#F0FDF4; border-color:#BBF7D0;">
        <div class="money-ro-lbl">Done</div>
        <div class="money-ro-val" style="color:var(--ok);">${doneN}</div>
      </div>
    </div>

    ${prj.note ? `<div class="tsk-note-box" style="margin-top:0; margin-bottom:10px; cursor:default;">${esc(prj.note)}</div>` : ''}

    <div class="modal-actions" style="justify-content:space-between;">
      <button type="button" class="btn-ghost" onclick="closeModal()">Band karein</button>
      <button type="button" class="btn-primary" onclick="closeModal(); openProject('${esc(pid)}', 'task')">Project kholein ›</button>
    </div>
  `);
}

function isRestrictedReadOnlyRole() {
  const r = String((APP.profile && (APP.profile.status || APP.profile.role)) || '').trim().toLowerCase();
  return r === 'viewer' || r === 'limited';
}

function ensureRingBrandBadge() {
  const brand = document.getElementById('homeBrand');
  if (brand && !brand.dataset.homeBound) {
    brand.dataset.homeBound = '1';
    brand.onclick = () => goHome(true);
  }
  const badge = document.querySelector('#homeBrand .brand-badge');
  if (!badge || badge.dataset.ringReady === '1') return;
  badge.dataset.ringReady = '1';
  badge.innerHTML = `
    <svg width="22" height="22" viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <circle cx="15.5" cy="21.5" r="8.5" stroke="#FFFFFF" stroke-width="3"></circle>
      <circle cx="24.5" cy="21.5" r="8.5" stroke="#FCD34D" stroke-width="3"></circle>
      <polygon points="15.5,7 18.5,11.5 12.5,11.5" fill="#FCD34D"></polygon>
    </svg>
  `;
}

function formatCompactMoney(n, mode) {
  const num = Math.max(0, Number(n) || 0);
  if (num >= 100000) {
    const lakhs = num / 100000;
    const rounded = mode === 'ceil'
      ? Math.ceil(lakhs * 100) / 100
      : Math.floor(lakhs * 100) / 100;
    const cleanStr = Number(rounded.toFixed(2)).toString();
    return '₹' + cleanStr + 'L';
  }
  if (num >= 1000) {
    const kVal = mode === 'ceil' ? Math.ceil(num / 1000) : Math.floor(num / 1000);
    return '₹' + kVal + 'k';
  }
  return '₹' + Math.round(num);
}

function roundDiyaFloorK(n) {
  return formatCompactMoney(n, 'floor');
}

function roundTayCeilK(n) {
  return formatCompactMoney(n, 'ceil');
}

function canUseAiSaathi() {
  if (typeof isAdminUser === 'function' && isAdminUser()) return true;
  const role = String((APP.profile && (APP.profile.status || APP.profile.role)) || '').trim().toLowerCase();
  if (role === 'member') return true;
  return Boolean(APP.profile && APP.profile.can_use_ai);
}

const INITIAL_CLEAN_PATH = location.pathname.replace(/^\/+|\/+$/g, '');
if (INITIAL_CLEAN_PATH === 'admin' && typeof ADMIN_STATE !== 'undefined') {
  ADMIN_STATE.open = true;
}
if (INITIAL_CLEAN_PATH === 'activity' && typeof ACTIVITY_STATE !== 'undefined') {
  ACTIVITY_STATE.open = true;
}
if (INITIAL_CLEAN_PATH === 'invite-studio' && typeof INVITE_STUDIO_STATE !== 'undefined') {
  INVITE_STUDIO_STATE.open = true;
}
if (INITIAL_CLEAN_PATH === 'export' && typeof EXPORT_STATE !== 'undefined') {
  EXPORT_STATE.open = true;
}

function canEditInviteStudio() {
  if (typeof isAdminUser === 'function' && isAdminUser()) return true;
  return Boolean(APP.profile && APP.profile.can_edit_invite);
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
  return `${editIconSvg()}<span>${esc(label || 'Likhein')}</span>`;
}

function ensureInviteStudioMenuItem() {
  const syncBtn = document.getElementById('pmSyncBtn');
  if (!syncBtn) return null;
  let btn = document.getElementById('pmInviteStudioBtn');
  if (!btn) {
    btn = document.createElement('button');
    btn.id = 'pmInviteStudioBtn';
    btn.className = 'pm-item hidden';
    btn.innerText = 'Invite Studio';
    btn.onclick = ev => {
      ev.stopPropagation();
      closeProfileMenu();
      if (typeof openInviteStudio === 'function') openInviteStudio();
      else showToast('Invite Studio jald hi khulega');
    };
    syncBtn.insertAdjacentElement('beforebegin', btn);
  }
  return btn;
}

function ensureCsvMenuItem() {
  const syncBtn = document.getElementById('pmSyncBtn');
  if (!syncBtn) return null;
  let btn = document.getElementById('pmCsvBtn');
  if (!btn) {
    btn = document.createElement('button');
    btn.id = 'pmCsvBtn';
    btn.className = 'pm-item hidden';
    btn.innerText = 'Report Export';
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
  const limited = typeof isLimitedUser === 'function' && isLimitedUser();

  document.getElementById('pmLogoutBtn').classList.toggle('hidden', !loggedIn);
  document.getElementById('pmSyncBtn').classList.toggle('hidden', !loggedIn);

  if (typeof ensureAiMenuItem === 'function') {
    const aiBtn = ensureAiMenuItem();
    if (aiBtn) aiBtn.classList.toggle('hidden', APP.authState !== 'ready' || !canUseAiSaathi());
    const pill = document.getElementById('pmAiCredits');
    if (pill && typeof AI_STATE !== 'undefined') {
      pill.innerText = String(AI_STATE.credits);
    }
  }

  const invStudioBtn = ensureInviteStudioMenuItem();
  if (invStudioBtn) {
    invStudioBtn.classList.toggle('hidden', APP.authState !== 'ready' || !canEditInviteStudio());
  }

  if (typeof ensureAdminMenuItem === 'function') {
    const admBtn = ensureAdminMenuItem();
    if (admBtn) admBtn.classList.toggle('hidden', APP.authState !== 'ready' || !isAdminUser());
  }

  const csvBtn = ensureCsvMenuItem();
  if (csvBtn) csvBtn.classList.toggle('hidden', APP.authState !== 'ready' || isRestrictedReadOnlyRole());

  if (typeof ensureActivityMenuItem === 'function') {
    const actBtn = ensureActivityMenuItem();
    if (actBtn) actBtn.classList.toggle('hidden', APP.authState !== 'ready' || isRestrictedReadOnlyRole());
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
  document.getElementById('pmEmail').innerText = loggedIn ? APP.profile.email : 'Login zaroori hai';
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
      const uid = typeof u === 'string' ? '' : (u.uid || '');
      const name = typeof u === 'string' ? u : u.name;
      const dp = typeof u === 'string' ? '' : (u.dp || '');
      const av = dp
        ? `<img class="online-av" src="${esc(dp)}" alt="" />`
        : `<span class="online-av">${esc((name[0] || 'M').toUpperCase())}</span>`;
      return `<div class="online-row" style="cursor:pointer;" onclick="event.stopPropagation(); openOnlineMemberWhatsApp('${esc(uid)}')" title="WhatsApp par baat karein">${av}<span class="online-name">${esc(name)}</span><span style="font-size:0.72rem; opacity:0.8;">💬</span><span class="live-dot"></span></div>`;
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
  if (!requireOnlineAction('You are offline — refresh nahi ho sakta')) return;
  const btn = document.getElementById('pmSyncBtn');
  if (btn) btn.innerHTML = '<span>Refresh ho raha hai...</span><span class="mini-spin"></span>';
  try {
    if (APP.session) await bootSession(APP.session, false);
    if (typeof refreshAiCredits === 'function') await refreshAiCredits();
    closeProfileMenu();
    showToast('Update ho gaya');
  } catch (e) {
    showToast('Sync nahi ho paya');
  } finally {
    if (btn) btn.innerHTML = '<span>Refresh karein</span>';
  }
}

function getActiveProject() {
  const list = typeof visibleProjectsList === 'function' ? visibleProjectsList() : APP.projects;
  return list.find(p => p.project_id === APP.projectId) || null;
}

function goHome(forceHomeTab = false) {
  if (APP.authState !== 'ready') return;
  if (typeof ADMIN_STATE !== 'undefined' && ADMIN_STATE.open) {
    closeAdminPortal(true);
    return;
  }
  if (typeof ACTIVITY_STATE !== 'undefined' && ACTIVITY_STATE.open) {
    closeActivityLog(true);
    return;
  }
  if (typeof EXPORT_STATE !== 'undefined' && EXPORT_STATE.open) {
    closeExportPage(true);
    return;
  }
  if (typeof INVITE_STUDIO_STATE !== 'undefined' && INVITE_STUDIO_STATE.open) {
    closeInviteStudio(true);
    return;
  }
  if (typeof INVITE_STUDIO_STATE !== 'undefined' && INVITE_STUDIO_STATE.open) {
    if (location.pathname !== '/invite-studio') {
      history.replaceState({ inviteStudio: true }, '', '/invite-studio');
    }
    syncHeaderMode(null);
    syncBottomNav(false);
    prjView.classList.add('hidden');
    home.classList.remove('hidden', 'has-bnav');
    home.style.padding = '0';
    home.style.display = 'flex';
    home.style.flexDirection = 'column';
    home.innerHTML = renderInviteStudioView();
    return;
  }

  if (typeof EXPORT_STATE !== 'undefined' && EXPORT_STATE.open) {
    if (location.pathname !== '/export') {
      history.replaceState({ exportPage: true }, '', '/export');
    }
    syncHeaderMode(null);
    syncBottomNav(false);
    prjView.classList.add('hidden');
    home.classList.remove('hidden', 'has-bnav');
    home.style.padding = '0';
    home.style.display = 'flex';
    home.style.flexDirection = 'column';
    if (isRestrictedReadOnlyRole()) {
      home.innerHTML = `
        <div class="ws-body" style="display:flex; align-items:center; justify-content:center;">
          <div class="gate-card">
            <h2 class="gate-title">Aapko iski anumati nahi hai</h2>
            <p class="gate-sub">Report Export sirf Admin aur Members ke liye uplabdh hai.</p>
          </div>
        </div>
      `;
    } else {
      home.innerHTML = renderExportPageView();
    }
    return;
  }

  if (typeof AI_STATE !== 'undefined' && AI_STATE.open) {
    closeAiSaathi();
    return;
  }
  if (!forceHomeTab && APP.projectId && APP.subTab === 'task' && APP.focusTaskId) {
    closeTaskPage();
    return;
  }
  TASK_PAGE_MONEY_OPEN = false;
  TASK_PAGE_FOCUS_OWNER = false;
  if (forceHomeTab === true) {
    APP.homeTab = 'home';
  }
  APP.projectId = null;
  APP.focusTaskId = null;
  APP.subTab = 'task';
  syncUrl(true);
  syncTypingChannel();
  renderAll();
  armHomeGuard();
}

function openProject(pid, tab, taskId) {
  if (typeof canViewProject === 'function' && !canViewProject(pid)) {
    return showToast('Aapko is project ki anumati nahi hai');
  }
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
  APP.subTab = (tab === 'chat' && isRestrictedReadOnlyRole()) ? 'task' : (tab || 'task');
  if (typeof ensureProjectSubDataLoaded === 'function') ensureProjectSubDataLoaded(pid, APP.subTab);
  syncUrl(true);
  syncTypingChannel();
  renderAll();
}

function openTaskPage(pid, taskId, openMoney, focusOwner) {
  if (typeof canViewProject === 'function' && !canViewProject(pid)) {
    return showToast('Aapko is project ki anumati nahi hai');
  }
  if (typeof ADMIN_STATE !== 'undefined' && ADMIN_STATE.open) {
    if (typeof stopAdminPreviewAudio === 'function') stopAdminPreviewAudio();
    ADMIN_STATE.open = false;
  }
  if (typeof ACTIVITY_STATE !== 'undefined') ACTIVITY_STATE.open = false;
  if (typeof AI_STATE !== 'undefined') AI_STATE.open = false;
  const editable = typeof canEditProject === 'function' ? canEditProject(pid) : true;
  TASK_PAGE_MONEY_OPEN = Boolean(openMoney);
  TASK_PAGE_FOCUS_OWNER = Boolean(focusOwner && editable);
  TASK_PAGE_EDIT_MODE = Boolean(focusOwner && editable);
  if (typeof TASK_NOTE_EXPANDED !== 'undefined') TASK_NOTE_EXPANDED = false;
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
  if (tab === 'chat' && isRestrictedReadOnlyRole()) return;
  TASK_PAGE_MONEY_OPEN = false;
  TASK_PAGE_FOCUS_OWNER = false;
  APP.subTab = tab;
  APP.focusTaskId = null;
  if (APP.projectId && typeof ensureProjectSubDataLoaded === 'function') {
    if (isAppOffline() && !['task', 'hisaab'].includes(tab)) pulseOfflineBar('You are offline — sirf cached data dikh raha hai');
    ensureProjectSubDataLoaded(APP.projectId, tab);
  }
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
  APP.homeTab = ['home', 'projects', 'kaam', 'hisaab', 'files'].includes(tab) ? tab : 'home';
  syncUrl(false);
  syncHeaderMode(null);
  renderHomeView();
}

function switchKaamViewMode(mode) {
  const allowGst = canAccessGuestsTab();
  APP.kaamViewMode = (allowGst && mode === 'guests') ? 'guests' : 'tasks';
  if (APP.kaamViewMode === 'guests') {
    if (typeof ensureGuestsLoaded === 'function') ensureGuestsLoaded();
    if (!APP.inviteCard && sb && !isAppOffline()) {
      sb.from('invite_card').select('*').eq('id', 'main').maybeSingle().then(({ data }) => {
        if (data) APP.inviteCard = data;
      });
    }
  }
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

let HOME_BUDGET_REVEALED = false;
let HOME_BUDGET_SEC_LEFT = 0;
let _homeBudgetTimer = null;

function _paintHomeBudgetValues() {
  const tot = overallMoneyTotals();
  const tayEl = document.getElementById('hmTayVal');
  const diyaEl = document.getElementById('hmDiyaVal');
  const baakiEl = document.getElementById('hmBaakiVal');
  const eyeBtn = document.getElementById('hmBudgetEyeBtn');
  const secTag = document.getElementById('hmBudgetSecTag');

  if (tayEl) tayEl.innerText = HOME_BUDGET_REVEALED ? formatINR(tot.budget) : '₹••••••';
  if (diyaEl) diyaEl.innerText = HOME_BUDGET_REVEALED ? formatINR(tot.paid) : '₹•••••';
  if (baakiEl) baakiEl.innerText = HOME_BUDGET_REVEALED ? formatINR(tot.baaki) : '₹••••••';
  if (eyeBtn) {
    eyeBtn.innerHTML = HOME_BUDGET_REVEALED ? eyeOffSvg() : eyeOpenSvg();
    eyeBtn.title = HOME_BUDGET_REVEALED ? 'Budget chhupayein' : '10s ke liye budget dekhein';
  }
  if (secTag) {
    if (HOME_BUDGET_REVEALED && HOME_BUDGET_SEC_LEFT > 0) {
      secTag.innerText = `${HOME_BUDGET_SEC_LEFT}s`;
      secTag.classList.remove('hidden');
    } else {
      secTag.classList.add('hidden');
    }
  }
}

function toggleHomeBudgetPeek(ev) {
  if (ev) ev.stopPropagation();
  if (_homeBudgetTimer) {
    clearInterval(_homeBudgetTimer);
    _homeBudgetTimer = null;
  }
  if (HOME_BUDGET_REVEALED) {
    HOME_BUDGET_REVEALED = false;
    HOME_BUDGET_SEC_LEFT = 0;
    _paintHomeBudgetValues();
    return;
  }
  HOME_BUDGET_REVEALED = true;
  HOME_BUDGET_SEC_LEFT = 10;
  _paintHomeBudgetValues();

  _homeBudgetTimer = setInterval(() => {
    HOME_BUDGET_SEC_LEFT -= 1;
    if (HOME_BUDGET_SEC_LEFT <= 0) {
      clearInterval(_homeBudgetTimer);
      _homeBudgetTimer = null;
      HOME_BUDGET_REVEALED = false;
      HOME_BUDGET_SEC_LEFT = 0;
    }
    _paintHomeBudgetValues();
  }, 1000);
}

function eyeOpenSvg() {
  return `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
    <circle cx="12" cy="12" r="3"></circle>
  </svg>`;
}

function eyeOffSvg() {
  return `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path>
    <line x1="1" y1="1" x2="23" y2="23"></line>
  </svg>`;
}

function startCountdownLoop() {
  if (APP.timer) clearInterval(APP.timer);
  const paint = () => {
    const p = getCountdownParts();
    const dEl = document.getElementById('cdDaysVal');
    const hEl = document.getElementById('cdHoursVal');
    const mEl = document.getElementById('cdMinsVal');
    const sEl = document.getElementById('cdSecsVal');
    if (dEl) dEl.innerText = String(p.days);
    if (hEl) hEl.innerText = String(p.hours).padStart(2, '0');
    if (mEl) mEl.innerText = String(p.mins).padStart(2, '0');
    if (sEl) sEl.innerText = String(p.secs).padStart(2, '0');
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
  if (APP.homeTab === 'kaam') return APP.kaamViewMode === 'guests' ? 'Nimantran List' : 'Kaam';
  if (APP.homeTab === 'hisaab') return 'Hisaab';
  if (APP.homeTab === 'files') return 'Files';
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

  const limited = typeof isLimitedUser === 'function' && isLimitedUser();
  const canEditAny = typeof canEditAnyProject === 'function' ? canEditAnyProject() : true;

  // Inside a project: show '+ Add' only if user has edit rights on this project
  if (prj) {
    const canEditPrj = typeof canEditProject === 'function' ? canEditProject(prj.project_id) : true;
    const focused = APP.subTab === 'task' && APP.focusTaskId;
    if (focused || APP.subTab === 'chat' || !canEditPrj) {
      btn.classList.add('hidden');
      return;
    }
    btn.classList.remove('hidden');
    if (APP.subTab === 'task') {
      btn.innerHTML = '<span>+ Kaam</span>';
      btn.title = 'Naya kaam jodein';
      btn.onclick = () => openAddTaskModal();
    } else if (APP.subTab === 'notes') {
      btn.innerHTML = '<span>+ Note</span>';
      btn.title = 'Naya note likhein';
      btn.onclick = () => openNoteEditor();
    } else if (APP.subTab === 'hisaab') {
      btn.innerHTML = '<span>+ Kharch</span>';
      btn.title = 'Naya kharch jodein';
      btn.onclick = () => openAddPaymentModal(prj.project_id, '');
    } else if (APP.subTab === 'files') {
      btn.innerHTML = '<span>+ File</span>';
      btn.title = 'Parchi / receipt upload karein';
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

  // Sub-pages (Admin / Activity / Invite Studio)
  if ((typeof ADMIN_STATE !== 'undefined' && ADMIN_STATE.open) ||
      (typeof ACTIVITY_STATE !== 'undefined' && ACTIVITY_STATE.open) ||
      (typeof INVITE_STUDIO_STATE !== 'undefined' && INVITE_STUDIO_STATE.open) ||
      (typeof EXPORT_STATE !== 'undefined' && EXPORT_STATE.open)) {
    btn.classList.add('hidden');
    return;
  }

  // AI Saathi page
  if (typeof INVITE_STUDIO_STATE !== 'undefined' && INVITE_STUDIO_STATE.open) {
    if (location.pathname !== '/invite-studio') {
      history.replaceState({ inviteStudio: true }, '', '/invite-studio');
    }
    syncHeaderMode(null);
    syncBottomNav(false);
    prjView.classList.add('hidden');
    home.classList.remove('hidden', 'has-bnav');
    home.style.padding = '0';
    home.style.display = 'flex';
    home.style.flexDirection = 'column';
    home.innerHTML = renderInviteStudioView();
    return;
  }

  if (typeof EXPORT_STATE !== 'undefined' && EXPORT_STATE.open) {
    if (location.pathname !== '/export') {
      history.replaceState({ exportPage: true }, '', '/export');
    }
    syncHeaderMode(null);
    syncBottomNav(false);
    prjView.classList.add('hidden');
    home.classList.remove('hidden', 'has-bnav');
    home.style.padding = '0';
    home.style.display = 'flex';
    home.style.flexDirection = 'column';
    if (isRestrictedReadOnlyRole()) {
      home.innerHTML = `
        <div class="ws-body" style="display:flex; align-items:center; justify-content:center;">
          <div class="gate-card">
            <h2 class="gate-title">Aapko iski anumati nahi hai</h2>
            <p class="gate-sub">Report Export sirf Admin aur Members ke liye uplabdh hai.</p>
          </div>
        </div>
      `;
    } else {
      home.innerHTML = renderExportPageView();
    }
    return;
  }

  if (typeof AI_STATE !== 'undefined' && AI_STATE.open) {
    btn.classList.remove('hidden');
    btn.innerHTML = `<span>${AI_STATE.credits} credits</span>`;
    btn.title = 'Bache credits';
    btn.onclick = () => {
      if (AI_STATE.credits <= 0) {
        showToast('Aapka credit khatam ho chuka hai, kripya kal dubara try karein.');
      } else {
        showToast(`${AI_STATE.credits} credits baaki hain`);
      }
    };
    return;
  }

  // Home Dashboard: show '✦ AI' launcher pill only for users with AI access
  if (APP.homeTab === 'home') {
    if (!canUseAiSaathi()) {
      btn.classList.add('hidden');
      return;
    }
    btn.classList.remove('hidden');
    btn.innerHTML = '<span>✦ AI</span>';
    btn.title = 'AI Saathi kholein';
    btn.onclick = () => {
      if (typeof openAiSaathi === 'function') openAiSaathi();
    };
    return;
  }

  if (APP.homeTab === 'projects') {
    if (!canEditAny || limited) {
      btn.classList.add('hidden');
      return;
    }
    btn.classList.remove('hidden');
    btn.innerHTML = '<span>+ Project jodein</span>';
    btn.title = 'Naya project';
    btn.onclick = () => openAddProjectModal();
    return;
  }

  if (APP.homeTab === 'kaam') {
    if (APP.kaamViewMode === 'guests' && canAccessGuestsTab()) {
      btn.classList.remove('hidden');
      btn.innerHTML = '<span>+ Naam jodein</span>';
      btn.title = 'Naya atithi jodein';
      btn.onclick = () => {
        if (typeof openGuestFormModal === 'function') openGuestFormModal('');
      };
      return;
    }
    btn.classList.remove('hidden');
    const lbl = KAAM_SORT === 'me_first' ? 'Mera pehle' : 'Tarikh';
    btn.innerHTML = `${filterIconSvg()}<span>${lbl}</span>`;
    btn.title = 'Kram badlein';
    btn.onclick = () => openKaamSortModal();
    return;
  }

  if (APP.homeTab === 'hisaab') {
    if (!canEditAny || limited) {
      btn.classList.add('hidden');
      return;
    }
    btn.classList.remove('hidden');
    btn.innerHTML = '<span>+ Kharch jodein</span>';
    btn.title = 'Naya kharch';
    btn.onclick = () => openAddPaymentModal('', '');
    return;
  }

  if (APP.homeTab === 'files') {
    if (!canEditAny) {
      btn.classList.add('hidden');
      return;
    }
    btn.classList.remove('hidden');
    btn.innerHTML = '<span>+ File</span>';
    btn.title = 'Nayi file upload karein';
    btn.onclick = () => openGlobalFileUploadModal();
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

  if (typeof ADMIN_STATE !== 'undefined' && ADMIN_STATE.open && APP.authState === 'ready') {
    bar.classList.add('in-project');
    brand.classList.add('hidden');
    slot.classList.remove('hidden');
    document.getElementById('hdrPrjTitle').innerText = 'Admin Portal';
    document.getElementById('hdrPrjSub').innerText = APP.appName;
    syncHeaderAction(null);
    return;
  }

  if (typeof EXPORT_STATE !== 'undefined' && EXPORT_STATE.open && APP.authState === 'ready') {
    bar.classList.add('in-project');
    brand.classList.add('hidden');
    slot.classList.remove('hidden');
    document.getElementById('hdrPrjTitle').innerText = 'Report Export';
    document.getElementById('hdrPrjSub').innerText = APP.appName;
    syncHeaderAction(null);
    return;
  }

  if (typeof INVITE_STUDIO_STATE !== 'undefined' && INVITE_STUDIO_STATE.open && APP.authState === 'ready') {
    bar.classList.add('in-project');
    brand.classList.add('hidden');
    slot.classList.remove('hidden');
    document.getElementById('hdrPrjTitle').innerText = 'Invite Studio';
    document.getElementById('hdrPrjSub').innerText = APP.appName;
    syncHeaderAction(null);
    return;
  }

  if (typeof ACTIVITY_STATE !== 'undefined' && ACTIVITY_STATE.open && APP.authState === 'ready') {
    bar.classList.add('in-project');
    brand.classList.add('hidden');
    slot.classList.remove('hidden');
    document.getElementById('hdrPrjTitle').innerText = 'Activity Log';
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

  ensureRingBrandBadge();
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
      const dtPart = formatDayMon(prj.tarikh) || '';
      const money = typeof projectMoneyTotals === 'function' ? projectMoneyTotals(prj.project_id) : { hasMoney: false };
      const subEl = document.getElementById('hdrPrjSub');
      if (money.hasMoney) {
        const chipHtml = `<span class="hdr-money-chip"><span>${esc(roundDiyaFloorK(money.paid))}</span><span style="opacity:0.65;">/</span><span>${esc(roundTayCeilK(money.budget))}</span></span>`;
        subEl.innerHTML = dtPart ? `${esc(dtPart)} ${chipHtml}` : chipHtml;
      } else {
        subEl.innerText = dtPart;
      }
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
    gate.innerHTML = `<div class="gate-card">${weddingRingsHtml()}<h2 class="gate-title">Taiyari ho rahi hai...</h2><p class="gate-sub">Khata jancha ja raha hai</p></div>`;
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
        <h2 class="gate-title">Approval pending hai</h2>
        <p class="gate-sub">1–2 ghante mein page refresh karein — manzoori milte hi khul jayega.</p>
        <div class="gate-actions">
          <button class="btn-primary" onclick="bootSession(APP.session, true)">Refresh karein</button>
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
      <p class="gate-sub">Sirf parivar ke liye — aage badhne ke liye login karein.</p>
      <button class="btn-primary" onclick="loginWithGoogle()">Google se login</button>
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
  const ovN = typeof overduePakkaTasks === 'function' ? overduePakkaTasks().length : 0;
  const kaamBadgeN = ovN > 0 ? ovN : due7;
  const limited = typeof isLimitedUser === 'function' && isLimitedUser();

  nav.classList.remove('hidden');
  nav.style.gridTemplateColumns = 'repeat(5, 1fr)';

  nav.innerHTML = `
    <button class="bnav-btn ${APP.homeTab === 'home' ? 'active' : ''}" onclick="switchHomeTab('home')" title="Home" aria-label="Home">
      <span class="bnav-ic">
        <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M3 10.5 12 3l9 7.5"></path>
          <path d="M5 9.5V20h14V9.5"></path>
        </svg>
      </span>
    </button>
    <button class="bnav-btn ${APP.homeTab === 'projects' ? 'active' : ''}" onclick="switchHomeTab('projects')" title="Projects" aria-label="Projects">
      <span class="bnav-ic">
        <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path>
        </svg>
      </span>
    </button>
    <button class="bnav-btn ${APP.homeTab === 'kaam' ? 'active' : ''}" onclick="switchHomeTab('kaam')" title="Kaam" aria-label="Kaam">
      <span class="bnav-ic">
        <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <polyline points="9 11 12 14 22 4"></polyline>
          <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path>
        </svg>
        ${kaamBadgeN > 0 ? `<span class="due-badge" style="${ovN > 0 ? 'background:#DC2626;' : ''}">${kaamBadgeN}</span>` : ''}
      </span>
    </button>
    <button class="bnav-btn ${APP.homeTab === 'hisaab' ? 'active' : ''}" onclick="switchHomeTab('hisaab')" title="Hisaab" aria-label="Hisaab">
      <span class="bnav-ic">
        <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M6 4h12"></path>
          <path d="M6 9h12"></path>
          <path d="M9 4c3 0 5 2 5 5s-2.5 5-5 5H6l9 7"></path>
        </svg>
      </span>
    </button>
    <button class="bnav-btn ${APP.homeTab === 'files' ? 'active' : ''}" onclick="switchHomeTab('files')" title="Files" aria-label="Files">
      <span class="bnav-ic">
        <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
          <polyline points="14 2 14 8 20 8"></polyline>
          <line x1="16" y1="13" x2="8" y2="13"></line>
          <line x1="16" y1="17" x2="8" y2="17"></line>
          <line x1="10" y1="9" x2="8" y2="9"></line>
        </svg>
      </span>
    </button>
  `;
}

let _initialDeepRouteHandled = false;

function renderAll() {
  syncOfflineBanner();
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
      openAdminPortal(false);
      return;
    }
    if (typeof ACTIVITY_STATE !== 'undefined' && ACTIVITY_STATE.open && !(typeof isLimitedUser === 'function' && isLimitedUser())) {
      openActivityLog(false);
      return;
    }
    if (typeof INVITE_STUDIO_STATE !== 'undefined' && INVITE_STUDIO_STATE.open && canEditInviteStudio()) {
      openInviteStudio(false);
      return;
    }
    if (typeof EXPORT_STATE !== 'undefined' && EXPORT_STATE.open && !isRestrictedReadOnlyRole()) {
      if (typeof ensureGuestsLoaded === 'function' && !isAppOffline()) ensureGuestsLoaded();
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

  if (typeof INVITE_STUDIO_STATE !== 'undefined' && INVITE_STUDIO_STATE.open) {
    if (location.pathname !== '/invite-studio') {
      history.replaceState({ inviteStudio: true }, '', '/invite-studio');
    }
    syncHeaderMode(null);
    syncBottomNav(false);
    prjView.classList.add('hidden');
    home.classList.remove('hidden', 'has-bnav');
    home.style.padding = '0';
    home.style.display = 'flex';
    home.style.flexDirection = 'column';
    home.innerHTML = renderInviteStudioView();
    return;
  }

  if (typeof EXPORT_STATE !== 'undefined' && EXPORT_STATE.open) {
    if (location.pathname !== '/export') {
      history.replaceState({ exportPage: true }, '', '/export');
    }
    syncHeaderMode(null);
    syncBottomNav(false);
    prjView.classList.add('hidden');
    home.classList.remove('hidden', 'has-bnav');
    home.style.padding = '0';
    home.style.display = 'flex';
    home.style.flexDirection = 'column';
    if (isRestrictedReadOnlyRole()) {
      home.innerHTML = `
        <div class="ws-body" style="display:flex; align-items:center; justify-content:center;">
          <div class="gate-card">
            <h2 class="gate-title">Aapko iski anumati nahi hai</h2>
            <p class="gate-sub">Report Export sirf Admin aur Members ke liye uplabdh hai.</p>
          </div>
        </div>
      `;
    } else {
      home.innerHTML = renderExportPageView();
    }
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
      <button type="button" class="invite-strip-share" onclick="shareInviteLink()" title="Link share karein">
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
      <h3 class="modal-title" style="margin:0;">Shaadi Nimantran QR</h3>
      <button type="button" class="inv-modal-close" onclick="closeModal()" aria-label="Band karein">✕</button>
    </div>
    <div class="invite-qr-box">${svg || '<div class="empty-state">QR load nahi hua</div>'}</div>
    <div class="inv-modal-foot">
      <a class="inv-url-pill" href="${esc(url)}" target="_blank" rel="noopener">${esc(url)}</a>
      <button type="button" class="invite-strip-share" onclick="shareInviteLink()" title="Link share karein">
        ${shareIconSvg()}
        <span>Share</span>
      </button>
    </div>
  `);
}

async function shareInviteLink() {
  const url = getPublicInviteUrl();
  const title = 'Vivah Nimantran · 05 May 2027';
  if (navigator.share) {
    try { await navigator.share({ title, url }); return; } catch (e) {}
  }
  if (navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(url);
      showToast('Link copy ho gaya');
      return;
    } catch (e) {}
  }
  window.open('https://wa.me/?text=' + encodeURIComponent(`${title}\n${url}`), '_blank', 'noopener');
}

function openOverdueView() {
  KAAM_SORT = 'date';
  KAAM_FILTER = 'overdue';
  APP.kaamViewMode = 'tasks';
  switchHomeTab('kaam');
}

function renderHomeDashboardHtml() {
  const p = getCountdownParts();
  const tot = overallMoneyTotals();
  const visPrjs = sortProjectsList(typeof visibleProjectsList === 'function' ? visibleProjectsList() : APP.projects);
  const visTsks = typeof visibleTasksList === 'function' ? visibleTasksList() : APP.tasks;
  const limited = typeof isLimitedUser === 'function' && isLimitedUser();
  const canEditAny = typeof canEditAnyProject === 'function' ? canEditAnyProject() : true;

  const pakkaPending = approvedPendingTasks().length;
  const undecidedCount = visTsks.filter(t => taskStage(t) === 'Raay').length;
  const due7 = next7DaysPakkaCount();
  const overdueN = overduePakkaTasks().length;
  const paidPct = tot.budget > 0 ? Math.min(100, Math.max(tot.paid > 0 ? 4 : 0, Math.round((tot.paid / tot.budget) * 100))) : 0;

  const annHtml = (APP.announcementEnabled && APP.announcementText)
    ? `<div class="announce-bar"><span class="announce-tag">Notice</span><span>${esc(APP.announcementText)}</span></div>`
    : '';
  const overdueHtml = overdueN > 0
    ? `<button class="overdue-bar overdue-blink-strong" onclick="openOverdueView()">
        <span style="display:inline-flex; align-items:center; gap:7px;">
          <span class="overdue-live-dot"></span>
          <span>${overdueN} Overdue · Alert</span>
        </span>
        <span style="font-size:0.78rem; font-weight:700;">Dekhein ›</span>
      </button>`
    : '';

  const tayText = HOME_BUDGET_REVEALED ? formatINR(tot.budget) : '₹••••••';
  const diyaText = HOME_BUDGET_REVEALED ? formatINR(tot.paid) : '₹•••••';
  const baakiText = HOME_BUDGET_REVEALED ? formatINR(tot.baaki) : '₹••••••';

  const moneyCardHtml = !limited ? `
    <div class="hm-budget-card" onclick="switchHomeTab('hisaab')">
      <div class="hm-budget-top">
        <div>
          <div class="hm-budget-lbl-row">
            <span class="hm-budget-lbl">TAY BUDGET</span>
            <button id="hmBudgetEyeBtn" type="button" class="hm-eye-btn"
              onclick="toggleHomeBudgetPeek(event)"
              title="${HOME_BUDGET_REVEALED ? 'Budget chhupayein' : '10s ke liye budget dekhein'}"
              aria-label="Toggle Budget Visibility">
              ${HOME_BUDGET_REVEALED ? eyeOffSvg() : eyeOpenSvg()}
            </button>
            <span id="hmBudgetSecTag" class="hm-sec-pill ${HOME_BUDGET_REVEALED && HOME_BUDGET_SEC_LEFT > 0 ? '' : 'hidden'}">${HOME_BUDGET_SEC_LEFT}s</span>
          </div>
          <div id="hmTayVal" class="hm-budget-main">${tayText}</div>
        </div>
        <span class="hm-hisaab-pill">Hisaab ›</span>
      </div>

      <div class="hm-prog-track" aria-hidden="true">
        <div class="hm-prog-fill" style="width:${paidPct}%;"></div>
      </div>

      <div class="hm-budget-subgrid">
        <div class="hm-sub-tile hm-sub-diya">
          <div>
            <div class="hm-sub-lbl">Diya</div>
            <div id="hmDiyaVal" class="hm-sub-val">${diyaText}</div>
          </div>
          <span class="hm-sub-ic hm-ic-ok" aria-hidden="true">✓</span>
        </div>
        <div class="hm-sub-tile hm-sub-baaki">
          <div>
            <div class="hm-sub-lbl">Baaki</div>
            <div id="hmBaakiVal" class="hm-sub-val">${baakiText}</div>
          </div>
          <span class="hm-sub-ic hm-ic-due" aria-hidden="true">₹</span>
        </div>
      </div>
    </div>
  ` : '';

  const quickRowHtml = canEditAny ? `
    <div class="hm-act-row" style="${limited ? 'grid-template-columns:1fr;' : ''}">
      <button type="button" class="hm-act-btn hm-act-ghost" onclick="openQuickTaskModal()">+ Kaam</button>
      ${!limited ? `<button type="button" class="hm-act-btn hm-act-primary" onclick="openAddPaymentModal('', '')">+ Kharch</button>` : ''}
    </div>
  ` : '';

  return `
    <div class="hero-cd hero-cd-royal">
      <div class="hero-orb hero-orb-1" aria-hidden="true"></div>
      <div class="hero-orb hero-orb-2" aria-hidden="true"></div>

      <div class="hero-royal-top">
        <div class="hero-top-pill" style="margin-bottom:0;">
          <span class="hero-dot"></span>
          <span>${esc(formatDateIN(APP.weddingDate) || '05-05-2027')} · Shubh Vivah</span>
        </div>
        <span class="hero-muhurat-txt">Shubh Muhurat</span>
      </div>

      <div class="hero-royal-body">
        <div class="hero-days-big">
          <span id="cdDaysVal" class="hero-days-num">${p.days}</span>
          <span class="hero-days-unit">DIN</span>
        </div>

        <div class="hero-hms-trio">
          <div class="hero-cd-tile">
            <span id="cdHoursVal" class="hero-cd-num">${String(p.hours).padStart(2, '0')}</span>
            <span class="hero-cd-unit">GHANTE</span>
          </div>
          <div class="hero-cd-tile">
            <span id="cdMinsVal" class="hero-cd-num">${String(p.mins).padStart(2, '0')}</span>
            <span class="hero-cd-unit">MINUTE</span>
          </div>
          <div class="hero-cd-tile hero-cd-sec">
            <span id="cdSecsVal" class="hero-cd-num">${String(p.secs).padStart(2, '0')}</span>
            <span class="hero-cd-unit">SECOND</span>
          </div>
        </div>
      </div>
    </div>

    ${renderInviteStripHtml()}
    ${annHtml}
    ${overdueHtml}
    ${moneyCardHtml}

    ${canAccessGuestsTab() ? `
      <div class="hm-focus-grid">
        <div class="hm-focus-card" onclick="APP.kaamViewMode='tasks'; switchHomeTab('kaam')">
          <div class="hm-focus-top">
            <span class="hm-focus-lbl">ZAROORI KAAM</span>
            <span class="hm-focus-ic" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="9 11 12 14 22 4"></polyline>
                <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path>
              </svg>
            </span>
          </div>
          <div class="hm-focus-val-row">
            <span class="hm-focus-num">${pakkaPending}</span>
            <span class="hm-focus-sub">To-Do</span>
            ${undecidedCount > 0 ? `<span class="hm-undecided-pill">${undecidedCount} undecided</span>` : ''}
          </div>
        </div>

        <div class="hm-focus-card" onclick="APP.kaamViewMode='guests'; if(typeof ensureGuestsLoaded==='function') ensureGuestsLoaded(); switchHomeTab('kaam')">
          <div class="hm-focus-top">
            <span class="hm-focus-lbl">NIMANTRAN</span>
            <span class="hm-focus-ic" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
                <circle cx="9" cy="7" r="4"></circle>
                <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
                <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
              </svg>
            </span>
          </div>
          <div class="hm-focus-val-row">
            <span class="hm-focus-num">${Array.isArray(APP.guests) ? APP.guests.length : 0}</span>
            <span class="hm-focus-sub">Parivar</span>
          </div>
        </div>
      </div>
    ` : `
      <div class="hm-focus-grid" style="grid-template-columns:1fr;">
        <div class="hm-focus-card" onclick="APP.kaamViewMode='tasks'; switchHomeTab('kaam')">
          <div class="hm-focus-top">
            <span class="hm-focus-lbl">ZAROORI KAAM</span>
            <span class="hm-focus-ic" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="9 11 12 14 22 4"></polyline>
                <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path>
              </svg>
            </span>
          </div>
          <div class="hm-focus-val-row">
            <span class="hm-focus-num">${pakkaPending}</span>
            <span class="hm-focus-sub">To-Do</span>
            ${undecidedCount > 0 ? `<span class="hm-undecided-pill">${undecidedCount} undecided</span>` : ''}
          </div>
        </div>
      </div>
    `}

    ${quickRowHtml}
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

  const limited = typeof isLimitedUser === 'function' && isLimitedUser();
  const visPrjs = sortProjectsList(typeof visibleProjectsList === 'function' ? visibleProjectsList() : APP.projects);
  const visTsks = typeof visibleTasksList === 'function' ? visibleTasksList() : APP.tasks;

  let bodyHtml = '';
  if (APP.homeTab === 'home') {
    bodyHtml = renderHomeDashboardHtml();
  } else if (APP.homeTab === 'kaam') {
    const allowGst = canAccessGuestsTab();
    if (!allowGst) {
      APP.kaamViewMode = 'tasks';
      bodyHtml = renderHomeKaamHtml();
    } else {
      const isGuests = APP.kaamViewMode === 'guests';
      const guestCnt = Array.isArray(APP.guests) ? APP.guests.length : 0;
      const switchBar = `
        <div class="an-filter-bar" style="margin-bottom:12px;">
          <button type="button" class="tab-pill ${!isGuests ? 'active' : ''}" onclick="switchKaamViewMode('tasks')">Sabhi Kaam</button>
          <button type="button" class="tab-pill ${isGuests ? 'active' : ''}" onclick="switchKaamViewMode('guests')">Nimantran List (${guestCnt})</button>
        </div>
      `;
      const innerBody = isGuests
        ? (typeof renderHomeGuestsHtml === 'function' ? renderHomeGuestsHtml() : '<div class="empty-state">Load ho raha hai...</div>')
        : renderHomeKaamHtml();
      bodyHtml = switchBar + innerBody;
    }
  } else if (APP.homeTab === 'hisaab') {
    bodyHtml = renderHomeHisaabHtml();
  } else if (APP.homeTab === 'files') {
    bodyHtml = typeof renderHomeFilesHtml === 'function' ? renderHomeFilesHtml() : '<div class="empty-state">Loading files...</div>';
  } else {
    const qPrj = (APP.projectSearchQuery || '').trim().toLowerCase();
    const filteredPrjs = qPrj
      ? visPrjs.filter(p => String(p.naam || '').toLowerCase().includes(qPrj) || String(p.note || '').toLowerCase().includes(qPrj))
      : visPrjs;

    const fileIcSvg = `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-1.5px; margin-right:2px;"><rect x="3" y="3" width="18" height="18" rx="3"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg>`;
    const noteIcSvg = `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-1.5px; margin-right:2px;"><path d="M12 20h9"></path><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"></path></svg>`;
    const taskCheckIcSvg = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-1.5px; margin-right:3px;"><polyline points="9 11 12 14 22 4"></polyline><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path></svg>`;
    const userHeadIcSvg = `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-1.5px; margin-right:3px;"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>`;

    const rows = filteredPrjs.map((pr, idx) => {
      const dateShort = formatDayMon(pr.tarikh);
      const money = projectMoneyTotals(pr.project_id);
      const prjTasks = visTsks.filter(t => t.project_id === pr.project_id && taskStage(t) !== 'Archive');

      // Undecided = tasks where NO responsibility (owner) has been assigned yet
      const undecidedOwnerN = prjTasks.filter(t => !t.owner_id && !String(t.owner_name || '').trim()).length;
      // To-Do = all non-done tasks EXCEPT Booked (Booking in Pakka) & Planned (Vyavastha in Pakka)
      const todoN = prjTasks.filter(t => typeof isProjectActionableTodoTask === 'function' ? isProjectActionableTodoTask(t) : (taskStage(t) !== 'Ho gaya')).length;
      const overdueN = prjTasks.filter(t => typeof isTaskOverdue === 'function' && isTaskOverdue(t)).length;

      const filesCount = (APP.files || []).filter(f => f.project_id === pr.project_id).length;
      const notesCount = ((APP.notesByProject && APP.notesByProject[pr.project_id]) || []).length;

      const line2Parts = [];
      if (dateShort) {
        line2Parts.push(`<span class="task-meta-date-short" style="font-weight:700; color:var(--ink);">${esc(dateShort)}</span>`);
      }
      if (money.hasMoney) {
        line2Parts.push(`<span class="prj-money-chip-sm" style="font-weight:700;"><span class="m-diya" style="font-weight:700;">${esc(roundDiyaFloorK(money.paid))}</span><span class="m-sep">/</span><span class="m-tay" style="font-weight:700;">${esc(roundTayCeilK(money.budget))}</span></span>`);
      }
      if (filesCount > 0) {
        line2Parts.push(`<span class="tsk-money-chip-sm" style="font-weight:500;">${fileIcSvg}${filesCount}</span>`);
      }
      if (notesCount > 0) {
        line2Parts.push(`<span class="tsk-money-chip-sm" style="font-weight:500;">${noteIcSvg}${notesCount}</span>`);
      }

      const todoLineHtml = todoN > 0
        ? `<div style="margin-top:5px; display:inline-flex; align-items:center; padding:2px 8px; border-radius:6px; background:#F4F1EA; color:var(--ink); font-size:0.75rem; font-weight:600;">${taskCheckIcSvg}${todoN} to-do</div>`
        : `<div style="margin-top:5px; display:inline-flex; align-items:center; padding:2px 8px; border-radius:6px; background:#F0FDF4; color:#15803D; font-size:0.74rem; font-weight:500;">${taskCheckIcSvg}No due task</div>`;

      const undecidedLineHtml = undecidedOwnerN > 0
        ? `<div style="margin-top:4px;"><span style="display:inline-flex; align-items:center; padding:2px 7px; border-radius:6px; background:#FEF2F2; color:var(--no); font-size:0.71rem; font-weight:400;">${userHeadIcSvg}${undecidedOwnerN} undecided</span></div>`
        : '';

      const overdueChip = overdueN > 0 ? `<span class="overdue-date-blink">⚠ ${overdueN} overdue</span>` : '';
      const ringHtml = money.hasMoney
        ? `<span class="rupee-ring-btn" style="--pct:${money.pct}%; width:26px; height:26px;" title="${money.pct}% Paid"><span style="font-size:0.72rem;">₹</span></span>`
        : '';

      return `
        <button type="button" class="rec-row ${idx % 2 === 1 ? 'rec-row-alt' : ''} ${overdueN > 0 ? 'row-overdue' : ''}"
          style="align-items:flex-start;"
          onpointerdown="startProjectHold('${esc(pr.project_id)}')"
          onpointerup="cancelProjectHold()"
          onpointerleave="cancelProjectHold()"
          onpointercancel="cancelProjectHold()"
          oncontextmenu="event.preventDefault(); cancelProjectHold(); openProjectQuickSummaryModal('${esc(pr.project_id)}')"
          onclick="handleProjectRowClick('${esc(pr.project_id)}')">
          <div class="prj-left" style="align-items:flex-start;">
            <div class="prj-folder" style="margin-top:2px;" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path>
              </svg>
            </div>
            <div style="min-width:0; flex:1;">
              <div class="rec-name prj-title-1line">${esc(pr.naam)}</div>
              ${line2Parts.length ? `<div class="task-meta-line" style="margin-top:3px;">${line2Parts.join('')}</div>` : ''}
              ${todoLineHtml}
              ${undecidedLineHtml}
            </div>
          </div>
          <div class="rec-right" style="margin-top:2px;">
            <div style="display:flex; align-items:center; gap:6px;">
              ${overdueChip}
              ${ringHtml}
              <span class="rec-chev">›</span>
            </div>
          </div>
        </button>
      `;
    }).join('');

    bodyHtml = `
      <div style="margin-bottom:10px;">
        <input class="modal-inp adm-search" style="margin-bottom:0;" value="${esc(APP.projectSearchQuery || '')}"
          oninput="APP.projectSearchQuery=this.value; renderHomeView();" placeholder="Project khojein..." />
      </div>
      <div class="recycler">${rows || '<div class="empty-state">Koi project nahi mila.</div>'}</div>
    `;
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
      : '<div class="empty-state">Files load ho raha hai...</div>';
  } else {
    body = renderChatHtml(prj.project_id);
  }

  view.innerHTML = `
    <div class="sub-bar">
      <div class="sub-inner" style="overflow-x:auto;">
        <div class="tab-pills">
          <button class="tab-pill ${APP.subTab === 'task' ? 'active' : ''}" onclick="switchSubTab('task')">Kaam (${APP.tasks.filter(t => t.project_id === prj.project_id && taskStage(t) !== 'Archive').length})</button>
          <button class="tab-pill ${APP.subTab === 'hisaab' ? 'active' : ''}" onclick="switchSubTab('hisaab')">Hisaab</button>
          <button class="tab-pill ${APP.subTab === 'files' ? 'active' : ''}" onclick="switchSubTab('files')">Files</button>
          <button class="tab-pill ${APP.subTab === 'notes' ? 'active' : ''}" onclick="switchSubTab('notes')">Notes</button>
          ${!isRestrictedReadOnlyRole() ? `<button class="tab-pill ${APP.subTab === 'chat' ? 'active' : ''}" onclick="switchSubTab('chat')">Chat</button>` : ''}
        </div>
        ${!isRestrictedReadOnlyRole() ? `
          <button type="button" class="hdr-act-btn" style="height:30px; padding:0 10px; font-size:0.76rem; flex-shrink:0;"
            onclick="openProjectExportDialog('${esc(prj.project_id)}')" title="Is Project ki Report Export karein">⬇ Export</button>
        ` : ''}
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
  if (!requireOnlineAction()) return;
  const limited = typeof isLimitedUser === 'function' && isLimitedUser();
  const canEditAny = typeof canEditAnyProject === 'function' ? canEditAnyProject() : true;
  if (limited || !canEditAny) {
    return showToast('Aapko naya project banane ki anumati nahi hai');
  }
  openModal(`
    <h3 class="modal-title">Naya Project</h3>
    <input id="mPrjName" class="modal-inp" placeholder="Naam (jaise Baarat, Card)" />
    <input id="mPrjDate" type="date" class="modal-inp" />
    <textarea id="mPrjNote" class="modal-inp" rows="2" placeholder="Note (zaroori ho to)"></textarea>
    <div class="modal-actions">
      <button class="btn-ghost" onclick="closeModal()">Band karein</button>
      <button id="saveNewPrjBtn" class="btn-primary" onclick="saveNewProject()">Save</button>
    </div>
  `);
}

async function saveNewProject() {
  const limited = typeof isLimitedUser === 'function' && isLimitedUser();
  const canEditAny = typeof canEditAnyProject === 'function' ? canEditAnyProject() : true;
  if (limited || !canEditAny) return;
  const naam = document.getElementById('mPrjName').value.trim();
  const tarikh = document.getElementById('mPrjDate').value || null;
  const note = (document.getElementById('mPrjNote').value || '').trim();
  if (!naam) return;
  const btn = document.getElementById('saveNewPrjBtn');
  setBtnBusy(btn, true, 'Save...');
  const project_id = nextCode(APP.projects, 'project_id', 'PRJ-', 2);
  const row = { project_id, naam, tarikh, note, status: 'Active' };
  const { error } = await sb.from('projects').insert(row);
  setBtnBusy(btn, false);
  if (error) return showToast('Project save nahi hua');
  APP.projects.push(row);
  if (typeof logActivity === 'function') {
    logActivity({ projectId: project_id, projectName: naam, actionType: 'project_add', summary: `Naya project joda: ${naam}` });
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
  // Ignore pinch-zoom (scale > 1.02) so the bottom bar stays anchored and never expands over the screen
  if (window.visualViewport.scale && window.visualViewport.scale > 1.02) return;
  document.documentElement.style.setProperty('--vvh', window.visualViewport.height + 'px');
  window.scrollTo(0, 0);
  if (typeof INVITE_STUDIO_STATE !== 'undefined' && INVITE_STUDIO_STATE.open) {
    if (location.pathname !== '/invite-studio') {
      history.replaceState({ inviteStudio: true }, '', '/invite-studio');
    }
    syncHeaderMode(null);
    syncBottomNav(false);
    prjView.classList.add('hidden');
    home.classList.remove('hidden', 'has-bnav');
    home.style.padding = '0';
    home.style.display = 'flex';
    home.style.flexDirection = 'column';
    home.innerHTML = renderInviteStudioView();
    return;
  }

  if (typeof EXPORT_STATE !== 'undefined' && EXPORT_STATE.open) {
    if (location.pathname !== '/export') {
      history.replaceState({ exportPage: true }, '', '/export');
    }
    syncHeaderMode(null);
    syncBottomNav(false);
    prjView.classList.add('hidden');
    home.classList.remove('hidden', 'has-bnav');
    home.style.padding = '0';
    home.style.display = 'flex';
    home.style.flexDirection = 'column';
    if (isRestrictedReadOnlyRole()) {
      home.innerHTML = `
        <div class="ws-body" style="display:flex; align-items:center; justify-content:center;">
          <div class="gate-card">
            <h2 class="gate-title">Aapko iski anumati nahi hai</h2>
            <p class="gate-sub">Report Export sirf Admin aur Members ke liye uplabdh hai.</p>
          </div>
        </div>
      `;
    } else {
      home.innerHTML = renderExportPageView();
    }
    return;
  }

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
    <h3 class="modal-title">App band karein?</h3>
    <div class="task-sub">Kya aap sach mein band karna chahte hain?</div>
    <div class="modal-actions">
      <button class="btn-ghost" onclick="closeModal()">Nahi</button>
      <button class="btn-primary" onclick="confirmExitApp()">Haan</button>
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
  if (clean === 'activity' && typeof ACTIVITY_STATE !== 'undefined' && !(typeof isLimitedUser === 'function' && isLimitedUser())) {
    openActivityLog(false);
    return;
  }
  if (typeof ACTIVITY_STATE !== 'undefined' && ACTIVITY_STATE.open && clean !== 'activity') {
    closeActivityLog(false);
    return;
  }
  if (clean === 'invite-studio' && typeof INVITE_STUDIO_STATE !== 'undefined' && canEditInviteStudio()) {
    openInviteStudio(false);
    return;
  }
  if (typeof INVITE_STUDIO_STATE !== 'undefined' && INVITE_STUDIO_STATE.open && clean !== 'invite-studio') {
    closeInviteStudio(false);
    return;
  }
  if (clean === 'export' && typeof EXPORT_STATE !== 'undefined' && !isRestrictedReadOnlyRole()) {
    openExportModal(false);
    return;
  }
  if (typeof EXPORT_STATE !== 'undefined' && EXPORT_STATE.open && clean !== 'export') {
    closeExportPage(false);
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

function openProjectsSummaryBucketModal(mode) {
  const visPrjs = sortProjectsList(typeof visibleProjectsList === 'function' ? visibleProjectsList() : APP.projects);
  const visTsks = typeof visibleTasksList === 'function' ? visibleTasksList() : APP.tasks;
  const titleMap = {
    all: 'Sabhi Projects Summary',
    undecided: 'Undecided Kaam (Project-Wise)',
    todo: 'To Do Kaam (Project-Wise)',
    overdue: 'Overdue Kaam (Project-Wise)'
  };
  const rows = visPrjs.map(p => {
    const pTasks = visTsks.filter(t => t.project_id === p.project_id && taskStage(t) !== 'Archive');
    let cnt = pTasks.length;
    if (mode === 'undecided') cnt = pTasks.filter(t => taskStage(t) === 'Raay').length;
    else if (mode === 'todo') cnt = pTasks.filter(t => taskStage(t) === 'Pakka').length;
    else if (mode === 'overdue') cnt = pTasks.filter(t => typeof isTaskOverdue === 'function' && isTaskOverdue(t)).length;
    if (mode !== 'all' && cnt === 0) return '';
    return `
      <button type="button" class="dd-item" onclick="closeModal(); openProject('${esc(p.project_id)}')">
        <span>${esc(p.naam)}</span>
        <span style="font-weight:700; color:var(--accent);">${cnt}</span>
      </button>
    `;
  }).filter(Boolean).join('');

  openModal(`
    <div class="inv-modal-head" style="margin-bottom:8px;">
      <h3 class="modal-title" style="margin:0; font-size:0.95rem;">${esc(titleMap[mode] || 'Summary')}</h3>
      <button type="button" class="inv-modal-close" onclick="closeModal()">✕</button>
    </div>
    <div class="dd-list">${rows || '<div class="empty-state" style="padding:14px;">Is category mein koi item nahi hai.</div>'}</div>
  `);
}
