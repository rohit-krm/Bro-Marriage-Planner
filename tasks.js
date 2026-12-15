function pendingClockIconSvg() {
  return `<span class="pending-ic-badge" style="width:22px; height:22px;" title="Pending (Undecided)" aria-label="Pending">
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="12" cy="12" r="9"></circle>
      <polyline points="12 7 12 12 15 14"></polyline>
    </svg>
  </span>`;
}

let KAAM_FILTER = 'all';      // 'all' | 'todo' | 'undecided' | 'done' | 'overdue'
let KAAM_WORK_TYPE = 'all';   // 'all' | 'Booking' | 'Shopping' | 'Ghar'
let PRJ_WORK_TYPE = 'all';    // 'all' | 'Booking' | 'Shopping' | 'Ghar'
let KAAM_QUERY = '';
let _taskHoldTimer = null;
let _subTaskHoldTimer = null;

function setKaamFilter(f) {
  KAAM_FILTER = ['all', 'todo', 'undecided', 'done', 'overdue'].includes(f) ? f : 'all';
  KAAM_LIMIT = 15;
  renderHomeView();
}

function setKaamWorkType(wt) {
  KAAM_WORK_TYPE = ['all', 'Booking', 'Shopping', 'Vyavastha'].includes(wt) ? wt : 'all';
  KAAM_LIMIT = 15;
  renderHomeView();
}

function setPrjWorkType(wt) {
  PRJ_WORK_TYPE = ['all', 'Booking', 'Shopping', 'Vyavastha'].includes(wt) ? wt : 'all';
  renderProjectView();
}

function setKaamQuery(val) {
  KAAM_QUERY = val || '';
  const mount = document.getElementById('kaamListMount');
  if (mount) mount.innerHTML = renderKaamFilteredListHtml();
}

const MON_TITLE = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

let TASK_PAGE_FOCUS_OWNER = false;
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
// STAGE, WORK_TYPE, CHECKLIST & EXTRA NOTES HELPERS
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
  if (v === 'booking' || v === 'booked') return 'Booking';
  if (v === 'shopping' || v === 'to buy' || v === 'to-buy') return 'Shopping';
  if (v === 'vyavastha' || v === 'planned' || v === 'ghar' || v === 'ghar ki taiyari' || v === 'ghar taiyari') return 'Vyavastha';
  return '';
}

function workTypeDisplayLabel(wt, stage) {
  const n = normWorkType(wt);
  if (!n) return 'Other';
  if (stage === 'Pakka') {
    if (n === 'Booking') return 'Booked';
    if (n === 'Shopping') return 'To Buy';
    if (n === 'Vyavastha') return 'Planned';
  }
  return n;
}

function workTypeBadgeHtml(t, clickable = false) {
  const wt = normWorkType(t.work_type);
  const st = taskStage(t);
  const clickAttr = clickable ? `onclick="openTaskCategoryPickerModal('${esc(t.task_id)}')" style="cursor:pointer;" title="Category badlein"` : '';
  if (!wt) {
    return clickable ? `<span class="wt-chip" ${clickAttr}>+ Category</span>` : '';
  }
  if (st === 'Pakka') {
    if (wt === 'Booking') return `<span class="wt-chip wt-booked" ${clickAttr}>Booked ✓</span>`;
    if (wt === 'Shopping') return `<span class="wt-chip wt-tobuy" ${clickAttr}>To Buy</span>`;
    if (wt === 'Vyavastha') return `<span class="wt-chip wt-planned" ${clickAttr}>Planned ✓</span>`;
  }
  const cls = wt === 'Booking' ? 'wt-booking' : (wt === 'Shopping' ? 'wt-shopping' : 'wt-ghar');
  return `<span class="wt-chip ${cls}" ${clickAttr}>${esc(wt)}</span>`;
}

function isActionableTodoTask(t) {
  if (!t || taskStage(t) !== 'Pakka') return false;
  const wt = normWorkType(t.work_type);
  if (wt === 'Booking' || wt === 'Vyavastha') return false;
  return true;
}

function isProjectActionableTodoTask(t) {
  if (!t) return false;
  const st = taskStage(t);
  if (st === 'Ho gaya' || st === 'Archive') return false;
  const wt = normWorkType(t.work_type);
  if (st === 'Pakka' && (wt === 'Booking' || wt === 'Vyavastha')) return false;
  return true;
}

function taskChecklistItems(t) {
  return Array.isArray(t && t.checklist) ? t.checklist : [];
}

function taskExtraNotes(t) {
  return Array.isArray(t && t.extra_notes) ? t.extra_notes : [];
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
  if (hasB) return shortRupee(t.budget);
  if (pVal > 0) return shortRupee(pVal);
  return '';
}

