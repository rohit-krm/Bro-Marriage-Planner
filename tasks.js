const MON_TITLE = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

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

function ownerAvatarHtml(ownerId, ownerName) {
  const nm = resolvePersonName(ownerId, ownerName);
  return nm ? `<span class="owner-badge">${esc(nm)}</span>` : '';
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
              onclick="openProject('${t.project_id}', 'task', '${t.task_id}')">${esc(t.kaam)}</div>
            ${taskCountdownHtml(t.tarikh)}
          </div>
          <div class="task-meta-line" style="padding-left:30px; cursor:pointer;"
            onclick="openProject('${t.project_id}', 'task', '${t.task_id}')">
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
      <div class="task-row is-packed ${st === 'Pakka' ? 'pakka' : ''} ${st === 'Ho gaya' ? 'stage-done' : ''} ${APP.focusTaskId === t.task_id ? 'focused' : ''}">
        <div class="task-body-col">
          <div class="task-head-line">
            ${leadHtml}
            <div class="task-title task-clamp-2" style="flex:1; min-width:0; cursor:pointer;"
              onclick="focusTask('${t.task_id}'); openEditTaskModal('${t.task_id}')">${esc(t.kaam)}</div>
            ${ownerNm
              ? `<span class="owner-badge">${esc(ownerNm)}</span>`
              : (st === 'Pakka' ? `<span class="unassigned-badge">ज़िम्मेदार नहीं</span>` : '')}
            ${rightSlot}
          </div>
          ${metaHtml ? `<div style="cursor:pointer;" onclick="focusTask('${t.task_id}'); openEditTaskModal('${t.task_id}')">${metaHtml}</div>` : ''}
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

function togglePaiseBox() {
  const box = document.getElementById('paiseBox');
  const mark = document.getElementById('paiseMark');
  if (!box) return;
  const hidden = box.classList.toggle('hidden');
  if (mark) mark.innerText = hidden ? '▸' : '▾';
}

function updateLiveBaaki(paidSum) {
  const bVal = Number(document.getElementById('eTskBudget')?.value || 0);
  const el = document.getElementById('eTskBaakiVal');
  if (el) el.innerText = formatINR(Math.max(0, bVal - paidSum));
}

function openAddTaskModal(prefillTitle, isEncoded) {
  let title = prefillTitle || '';
  if (isEncoded) { try { title = decodeURIComponent(title); } catch (e) {} }
  initPickers(null);

  openModal(`
    <h3 class="modal-title">Naya Kaam</h3>
    <input id="mTskTitle" class="modal-inp" value="${esc(title)}" placeholder="काम लिखें" />
    <label class="modal-lbl">तारीख</label>
    <input id="mTskDate" type="date" class="modal-inp" />
    <label class="modal-lbl">ज़िम्मेदार</label>
    <div id="ownerPickerMount">${renderCollapsiblePicker('owner')}</div>
    <div id="ownerErr" class="field-err hidden">ज़िम्मेदार चुनें या नाम लिखें।</div>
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
  if (!t) return;
  const st = taskStage(t);
  const paidSum = taskPaidSum(t.task_id);
  const hasMoney = (t.budget != null && t.budget !== '' && Number(t.budget) > 0) || paidSum > 0;
  initPickers(t);

  const payRows = (APP.payments || []).filter(p => p.task_id === t.task_id).map(p => `
    <div class="pay-mini-row" onclick="openPaymentDetailModal('${p.pay_id}')">
      <span>${esc(formatDayMon(p.paid_on))} · ${esc(resolvePersonName(p.paid_by, p.paid_by_name) || '—')}${p.paid_to ? ' → ' + esc(p.paid_to) : ''}</span>
      <span class="pay-mini-amt">${formatINR(p.amount)}</span>
    </div>`).join('');

  openModal(`
    <h3 class="modal-title">काम अपडेट करें</h3>
    <input id="eTskTitle" class="modal-inp" value="${esc(t.kaam)}" placeholder="काम" />
    <div class="paise-grid">
      <div>
        <label class="modal-lbl">स्टेटस</label>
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
    <div id="ownerPickerMount">${renderCollapsiblePicker('owner')}</div>
    <div id="ownerErr" class="field-err hidden">ज़िम्मेदार चुनें या नाम लिखें।</div>
    <textarea id="eTskNote" class="modal-inp grow-inp" rows="1" oninput="autoGrowInput(this)" placeholder="नोट">${esc(t.note || '')}</textarea>
    <button type="button" class="paise-toggle" onclick="togglePaiseBox()">
      <span>Paise</span>
      <span id="paiseMark">${hasMoney ? '▾' : '▸'}</span>
    </button>
    <div id="paiseBox" class="${hasMoney ? '' : 'hidden'}">
      <label class="modal-lbl">तय रकम (₹)</label>
      <input id="eTskBudget" type="number" min="0" class="modal-inp" value="${t.budget ?? ''}"
        oninput="updateLiveBaaki(${paidSum})"
        onblur="updateLiveBaaki(${paidSum})"
        onkeydown="if(event.key==='Enter'){event.preventDefault();updateLiveBaaki(${paidSum});this.blur();}"
        placeholder="0" />
      <div class="money-ro-grid">
        <div class="money-ro">
          <div class="money-ro-lbl">दिया</div>
          <div class="money-ro-val">${formatINR(paidSum)}</div>
        </div>
        <div class="money-ro">
          <div class="money-ro-lbl">बाकी</div>
          <div id="eTskBaakiVal" class="money-ro-val">${formatINR(Math.max(0, (Number(t.budget) || 0) - paidSum))}</div>
        </div>
      </div>
      ${payRows ? `<div class="pay-mini-list">${payRows}</div>` : ''}
      <button type="button" class="paise-toggle" style="margin-top:0;" onclick="openAddPaymentModal('${t.project_id}', '${t.task_id}')">
        <span>+ भुगतान जोड़ें</span>
        <span>+</span>
      </button>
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
  const owner_id = PICK.ownerId || null;
  const owner_name = owner_id ? '' : PICK.ownerName.trim();
  if (!owner_id && !owner_name) {
    PICK.ownerOpen = true;
    refreshPickerMount('owner');
    const err = document.getElementById('ownerErr');
    if (err) err.classList.remove('hidden');
    return;
  }

  const bRaw = document.getElementById('eTskBudget').value;
  const budget = bRaw === '' ? null : Number(bRaw);
  const note = document.getElementById('eTskNote').value.trim();
  const pakka = stage !== 'Raay';

  closeModal();
  Object.assign(t, { kaam, stage, pakka, tarikh, owner_id, owner_name, note, budget });
  saveCache();
  renderProjectView();

  const { error } = await sb.from('tasks')
    .update({ kaam, stage, pakka, tarikh, owner_id, owner_name, note, budget })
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
