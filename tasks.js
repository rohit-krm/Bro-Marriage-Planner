const MON_TITLE = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

let TASK_PAGE_MONEY_OPEN = false;

const PICK = {
  ownerOpen: false,
  ownerId: '',
  ownerName: '',
  paidOpen: false,
  paidById: '',
  paidByName: ''
};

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
  if (pVal > 0) return `${shortRupee(pVal)} दिया`;
  if (hasB) return shortRupee(t.budget);
  return '';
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
  if (t.stage === 'Raay' || t.stage === 'Pakka' || t.stage === 'Ho gaya') return t.stage;
  return t.pakka ? 'Pakka' : 'Raay';
}

function stageOrder(st) {
  if (st === 'Raay') return 0;
  if (st === 'Pakka') return 1;
  return 2;
}

function taskCountdownHtml(tarikh) {
  const d = String(tarikh || '').slice(0, 10);
  if (!d) return `<span class="task-cd muted">तारीख़ नहीं</span>`;
  const today = todayIsoIN();
  const diff = Math.round((new Date(d + 'T00:00:00Z') - new Date(today + 'T00:00:00Z')) / 86400000);
  if (diff === 0) return `<span class="task-cd today">आज करना है</span>`;
  if (diff > 0) return `<span class="task-cd">${diff} दिन बाकी</span>`;
  return `<span class="task-cd over">${Math.abs(diff)} दिन निकले</span>`;
}

