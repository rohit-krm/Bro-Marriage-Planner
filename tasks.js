function pendingClockIconSvg() {
  return `<span class="pending-ic-badge" title="Pending (Undecided)" aria-label="Pending">
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="12" cy="12" r="9"></circle>
      <polyline points="12 7 12 12 15 14"></polyline>
    </svg>
  </span>`;
}

let KAAM_FILTER = 'all';      // 'all' | 'todo' | 'undecided' | 'done'
let KAAM_WORK_TYPE = 'all';   // 'all' | 'Booking' | 'Shopping' | 'Ghar'
let PRJ_WORK_TYPE = 'all';    // 'all' | 'Booking' | 'Shopping' | 'Ghar'
let KAAM_QUERY = '';

function setKaamFilter(f) {
  KAAM_FILTER = ['all', 'todo', 'undecided', 'done'].includes(f) ? f : 'all';
  KAAM_LIMIT = 15;
  renderHomeView();
}

function setKaamWorkType(wt) {
  KAAM_WORK_TYPE = ['all', 'Booking', 'Shopping', 'Ghar'].includes(wt) ? wt : 'all';
  KAAM_LIMIT = 15;
  renderHomeView();
}

function setPrjWorkType(wt) {
  PRJ_WORK_TYPE = ['all', 'Booking', 'Shopping', 'Ghar'].includes(wt) ? wt : 'all';
  renderProjectView();
}

function setKaamQuery(val) {
  KAAM_QUERY = val || '';
  const mount = document.getElementById('kaamListMount');
  if (mount) mount.innerHTML = renderKaamFilteredListHtml();
}

const MON_TITLE = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

let TASK_PAGE_MONEY_OPEN = false;
let TASK_PAGE_FOCUS_OWNER = false;
let TASK_PAGE_EDIT_MODE = false;
let TASK_NOTE_EXPANDED = false;
let KAAM_SORT = 'date';
let KAAM_LIMIT = 15;

const PICK = {
  ownerOpen: false,
  ownerId: '',
  ownerName: '',
  paidOpen: false,
  paidById: '',
  paidByName: ''
};

// ==========================================
// ACCESS CONTROL HELPERS
// ==========================================
function userRoleTag() {
  const p = APP.profile || {};
  return String(p.status || p.role || 'member').trim().toLowerCase();
}

function isLimitedUser() {
  return userRoleTag() === 'limited';
}

function isViewerUser() {
  return userRoleTag() === 'viewer';
}

function allowedProjectMap() {
  const arr = (APP.profile && Array.isArray(APP.profile.allowed_projects))
    ? APP.profile.allowed_projects
    : [];
  const map = {};
  arr.forEach(item => {
    if (item && item.project_id) {
      map[item.project_id] = String(item.mode || 'view').toLowerCase() === 'edit' ? 'edit' : 'view';
    }
  });
  return map;
}

function canViewProject(pid) {
  if (!isLimitedUser()) return true;
  if (!pid) return false;
  return Boolean(allowedProjectMap()[pid]);
}

function canEditProject(pid) {
  const role = userRoleTag();
  if (role === 'admin' || role === 'member') return true;
  if (role === 'limited') {
    if (!pid) return false;
    return allowedProjectMap()[pid] === 'edit';
  }
  return false;
}

function canEditAnyProject() {
  const role = userRoleTag();
  if (role === 'admin' || role === 'member') return true;
  if (role === 'limited') {
    return Object.values(allowedProjectMap()).includes('edit');
  }
  return false;
}

function visibleProjectsList() {
  const list = Array.isArray(APP.projects) ? APP.projects : [];
  if (!isLimitedUser()) return list;
  const map = allowedProjectMap();
  return list.filter(p => Boolean(map[p.project_id]));
}

function visibleTasksList() {
  const list = Array.isArray(APP.tasks) ? APP.tasks : [];
  if (!isLimitedUser()) return list;
  const map = allowedProjectMap();
  return list.filter(t => Boolean(map[t.project_id]));
}

// ==========================================
// STAGE, WORK_TYPE & CHECKLIST HELPERS
// ==========================================
function stageDisplayLabel(st) {
  if (st === 'Raay') return 'Pending';
  if (st === 'Pakka') return 'To Do';
  if (st === 'Ho gaya') return 'Done';
  if (st === 'Archive') return 'Archive';
  return st || 'Pending';
}

function normWorkType(wt) {
  const v = String(wt || '').trim().toLowerCase();
  if (v === 'booking') return 'Booking';
  if (v === 'shopping') return 'Shopping';
  if (v === 'ghar' || v === 'ghar ki taiyari') return 'Ghar';
  return '';
}

function workTypeBadgeHtml(t) {
  const wt = normWorkType(t.work_type);
  if (!wt) return '';
  const st = taskStage(t);
  if (wt === 'Booking' && st === 'Pakka') {
    return `<span class="wt-chip wt-booked">Booked ✓</span>`;
  }
  const cls = wt === 'Booking' ? 'wt-booking' : (wt === 'Shopping' ? 'wt-shopping' : 'wt-ghar');
  const lbl = wt === 'Ghar' ? 'Ghar Taiyari' : wt;
  return `<span class="wt-chip ${cls}">${esc(lbl)}</span>`;
}

function taskChecklistItems(t) {
  return Array.isArray(t && t.checklist) ? t.checklist : [];
}

function isTaskOverdue(t) {
  if (!t || taskStage(t) !== 'Pakka' || !t.tarikh) return false;
  const d = String(t.tarikh).slice(0, 10);
  return Boolean(d && d < todayIsoIN());
}

function toggleTaskNoteExpand() {
  TASK_NOTE_EXPANDED = !TASK_NOTE_EXPANDED;
  const el = document.getElementById('tskNoteBox');
  if (el) el.classList.toggle('clamped', !TASK_NOTE_EXPANDED);
}