function fileThumbIconSvg() {
  return `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-1px; margin-right:2px;"><rect x="3" y="3" width="18" height="18" rx="3"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg>`;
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

// ==========================================
// ADMIN LONG-PRESS (HOLD) DELETE FOR TASK & SUB-TASK
// ==========================================
function startTaskRowHold(taskId) {
  if (typeof isAdminUser !== 'function' || !isAdminUser()) return;
  clearTaskRowHold();
  _taskHoldTimer = setTimeout(() => {
    confirmAdminDeleteTaskPrompt(taskId);
  }, 600);
}
function clearTaskRowHold() {
  if (_taskHoldTimer) { clearTimeout(_taskHoldTimer); _taskHoldTimer = null; }
}

function confirmAdminDeleteTaskPrompt(taskId) {
  if (typeof isAdminUser !== 'function' || !isAdminUser()) return;
  if (!requireOnlineAction()) return;
  const t = APP.tasks.find(x => x.task_id === taskId);
  if (!t) return;
  openModal(`
    <h3 class="modal-title">Kaam Delete Karein?</h3>
    <div class="task-sub" style="margin-bottom:12px;"><b>${esc(t.kaam)}</b> aur iska data hamesha ke liye hat jayega.</div>
    <div class="modal-actions">
      <button type="button" class="btn-ghost" onclick="closeModal()">Nahi</button>
      <button id="admDelTskBtn" type="button" class="btn-primary adm-del-btn" onclick="execDeleteTaskNow('${esc(taskId)}')">Haan, Delete</button>
    </div>
  `);
}

async function execDeleteTaskNow(taskId) {
  if (typeof isAdminUser !== 'function' || !isAdminUser()) return closeModal();
  const btn = document.getElementById('admDelTskBtn');
  setBtnBusy(btn, true, 'Delete...');
  const { error } = await sb.from('tasks').delete().eq('task_id', taskId);
  setBtnBusy(btn, false);
  if (error) return showToast('Delete fail: ' + (error.message || 'error'));

  APP.tasks = APP.tasks.filter(x => x.task_id !== taskId);
  if (APP.focusTaskId === taskId) APP.focusTaskId = null;
  saveCache();
  closeModal();
  showToast('Kaam delete ho gaya');
  if (APP.projectId) renderProjectView();
  else renderHomeView();
}

function startSubTaskHold(taskId, idx) {
  const t = APP.tasks.find(x => x.task_id === taskId);
  if (!t || !canEditProject(t.project_id)) return;
  clearSubTaskHold();
  _subTaskHoldTimer = setTimeout(() => {
    confirmDeleteSubTaskPrompt(taskId, idx);
  }, 550);
}
function clearSubTaskHold() {
  if (_subTaskHoldTimer) { clearTimeout(_subTaskHoldTimer); _subTaskHoldTimer = null; }
}

function confirmDeleteSubTaskPrompt(taskId, idx) {
  if (!requireOnlineAction()) return;
  const t = APP.tasks.find(x => x.task_id === taskId);
  if (!t || !canEditProject(t.project_id)) return;
  const item = taskChecklistItems(t)[idx];
  if (!item) return;
  openModal(`
    <h3 class="modal-title">Sub-task Delete Karein?</h3>
    <div class="task-sub" style="margin-bottom:12px;"><b>${esc(item.text)}</b> ko list se hatayein?</div>
    <div class="modal-actions">
      <button type="button" class="btn-ghost" onclick="closeModal()">Nahi</button>
      <button type="button" class="btn-primary adm-del-btn" onclick="closeModal(); removeTaskChecklistItem('${esc(taskId)}', ${idx})">Haan, Delete</button>
    </div>
  `);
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

// ==========================================
// DIRECT IN-PLACE POPUP EDITORS (No Separate Edit Mode Needed!)
// ==========================================
function openQuickAssignModal(taskId) {
  if (!requireOnlineAction()) return;
  const t = APP.tasks.find(x => x.task_id === taskId);
  if (!t) return;
  if (!canEditProject(t.project_id)) {
    return showToast('Aapko sirf dekhne ki anumati hai');
  }
  const memberRows = APP.members.map(m => {
    const active = t.owner_id === m.id;
    return `<button type="button" class="dd-item ${active ? 'active' : ''}" onclick="applyQuickAssign('${t.task_id}', '${m.id}', '', this)"><span>${esc(firstName(m.name))}</span><span>${active ? '✓' : '›'}</span></button>`;
  }).join('');

  openModal(`
    <div class="inv-modal-head">
      <h3 class="modal-title" style="margin:0;">Zimmedari Chunein</h3>
      <button type="button" class="inv-modal-close" onclick="closeModal()">✕</button>
    </div>
    <div class="task-sub" style="margin-bottom:8px;">${esc(t.kaam)}</div>
    <div class="dd-list" style="margin-bottom:10px;">
      <button type="button" class="dd-item ${!t.owner_id && !t.owner_name ? 'active' : ''}"
        onclick="applyQuickAssign('${t.task_id}', '', '', this)"><span>Undecided (Baad mein tay)</span><span>${!t.owner_id && !t.owner_name ? '✓' : ''}</span></button>
      ${memberRows}
    </div>
    <label class="modal-lbl">Ya bahar ke vyakti ka naam likhein:</label>
    <div style="display:flex; gap:6px;">
      <input id="qCustomOwnerInp" class="modal-inp" style="margin-bottom:0;" value="${esc(!t.owner_id ? (t.owner_name || '') : '')}" placeholder="Naam likhein..." />
      <button id="qCustomOwnerBtn" type="button" class="btn-primary" style="padding:0 14px;"
        onclick="applyQuickAssign('${t.task_id}', '', document.getElementById('qCustomOwnerInp').value, this)">Save</button>
    </div>
  `);
}

async function applyQuickAssign(taskId, ownerId, customName, btnEl) {
  const t = APP.tasks.find(x => x.task_id === taskId);
  if (!t || !canEditProject(t.project_id)) return;
  const cleanCustom = ownerId ? '' : String(customName || '').trim();
  setBtnBusy(btnEl, true, 'Save...');
  const { error } = await sb.from('tasks')
    .update({ owner_id: ownerId || null, owner_name: cleanCustom })
    .eq('task_id', taskId);
  setBtnBusy(btnEl, false);
  if (error) return showToast('Update fail: ' + (error.message || 'error'));

  t.owner_id = ownerId || null;
  t.owner_name = cleanCustom;
  saveCache();
  closeModal();
  showToast('Saved');
  if (APP.projectId) renderProjectView();
  else renderHomeView();
}

function openTaskStatusPickerModal(taskId) {
  if (!requireOnlineAction()) return;
  const t = APP.tasks.find(x => x.task_id === taskId);
  if (!t || !canEditProject(t.project_id)) return;
  const cur = taskStage(t);
  const opts = [
    { val: 'Raay', lbl: 'Pending (Abhi tay nahi)' },
    { val: 'Pakka', lbl: 'To Do (Tay / Karna hai)' },
    { val: 'Ho gaya', lbl: 'Done (Poora ho gaya)' },
    { val: 'Archive', lbl: 'Archive' }
  ];
  openModal(`
    <div class="inv-modal-head">
      <h3 class="modal-title" style="margin:0;">Status Badlein</h3>
      <button type="button" class="inv-modal-close" onclick="closeModal()">✕</button>
    </div>
    <div class="dd-list">
      ${opts.map(o => `
        <button type="button" class="dd-item ${cur === o.val ? 'active' : ''}"
          onclick="saveDirectTaskField('${esc(taskId)}', 'stage', '${o.val}', this)">
          <span>${esc(o.lbl)}</span><span>${cur === o.val ? '✓' : ''}</span>
        </button>
      `).join('')}
    </div>
  `);
}

function openTaskCategoryPickerModal(taskId) {
  if (!requireOnlineAction()) return;
  const t = APP.tasks.find(x => x.task_id === taskId);
  if (!t || !canEditProject(t.project_id)) return;
  const cur = normWorkType(t.work_type);
  const opts = [
    { val: '', lbl: 'Other' },
    { val: 'Booking', lbl: 'Booking (Bahar se)' },
    { val: 'Shopping', lbl: 'Shopping (Kharidari)' },
    { val: 'Vyavastha', lbl: 'Vyavastha' }
  ];
  openModal(`
    <div class="inv-modal-head">
      <h3 class="modal-title" style="margin:0;">Category Chunein</h3>
      <button type="button" class="inv-modal-close" onclick="closeModal()">✕</button>
    </div>
    <div class="dd-list">
      ${opts.map(o => `
        <button type="button" class="dd-item ${cur === o.val ? 'active' : ''}"
          onclick="saveDirectTaskField('${esc(taskId)}', 'work_type', '${o.val}', this)">
          <span>${esc(o.lbl)}</span><span>${cur === o.val ? '✓' : ''}</span>
        </button>
      `).join('')}
    </div>
  `);
}

function openTaskDatePickerModal(taskId) {
  if (!requireOnlineAction()) return;
  const t = APP.tasks.find(x => x.task_id === taskId);
  if (!t || !canEditProject(t.project_id)) return;
  openModal(`
    <div class="inv-modal-head">
      <h3 class="modal-title" style="margin:0;">Tarikh Chunein</h3>
      <button type="button" class="inv-modal-close" onclick="closeModal()">✕</button>
    </div>
    <input id="directTskDateInp" type="date" class="modal-inp" value="${esc(t.tarikh || '')}" />
    <div class="modal-actions" style="justify-content:space-between;">
      <button type="button" class="btn-ghost" style="color:var(--no);"
        onclick="saveDirectTaskField('${esc(taskId)}', 'tarikh', '', this)">Tarikh Hatayein</button>
      <button type="button" class="btn-primary"
        onclick="saveDirectTaskField('${esc(taskId)}', 'tarikh', document.getElementById('directTskDateInp').value, this)">Save</button>
    </div>
  `);
}

function openTaskTitleEditModal(taskId) {
  if (!requireOnlineAction()) return;
  const t = APP.tasks.find(x => x.task_id === taskId);
  if (!t || !canEditProject(t.project_id)) return;
  openModal(`
    <div class="inv-modal-head">
      <h3 class="modal-title" style="margin:0;">Kaam ka Naam Edit</h3>
      <button type="button" class="inv-modal-close" onclick="closeModal()">✕</button>
    </div>
    <input id="directTskTitleInp" class="modal-inp" value="${esc(t.kaam)}" />
    <div class="modal-actions">
      <button type="button" class="btn-ghost" onclick="closeModal()">Cancel</button>
      <button type="button" class="btn-primary"
        onclick="saveDirectTaskField('${esc(taskId)}', 'kaam', document.getElementById('directTskTitleInp').value, this)">Save</button>
    </div>
  `);
}

function openTaskBudgetEditModal(taskId) {
  if (!requireOnlineAction()) return;
  const t = APP.tasks.find(x => x.task_id === taskId);
  if (!t || !canEditProject(t.project_id)) return;
  openModal(`
    <div class="inv-modal-head">
      <h3 class="modal-title" style="margin:0;">Tay Rakam (Budget)</h3>
      <button type="button" class="inv-modal-close" onclick="closeModal()">✕</button>
    </div>
    <input id="directTskBudgetInp" type="number" min="0" class="modal-inp" value="${t.budget ?? ''}" placeholder="0" />
    <div class="modal-actions">
      <button type="button" class="btn-ghost" onclick="closeModal()">Cancel</button>
      <button type="button" class="btn-primary"
        onclick="saveDirectTaskField('${esc(taskId)}', 'budget', document.getElementById('directTskBudgetInp').value, this)">Save</button>
    </div>
  `);
}

function openTaskDefaultNoteModal(taskId) {
  if (!requireOnlineAction()) return;
  const t = APP.tasks.find(x => x.task_id === taskId);
  if (!t || !canEditProject(t.project_id)) return;
  openModal(`
    <div class="inv-modal-head">
      <h3 class="modal-title" style="margin:0;">Default Note</h3>
      <button type="button" class="inv-modal-close" onclick="closeModal()">✕</button>
    </div>
    <textarea id="directTskNoteInp" class="modal-inp" rows="4" placeholder="Mukhya baat ya details likhein...">${esc(t.note || '')}</textarea>
    <div class="modal-actions">
      <button type="button" class="btn-ghost" onclick="closeModal()">Cancel</button>
      <button type="button" class="btn-primary"
        onclick="saveDirectTaskField('${esc(taskId)}', 'note', document.getElementById('directTskNoteInp').value, this)">Save</button>
    </div>
  `);
}

async function saveDirectTaskField(taskId, field, rawVal, btnEl) {
  const t = APP.tasks.find(x => x.task_id === taskId);
  if (!t || !canEditProject(t.project_id)) return;
  const patch = {};
  if (field === 'kaam') {
    const v = String(rawVal || '').trim();
    if (!v) return showToast('Naam khali nahi ho sakta');
    patch.kaam = v;
  } else if (field === 'stage') {
    patch.stage = rawVal;
    patch.pakka = rawVal === 'Pakka' || rawVal === 'Ho gaya';
  } else if (field === 'work_type') {
    patch.work_type = rawVal || '';
  } else if (field === 'tarikh') {
    patch.tarikh = rawVal || null;
  } else if (field === 'budget') {
    patch.budget = rawVal === '' ? null : Number(rawVal);
  } else if (field === 'note') {
    patch.note = String(rawVal || '').trim();
  }

  setBtnBusy(btnEl, true, 'Save...');
  const { error } = await sb.from('tasks').update(patch).eq('task_id', taskId);
  setBtnBusy(btnEl, false);
  if (error) return showToast('Save fail: ' + (error.message || 'error'));

  Object.assign(t, patch);
  saveCache();
  closeModal();
  showToast('Saved');
  if (APP.projectId) renderProjectView();
  else renderHomeView();
}

// Extra Notes (Bottom section of Task Detail Page)
function openAddTaskExtraNoteModal(taskId, editIdx = -1) {
  if (!requireOnlineAction()) return;
  const t = APP.tasks.find(x => x.task_id === taskId);
  if (!t || !canEditProject(t.project_id)) return;
  const list = taskExtraNotes(t);
  const existing = editIdx >= 0 ? list[editIdx] : null;

  openModal(`
    <div class="inv-modal-head">
      <h3 class="modal-title" style="margin:0;">${existing ? 'Note Edit' : 'Naya Note'}</h3>
      <button type="button" class="inv-modal-close" onclick="closeModal()">✕</button>
    </div>
    <textarea id="mExtraNoteTxt" class="modal-inp" rows="4" placeholder="Note likhein...">${esc(existing ? existing.text : '')}</textarea>
    <div class="modal-actions" style="justify-content:${existing ? 'space-between' : 'flex-end'};">
      ${existing ? `<button type="button" class="btn-ghost" style="color:var(--no);" onclick="deleteTaskExtraNote('${esc(taskId)}', ${editIdx})">Delete</button>` : ''}
      <div style="display:flex; gap:8px;">
        <button type="button" class="btn-ghost" onclick="closeModal()">Cancel</button>
        <button id="saveExtraNoteBtn" type="button" class="btn-primary" onclick="saveTaskExtraNote('${esc(taskId)}', ${editIdx})">Save</button>
      </div>
    </div>
  `);
}

async function saveTaskExtraNote(taskId, editIdx) {
  const t = APP.tasks.find(x => x.task_id === taskId);
  if (!t || !canEditProject(t.project_id)) return;
  const text = (document.getElementById('mExtraNoteTxt')?.value || '').trim();
  if (!text) return showToast('Note likhein');

  const list = taskExtraNotes(t).slice();
  const who = firstName((APP.profile && APP.profile.name) || 'Member');
  if (editIdx >= 0 && list[editIdx]) {
    list[editIdx] = { ...list[editIdx], text, by: who, at: todayIsoIN() };
  } else {
    list.push({ id: 'TN-' + Date.now().toString(36).toUpperCase(), text, by: who, at: todayIsoIN() });
  }

  const btn = document.getElementById('saveExtraNoteBtn');
  setBtnBusy(btn, true, 'Save...');
  const { error } = await sb.from('tasks').update({ extra_notes: list }).eq('task_id', taskId);
  setBtnBusy(btn, false);
  if (error) return showToast('Save fail: ' + (error.message || 'error'));

  t.extra_notes = list;
  saveCache();
  closeModal();
  showToast('Saved');
  renderProjectView();
}

async function deleteTaskExtraNote(taskId, idx) {
  const t = APP.tasks.find(x => x.task_id === taskId);
  if (!t || !canEditProject(t.project_id)) return;
  const list = taskExtraNotes(t).filter((_, i) => i !== idx);
  closeModal();
  t.extra_notes = list;
  saveCache();
  renderProjectView();
  const { error } = await sb.from('tasks').update({ extra_notes: list }).eq('task_id', taskId);
  if (error) showToast('Delete fail');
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
  const isAdm = typeof isAdminUser === 'function' && isAdminUser();

  const dateShort = formatDayMon(t.tarikh);
  const moneyShort = taskMoneyShort(t);
  const wtBadge = workTypeBadgeHtml(t, false);
  const chkItems = taskChecklistItems(t);
  const chkDoneN = chkItems.filter(x => Boolean(x.done)).length;
  const chkChip = chkItems.length ? `<span class="tsk-money-chip-sm">☑ ${chkDoneN}/${chkItems.length}</span>` : '';

  const isMe = Boolean(t.owner_id && t.owner_id === myUid());
  const ownerNm = resolvePersonName(t.owner_id, t.owner_name);
  const hasMoney = (t.budget != null && t.budget !== '' && Number(t.budget) > 0) || taskPaidSum(t.task_id) > 0;
  const fileCount = typeof projectFilesFor === 'function' ? projectFilesFor(t.project_id, t.task_id).length : 0;
  const isHomeKaamList = Boolean(prjName);

  const overdueRightHtml = overdue && dateShort
    ? `<span class="overdue-date-blink">⚠ ${esc(dateShort)}</span>`
    : '';

  const leadHtml = st === 'Raay'
    ? pendingClockIconSvg()
    : (st === 'Archive'
      ? `<span class="stage-pill stage-arch-pill">Arch</span>`
      : `<button type="button" class="task-chk ${st === 'Ho gaya' ? 'checked' : ''}" style="margin-top:0; width:22px; height:22px; ${canEdit ? '' : 'opacity:0.55; cursor:default;'}"
          ${canEdit ? `onclick="toggleTaskDoneCheck('${t.task_id}')"` : 'disabled'} title="${canEdit ? 'Status badlein' : 'View Only'}">${st === 'Ho gaya' ? '✓' : ''}</button>`);

  const ownerBadgeHtml = isMe
    ? `<span class="me-chip" ${canEdit ? `onclick="event.stopPropagation(); openQuickAssignModal('${t.task_id}')"` : ''}>${esc(ownerNm || 'Me')}</span>`
    : (ownerNm
      ? `<span class="owner-badge" ${canEdit ? `onclick="event.stopPropagation(); openQuickAssignModal('${t.task_id}')" style="cursor:pointer;"` : ''}>${esc(ownerNm)}</span>`
      : (canEdit
        ? `<button type="button" class="undecided-chip-btn" onclick="event.stopPropagation(); openQuickAssignModal('${t.task_id}')">Undecided</button>`
        : `<span class="owner-badge">Undecided</span>`));

  const subParts = [];
  if (wtBadge) subParts.push(wtBadge);
  if (!overdue && dateShort) subParts.push(`<span class="task-meta-date-short">${esc(dateShort)}</span>`);
  if (moneyShort) subParts.push(`<span class="tsk-money-chip-sm">${esc(moneyShort)}</span>`);
  if (chkChip) subParts.push(chkChip);
  if (fileCount > 0) subParts.push(`<span class="tsk-money-chip-sm">${fileThumbIconSvg()}${fileCount}</span>`);
  const subHtml = subParts.length ? `<div class="task-meta-line">${subParts.join('')}</div>` : '';

  const bNum = Number(t.budget) || 0;
  const pNum = taskPaidSum(t.task_id);
  const pctVal = bNum > 0 ? Math.min(100, Math.round((pNum / bNum) * 100)) : (pNum > 0 ? 100 : 0);

  const rupeeAction = !isHomeKaamList && hasMoney
    ? `<button type="button" class="rupee-ring-btn" style="--pct:${pctVal}%;" onclick="event.stopPropagation(); openTaskMoneyModal('${t.task_id}')" title="${pctVal}% Paid"><span>₹</span></button>`
    : '';

  const rowCls = st === 'Raay'
    ? 'stage-raay'
    : (st === 'Pakka' ? 'pakka' : (st === 'Ho gaya' ? 'stage-done' : 'stage-arch'));

  const holdAttrs = isAdm
    ? `ontouchstart="startTaskRowHold('${esc(t.task_id)}')" ontouchend="clearTaskRowHold()" ontouchmove="clearTaskRowHold()" oncontextmenu="event.preventDefault(); confirmAdminDeleteTaskPrompt('${esc(t.task_id)}')"`
    : '';

  return `
    <div class="task-row task-row-fixed ${rowCls} ${overdue ? 'row-overdue' : ''}" ${holdAttrs}>
      <div class="task-grid-row">
        <div class="task-lead-slot" style="width:28px;">${leadHtml}</div>
        <div class="task-main-col" style="cursor:pointer;" onclick="openTaskPage('${t.project_id}', '${t.task_id}', false)">
          <div class="task-title tsk-title-1line">${esc(t.kaam)}</div>
          ${subHtml}
        </div>
        <div style="display:flex; align-items:center; gap:6px; flex-shrink:0;" onclick="openTaskPage('${t.project_id}', '${t.task_id}', false)">
          ${overdueRightHtml}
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
    if (KAAM_FILTER === 'overdue' && !isTaskOverdue(t)) return false;
    if (KAAM_FILTER === 'todo' && !isActionableTodoTask(t)) return false;
    if (KAAM_FILTER === 'undecided' && st !== 'Raay') return false;
    if (KAAM_FILTER === 'done' && st !== 'Ho gaya') return false;
    if (KAAM_WORK_TYPE !== 'all' && normWorkType(t.work_type) !== KAAM_WORK_TYPE) return false;
    if (!tokens.length) return true;
    const who = resolvePersonName(t.owner_id, t.owner_name);
    const hay = [t.kaam, prjMap[t.project_id], who, t.note, t.work_type].filter(Boolean).join(' ').toLowerCase();
    return tokens.every(w => hay.includes(w));
  });

  const sorted = filtered.slice().sort((a, b) => {
    const oa = isTaskOverdue(a) ? 0 : 1;
    const ob = isTaskOverdue(b) ? 0 : 1;
    if (oa !== ob) return oa - ob;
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
  const todoN = nonArchived.filter(t => isActionableTodoTask(t)).length;
  const undN = nonArchived.filter(t => taskStage(t) === 'Raay').length;
  const doneN = nonArchived.filter(t => taskStage(t) === 'Ho gaya').length;

  const overdueN = nonArchived.filter(t => isTaskOverdue(t)).length;

  const bookN = nonArchived.filter(t => normWorkType(t.work_type) === 'Booking').length;
  const shopN = nonArchived.filter(t => normWorkType(t.work_type) === 'Shopping').length;
  const gharN = nonArchived.filter(t => normWorkType(t.work_type) === 'Vyavastha').length;

  const f = KAAM_FILTER;
  const wt = KAAM_WORK_TYPE;

  const overdueBoxHtml = overdueN > 0
    ? `<button type="button" class="overdue-bar overdue-blink-strong" style="margin-bottom:10px; padding:9px 13px;"
        onclick="setKaamFilter('${f === 'overdue' ? 'all' : 'overdue'}')">
        <span style="display:inline-flex; align-items:center; gap:7px;">
          <span class="overdue-live-dot"></span>
          <span>${overdueN} Overdue · Alert</span>
        </span>
        <span style="font-size:0.76rem; font-weight:700;">${f === 'overdue' ? 'Sabhi Dikhayein ✕' : 'Sirf Overdue ›'}</span>
      </button>`
    : '';

  const wtChips = [
    { id: 'all', lbl: 'All', cnt: totalN },
    { id: 'Booking', lbl: 'Booking', cnt: bookN },
    { id: 'Shopping', lbl: 'Shopping', cnt: shopN },
    { id: 'Vyavastha', lbl: 'Vyavastha', cnt: gharN }
  ].map(x => `<button type="button" class="wt-sub-chip ${wt === x.id ? 'active' : ''}" onclick="setKaamWorkType('${x.id}')">${x.lbl} <span class="wt-cnt">${x.cnt}</span></button>`).join('');

  return `
    ${overdueBoxHtml}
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
  const gharN = nonArch.filter(t => normWorkType(t.work_type) === 'Vyavastha').length;

  const hasAnyWorkTypes = nonArch.some(t => Boolean(normWorkType(t.work_type)));
  const filterBar = hasAnyWorkTypes ? `
    <div class="wt-sub-bar" style="max-width:820px; margin:0 auto 10px;">
      <button type="button" class="wt-sub-chip ${wt === 'all' ? 'active' : ''}" onclick="setPrjWorkType('all')">All <span class="wt-cnt">${nonArch.length}</span></button>
      <button type="button" class="wt-sub-chip ${wt === 'Booking' ? 'active' : ''}" onclick="setPrjWorkType('Booking')">Booking <span class="wt-cnt">${bookN}</span></button>
      <button type="button" class="wt-sub-chip ${wt === 'Shopping' ? 'active' : ''}" onclick="setPrjWorkType('Shopping')">Shopping <span class="wt-cnt">${shopN}</span></button>
      <button type="button" class="wt-sub-chip ${wt === 'Ghar' ? 'active' : ''}" onclick="setPrjWorkType('Vyavastha')">Vyavastha <span class="wt-cnt">${gharN}</span></button>
    </div>
  ` : '';

  if (!list.length) return `<div class="ws-body">${filterBar}<div class="empty-state">Abhi koi kaam nahi hai.</div></div>`;
  return `<div class="ws-body">${filterBar}<div class="task-list flat-list">${list.map(t => buildTaskRowHtml(t, '')).join('')}</div></div>`;
}

// ==========================================
// SUB-TASK CHECKLIST ACTIONS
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

function setTaskPageEditMode() {}

function renderTaskDetailPageHtml(prj, t) {
  const st = taskStage(t);
  const stLbl = stageDisplayLabel(st);
  const canEdit = canEditProject(prj.project_id);
  const wtBadge = workTypeBadgeHtml(t, canEdit);
  const overdue = isTaskOverdue(t);
  const paidSum = taskPaidSum(t.task_id);
  const chkItems = taskChecklistItems(t);
  const extraNotes = taskExtraNotes(t);
  const payList = (APP.payments || [])
    .filter(p => p.task_id === t.task_id)
    .slice()
    .sort((a, b) => {
      const d = String(b.paid_on || '').localeCompare(String(a.paid_on || ''));
      return d !== 0 ? d : String(b.created_at || '').localeCompare(String(a.created_at || ''));
    });

  if (TASK_PAGE_FOCUS_OWNER && canEdit) {
    TASK_PAGE_FOCUS_OWNER = false;
    setTimeout(() => openQuickAssignModal(t.task_id), 60);
  }

  const filesStripHtml = typeof renderAttachedFilesStrip === 'function'
    ? renderAttachedFilesStrip({
        projectId: prj.project_id,
        taskId: t.task_id,
        defaultTitle: t.kaam,
        label: 'Files',
        readOnly: !canEdit
      })
    : '';

  const ownerNm = resolvePersonName(t.owner_id, t.owner_name) || 'Undecided';
  const dateTxt = t.tarikh ? (formatDayMon(t.tarikh) || formatDateIN(t.tarikh)) : 'Tarikh set karein';
  const budgetNum = t.budget != null && t.budget !== '' ? Number(t.budget) : 0;
  const baakiNum = Math.max(0, budgetNum - paidSum);
  const hasMoneyInfo = budgetNum > 0 || paidSum > 0 || payList.length > 0;
  const shareSvg = typeof shareIconSvg === 'function' ? shareIconSvg() : '↗';

  const stBadgeCls = st === 'Ho gaya'
    ? 'tsk-st-done'
    : (st === 'Pakka' ? 'tsk-st-pakka' : (st === 'Archive' ? 'tsk-st-arch' : 'tsk-st-raay'));

  const subRowsHtml = chkItems.map((item, idx) => `
    <div class="sub-tsk-row"
      ontouchstart="startSubTaskHold('${esc(t.task_id)}', ${idx})"
      ontouchend="clearSubTaskHold()"
      ontouchmove="clearSubTaskHold()"
      oncontextmenu="event.preventDefault(); confirmDeleteSubTaskPrompt('${esc(t.task_id)}', ${idx})">
      <button type="button" class="task-chk gst-chk-sm ${item.done ? 'checked' : ''}"
        ${canEdit ? `onclick="toggleTaskChecklistItem('${esc(t.task_id)}', ${idx})"` : 'disabled'}>${item.done ? '✓' : ''}</button>
      <div class="sub-tsk-title ${item.done ? 'done' : ''}" ${canEdit ? `onclick="openAddSubTaskModal('${esc(t.task_id)}', ${idx})"` : ''}>
        ${esc(item.text)}
      </div>
      ${item.budget ? `<span class="tsk-money-chip-sm">${formatINR(item.budget)}</span>` : ''}
      ${canEdit ? `<button type="button" class="adm-act-btn" style="width:24px; height:24px; font-size:0.78rem;"
        onclick="confirmDeleteSubTaskPrompt('${esc(t.task_id)}', ${idx})">✕</button>` : ''}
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

  const extraNotesHtml = extraNotes.map((n, idx) => `
    <div class="sub-tsk-row" ${canEdit ? `onclick="openAddTaskExtraNoteModal('${esc(t.task_id)}', ${idx})" style="cursor:pointer;"` : ''}>
      <div style="flex:1; min-width:0;">
        <div style="font-size:0.88rem; color:var(--ink); white-space:pre-wrap;">${esc(n.text)}</div>
        <div style="font-size:0.72rem; color:var(--muted); margin-top:2px;">${esc(n.by || '')} · ${esc(formatDayMon(n.at) || '')}</div>
      </div>
    </div>
  `).join('');

  return `
    <div class="ws-body">
      <div class="task-page">
        <div class="task-page-card ${overdue ? 'row-overdue' : ''}">
          <div class="tsk-sum-head">
            <div style="min-width:0; flex:1;">
              <div class="task-page-prj">Project: ${esc(prj.naam)}</div>
              <h2 class="tsk-sum-title" ${canEdit ? `onclick="openTaskTitleEditModal('${esc(t.task_id)}')" style="cursor:pointer;" title="Title edit karein"` : ''}>${esc(t.kaam)}</h2>
            </div>
            <div style="display:flex; align-items:center; gap:6px; flex-shrink:0;">
              <button type="button" class="btn-ghost btn-ic" style="padding:7px 11px; font-size:0.8rem;"
                onclick="openTaskShareImageDialog('${esc(t.task_id)}')" title="Image Share / Download">${shareSvg}<span>Share</span></button>
            </div>
          </div>

          <div class="tsk-meta-chips">
            <span class="tsk-st-chip ${stBadgeCls}" ${canEdit ? `onclick="openTaskStatusPickerModal('${esc(t.task_id)}')" style="cursor:pointer;" title="Status badlein"` : ''}>${esc(stLbl)}</span>
            ${wtBadge}
            ${overdue
              ? `<span class="overdue-pill-blink" ${canEdit ? `onclick="openTaskDatePickerModal('${esc(t.task_id)}')" style="cursor:pointer;"` : ''}>⚠ Overdue (${esc(dateTxt)})</span>`
              : `<span class="tsk-info-chip" ${canEdit ? `onclick="openTaskDatePickerModal('${esc(t.task_id)}')" style="cursor:pointer;" title="Tarikh badlein"` : ''}>📅 ${esc(dateTxt)}</span>`}
            <span class="tsk-info-chip" ${canEdit ? `onclick="openQuickAssignModal('${esc(t.task_id)}')" style="cursor:pointer;" title="Zimmedari badlein"` : ''}>👤 ${esc(ownerNm)}</span>
          </div>

          ${hasMoneyInfo ? `
            <div class="money-ro-grid three-cols" style="margin-top:12px;">
              <div class="money-ro" ${canEdit ? `onclick="openTaskBudgetEditModal('${esc(t.task_id)}')" style="cursor:pointer;" title="Tay rakam edit karein"` : ''}>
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
          ` : (canEdit ? `
            <div style="margin-top:10px;">
              <button type="button" class="wt-sub-chip" onclick="openTaskBudgetEditModal('${esc(t.task_id)}')">+ Tay Rakam (Budget) Set Karein</button>
            </div>
          ` : '')}

          ${t.note ? `
            <div id="tskNoteBox" class="tsk-note-box-clean"
              ${canEdit ? `onclick="openTaskDefaultNoteModal('${esc(t.task_id)}')" title="Default Note edit karein"` : ''}>
              <div style="font-size:0.7rem; font-weight:700; color:var(--accent); margin-bottom:2px;">Default Note</div>
              <div style="font-size:0.86rem; color:var(--ink); line-height:1.4; white-space:pre-wrap;">${esc(t.note)}</div>
            </div>
          ` : (canEdit ? `
            <div style="margin-top:9px;">
              <button type="button" class="wt-sub-chip" onclick="openTaskDefaultNoteModal('${esc(t.task_id)}')">+ Default Note</button>
            </div>
          ` : '')}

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

        <div class="tsk-hisaab-sec">
          <div class="tsk-hisaab-head">
            <b>Notes (${extraNotes.length})</b>
            ${canEdit ? `
              <button type="button" class="hdr-act-btn" style="padding:6px 12px; font-size:0.8rem;"
                onclick="openAddTaskExtraNoteModal('${esc(t.task_id)}')">+ Note jodein</button>
            ` : ''}
          </div>
          <div class="recycler">
            ${extraNotesHtml || '<div class="empty-state" style="padding:14px 12px;">Koi extra note nahi hai.</div>'}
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
    <label class="modal-lbl">Category</label>
    <select id="qTskWorkType" class="modal-sel">
      <option value="">Other</option>
      <option value="Booking">Booking (Bahar se)</option>
      <option value="Shopping">Shopping (Kharidari)</option>
      <option value="Vyavastha">Vyavastha</option>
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
    task_id, project_id, kaam, work_type, checklist: [], extra_notes: [], tarikh: null, owner_id, owner_name, note: '',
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
        <label class="modal-lbl">Category</label>
        <select id="mTskWorkType" class="modal-sel">
          <option value="">Other</option>
          <option value="Booking">Booking (Bahar se)</option>
          <option value="Shopping">Shopping (Kharidari)</option>
          <option value="Vyavastha">Vyavastha</option>
        </select>
      </div>
      <div>
        <label class="modal-lbl">Tarikh</label>
        <input id="mTskDate" type="date" class="modal-inp" />
      </div>
    </div>
    <label class="modal-lbl">Zimmedari</label>
    <div id="ownerPickerMount">${renderCollapsiblePicker('owner')}</div>
    <textarea id="mTskNote" class="modal-inp grow-inp" rows="1" oninput="autoGrowInput(this)" placeholder="Default Note"></textarea>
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
    task_id, project_id: APP.projectId, kaam, work_type, checklist: [], extra_notes: [], tarikh, owner_id, owner_name, note,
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
