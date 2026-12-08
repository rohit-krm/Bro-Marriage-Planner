const MON_UPPER = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
let pickerOwnerId = '';
let pickerOwnerName = '';

function formatDayMon(val) {
  const m = String(val || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return '';
  const mon = MON_UPPER[Number(m[2]) - 1] || m[2];
  return `${String(Number(m[3])).padStart(2, '0')} ${mon}`;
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

function stageClass(st) {
  if (st === 'Pakka') return 'stage-pakka';
  if (st === 'Ho gaya') return 'stage-done';
  return 'stage-raay';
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

function ownerChipLabelHtml(ownerId, ownerName) {
  if (ownerId) {
    const m = APP.members.find(x => x.id === ownerId);
    if (m) {
      const nm = firstName(m.name);
      const av = m.dp
        ? `<img class="owner-chip-av" src="${esc(m.dp)}" alt="" />`
        : `<span class="owner-chip-av">${esc((nm[0] || 'M').toUpperCase())}</span>`;
      return `<span class="owner-pill">${av}<span>${esc(nm)}</span></span>`;
    }
  }
  const extra = String(ownerName || '').trim();
  if (!extra) return '';
  return `<span class="owner-pill text-only">${esc(extra)}</span>`;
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
    const ownerHtml = ownerChipLabelHtml(t.owner_id, t.owner_name);

    return `
      <div class="task-row pakka">
        <button type="button" class="task-chk" onclick="toggleTaskDoneCheck('${t.task_id}')" title="हो गया"></button>
        <div class="task-main" onclick="openProject('${t.project_id}', 'task', '${t.task_id}')">
          <div class="task-body-col">
            <div class="task-title">${esc(t.kaam)}</div>
            <div class="task-meta-line">
              <span class="prj-tag">Project: ${esc(prjName)}</span>
              ${dateShort ? `<span class="task-meta-date-short">· ${esc(dateShort)}</span>` : ''}
            </div>
            ${t.note ? `<div class="task-meta-note">${esc(t.note)}</div>` : ''}
            ${ownerHtml ? `<div style="margin-top:5px;">${ownerHtml}</div>` : ''}
          </div>
        </div>
        ${taskCountdownHtml(t.tarikh)}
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
    const metaLine = (dateShort || t.note) ? `
      <div class="task-meta-line">
        ${dateShort ? `<span class="task-meta-date-short">${esc(dateShort)}</span>` : ''}
        ${dateShort && t.note ? '<span>·</span>' : ''}
        ${t.note ? `<span class="task-meta-note-inline">${esc(t.note)}</span>` : ''}
      </div>` : '';

    const chkHtml = st === 'Raay' ? '' : `
      <button type="button" class="task-chk ${st === 'Ho gaya' ? 'checked' : ''}"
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
      <div class="task-row ${st === 'Pakka' ? 'pakka' : ''} ${st === 'Ho gaya' ? 'stage-done' : ''} ${APP.focusTaskId === t.task_id ? 'focused' : ''}">
        ${chkHtml}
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

function selectOwnerMember(id) { pickerOwnerId = id || ''; pickerOwnerName = ''; refreshOwnerPicker(); }
function selectOwnerOther() {
  pickerOwnerId = '';
  pickerOwnerName = pickerOwnerName || ' ';
  refreshOwnerPicker();
  const inp = document.getElementById('ownerOtherInp');
  if (inp) { if (inp.value === ' ') inp.value = ''; pickerOwnerName = inp.value; inp.focus(); }
}
function refreshOwnerPicker() {
  const el = document.getElementById('ownerPicker');
  if (el && el.parentElement) el.parentElement.innerHTML = renderOwnerPickerHtml();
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

function openAddTaskModal(prefillTitle, isEncoded) {
  let title = prefillTitle || '';
  if (isEncoded) { try { title = decodeURIComponent(title); } catch (e) {} }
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
  if (error) return showToast('Save fail: ' + (error.message || 'error'));
  APP.tasks.push(row);
  saveCache();
  renderProjectView();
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