function formatDayMon(val) {
  const m = String(val || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return '';
  const mon = MON_TITLE[Number(m[2]) - 1] || m[2];
  return `${String(Number(m[3])).padStart(2, '0')} ${mon}`;
}

function shortRupee(n) {
  const num = Math.round(Number(n) || 0);
  if (num >= 100000) return '₹' + +(num / 100000).toFixed(1) + 'L';
  if (num >= 1000) return '₹' + +(num / 1000).toFixed(1) + 'k';
  return '₹' + num;
}

function taskMoneyShort(t) {
  const hasB = t.budget != null && t.budget !== '' && Number(t.budget) > 0;
  const pVal = taskPaidSum(t.task_id);
  if (pVal > 0 && hasB) return `${shortRupee(pVal)} / ${shortRupee(t.budget)}`;
  if (pVal > 0) return `${shortRupee(pVal)} diya`;
  if (hasB) return shortRupee(t.budget);
  return '';
}

function shortNotePreview(s, max) {
  const clean = String(s || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  return clean.length > max ? clean.slice(0, max - 1) + '…' : clean;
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

function compareByDateAsc(a, b) {
  const da = String(a.tarikh || '9999-99-99').slice(0, 10);
  const db = String(b.tarikh || '9999-99-99').slice(0, 10);
  if (da !== db) return da.localeCompare(db);
  return String(a.task_id || '').localeCompare(String(b.task_id || ''));
}

function taskStage(t) {
  if (['Raay', 'Pakka', 'Ho gaya', 'Archive'].includes(t.stage)) return t.stage;
  return t.pakka ? 'Pakka' : 'Raay';
}

function stageOrder(st) {
  if (st === 'Raay') return 0;
  if (st === 'Pakka') return 1;
  if (st === 'Ho gaya') return 2;
  return 3;
}

function approvedPendingTasks() {
  return visibleTasksList().filter(t => taskStage(t) === 'Pakka').slice().sort(compareByDateAsc);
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

function resolvePersonName(id, customName) {
  if (id) {
    const pool = (APP.allUsers && APP.allUsers.length) ? APP.allUsers : APP.members;
    const m = pool.find(x => x.id === id);
    if (m) return firstName(m.name);
  }
  return String(customName || '').trim();
}

function toggleTaskDoneCheck(taskId) {
  if (!requireOnlineAction()) return;
  const t = APP.tasks.find(x => x.task_id === taskId);
  if (!t) return;
  if (!canEditProject(t.project_id)) {
    return showToast('Aapko sirf dekhne ki anumati hai');
  }
  const goingDone = taskStage(t) !== 'Ho gaya';
  const title = goingDone
    ? 'Kya yeh kaam poora ho gaya?'
    : 'Kya aap is kaam ko phir se To Do karna chahte hain?';
  const subText = shortNotePreview(t.kaam, 65);

  openModal(`
    <h3 class="modal-title">${title}</h3>
    <div class="task-sub" style="margin-bottom:12px;">${esc(subText)}</div>
    <div class="modal-actions">
      <button type="button" class="btn-ghost" onclick="closeModal()">Nahi</button>
      <button id="chkConfirmBtn" type="button" class="btn-primary" onclick="confirmTaskStageToggle('${t.task_id}')">Haan</button>
    </div>
  `);
}

async function confirmTaskStageToggle(taskId) {
  const t = APP.tasks.find(x => x.task_id === taskId);
  if (!t) return closeModal();
  if (!canEditProject(t.project_id)) return closeModal();

  const nextStage = taskStage(t) === 'Ho gaya' ? 'Pakka' : 'Ho gaya';
  const btn = document.getElementById('chkConfirmBtn');
  setBtnBusy(btn, true, 'Save...');

  const { error } = await sb.from('tasks').update({ stage: nextStage, pakka: true }).eq('task_id', taskId);
  setBtnBusy(btn, false);
  if (error) return showToast('Update fail: ' + (error.message || 'error'));

  t.stage = nextStage;
  t.pakka = true;
  if (typeof logActivity === 'function') {
    logActivity({
      projectId: t.project_id,
      actionType: 'task_stage',
      summary: `${t.kaam} → ${stageDisplayLabel(nextStage)}`
    });
  }
  saveCache();
  closeModal();
  showToast('Saved');
  if (APP.projectId) renderProjectView();
  else renderHomeView();
}

function openQuickAssignModal(taskId) {
  if (!requireOnlineAction()) return;
  const t = APP.tasks.find(x => x.task_id === taskId);
  if (!t) return;
  if (!canEditProject(t.project_id)) {
    return showToast('Aapko sirf dekhne ki anumati hai');
  }
  const memberRows = APP.members.map(m =>
    `<button type="button" class="dd-item" onclick="applyQuickAssign('${t.task_id}', '${m.id}', this)"><span>${esc(firstName(m.name))}</span><span>›</span></button>`
  ).join('');

  openModal(`
    <h3 class="modal-title">Zimmedari</h3>
    <div class="task-sub" style="margin-bottom:8px;">${esc(t.kaam)}</div>
    <div class="dd-list">
      ${memberRows}
      <button type="button" class="dd-item" onclick="closeModal(); openTaskPage('${t.project_id}', '${t.task_id}', false, true)">
        <span>Naam likhein</span><span>+</span>
      </button>
    </div>
    <div class="modal-actions"><button class="btn-ghost" onclick="closeModal()">Band karein</button></div>
  `);
}

async function applyQuickAssign(taskId, ownerId, btnEl) {
  const t = APP.tasks.find(x => x.task_id === taskId);
  if (!t || !canEditProject(t.project_id)) return;
  setBtnBusy(btnEl, true, 'Save...');
  const { error } = await sb.from('tasks')
    .update({ owner_id: ownerId, owner_name: '' })
    .eq('task_id', taskId);
  setBtnBusy(btnEl, false);
  if (error) return showToast('Update fail: ' + (error.message || 'error'));

  t.owner_id = ownerId;
  t.owner_name = '';
  saveCache();
  closeModal();
  showToast('Saved');
  if (APP.projectId) renderProjectView();
  else renderHomeView();
}

function editIconSvg() {
  return `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M12 20h9"></path>
    <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"></path>
  </svg>`;
}

function buildTaskRowHtml(t, prjName) {
  const st = taskStage(t);
  const overdue = isTaskOverdue(t);
  const canEdit = canEditProject(t.project_id);

  const dateShort = formatDayMon(t.tarikh);
  const moneyShort = taskMoneyShort(t);
  const wtBadge = workTypeBadgeHtml(t);
  const chkItems = taskChecklistItems(t);
  const chkDoneN = chkItems.filter(x => Boolean(x.done)).length;
  const chkChip = chkItems.length ? `<span class="tsk-money-chip-sm">☑ ${chkDoneN}/${chkItems.length}</span>` : '';

  const isMe = Boolean(t.owner_id && t.owner_id === myUid());
  const ownerNm = resolvePersonName(t.owner_id, t.owner_name);
  const hasMoney = (t.budget != null && t.budget !== '' && Number(t.budget) > 0) || taskPaidSum(t.task_id) > 0;
  const fileCount = typeof projectFilesFor === 'function' ? projectFilesFor(t.project_id, t.task_id).length : 0;
  const isHomeKaamList = Boolean(prjName);

  const dateTagHtml = dateShort
    ? (overdue
      ? `<span class="overdue-date-blink">⚠ ${esc(dateShort)}</span>`
      : `<span class="task-meta-date-short">${esc(dateShort)}</span>`)
    : '';

  const leadHtml = st === 'Raay'
    ? pendingClockIconSvg()
    : (st === 'Archive'
      ? `<span class="stage-pill stage-arch-pill">Arch</span>`
      : `<button type="button" class="task-chk ${st === 'Ho gaya' ? 'checked' : ''}" style="margin-top:0; ${canEdit ? '' : 'opacity:0.55; cursor:default;'}"
          ${canEdit ? `onclick="toggleTaskDoneCheck('${t.task_id}')"` : 'disabled'} title="${canEdit ? 'Status badlein' : 'View Only'}">${st === 'Ho gaya' ? '✓' : ''}</button>`);

  const ownerBadgeHtml = isMe
    ? `<span class="me-chip">${esc(ownerNm || 'Me')}</span>`
    : (ownerNm
      ? `<span class="owner-badge">${esc(ownerNm)}</span>`
      : (canEdit
        ? `<button type="button" class="undecided-chip-btn" onclick="event.stopPropagation(); openQuickAssignModal('${t.task_id}')">Undecided</button>`
        : `<span class="owner-badge">Undecided</span>`));

  const subParts = [];
  if (wtBadge) subParts.push(wtBadge);
  if (dateTagHtml) subParts.push(dateTagHtml);
  if (moneyShort) subParts.push(`<span class="tsk-money-chip-sm">${esc(moneyShort)}</span>`);
  if (chkChip) subParts.push(chkChip);
  if (fileCount > 0) subParts.push(`<span class="tsk-money-chip-sm">📎 ${fileCount}</span>`);
  const subHtml = subParts.length ? `<div class="task-meta-line">${subParts.join('')}</div>` : '';

  const rupeeAction = !isHomeKaamList && hasMoney
    ? `<button type="button" class="rupee-btn active" onclick="openTaskMoneyModal('${t.task_id}')" title="Paise ka hisaab">₹</button>`
    : '';

  const rowCls = st === 'Raay'
    ? 'stage-raay'
    : (st === 'Pakka' ? 'pakka' : (st === 'Ho gaya' ? 'stage-done' : 'stage-arch'));

  return `
    <div class="task-row task-row-fixed ${rowCls} ${overdue ? 'row-overdue' : ''}">
      <div class="task-grid-row">
        <div class="task-lead-slot" style="width:32px;">${leadHtml}</div>
        <div class="task-main-col" style="cursor:pointer;" onclick="openTaskPage('${t.project_id}', '${t.task_id}', false)">
          <div class="task-title tsk-title-1line">${esc(t.kaam)}</div>
          ${subHtml}
        </div>
        <div style="display:flex; align-items:center; gap:6px; flex-shrink:0;" onclick="openTaskPage('${t.project_id}', '${t.task_id}', false)">
          ${ownerBadgeHtml}
          ${rupeeAction}
        </div>
      </div>
    </div>
  `;
}

function openKaamSortModal() {
  openModal(`
    <h3 class="modal-title">Kaam ka kram</h3>
    <div class="dd-list">
      <button type="button" class="dd-item ${KAAM_SORT === 'me_first' ? 'active' : ''}"
        onclick="setKaamSort('me_first')"><span>Mera pehle</span><span>${KAAM_SORT === 'me_first' ? '✓' : ''}</span></button>
      <button type="button" class="dd-item ${KAAM_SORT === 'date' ? 'active' : ''}"
        onclick="setKaamSort('date')"><span>Tarikh se</span><span>${KAAM_SORT === 'date' ? '✓' : ''}</span></button>
    </div>
    <div class="modal-actions"><button class="btn-ghost" onclick="closeModal()">Band karein</button></div>
  `);
}

function setKaamSort(mode) {
  KAAM_SORT = mode === 'me_first' ? 'me_first' : 'date';
  KAAM_LIMIT = 15;
  closeModal();
  syncHeaderMode(null);
  renderHomeView();
}

function seeMoreKaam() {
  KAAM_LIMIT += 15;
  renderHomeView();
}

function renderKaamFilteredListHtml() {
  const prjMap = {};
  visibleProjectsList().forEach(p => { prjMap[p.project_id] = p.naam; });
  const me = myUid();
  const q = KAAM_QUERY.trim().toLowerCase();
  const tokens = q ? q.split(/\s+/).filter(Boolean) : [];

  const nonArchived = visibleTasksList().filter(t => taskStage(t) !== 'Archive');
  const filtered = nonArchived.filter(t => {
    const st = taskStage(t);
    if (KAAM_FILTER === 'todo' && st !== 'Pakka') return false;
    if (KAAM_FILTER === 'undecided' && st !== 'Raay') return false;
    if (KAAM_FILTER === 'done' && st !== 'Ho gaya') return false;
    if (KAAM_WORK_TYPE !== 'all' && normWorkType(t.work_type) !== KAAM_WORK_TYPE) return false;
    if (!tokens.length) return true;
    const who = resolvePersonName(t.owner_id, t.owner_name);
    const hay = [t.kaam, prjMap[t.project_id], who, t.note, t.work_type].filter(Boolean).join(' ').toLowerCase();
    return tokens.every(w => hay.includes(w));
  });

  const sorted = filtered.slice().sort((a, b) => {
    const sa = stageOrder(taskStage(a));
    const sbStage = stageOrder(taskStage(b));
    if (sa !== sbStage) return sa - sbStage;
    if (KAAM_SORT === 'me_first') {
      const ma = a.owner_id === me ? 0 : 1;
      const mb = b.owner_id === me ? 0 : 1;
      if (ma !== mb) return ma - mb;
    }
    return compareByDateAsc(a, b);
  });

  if (!sorted.length) return '<div class="empty-state">Is filter mein koi kaam nahi mila.</div>';
  const shown = sorted.slice(0, KAAM_LIMIT);
  const rows = shown.map(t => buildTaskRowHtml(t, prjMap[t.project_id] || t.project_id)).join('');
  const rem = Math.max(0, sorted.length - KAAM_LIMIT);
  const moreHtml = rem > 0
    ? `<div class="more-wrap"><button type="button" class="more-btn" onclick="seeMoreKaam()">See more (${rem} aur)</button></div>`
    : '';

  return `<div class="task-list flat-list">${rows}</div>${moreHtml}`;
}

function renderHomeKaamHtml() {
  const nonArchived = visibleTasksList().filter(t => taskStage(t) !== 'Archive');
  const totalN = nonArchived.length;
  const todoN = nonArchived.filter(t => taskStage(t) === 'Pakka').length;
  const undN = nonArchived.filter(t => taskStage(t) === 'Raay').length;
  const doneN = nonArchived.filter(t => taskStage(t) === 'Ho gaya').length;

  const bookN = nonArchived.filter(t => normWorkType(t.work_type) === 'Booking').length;
  const shopN = nonArchived.filter(t => normWorkType(t.work_type) === 'Shopping').length;
  const gharN = nonArchived.filter(t => normWorkType(t.work_type) === 'Ghar').length;

  const f = KAAM_FILTER;
  const wt = KAAM_WORK_TYPE;

  const wtChips = [
    { id: 'all', lbl: 'All', cnt: totalN },
    { id: 'Booking', lbl: 'Booking', cnt: bookN },
    { id: 'Shopping', lbl: 'Shopping', cnt: shopN },
    { id: 'Ghar', lbl: 'Ghar Taiyari', cnt: gharN }
  ].map(x => `<button type="button" class="wt-sub-chip ${wt === x.id ? 'active' : ''}" onclick="setKaamWorkType('${x.id}')">${x.lbl} <span class="wt-cnt">${x.cnt}</span></button>`).join('');

  return `
    <div class="four-stat-grid" style="margin-bottom:10px;">
      <button type="button" class="stat-box-btn ${f === 'all' ? 'active' : ''}" onclick="setKaamFilter('all')">
        <span class="stat-lbl">Kul Kaam</span>
        <span class="stat-num">${totalN}</span>
      </button>
      <button type="button" class="stat-box-btn ${f === 'todo' ? 'active' : ''}" onclick="setKaamFilter('todo')">
        <span class="stat-lbl">To Do</span>
        <span class="stat-num" style="color:var(--accent);">${todoN}</span>
      </button>
      <button type="button" class="stat-box-btn ${f === 'undecided' ? 'active' : ''}" onclick="setKaamFilter('undecided')">
        <span class="stat-lbl">Pending</span>
        <span class="stat-num" style="color:var(--no);">${undN}</span>
      </button>
      <button type="button" class="stat-box-btn ${f === 'done' ? 'active' : ''}" onclick="setKaamFilter('done')">
        <span class="stat-lbl">Done</span>
        <span class="stat-num" style="color:var(--ok);">${doneN}</span>
      </button>
    </div>

    <div class="wt-sub-bar">${wtChips}</div>

    <div style="display:flex; gap:6px; align-items:center; margin-bottom:10px;">
      <input class="modal-inp adm-search" style="margin-bottom:0; flex:1;" value="${esc(KAAM_QUERY)}"
        oninput="setKaamQuery(this.value)" placeholder="Kaam ya zimmedar khojein..." />
      ${!(typeof isRestrictedReadOnlyRole === 'function' && isRestrictedReadOnlyRole()) ? `<button type="button" class="hdr-act-btn" style="height:40px; border-radius:10px;"
        onclick="openKaamTabExportDialog()" title="Kaam Export">⬇ Export</button>` : ''}
    </div>

    <div id="kaamListMount">${renderKaamFilteredListHtml()}</div>
  `;
}

function renderTasksHtml(pid) {
  const rawList = APP.tasks.filter(t => t.project_id === pid);
  const nonArch = rawList.filter(t => taskStage(t) !== 'Archive');
  const wt = PRJ_WORK_TYPE;
  const filtered = wt === 'all' ? rawList : rawList.filter(t => normWorkType(t.work_type) === wt);
  const list = filtered.slice().sort((a, b) => {
    const diff = stageOrder(taskStage(a)) - stageOrder(taskStage(b));
    if (diff !== 0) return diff;
    return compareByDateAsc(a, b);
  });

  const bookN = nonArch.filter(t => normWorkType(t.work_type) === 'Booking').length;
  const shopN = nonArch.filter(t => normWorkType(t.work_type) === 'Shopping').length;
  const gharN = nonArch.filter(t => normWorkType(t.work_type) === 'Ghar').length;

  const hasAnyWorkTypes = nonArch.some(t => Boolean(normWorkType(t.work_type)));
  const filterBar = hasAnyWorkTypes ? `
    <div class="wt-sub-bar" style="max-width:820px; margin:0 auto 10px;">
      <button type="button" class="wt-sub-chip ${wt === 'all' ? 'active' : ''}" onclick="setPrjWorkType('all')">All <span class="wt-cnt">${nonArch.length}</span></button>
      <button type="button" class="wt-sub-chip ${wt === 'Booking' ? 'active' : ''}" onclick="setPrjWorkType('Booking')">Booking <span class="wt-cnt">${bookN}</span></button>
      <button type="button" class="wt-sub-chip ${wt === 'Shopping' ? 'active' : ''}" onclick="setPrjWorkType('Shopping')">Shopping <span class="wt-cnt">${shopN}</span></button>
      <button type="button" class="wt-sub-chip ${wt === 'Ghar' ? 'active' : ''}" onclick="setPrjWorkType('Ghar')">Ghar Taiyari <span class="wt-cnt">${gharN}</span></button>
    </div>
  ` : '';

  if (!list.length) return `<div class="ws-body">${filterBar}<div class="empty-state">Abhi koi kaam nahi hai.</div></div>`;
  return `<div class="ws-body">${filterBar}<div class="task-list flat-list">${list.map(t => buildTaskRowHtml(t, '')).join('')}</div></div>`;
}

// ==========================================
// SUB-TASK CHECKLIST ACTIONS (Clean Modal + Decided Amount Auto-Sum)
// ==========================================
function syncParentBudgetFromChecklist(t, list) {
  const sumSubBudget = (list || []).reduce((s, item) => s + (Number(item && item.budget) || 0), 0);
  if (sumSubBudget > 0) {
    t.budget = sumSubBudget;
    return sumSubBudget;
  }
  return t.budget;
}

async function toggleTaskChecklistItem(taskId, idx) {
  if (!requireOnlineAction()) return;
  const t = APP.tasks.find(x => x.task_id === taskId);
  if (!t || !canEditProject(t.project_id)) return;
  const list = taskChecklistItems(t).slice();
  if (!list[idx]) return;
  list[idx] = { ...list[idx], done: !list[idx].done };
  t.checklist = list;
  saveCache();
  renderProjectView();
  const { error } = await sb.from('tasks').update({ checklist: list }).eq('task_id', taskId);
  if (error) showToast('Checklist save nahi hua');
}

function openAddSubTaskModal(taskId, editIdx = -1) {
  if (!requireOnlineAction()) return;
  const t = APP.tasks.find(x => x.task_id === taskId);
  if (!t || !canEditProject(t.project_id)) return;
  const list = taskChecklistItems(t);
  const existing = editIdx >= 0 ? list[editIdx] : null;

  openModal(`
    <div class="inv-modal-head">
      <h3 class="modal-title" style="margin:0;">${existing ? 'Sub-task Edit' : 'Naya Sub-task'}</h3>
      <button type="button" class="inv-modal-close" onclick="closeModal()">✕</button>
    </div>
    <div class="task-sub" style="margin-bottom:8px;">${esc(t.kaam)}</div>
    <label class="modal-lbl">Sub-task / Saman ka Naam *</label>
    <input id="mSubTaskTxt" class="modal-inp" value="${esc(existing ? existing.text : '')}" placeholder="Jaise: Aata 50kg, Car Sajawat..." />
    <label class="modal-lbl">Decided Amount / Tay Rakam (₹ Optional)</label>
    <input id="mSubTaskAmt" type="number" min="0" class="modal-inp" value="${existing && existing.budget ? existing.budget : ''}" placeholder="0" />
    <div class="modal-actions">
      <button type="button" class="btn-ghost" onclick="closeModal()">Cancel</button>
      <button id="saveSubTaskBtn" type="button" class="btn-primary" onclick="saveTaskChecklistModal('${esc(taskId)}', ${editIdx})">Save</button>
    </div>
  `);
  setTimeout(() => {
    const inp = document.getElementById('mSubTaskTxt');
    if (inp) inp.focus();
  }, 40);
}

async function saveTaskChecklistModal(taskId, editIdx) {
  const t = APP.tasks.find(x => x.task_id === taskId);
  if (!t || !canEditProject(t.project_id)) return;
  const text = (document.getElementById('mSubTaskTxt')?.value || '').trim();
  if (!text) return showToast('Sub-task ka naam likhein');
  const rawAmt = document.getElementById('mSubTaskAmt')?.value || '';
  const budget = rawAmt !== '' && Number(rawAmt) > 0 ? Number(rawAmt) : null;

  const list = taskChecklistItems(t).slice();
  if (editIdx >= 0 && list[editIdx]) {
    list[editIdx] = { ...list[editIdx], text, budget };
  } else {
    list.push({ id: 'SUB-' + Date.now().toString(36).toUpperCase(), text, budget, done: false });
  }

  const nextParentBudget = syncParentBudgetFromChecklist(t, list);
  const btn = document.getElementById('saveSubTaskBtn');
  setBtnBusy(btn, true, 'Save...');
  const { error } = await sb.from('tasks')
    .update({ checklist: list, budget: nextParentBudget })
    .eq('task_id', taskId);
  setBtnBusy(btn, false);
  if (error) return showToast('Save fail: ' + (error.message || 'error'));

  t.checklist = list;
  saveCache();
  closeModal();
  showToast('Saved');
  renderProjectView();
}

async function removeTaskChecklistItem(taskId, idx) {
  if (!requireOnlineAction()) return;
  const t = APP.tasks.find(x => x.task_id === taskId);
  if (!t || !canEditProject(t.project_id)) return;
  const list = taskChecklistItems(t).filter((_, i) => i !== idx);
  const nextParentBudget = syncParentBudgetFromChecklist(t, list);
  t.checklist = list;
  saveCache();
  renderProjectView();
  const { error } = await sb.from('tasks').update({ checklist: list, budget: nextParentBudget }).eq('task_id', taskId);
  if (error) showToast('Checklist update nahi hua');
}

function initPickers(t) {
  PICK.ownerOpen = false;
  PICK.ownerId = (t && t.owner_id) || '';
  PICK.ownerName = PICK.ownerId ? '' : ((t && t.owner_name) || '');

  PICK.paidOpen = false;
  PICK.paidById = (t && t.paid_by) || '';
  PICK.paidByName = '';
}

function renderCollapsiblePicker(kind) {
  const isOwner = kind === 'owner';
  const open = isOwner ? PICK.ownerOpen : PICK.paidOpen;
  const selId = isOwner ? PICK.ownerId : PICK.paidById;
  const selName = isOwner ? PICK.ownerName : PICK.paidByName;
  const isCustom = !selId && Boolean(selName);
  const isUndecided = isOwner && !selId && !selName;
  const currentLabel = resolvePersonName(selId, selName) || (isOwner ? 'Undecided' : 'Chunein');

  const memberRows = APP.members.map(m => {
    const nm = firstName(m.name);
    const active = selId === m.id;
    return `<button type="button" class="dd-item ${active ? 'active' : ''}"
      onclick="pickPerson('${kind}', '${m.id}')"><span>${esc(nm)}</span><span>${active ? '✓' : ''}</span></button>`;
  }).join('');

  const undecidedRow = isOwner
    ? `<button type="button" class="dd-item ${isUndecided ? 'active' : ''}"
        onclick="pickPerson('owner', '')"><span>Undecided (Baad mein tay)</span><span>${isUndecided ? '✓' : ''}</span></button>`
    : '';

  return `
    <button type="button" class="picker-btn" onclick="togglePersonPicker('${kind}')">
      <span>${esc(currentLabel)}</span>
      <span>${open ? '▾' : '▸'}</span>
    </button>
    ${open ? `
      <div class="picker-panel">
        <div class="dd-list">
          ${undecidedRow}
          ${memberRows}
          <button type="button" class="dd-item ${isCustom ? 'active' : ''}"
            onclick="pickCustomPerson('${kind}')"><span>Naam likhein</span><span>${isCustom ? '▾' : '+'}</span></button>
        </div>
        ${isCustom ? `
          <div class="dd-custom-row">
            <input id="${kind}CustomInp" class="modal-inp" value="${esc(selName.trim())}"
              oninput="updateCustomPerson('${kind}', this.value)"
              onkeydown="if(event.key==='Enter'){event.preventDefault();confirmCustomPerson('${kind}');}"
              placeholder="Naam likhein" />
            <button type="button" class="dd-ok-btn" onclick="confirmCustomPerson('${kind}')" title="Pakka karein">✓</button>
          </div>` : ''}
      </div>` : ''}
  `;
}

function refreshPickerMount(kind) {
  const mount = document.getElementById(kind + 'PickerMount');
  if (mount) mount.innerHTML = renderCollapsiblePicker(kind);
}

function togglePersonPicker(kind) {
  if (kind === 'owner') PICK.ownerOpen = !PICK.ownerOpen;
  else PICK.paidOpen = !PICK.paidOpen;
  refreshPickerMount(kind);
}

function pickPerson(kind, id) {
  if (kind === 'owner') { PICK.ownerId = id || ''; PICK.ownerName = ''; PICK.ownerOpen = false; }
  else { PICK.paidById = id || ''; PICK.paidByName = ''; PICK.paidOpen = false; }
  refreshPickerMount(kind);
  clearErr(kind === 'owner' ? 'ownerErr' : 'paidByErr');
}

function pickCustomPerson(kind) {
  if (kind === 'owner') { PICK.ownerId = ''; PICK.ownerName = PICK.ownerName || ' '; PICK.ownerOpen = true; }
  else { PICK.paidById = ''; PICK.paidByName = PICK.paidByName || ' '; PICK.paidOpen = true; }
  refreshPickerMount(kind);
  const inp = document.getElementById(kind + 'CustomInp');
  if (inp) { inp.focus(); updateCustomPerson(kind, inp.value); }
}

function updateCustomPerson(kind, val) {
  if (kind === 'owner') PICK.ownerName = val;
  else PICK.paidByName = val;
  clearErr(kind === 'owner' ? 'ownerErr' : 'paidByErr');
}

function confirmCustomPerson(kind) {
  const inp = document.getElementById(kind + 'CustomInp');
  const val = (inp ? inp.value : (kind === 'owner' ? PICK.ownerName : PICK.paidByName)).trim();
  if (!val) return;
  if (kind === 'owner') { PICK.ownerId = ''; PICK.ownerName = val; PICK.ownerOpen = false; }
  else { PICK.paidById = ''; PICK.paidByName = val; PICK.paidOpen = false; }
  refreshPickerMount(kind);
  clearErr(kind === 'owner' ? 'ownerErr' : 'paidByErr');
}

function clearErr(id) {
  const el = document.getElementById(id);
  if (el) el.classList.add('hidden');
}

function toggleTaskPageMoney() {
  TASK_PAGE_MONEY_OPEN = !TASK_PAGE_MONEY_OPEN;
  const box = document.getElementById('tpMoneyBox');
  const mark = document.getElementById('tpMoneyMark');
  if (box) box.classList.toggle('hidden', !TASK_PAGE_MONEY_OPEN);
  if (mark) mark.innerText = TASK_PAGE_MONEY_OPEN ? '▾' : '▸';
}

function updateTaskPageBaaki(paidSum) {
  const bVal = Number(document.getElementById('eTskBudget')?.value || 0);
  const el = document.getElementById('tpBaakiVal');
  if (el) el.innerText = formatINR(Math.max(0, bVal - paidSum));
}

function setTaskPageEditMode(editing) {
  if (editing && !requireOnlineAction()) return;
  if (editing && APP.projectId && !canEditProject(APP.projectId)) {
    return showToast('Aapko sirf dekhne ki anumati hai');
  }
  TASK_PAGE_EDIT_MODE = Boolean(editing);
  renderProjectView();
}

async function shareTaskSummaryImage(taskId) {
  if (typeof runSingleTaskExport === 'function') {
    runSingleTaskExport(taskId, 'image');
  }
}

function renderTaskDetailPageHtml(prj, t) {
  const st = taskStage(t);
  const stLbl = stageDisplayLabel(st);
  const wtBadge = workTypeBadgeHtml(t);
  const overdue = isTaskOverdue(t);
  const canEdit = canEditProject(prj.project_id);
  const paidSum = taskPaidSum(t.task_id);
  const chkItems = taskChecklistItems(t);
  const payList = (APP.payments || [])
    .filter(p => p.task_id === t.task_id)
    .slice()
    .sort((a, b) => {
      const d = String(b.paid_on || '').localeCompare(String(a.paid_on || ''));
      return d !== 0 ? d : String(b.created_at || '').localeCompare(String(a.created_at || ''));
    });

  if (TASK_PAGE_FOCUS_OWNER && canEdit) {
    TASK_PAGE_EDIT_MODE = true;
  }

  const filesStripHtml = typeof renderAttachedFilesStrip === 'function'
    ? renderAttachedFilesStrip({
        projectId: prj.project_id,
        taskId: t.task_id,
        defaultTitle: t.kaam,
        label: 'Kaam ki parchi',
        readOnly: !canEdit
      })
    : '';

  if (!TASK_PAGE_EDIT_MODE || !canEdit) {
    const ownerNm = resolvePersonName(t.owner_id, t.owner_name) || 'Undecided';
    const dateTxt = t.tarikh ? (formatDayMon(t.tarikh) || formatDateIN(t.tarikh)) : 'Tarikh tay nahi';
    const budgetNum = t.budget != null && t.budget !== '' ? Number(t.budget) : 0;
    const baakiNum = Math.max(0, budgetNum - paidSum);
    const hasMoneyInfo = budgetNum > 0 || paidSum > 0 || payList.length > 0;
    const shareSvg = typeof shareIconSvg === 'function' ? shareIconSvg() : '↗';

    const stBadgeCls = st === 'Ho gaya'
      ? 'tsk-st-done'
      : (st === 'Pakka' ? 'tsk-st-pakka' : (st === 'Archive' ? 'tsk-st-arch' : 'tsk-st-raay'));

    const subRowsHtml = chkItems.map((item, idx) => `
      <div class="sub-tsk-row">
        <button type="button" class="task-chk gst-chk-sm ${item.done ? 'checked' : ''}"
          ${canEdit ? `onclick="toggleTaskChecklistItem('${esc(t.task_id)}', ${idx})"` : 'disabled'}>${item.done ? '✓' : ''}</button>
        <div class="sub-tsk-title ${item.done ? 'done' : ''}" ${canEdit ? `onclick="openAddSubTaskModal('${esc(t.task_id)}', ${idx})"` : ''}>
          ${esc(item.text)}
        </div>
        ${item.budget ? `<span class="tsk-money-chip-sm">${formatINR(item.budget)}</span>` : ''}
        ${canEdit ? `<button type="button" class="adm-act-btn" style="width:24px; height:24px; font-size:0.78rem;"
          onclick="removeTaskChecklistItem('${esc(t.task_id)}', ${idx})">✕</button>` : ''}
      </div>
    `).join('');

    const payTableRows = payList.map(p => {
      const dt = formatDayMon(p.paid_on) || formatDateIN(p.paid_on) || '—';
      const by = resolvePersonName(p.paid_by, p.paid_by_name) || '—';
      const hasRec = typeof projectFilesFor === 'function' && projectFilesFor(prj.project_id, null, p.pay_id).length > 0;
      const subTag = p.sub_task_label ? `<div style="font-size:0.72rem; color:var(--accent); font-weight:600;">↳ ${esc(p.sub_task_label)}</div>` : '';
      return `
        <tr onclick="openPaymentDetailModal('${esc(p.pay_id)}')">
          <td class="ht-date">${esc(dt)}</td>
          <td class="ht-desc">${esc(by)}${p.paid_to ? ` → ${esc(p.paid_to)}` : ''}${hasRec ? ' 📎' : ''}${subTag}</td>
          <td class="ht-amt">${formatINR(p.amount)}</td>
        </tr>
      `;
    }).join('');

    return `
      <div class="ws-body">
        <div class="task-page">
          <div class="task-page-card ${overdue ? 'row-overdue' : ''}">
            <div class="tsk-sum-head">
              <div style="min-width:0; flex:1;">
                <div class="task-page-prj">Project: ${esc(prj.naam)}</div>
                <h2 class="tsk-sum-title">${esc(t.kaam)}</h2>
              </div>
              <div style="display:flex; align-items:center; gap:6px; flex-shrink:0;">
                <button type="button" class="btn-ghost btn-ic" style="padding:7px 10px; font-size:0.78rem;"
                  onclick="openSingleTaskExportModal('${esc(t.task_id)}')" title="Task Export">⬇ Export</button>
                <button type="button" class="btn-ghost btn-ic" style="padding:7px 10px; font-size:0.78rem;"
                  onclick="shareTaskSummaryImage('${esc(t.task_id)}')" title="Image share karein">${shareSvg}</button>
                ${canEdit ? `
                  <button type="button" class="btn-ghost btn-ic" style="padding:7px 10px; font-size:0.78rem;"
                    onclick="setTaskPageEditMode(true)">${editBtnHtml('Edit')}</button>
                ` : ''}
              </div>
            </div>

            <div class="tsk-meta-chips">
              <span class="tsk-st-chip ${stBadgeCls}">${esc(stLbl)}</span>
              ${wtBadge}
              ${overdue
                ? `<span class="overdue-pill-blink">⚠ Overdue (${esc(dateTxt)})</span>`
                : `<span class="tsk-info-chip">📅 ${esc(dateTxt)}</span>`}
              <span class="tsk-info-chip">👤 ${esc(ownerNm)}</span>
            </div>

            ${t.note ? `
              <div id="tskNoteBox" class="tsk-note-box ${TASK_NOTE_EXPANDED ? '' : 'clamped'}"
                onclick="toggleTaskNoteExpand()" title="Poora padhne ke liye tap karein">${esc(t.note)}</div>
            ` : ''}

            ${hasMoneyInfo ? `
              <div class="money-ro-grid three-cols" style="margin-top:12px;">
                <div class="money-ro">
                  <div class="money-ro-lbl">Tay</div>
                  <div class="money-ro-val">${formatINR(budgetNum)}</div>
                </div>
                <div class="money-ro">
                  <div class="money-ro-lbl">Diya</div>
                  <div class="money-ro-val" style="color:var(--ok);">${formatINR(paidSum)}</div>
                </div>
                <div class="money-ro">
                  <div class="money-ro-lbl">Baaki</div>
                  <div class="money-ro-val" style="color:${baakiNum > 0 ? 'var(--no)' : 'var(--ink)'};">${formatINR(baakiNum)}</div>
                </div>
              </div>
            ` : ''}

            ${filesStripHtml}
          </div>

          <div class="tsk-hisaab-sec">
            <div class="tsk-hisaab-head">
              <b>Sub-Tasks (${chkItems.filter(x => x.done).length}/${chkItems.length})</b>
              ${canEdit ? `
                <button type="button" class="hdr-act-btn" style="padding:6px 12px; font-size:0.8rem;"
                  onclick="openAddSubTaskModal('${esc(t.task_id)}')">+ Sub-task jodein</button>
              ` : ''}
            </div>
            <div class="recycler">
              ${subRowsHtml || '<div class="empty-state" style="padding:14px 12px;">Koi sub-task nahi hai.</div>'}
            </div>
          </div>

          <div class="tsk-hisaab-sec">
            <div class="tsk-hisaab-head">
              <b>Is kaam ka hisaab (${payList.length})</b>
              ${canEdit ? `
                <button type="button" class="hdr-act-btn" style="padding:6px 12px; font-size:0.8rem;"
                  onclick="openAddPaymentModal('${esc(t.project_id)}', '${esc(t.task_id)}')">+ Bhugtan jodein</button>
              ` : ''}
            </div>

            <div class="hisaab-tbl-wrap">
              <div class="recycler">
                ${payTableRows ? `
                  <table class="hisaab-tbl">
                    <thead>
                      <tr>
                        <th>Tarikh</th>
                        <th>Kisne / Kisko</th>
                        <th class="ht-amt">Rakam</th>
                      </tr>
                    </thead>
                    <tbody>${payTableRows}</tbody>
                  </table>
                ` : '<div class="empty-state" style="padding:18px 12px;">Is kaam mein abhi koi bhugtan darj nahi hai.</div>'}
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  // Edit mode
  initPickers(t);
  const wtVal = normWorkType(t.work_type);
  const payRows = payList.map(p => `
    <tr onclick="openPaymentDetailModal('${p.pay_id}')">
      <td class="ht-date">${esc(formatDayMon(p.paid_on) || formatDateIN(p.paid_on))}</td>
      <td>${esc(resolvePersonName(p.paid_by, p.paid_by_name) || '—')}${p.paid_to ? ' → ' + esc(p.paid_to) : ''}</td>
      <td class="pay-tbl-amt">${formatINR(p.amount)}</td>
    </tr>`).join('');

  return `
    <div class="ws-body">
      <div class="task-page">
        <div class="task-page-card">
          <div class="tsk-sum-head" style="margin-bottom:8px;">
            <div class="task-page-prj">Project: ${esc(prj.naam)}</div>
            <button type="button" class="btn-ghost" style="padding:5px 11px; font-size:0.8rem;"
              onclick="setTaskPageEditMode(false)">Cancel</button>
          </div>
          <input id="eTskTitle" class="modal-inp" style="font-size:1.08rem; font-weight:800;" value="${esc(t.kaam)}" placeholder="Kaam" />
          <div class="notion-meta">
            <div>
              <label class="modal-lbl">Status</label>
              <select id="eTskStage" class="modal-sel">
                <option value="Raay" ${st === 'Raay' ? 'selected' : ''}>Pending</option>
                <option value="Pakka" ${st === 'Pakka' ? 'selected' : ''}>To Do</option>
                <option value="Ho gaya" ${st === 'Ho gaya' ? 'selected' : ''}>Done</option>
                <option value="Archive" ${st === 'Archive' ? 'selected' : ''}>Archive</option>
              </select>
            </div>
            <div>
              <label class="modal-lbl">Kaam ka Prakar</label>
              <select id="eTskWorkType" class="modal-sel">
                <option value="" ${wtVal === '' ? 'selected' : ''}>General</option>
                <option value="Booking" ${wtVal === 'Booking' ? 'selected' : ''}>Booking (Bahar se)</option>
                <option value="Shopping" ${wtVal === 'Shopping' ? 'selected' : ''}>Shopping (Kharidari)</option>
                <option value="Ghar" ${wtVal === 'Ghar' ? 'selected' : ''}>Ghar ki Taiyari</option>
              </select>
            </div>
          </div>
          <div class="notion-meta">
            <div>
              <label class="modal-lbl">Tarikh</label>
              <input id="eTskDate" type="date" class="modal-inp" value="${esc(t.tarikh || '')}" />
            </div>
            <div>
              <label class="modal-lbl">Zimmedari</label>
              <div id="ownerPickerMount">${renderCollapsiblePicker('owner')}</div>
            </div>
          </div>

          <button type="button" class="paise-toggle" onclick="toggleTaskPageMoney()">
            <span>Paise</span>
            <span id="tpMoneyMark">${TASK_PAGE_MONEY_OPEN ? '▾' : '▸'}</span>
          </button>
          <div id="tpMoneyBox" class="${TASK_PAGE_MONEY_OPEN ? '' : 'hidden'}">
            <label class="modal-lbl">Tay rakam (₹)</label>
            <input id="eTskBudget" type="number" min="0" class="modal-inp" value="${t.budget ?? ''}"
              oninput="updateTaskPageBaaki(${paidSum})"
              onblur="updateTaskPageBaaki(${paidSum})"
              onkeydown="if(event.key==='Enter'){event.preventDefault();updateTaskPageBaaki(${paidSum});this.blur();}"
              placeholder="0" />
            <div class="money-ro-grid">
              <div class="money-ro">
                <div class="money-ro-lbl">Diya</div>
                <div class="money-ro-val">${formatINR(paidSum)}</div>
              </div>
              <div class="money-ro">
                <div class="money-ro-lbl">Baaki</div>
                <div id="tpBaakiVal" class="money-ro-val">${formatINR(Math.max(0, (Number(t.budget) || 0) - paidSum))}</div>
              </div>
            </div>
            ${payRows ? `<table class="pay-tbl"><tbody>${payRows}</tbody></table>` : ''}
            <button type="button" class="paise-toggle" style="margin-top:0;" onclick="openAddPaymentModal('${esc(t.project_id)}', '${esc(t.task_id)}')">
              <span>+ Bhugtan jodein</span>
              <span>+</span>
            </button>
          </div>

          <label class="modal-lbl">Note</label>
          <textarea id="eTskNote" class="notion-note" placeholder="Is kaam se judi baat likhein...">${esc(t.note || '')}</textarea>
          ${filesStripHtml}
          <div class="modal-actions">
            <button type="button" class="btn-ghost" onclick="setTaskPageEditMode(false)">Band karein</button>
            <button id="saveTaskPageBtn" type="button" class="btn-primary" onclick="saveEditedTask('${t.task_id}')">Save</button>
          </div>
        </div>
      </div>
    </div>
  `;
}

function openQuickTaskModal() {
  if (!requireOnlineAction()) return;
  const editablePrjs = visibleProjectsList().filter(p => canEditProject(p.project_id));
  if (!editablePrjs.length) return showToast('Aapko kaam jodne ki anumati nahi hai');
  initPickers(null);
  const prjOpts = editablePrjs.map(p =>
    `<option value="${esc(p.project_id)}">${esc(p.naam)}</option>`
  ).join('');

  openModal(`
    <h3 class="modal-title">Naya Kaam</h3>
    <label class="modal-lbl">Project</label>
    <select id="qTskPrj" class="modal-sel">${prjOpts}</select>
    <input id="qTskTitle" class="modal-inp" placeholder="Kaam likhein" />
    <label class="modal-lbl">Kaam ka Prakar</label>
    <select id="qTskWorkType" class="modal-sel">
      <option value="">General</option>
      <option value="Booking">Booking (Bahar se)</option>
      <option value="Shopping">Shopping (Kharidari)</option>
      <option value="Ghar">Ghar ki Taiyari</option>
    </select>
    <label class="modal-lbl">Zimmedari</label>
    <div id="ownerPickerMount">${renderCollapsiblePicker('owner')}</div>
    <div class="modal-actions">
      <button class="btn-ghost" onclick="closeModal()">Band karein</button>
      <button id="saveQuickTaskBtn" class="btn-primary" onclick="saveQuickTask()">Save</button>
    </div>
  `);
}

async function saveQuickTask() {
  const project_id = document.getElementById('qTskPrj')?.value || '';
  const kaam = (document.getElementById('qTskTitle')?.value || '').trim();
  const work_type = document.getElementById('qTskWorkType')?.value || '';
  const owner_id = PICK.ownerId || null;
  const owner_name = owner_id ? '' : PICK.ownerName.trim();
  if (!project_id || !kaam) return;
  if (!canEditProject(project_id)) return showToast('Aapko edit ki anumati nahi hai');

  const btn = document.getElementById('saveQuickTaskBtn');
  setBtnBusy(btn, true, 'Save...');
  const task_id = nextCode(APP.tasks, 'task_id', 'TSK-', 2);
  const row = {
    task_id, project_id, kaam, work_type, checklist: [], tarikh: null, owner_id, owner_name, note: '',
    stage: 'Raay', pakka: false, tick_by: [], cross_by: [],
    budget: null, paid: null, paid_by: null
  };
  const { error } = await sb.from('tasks').insert(row);
  setBtnBusy(btn, false);
  if (error) return showToast('Save fail: ' + (error.message || 'error'));

  APP.tasks.push(row);
  if (typeof logActivity === 'function') {
    logActivity({ projectId: project_id, actionType: 'task_add', summary: `Naya kaam joda: ${kaam}` });
  }
  saveCache();
  closeModal();
  showToast('Saved');
  renderHomeView();
}

function openAddTaskModal(prefillTitle, isEncoded) {
  if (!requireOnlineAction()) return;
  if (!APP.projectId || !canEditProject(APP.projectId)) {
    return showToast('Aapko is project mein kaam jodne ki anumati nahi hai');
  }
  let title = prefillTitle || '';
  if (isEncoded) { try { title = decodeURIComponent(title); } catch (e) {} }
  initPickers(null);

  openModal(`
    <h3 class="modal-title">Naya Kaam</h3>
    <input id="mTskTitle" class="modal-inp" value="${esc(title)}" placeholder="Kaam likhein" />
    <div class="paise-grid">
      <div>
        <label class="modal-lbl">Kaam ka Prakar</label>
        <select id="mTskWorkType" class="modal-sel">
          <option value="">General</option>
          <option value="Booking">Booking (Bahar se)</option>
          <option value="Shopping">Shopping (Kharidari)</option>
          <option value="Ghar">Ghar ki Taiyari</option>
        </select>
      </div>
      <div>
        <label class="modal-lbl">Tarikh</label>
        <input id="mTskDate" type="date" class="modal-inp" />
      </div>
    </div>
    <label class="modal-lbl">Zimmedari</label>
    <div id="ownerPickerMount">${renderCollapsiblePicker('owner')}</div>
    <textarea id="mTskNote" class="modal-inp grow-inp" rows="1" oninput="autoGrowInput(this)" placeholder="Note"></textarea>
    <div class="modal-actions">
      <button class="btn-ghost" onclick="closeModal()">Band karein</button>
      <button id="saveNewTaskBtn" class="btn-primary" onclick="saveNewTask()">Save</button>
    </div>
  `);
}

async function saveNewTask() {
  const kaam = document.getElementById('mTskTitle').value.trim();
  const work_type = document.getElementById('mTskWorkType')?.value || '';
  const tarikh = document.getElementById('mTskDate').value || null;
  const owner_id = PICK.ownerId || null;
  const owner_name = owner_id ? '' : PICK.ownerName.trim();
  const note = document.getElementById('mTskNote').value.trim();
  if (!kaam || !APP.projectId || !canEditProject(APP.projectId)) return;

  const btn = document.getElementById('saveNewTaskBtn');
  setBtnBusy(btn, true, 'Save...');
  const task_id = nextCode(APP.tasks, 'task_id', 'TSK-', 2);
  const row = {
    task_id, project_id: APP.projectId, kaam, work_type, checklist: [], tarikh, owner_id, owner_name, note,
    stage: 'Raay', pakka: false, tick_by: [], cross_by: [],
    budget: null, paid: null, paid_by: null
  };
  const { error } = await sb.from('tasks').insert(row);
  setBtnBusy(btn, false);
  if (error) return showToast('Save fail: ' + (error.message || 'error'));

  APP.tasks.push(row);
  if (typeof logActivity === 'function') {
    logActivity({ projectId: APP.projectId, actionType: 'task_add', summary: `Naya kaam joda: ${kaam}` });
  }
  saveCache();
  closeModal();
  showToast('Saved');
  renderProjectView();
}

function openEditTaskModal(taskId) {
  const t = APP.tasks.find(x => x.task_id === taskId);
  if (t) openTaskPage(t.project_id, t.task_id, false);
}

async function saveEditedTask(taskId) {
  const t = APP.tasks.find(x => x.task_id === taskId);
  if (!t || !canEditProject(t.project_id)) return;
  const kaam = document.getElementById('eTskTitle').value.trim();
  if (!kaam) return;
  const stage = document.getElementById('eTskStage').value;
  const work_type = document.getElementById('eTskWorkType')?.value || '';
  const tarikh = document.getElementById('eTskDate').value || null;
  const owner_id = PICK.ownerId || null;
  const owner_name = owner_id ? '' : PICK.ownerName.trim();

  const bEl = document.getElementById('eTskBudget');
  const budget = bEl ? (bEl.value === '' ? null : Number(bEl.value)) : t.budget;
  const note = document.getElementById('eTskNote').value.trim();
  const pakka = stage === 'Pakka' || stage === 'Ho gaya';

  const btn = document.getElementById('saveTaskPageBtn');
  setBtnBusy(btn, true, 'Save...');
  const { error } = await sb.from('tasks')
    .update({ kaam, stage, work_type, pakka, tarikh, owner_id, owner_name, note, budget })
    .eq('task_id', taskId);
  setBtnBusy(btn, false);
  if (error) return showToast('Update fail: ' + (error.message || 'error'));

  Object.assign(t, { kaam, stage, work_type, pakka, tarikh, owner_id, owner_name, note, budget });
  if (typeof logActivity === 'function') {
    logActivity({ projectId: t.project_id, actionType: 'task_edit', summary: `Kaam update kiya: ${kaam}` });
  }
  saveCache();
  showToast('Saved');
  TASK_PAGE_EDIT_MODE = false;
  renderProjectView();
}