function approvedPendingTasks() {
  return APP.tasks.filter(t => taskStage(t) === 'Pakka').slice().sort(compareByDateAsc);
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

async function toggleTaskDoneCheck(taskId) {
  const t = APP.tasks.find(x => x.task_id === taskId);
  if (!t) return;
  const nextStage = taskStage(t) === 'Ho gaya' ? 'Pakka' : 'Ho gaya';
  t.stage = nextStage;
  t.pakka = true;
  saveCache();
  if (APP.projectId) renderProjectView();
  else renderHomeView();
  const { error } = await sb.from('tasks').update({ stage: nextStage, pakka: true }).eq('task_id', taskId);
  if (error) showToast('Update fail: ' + (error.message || 'error'));
}

function renderHomeKaamHtml() {
  const prjMap = {};
  APP.projects.forEach(p => { prjMap[p.project_id] = p.naam; });
  const allPakka = approvedPendingTasks();
  const list = APP.taskScope === 'mine' ? allPakka.filter(t => t.owner_id === myUid()) : allPakka;

  const rows = list.map(t => {
    const dateShort = formatDayMon(t.tarikh);
    const prjName = prjMap[t.project_id] || t.project_id;
    const ownerNm = APP.taskScope === 'all' ? resolvePersonName(t.owner_id, t.owner_name) : '';

    return `
      <div class="task-row pakka is-packed">
        <div class="task-body-col">
          <div class="task-head-line">
            <button type="button" class="task-chk" style="margin-top:0;" onclick="toggleTaskDoneCheck('${t.task_id}')" title="हो गया"></button>
            <div class="task-title task-clamp-2" style="flex:1; min-width:0; cursor:pointer;"
              onclick="openTaskPage('${t.project_id}', '${t.task_id}', false)">${esc(t.kaam)}</div>
            ${taskCountdownHtml(t.tarikh)}
          </div>
          <div class="task-meta-line" style="padding-left:30px; cursor:pointer;"
            onclick="openTaskPage('${t.project_id}', '${t.task_id}', false)">
            <span class="prj-soft">${esc(prjName)}</span>
            ${dateShort ? `<span>·</span><span class="task-meta-date-short">${esc(dateShort)}</span>` : ''}
            ${ownerNm ? `<span>·</span><span class="owner-subtle">${esc(ownerNm)}</span>` : ''}
          </div>
        </div>
      </div>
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
    <div class="task-list">${rows || `<div class="empty-state">${emptyMsg}</div>`}</div>
  `;
}

function editIconSvg() {
  return `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M12 20h9"></path>
    <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"></path>
  </svg>`;
}

function renderTasksHtml(pid) {
  const list = APP.tasks
    .filter(t => t.project_id === pid)
    .slice()
    .sort((a, b) => {
      const diff = stageOrder(taskStage(a)) - stageOrder(taskStage(b));
      if (diff !== 0) return diff;
      return compareByDateAsc(a, b);
    });

  const totalMem = Math.max(1, APP.members.length);
  if (!list.length) return '<div class="empty-state">Abhi koi kaam nahi hai.</div>';

  const rows = list.map(t => {
    const st = taskStage(t);
    const likes = Array.isArray(t.tick_by) ? t.tick_by : [];
    const liked = likes.includes(myUid());
    const pct = Math.min(100, Math.round((likes.length / totalMem) * 100));
    const dateShort = formatDayMon(t.tarikh);
    const moneyShort = taskMoneyShort(t);
    const ownerNm = resolvePersonName(t.owner_id, t.owner_name);
    const hasMoney = (t.budget != null && t.budget !== '' && Number(t.budget) > 0) || taskPaidSum(t.task_id) > 0;

    const metaParts = [];
    if (dateShort) metaParts.push(`<span class="task-meta-date-short">${esc(dateShort)}</span>`);
    if (moneyShort) metaParts.push(`<span class="money-chip">${esc(moneyShort)}</span>`);
    if (t.note) metaParts.push(`<span class="task-meta-note-inline">${esc(t.note)}</span>`);
    const metaHtml = metaParts.length
      ? `<div class="task-meta-line">${metaParts.join('<span>·</span>')}</div>`
      : '';

    const leadHtml = st === 'Raay'
      ? `<span class="stage-pill stage-raay" style="margin-top:0;">Raay</span>`
      : `<button type="button" class="task-chk ${st === 'Ho gaya' ? 'checked' : ''}" style="margin-top:0;"
          onclick="toggleTaskDoneCheck('${t.task_id}')" title="हो गया">${st === 'Ho gaya' ? '✓' : ''}</button>`;

    const rupeeBtn = hasMoney
      ? `<button type="button" class="rupee-btn active" onclick="openTaskMoneyModal('${t.task_id}')" title="पैसे">₹</button>`
      : '';

    const editBtn = `<button type="button" class="icon-edit-btn" onclick="openTaskPage('${t.project_id}', '${t.task_id}', false)" title="खोलें">${editIconSvg()}</button>`;

    const votePart = st === 'Raay' ? `
      <div class="like-wrap">
        <button class="thumb-btn ${liked ? 'liked' : ''}" onclick="toggleTaskLike('${t.task_id}')" aria-label="Like">
          <span>👍</span>
          ${likes.length ? `<span class="thumb-badge">${likes.length}</span>` : ''}
        </button>
        <button class="like-ring" style="--pct:${pct}%" onclick="showLikersModal('${t.task_id}')" title="किसने पसंद किया">
          <span class="like-ring-in">${likes.length}/${totalMem}</span>
        </button>
      </div>` : '';

    return `
      <div class="task-row is-packed ${st === 'Pakka' ? 'pakka' : ''} ${st === 'Ho gaya' ? 'stage-done' : ''}">
        <div class="task-body-col">
          <div class="task-head-line">
            ${leadHtml}
            <div class="task-title task-clamp-2" style="flex:1; min-width:0; cursor:pointer;"
              onclick="openTaskPage('${t.project_id}', '${t.task_id}', false)">${esc(t.kaam)}</div>
            ${ownerNm
              ? `<span class="owner-badge">${esc(ownerNm)}</span>`
              : (st === 'Pakka' ? `<span class="unassigned-badge">ज़िम्मेदार नहीं</span>` : '')}
            <div class="row-actions">
              ${votePart}
              ${editBtn}
              ${rupeeBtn}
            </div>
          </div>
          ${metaHtml ? `<div style="cursor:pointer;" onclick="openTaskPage('${t.project_id}', '${t.task_id}', false)">${metaHtml}</div>` : ''}
        </div>
      </div>
    `;
  }).join('');

  return `<div class="ws-body"><div class="task-list">${rows}</div></div>`;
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
  const pool = (APP.allUsers && APP.allUsers.length) ? APP.allUsers : APP.members;
  const items = likes.map(uid => {
    const m = pool.find(x => x.id === uid);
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
  const currentLabel = resolvePersonName(selId, selName) || 'चुनें';

  const memberRows = APP.members.map(m => {
    const nm = firstName(m.name);
    const active = selId === m.id;
    return `<button type="button" class="dd-item ${active ? 'active' : ''}"
      onclick="pickPerson('${kind}', '${m.id}')"><span>${esc(nm)}</span><span>${active ? '✓' : ''}</span></button>`;
  }).join('');

  return `
    <button type="button" class="picker-btn" onclick="togglePersonPicker('${kind}')">
      <span>${esc(currentLabel)}</span>
      <span>${open ? '▾' : '▸'}</span>
    </button>
    ${open ? `
      <div class="picker-panel">
        <div class="dd-list">
          ${memberRows}
          <button type="button" class="dd-item ${isCustom ? 'active' : ''}"
            onclick="pickCustomPerson('${kind}')"><span>नाम लिखें</span><span>${isCustom ? '▾' : '+'}</span></button>
        </div>
        ${isCustom ? `
          <div class="dd-custom-row">
            <input id="${kind}CustomInp" class="modal-inp" value="${esc(selName.trim())}"
              oninput="updateCustomPerson('${kind}', this.value)"
              onkeydown="if(event.key==='Enter'){event.preventDefault();confirmCustomPerson('${kind}');}"
              placeholder="नाम लिखें" />
            <button type="button" class="dd-ok-btn" onclick="confirmCustomPerson('${kind}')" title="पक्का करें">✓</button>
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
  if (kind === 'owner') {
    PICK.ownerId = id || '';
    PICK.ownerName = '';
    PICK.ownerOpen = false;
  } else {
    PICK.paidById = id || '';
    PICK.paidByName = '';
    PICK.paidOpen = false;
  }
  refreshPickerMount(kind);
  clearErr(kind === 'owner' ? 'ownerErr' : 'paidByErr');
}

function pickCustomPerson(kind) {
  if (kind === 'owner') {
    PICK.ownerId = '';
    PICK.ownerName = PICK.ownerName || ' ';
    PICK.ownerOpen = true;
  } else {
    PICK.paidById = '';
    PICK.paidByName = PICK.paidByName || ' ';
    PICK.paidOpen = true;
  }
  refreshPickerMount(kind);
  const inp = document.getElementById(kind + 'CustomInp');
  if (inp) {
    inp.focus();
    updateCustomPerson(kind, inp.value);
  }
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
  if (kind === 'owner') {
    PICK.ownerId = '';
    PICK.ownerName = val;
    PICK.ownerOpen = false;
  } else {
    PICK.paidById = '';
    PICK.paidByName = val;
    PICK.paidOpen = false;
  }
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

function renderTaskDetailPageHtml(prj, t) {
  const st = taskStage(t);
  const paidSum = taskPaidSum(t.task_id);
  const payList = (APP.payments || []).filter(p => p.task_id === t.task_id);
  initPickers(t);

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
          <div class="task-page-top">
            <button type="button" class="task-page-back" onclick="closeTaskPage()">‹ काम सूची</button>
            <span class="task-page-prj">${esc(prj.naam)} · ${esc(t.task_id)}</span>
          </div>
          <input id="eTskTitle" class="modal-inp" style="font-size:1.08rem; font-weight:800;" value="${esc(t.kaam)}" placeholder="काम" />
          <div class="notion-meta">
            <div>
              <label class="modal-lbl">स्टेटस</label>
              <select id="eTskStage" class="modal-sel">
                <option value="Raay" ${st === 'Raay' ? 'selected' : ''}>Raay</option>
                <option value="Pakka" ${st === 'Pakka' ? 'selected' : ''}>Pakka</option>
                <option value="Ho gaya" ${st === 'Ho gaya' ? 'selected' : ''}>Ho gaya</option>
              </select>
            </div>
            <div>
              <label class="modal-lbl">तारीख़</label>
              <input id="eTskDate" type="date" class="modal-inp" value="${esc(t.tarikh || '')}" />
            </div>
          </div>
          <label class="modal-lbl">ज़िम्मेदारी</label>
          <div id="ownerPickerMount">${renderCollapsiblePicker('owner')}</div>
          <div id="ownerErr" class="field-err hidden">ज़िम्मेदारी चुनें या नाम लिखें।</div>

          <button type="button" class="paise-toggle" onclick="toggleTaskPageMoney()">
            <span>Paise</span>
            <span id="tpMoneyMark">${TASK_PAGE_MONEY_OPEN ? '▾' : '▸'}</span>
          </button>
          <div id="tpMoneyBox" class="${TASK_PAGE_MONEY_OPEN ? '' : 'hidden'}">
            <label class="modal-lbl">तय रकम (₹)</label>
            <input id="eTskBudget" type="number" min="0" class="modal-inp" value="${t.budget ?? ''}"
              oninput="updateTaskPageBaaki(${paidSum})"
              onblur="updateTaskPageBaaki(${paidSum})"
              onkeydown="if(event.key==='Enter'){event.preventDefault();updateTaskPageBaaki(${paidSum});this.blur();}"
              placeholder="0" />
            <div class="money-ro-grid">
              <div class="money-ro">
                <div class="money-ro-lbl">दिया</div>
                <div class="money-ro-val">${formatINR(paidSum)}</div>
              </div>
              <div class="money-ro">
                <div class="money-ro-lbl">बाकी</div>
                <div id="tpBaakiVal" class="money-ro-val">${formatINR(Math.max(0, (Number(t.budget) || 0) - paidSum))}</div>
              </div>
            </div>
            ${payRows ? `<table class="pay-tbl"><tbody>${payRows}</tbody></table>` : ''}
            <button type="button" class="paise-toggle" style="margin-top:0;" onclick="openAddPaymentModal('${esc(t.project_id)}', '${esc(t.task_id)}')">
              <span>+ भुगतान जोड़ें</span>
              <span>+</span>
            </button>
          </div>

          <label class="modal-lbl">नोट</label>
          <textarea id="eTskNote" class="notion-note" placeholder="इस काम से जुड़ी बात लिखें...">${esc(t.note || '')}</textarea>
          <div class="modal-actions">
            <button type="button" class="btn-ghost" onclick="closeTaskPage()">वापस</button>
            <button type="button" class="btn-primary" onclick="saveEditedTask('${t.task_id}')">Save</button>
          </div>
        </div>
      </div>
    </div>
  `;
}

function openQuickTaskModal() {
  if (!APP.projects.length) return showToast('पहले प्रोजेक्ट बनाएं');
  initPickers(null);
  const prjOpts = APP.projects.map(p =>
    `<option value="${esc(p.project_id)}">${esc(p.naam)}</option>`
  ).join('');

  openModal(`
    <h3 class="modal-title">नया काम</h3>
    <label class="modal-lbl">प्रोजेक्ट</label>
    <select id="qTskPrj" class="modal-sel">${prjOpts}</select>
    <input id="qTskTitle" class="modal-inp" placeholder="काम लिखें" />
    <label class="modal-lbl">ज़िम्मेदारी</label>
    <div id="ownerPickerMount">${renderCollapsiblePicker('owner')}</div>
    <div id="ownerErr" class="field-err hidden">ज़िम्मेदारी चुनें या नाम लिखें।</div>
    <div class="modal-actions">
      <button class="btn-ghost" onclick="closeModal()">Cancel</button>
      <button class="btn-primary" onclick="saveQuickTask()">Save</button>
    </div>
  `);
}

async function saveQuickTask() {
  const project_id = document.getElementById('qTskPrj')?.value || '';
  const kaam = (document.getElementById('qTskTitle')?.value || '').trim();
  const owner_id = PICK.ownerId || null;
  const owner_name = owner_id ? '' : PICK.ownerName.trim();
  if (!project_id || !kaam) return;
  if (!owner_id && !owner_name) {
    PICK.ownerOpen = true;
    refreshPickerMount('owner');
    const err = document.getElementById('ownerErr');
    if (err) err.classList.remove('hidden');
    return;
  }

  closeModal();
  const task_id = nextCode(APP.tasks, 'task_id', 'TSK-', 2);
  const row = {
    task_id, project_id, kaam, tarikh: null, owner_id, owner_name, note: '',
    stage: 'Raay', pakka: false, tick_by: [], cross_by: [],
    budget: null, paid: null, paid_by: null
  };
  const { error } = await sb.from('tasks').insert(row);
  if (error) return showToast('Save fail: ' + (error.message || 'error'));
  APP.tasks.push(row);
  saveCache();
  renderHomeView();
}

function openAddTaskModal(prefillTitle, isEncoded) {
  let title = prefillTitle || '';
  if (isEncoded) { try { title = decodeURIComponent(title); } catch (e) {} }
  initPickers(null);

  openModal(`
    <h3 class="modal-title">Naya Kaam</h3>
    <input id="mTskTitle" class="modal-inp" value="${esc(title)}" placeholder="काम लिखें" />
    <label class="modal-lbl">तारीख़</label>
    <input id="mTskDate" type="date" class="modal-inp" />
    <label class="modal-lbl">ज़िम्मेदारी</label>
    <div id="ownerPickerMount">${renderCollapsiblePicker('owner')}</div>
    <div id="ownerErr" class="field-err hidden">ज़िम्मेदारी चुनें या नाम लिखें।</div>
    <textarea id="mTskNote" class="modal-inp grow-inp" rows="1" oninput="autoGrowInput(this)" placeholder="नोट"></textarea>
    <div class="modal-actions">
      <button class="btn-ghost" onclick="closeModal()">Cancel</button>
      <button class="btn-primary" onclick="saveNewTask()">Save</button>
    </div>
  `);
}

async function saveNewTask() {
  const kaam = document.getElementById('mTskTitle').value.trim();
  const tarikh = document.getElementById('mTskDate').value || null;
  const owner_id = PICK.ownerId || null;
  const owner_name = owner_id ? '' : PICK.ownerName.trim();
  const note = document.getElementById('mTskNote').value.trim();
  if (!kaam || !APP.projectId) return;
  if (!owner_id && !owner_name) {
    PICK.ownerOpen = true;
    refreshPickerMount('owner');
    const err = document.getElementById('ownerErr');
    if (err) err.classList.remove('hidden');
    return;
  }

  closeModal();
  const task_id = nextCode(APP.tasks, 'task_id', 'TSK-', 2);
  const row = {
    task_id, project_id: APP.projectId, kaam, tarikh, owner_id, owner_name, note,
    stage: 'Raay', pakka: false, tick_by: [], cross_by: [],
    budget: null, paid: null, paid_by: null
  };
  const { error } = await sb.from('tasks').insert(row);
  if (error) return showToast('Save fail: ' + (error.message || 'error'));
  APP.tasks.push(row);
  saveCache();
  renderProjectView();
}

function openEditTaskModal(taskId) {
  const t = APP.tasks.find(x => x.task_id === taskId);
  if (t) openTaskPage(t.project_id, t.task_id, false);
}

async function saveEditedTask(taskId) {
  const t = APP.tasks.find(x => x.task_id === taskId);
  if (!t) return;
  const kaam = document.getElementById('eTskTitle').value.trim();
  if (!kaam) return;
  const stage = document.getElementById('eTskStage').value;
  const tarikh = document.getElementById('eTskDate').value || null;
  const owner_id = PICK.ownerId || null;
  const owner_name = owner_id ? '' : PICK.ownerName.trim();
  if (!owner_id && !owner_name) {
    PICK.ownerOpen = true;
    refreshPickerMount('owner');
    const err = document.getElementById('ownerErr');
    if (err) err.classList.remove('hidden');
    return;
  }

  const bEl = document.getElementById('eTskBudget');
  const budget = bEl ? (bEl.value === '' ? null : Number(bEl.value)) : t.budget;
  const note = document.getElementById('eTskNote').value.trim();
  const pakka = stage !== 'Raay';

  Object.assign(t, { kaam, stage, pakka, tarikh, owner_id, owner_name, note, budget });
  saveCache();
  showToast('सेव हो गया');
  renderProjectView();

  const { error } = await sb.from('tasks')
    .update({ kaam, stage, pakka, tarikh, owner_id, owner_name, note, budget })
    .eq('task_id', taskId);
  if (error) showToast('Update fail: ' + (error.message || 'error'));
}
