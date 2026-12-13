const EXPORT_PREFS_KEY = 'vivah27_export_prefs_v2';

function loadSavedExportPrefs() {
  try {
    return JSON.parse(localStorage.getItem(EXPORT_PREFS_KEY) || 'null') || {};
  } catch (e) {
    return {};
  }
}

const _savedExp = loadSavedExportPrefs();

const EXPORT_STATE = {
  open: location.pathname.replace(/^\/+|\/+$/g, '') === 'export',
  selectedType: 'full',
  selectedProjects: [],
  selectedBatches: [],
  selectedLocations: [],
  selectedWorkTypes: ['Booking', 'Shopping', 'Vyavastha', ''],
  memberFilter: 'all',
  paidToFilter: '',
  includePaidToCol: true,
  sortBy: _savedExp.sortBy || 'status_pending_first',
  includePending: true,
  includeTodo: true,
  includeDone: true,
  includeProjectName: _savedExp.includeProjectName !== undefined ? Boolean(_savedExp.includeProjectName) : true,
  includeOwnerCol: _savedExp.includeOwnerCol !== undefined ? Boolean(_savedExp.includeOwnerCol) : false,
  includeCategoryCol: _savedExp.includeCategoryCol !== undefined ? Boolean(_savedExp.includeCategoryCol) : true,
  includeDateCol: _savedExp.includeDateCol !== undefined ? Boolean(_savedExp.includeDateCol) : true,
  includeMoneyCols: _savedExp.includeMoneyCols !== undefined ? Boolean(_savedExp.includeMoneyCols) : true,
  onlyMoneyTasks: false,
  taskScopePreset: 'all',
  includeChecklist: false,
  includeReceiptThumb: false,
  includePinnedNote: false,
  guestStatusFilter: 'all',
  guestGroupMode: 'grouped',
  customTitle: '',
  customSubText: _savedExp.customSubText || 'Vivah 2027 · 05 May 2027',
  customActionNote: _savedExp.customActionNote || '',
  openMultiDd: ''
};

const EXPORT_TYPES = [
  { id: 'full', prefix: 'All', title: 'Sampoorna Vivah Report' },
  { id: 'all_tasks', prefix: 'Kaam', title: 'Sabhi Kaam Report' },
  { id: 'today_tasks', prefix: 'Kaam', title: 'Aaj ka Kaam' },
  { id: 'week_tasks', prefix: 'Kaam', title: 'Is Hafte ka Kaam' },
  { id: 'member_tasks', prefix: 'Kaam', title: 'Member-Wise Kaam' },
  { id: 'prj_hisaab', prefix: 'Project', title: 'Project-Wise Hisaab' },
  { id: 'task_hisaab', prefix: 'Kaam', title: 'Kaam-Wise Hisaab' },
  { id: 'guests', prefix: 'Nimantran', title: 'Nimantran List' },
  { id: 'hisaab', prefix: 'Hisaab', title: 'Bhugtan Ledger' }
];

function saveExportDefaults() {
  try {
    localStorage.setItem(EXPORT_PREFS_KEY, JSON.stringify({
      sortBy: EXPORT_STATE.sortBy,
      includeProjectName: EXPORT_STATE.includeProjectName,
      includeOwnerCol: EXPORT_STATE.includeOwnerCol,
      includeCategoryCol: EXPORT_STATE.includeCategoryCol,
      includeDateCol: EXPORT_STATE.includeDateCol,
      includeMoneyCols: EXPORT_STATE.includeMoneyCols,
      customSubText: EXPORT_STATE.customSubText,
      customActionNote: EXPORT_STATE.customActionNote
    }));
    showToast('Settings saved');
  } catch (e) {
    showToast('Save failed');
  }
}

async function openExportModal(pushUrl = true, presetType = '') {
  if (typeof isRestrictedReadOnlyRole === 'function' && isRestrictedReadOnlyRole()) {
    return showToast('Aapko iski anumati nahi hai');
  }
  if (typeof ADMIN_STATE !== 'undefined' && ADMIN_STATE.open) {
    if (typeof stopAdminPreviewAudio === 'function') stopAdminPreviewAudio();
    ADMIN_STATE.open = false;
  }
  if (typeof ACTIVITY_STATE !== 'undefined') ACTIVITY_STATE.open = false;
  if (typeof AI_STATE !== 'undefined') AI_STATE.open = false;
  if (typeof INVITE_STUDIO_STATE !== 'undefined') INVITE_STUDIO_STATE.open = false;

  if (presetType) selectExportType(presetType, false);
  EXPORT_STATE.openMultiDd = '';
  EXPORT_STATE.open = true;
  if (pushUrl && location.pathname !== '/export') {
    history.pushState({ exportPage: true }, '', '/export');
  }
  if (typeof ensureGuestsLoaded === 'function' && !isAppOffline()) {
    ensureGuestsLoaded();
  }
  renderAll();
}

function closeExportPage(pushUrl = true) {
  EXPORT_STATE.open = false;
  if (pushUrl && location.pathname === '/export') {
    history.pushState({ vivahGuard: true }, '', '/' + (APP.homeTab || 'home'));
  }
  renderAll();
}

function selectExportType(id, shouldRender = true) {
  EXPORT_STATE.selectedType = id;
  EXPORT_STATE.onlyMoneyTasks = (id === 'task_hisaab');
  EXPORT_STATE.taskScopePreset = (id === 'task_hisaab') ? 'money_only' : 'all';
  EXPORT_STATE.includeMoneyCols = true;
  const meta = EXPORT_TYPES.find(x => x.id === id);
  EXPORT_STATE.customTitle = meta ? meta.title : '';
  if (shouldRender) renderAll();
}

function updateExportState(key, val, shouldRender = false) {
  EXPORT_STATE[key] = val;
  if (shouldRender) renderAll();
}

function toggleExportMultiDd(ddName, isModal = false) {
  EXPORT_STATE.openMultiDd = EXPORT_STATE.openMultiDd === ddName ? '' : ddName;
  if (isModal && typeof _refreshActiveExportDialog === 'function') {
    _refreshActiveExportDialog();
  } else {
    renderAll();
  }
}

function toggleExportWorkType(wt, isModal = false) {
  if (!Array.isArray(EXPORT_STATE.selectedWorkTypes)) {
    EXPORT_STATE.selectedWorkTypes = ['Booking', 'Shopping', 'Vyavastha', ''];
  }
  const idx = EXPORT_STATE.selectedWorkTypes.indexOf(wt);
  if (idx >= 0) EXPORT_STATE.selectedWorkTypes.splice(idx, 1);
  else EXPORT_STATE.selectedWorkTypes.push(wt);
  if (isModal && typeof _refreshActiveExportDialog === 'function') _refreshActiveExportDialog();
  else renderAll();
}

function toggleExportMultiItem(arrayKey, val, isModal = false) {
  const arr = EXPORT_STATE[arrayKey];
  if (!Array.isArray(arr)) return;
  const idx = arr.indexOf(val);
  if (idx >= 0) arr.splice(idx, 1);
  else arr.push(val);
  if (isModal && typeof _refreshActiveExportDialog === 'function') _refreshActiveExportDialog();
  else renderAll();
}

function renderCompactMultiDropdown({ ddId, label, summaryText, optionsHtml, isModal }) {
  const isOpen = EXPORT_STATE.openMultiDd === ddId;
  return `
    <div style="margin-bottom:7px;">
      <label class="modal-lbl" style="font-size:0.74rem; margin-bottom:3px;">${esc(label)}</label>
      <div style="display:flex; gap:5px; align-items:center;">
        <button type="button" class="picker-btn" style="flex:1; height:34px; font-size:0.8rem; padding:0 10px;"
          onclick="toggleExportMultiDd('${ddId}', ${isModal ? 'true' : 'false'})">
          <span style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${esc(summaryText)}</span>
          <span>${isOpen ? '▴' : '▾'}</span>
        </button>
        ${isOpen ? `
          <button type="button" class="dd-ok-btn" style="height:34px; padding:0 11px; font-size:0.8rem;"
            onclick="toggleExportMultiDd('', ${isModal ? 'true' : 'false'})">✓</button>
        ` : ''}
      </div>
      ${isOpen ? `
        <div class="picker-panel" style="margin-top:4px; padding:4px;">
          <div class="dd-list">${optionsHtml}</div>
        </div>
      ` : ''}
    </div>
  `;
}

function setExportTaskPreset(preset, isModal = false) {
  EXPORT_STATE.taskScopePreset = preset || 'all';
  if (preset === 'actionable_todo') {
    EXPORT_STATE.includePending = true;
    EXPORT_STATE.includeTodo = true;
    EXPORT_STATE.includeDone = false;
    EXPORT_STATE.selectedWorkTypes = ['Booking', 'Shopping', 'Vyavastha', ''];
    EXPORT_STATE.onlyMoneyTasks = false;
    EXPORT_STATE.taskScopePreset = 'all';
  } else if (preset === 'booked_planned_done') {
    EXPORT_STATE.includePending = false;
    EXPORT_STATE.includeTodo = true;
    EXPORT_STATE.includeDone = true;
    EXPORT_STATE.selectedWorkTypes = ['Booking', 'Shopping', 'Vyavastha', ''];
    EXPORT_STATE.onlyMoneyTasks = false;
    EXPORT_STATE.taskScopePreset = 'all';
  } else if (preset === 'money_only') {
    EXPORT_STATE.includePending = true;
    EXPORT_STATE.includeTodo = true;
    EXPORT_STATE.includeDone = true;
    EXPORT_STATE.selectedWorkTypes = ['Booking', 'Shopping', 'Vyavastha', ''];
    EXPORT_STATE.onlyMoneyTasks = true;
  } else {
    EXPORT_STATE.includePending = true;
    EXPORT_STATE.includeTodo = true;
    EXPORT_STATE.includeDone = true;
    EXPORT_STATE.selectedWorkTypes = ['Booking', 'Shopping', 'Vyavastha', ''];
    EXPORT_STATE.onlyMoneyTasks = false;
    EXPORT_STATE.taskScopePreset = 'all';
  }
  if (isModal && typeof _refreshActiveExportDialog === 'function') {
    _refreshActiveExportDialog();
  } else {
    renderAll();
  }
}

function buildQuickTaskPresetSelectHtml(isModal) {
  const p = EXPORT_STATE.taskScopePreset || 'all';
  return `
    <div style="margin-bottom:7px;">
      <label class="modal-lbl" style="font-size:0.74rem; margin-bottom:3px;">Kaam Filter Preset</label>
      <select class="modal-sel" style="margin-bottom:0; height:34px; font-size:0.8rem; padding:0 8px; font-weight:600;"
        onchange="setExportTaskPreset(this.value, ${isModal ? 'true' : 'false'})">
        <option value="all" ${p === 'all' ? 'selected' : ''}>Sabhi Kaam (All Tasks)</option>
        <option value="actionable_todo" ${p === 'actionable_todo' ? 'selected' : ''}>Sirf To-Do List (Booked & Planned chhodkar)</option>
        <option value="booked_planned_done" ${p === 'booked_planned_done' ? 'selected' : ''}>Done + Booked + Planned List</option>
        <option value="money_only" ${p === 'money_only' ? 'selected' : ''}>Tay Rakam Wale Kaam (Money Involved)</option>
      </select>
    </div>
  `;
}

function buildStatusAndCategoryDropdowns(isModal) {
  const stArr = [];
  if (EXPORT_STATE.includePending) stArr.push('Pending');
  if (EXPORT_STATE.includeTodo) stArr.push('To Do');
  if (EXPORT_STATE.includeDone) stArr.push('Done');
  const stSummary = stArr.length === 3 ? 'All Status' : (stArr.length ? stArr.join(', ') : 'None');

  const stOpts = [
    { key: 'includePending', lbl: 'Pending', chk: EXPORT_STATE.includePending },
    { key: 'includeTodo', lbl: 'To Do', chk: EXPORT_STATE.includeTodo },
    { key: 'includeDone', lbl: 'Done', chk: EXPORT_STATE.includeDone }
  ].map(o => `
    <label class="dd-item ${o.chk ? 'active' : ''}" style="cursor:pointer; font-size:0.8rem; padding:6px 8px;">
      <span>${esc(o.lbl)}</span>
      <input type="checkbox" ${o.chk ? 'checked' : ''} style="accent-color:var(--accent); width:14px; height:14px;"
        onchange="updateExportState('${o.key}', this.checked, ${isModal ? 'false' : 'true'}); ${isModal ? '_refreshActiveExportDialog()' : ''}" />
    </label>
  `).join('');

  const wtSel = EXPORT_STATE.selectedWorkTypes || [];
  const wtLabels = wtSel.map(w => w || 'Other');
  const catSummary = wtSel.length === 4 ? 'All Categories' : (wtLabels.length ? wtLabels.join(', ') : 'None');

  const catOpts = [
    { val: 'Booking', lbl: 'Booking' },
    { val: 'Shopping', lbl: 'Shopping' },
    { val: 'Vyavastha', lbl: 'Vyavastha' },
    { val: '', lbl: 'Other' }
  ].map(o => {
    const chk = wtSel.includes(o.val);
    return `
      <label class="dd-item ${chk ? 'active' : ''}" style="cursor:pointer; font-size:0.8rem; padding:6px 8px;">
        <span>${esc(o.lbl)}</span>
        <input type="checkbox" ${chk ? 'checked' : ''} style="accent-color:var(--accent); width:14px; height:14px;"
          onchange="toggleExportWorkType('${o.val}', ${isModal ? 'true' : 'false'})" />
      </label>
    `;
  }).join('');

  return `
    <div class="paise-grid" style="gap:7px;">
      ${renderCompactMultiDropdown({ ddId: 'status', label: 'Status', summaryText: stSummary, optionsHtml: stOpts, isModal })}
      ${renderCompactMultiDropdown({ ddId: 'category', label: 'Category', summaryText: catSummary, optionsHtml: catOpts, isModal })}
    </div>
  `;
}

function buildSortOrderSelectHtml(isModal) {
  const s = EXPORT_STATE.sortBy;
  return `
    <div style="margin-bottom:7px;">
      <label class="modal-lbl" style="font-size:0.74rem; margin-bottom:3px;">Sort Order</label>
      <select class="modal-sel" style="margin-bottom:0; height:34px; font-size:0.8rem; padding:0 8px;" onchange="updateExportState('sortBy', this.value, ${isModal ? 'false' : 'true'})">
        <option value="status_pending_first" ${s === 'status_pending_first' ? 'selected' : ''}>Pending → To Do → Done</option>
        <option value="status_todo_first" ${s === 'status_todo_first' ? 'selected' : ''}>To Do → Pending → Done</option>
        <option value="amount_desc" ${s === 'amount_desc' ? 'selected' : ''}>Rakam: High → Low</option>
        <option value="amount_asc" ${s === 'amount_asc' ? 'selected' : ''}>Rakam: Low → High</option>
        <option value="date_asc" ${s === 'date_asc' ? 'selected' : ''}>Date: Oldest → Newest</option>
        <option value="date_desc" ${s === 'date_desc' ? 'selected' : ''}>Date: Newest → Oldest</option>
        <option value="az" ${s === 'az' ? 'selected' : ''}>Name: A → Z</option>
      </select>
    </div>
  `;
}

function buildHeaderCustomizeInputs() {
  const curTitle = EXPORT_STATE.customTitle || (EXPORT_TYPES.find(x => x.id === EXPORT_STATE.selectedType) || EXPORT_TYPES[0]).title;
  return `
    <div class="paise-grid" style="gap:7px;">
      <div>
        <label class="modal-lbl" style="font-size:0.74rem; margin-bottom:3px;">Title</label>
        <input class="modal-inp" style="margin-bottom:6px; height:34px; font-size:0.8rem;" value="${esc(curTitle)}" oninput="updateExportState('customTitle', this.value)" placeholder="Title" />
      </div>
      <div>
        <label class="modal-lbl" style="font-size:0.74rem; margin-bottom:3px;">Sub-Text</label>
        <input class="modal-inp" style="margin-bottom:6px; height:34px; font-size:0.8rem;" value="${esc(EXPORT_STATE.customSubText)}" oninput="updateExportState('customSubText', this.value)" placeholder="Sub-Text" />
      </div>
    </div>
    <label class="modal-lbl" style="font-size:0.74rem; margin-bottom:3px;">Action Note</label>
    <input class="modal-inp" style="margin-bottom:7px; height:34px; font-size:0.8rem;" value="${esc(EXPORT_STATE.customActionNote)}" oninput="updateExportState('customActionNote', this.value)" placeholder="Kya karna hai..." />
  `;
}

function buildShortOptionToggles(showProjectToggle = true, showBudgetOnlyToggle = true) {
  const item = (key, lbl, checked) => `
    <label class="exp-chk-row" style="padding:5px 7px; font-size:0.77rem;">
      <input type="checkbox" ${checked ? 'checked' : ''} style="width:14px; height:14px;"
        onchange="updateExportState('${key}', this.checked)" />
      <span>${lbl}</span>
    </label>
  `;
  return `
    <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:5px; margin-bottom:10px;">
      ${showProjectToggle ? item('includeProjectName', 'Project', EXPORT_STATE.includeProjectName) : ''}
      ${item('includeOwnerCol', 'Zimmedar', EXPORT_STATE.includeOwnerCol)}
      ${item('includeCategoryCol', 'Category', EXPORT_STATE.includeCategoryCol)}
      ${item('includeDateCol', 'Date', EXPORT_STATE.includeDateCol)}
      ${item('includeMoneyCols', 'Hisaab', EXPORT_STATE.includeMoneyCols)}
      ${item('includeChecklist', 'Sub-tasks', EXPORT_STATE.includeChecklist)}
      ${item('includeReceiptThumb', 'Files', EXPORT_STATE.includeReceiptThumb)}
      
    </div>
  `;
}

function renderExportPageView() {
  const t = EXPORT_STATE.selectedType;
  const sortedPrjs = typeof sortProjectsList === 'function' ? sortProjectsList(APP.projects || []) : (APP.projects || []);
  const selPrjs = EXPORT_STATE.selectedProjects || [];
  const prjSummary = selPrjs.length === 0 ? 'All Projects' : `${selPrjs.length} Selected`;

  const prjOptsHtml = sortedPrjs.map(p => {
    const chk = selPrjs.includes(p.project_id);
    return `
      <label class="dd-item ${chk ? 'active' : ''}" style="cursor:pointer; font-size:0.8rem; padding:6px 8px;">
        <span>${esc(p.naam)}</span>
        <input type="checkbox" ${chk ? 'checked' : ''} style="accent-color:var(--accent); width:14px; height:14px;"
          onchange="toggleExportMultiItem('selectedProjects', '${esc(p.project_id)}', false)" />
      </label>
    `;
  }).join('');

  const typeOptsHtml = EXPORT_TYPES.map(o =>
    `<option value="${o.id}" ${t === o.id ? 'selected' : ''}>${esc(o.title)}</option>`
  ).join('');

  const memOpts = (APP.members || []).map(m =>
    `<option value="${esc(m.id)}" ${EXPORT_STATE.memberFilter === m.id ? 'selected' : ''}>${esc(firstName(m.name))}</option>`
  ).join('');

  let bodyControls = '';
  if (t === 'guests') {
    const guestList = Array.isArray(APP.guests) ? APP.guests : [];
    const batchSet = new Set(typeof GUEST_ROUTE_PRESETS !== 'undefined' ? GUEST_ROUTE_PRESETS : []);
    guestList.forEach(g => {
      const b = typeof normBatchLabel === 'function' ? normBatchLabel(g.route_batch) : (g.route_batch || '');
      if (b) batchSet.add(b);
    });
    const selBatches = EXPORT_STATE.selectedBatches || [];
    const batchSummary = selBatches.length === 0 ? 'All Batches' : `${selBatches.length} Selected`;
    const batchOptsHtml = Array.from(batchSet).map(b => {
      const chk = selBatches.includes(b);
      return `
        <label class="dd-item ${chk ? 'active' : ''}" style="cursor:pointer; font-size:0.8rem; padding:6px 8px;">
          <span>${esc(b)}</span>
          <input type="checkbox" ${chk ? 'checked' : ''} style="accent-color:var(--accent); width:14px; height:14px;"
            onchange="toggleExportMultiItem('selectedBatches', '${esc(b)}', false)" />
        </label>
      `;
    }).join('');

    bodyControls = `
      ${renderCompactMultiDropdown({ ddId: 'batches', label: 'Batches', summaryText: batchSummary, optionsHtml: batchOptsHtml, isModal: false })}
      <div class="paise-grid" style="gap:7px;">
        <div>
          <label class="modal-lbl" style="font-size:0.74rem; margin-bottom:3px;">Status</label>
          <select class="modal-sel" style="height:34px; font-size:0.8rem;" onchange="updateExportState('guestStatusFilter', this.value)">
            <option value="all" ${EXPORT_STATE.guestStatusFilter === 'all' ? 'selected' : ''}>All</option>
            <option value="Baaki" ${EXPORT_STATE.guestStatusFilter === 'Baaki' ? 'selected' : ''}>Baaki</option>
            <option value="Bheja gaya" ${EXPORT_STATE.guestStatusFilter === 'Bheja gaya' ? 'selected' : ''}>Bheja Gaya</option>
          </select>
        </div>
        <div>
          <label class="modal-lbl" style="font-size:0.74rem; margin-bottom:3px;">Layout</label>
          <select class="modal-sel" style="height:34px; font-size:0.8rem;" onchange="updateExportState('guestGroupMode', this.value)">
            <option value="grouped" ${EXPORT_STATE.guestGroupMode === 'grouped' ? 'selected' : ''}>Batch-Wise Grouped</option>
            <option value="flat" ${EXPORT_STATE.guestGroupMode === 'flat' ? 'selected' : ''}>Single Table</option>
          </select>
        </div>
      </div>
    `;
  } else if (t === 'hisaab') {
    bodyControls = `
      ${renderCompactMultiDropdown({ ddId: 'projects', label: 'Projects', summaryText: prjSummary, optionsHtml: prjOptsHtml, isModal: false })}
      <div class="paise-grid" style="gap:7px;">
        <div>
          <label class="modal-lbl" style="font-size:0.74rem; margin-bottom:3px;">Kisne Diya</label>
          <select class="modal-sel" style="height:34px; font-size:0.8rem;" onchange="updateExportState('memberFilter', this.value)">
            <option value="all" ${EXPORT_STATE.memberFilter === 'all' ? 'selected' : ''}>All Members</option>
            ${memOpts}
          </select>
        </div>
        <div>
          <label class="modal-lbl" style="font-size:0.74rem; margin-bottom:3px;">Kisko Diya (Filter)</label>
          <input class="modal-inp" style="height:34px; font-size:0.8rem; margin-bottom:0;" value="${esc(EXPORT_STATE.paidToFilter || '')}"
            oninput="updateExportState('paidToFilter', this.value)" placeholder="Naam likhein..." />
        </div>
      </div>
      <div style="margin-top:7px; margin-bottom:7px;">
        <label class="modal-lbl" style="font-size:0.74rem; margin-bottom:3px;">Sort Order</label>
        <select class="modal-sel" style="height:34px; font-size:0.8rem; margin-bottom:0;" onchange="updateExportState('sortBy', this.value)">
          <option value="date_desc" ${EXPORT_STATE.sortBy === 'date_desc' ? 'selected' : ''}>Date: Newest → Oldest</option>
          <option value="date_asc" ${EXPORT_STATE.sortBy === 'date_asc' ? 'selected' : ''}>Date: Oldest → Newest</option>
          <option value="amount_desc" ${EXPORT_STATE.sortBy === 'amount_desc' ? 'selected' : ''}>Rakam: High → Low</option>
          <option value="amount_asc" ${EXPORT_STATE.sortBy === 'amount_asc' ? 'selected' : ''}>Rakam: Low → High</option>
        </select>
      </div>
      <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:5px; margin-bottom:10px;">
        <label class="exp-chk-row" style="padding:5px 7px; font-size:0.77rem;">
          <input type="checkbox" ${EXPORT_STATE.includeProjectName ? 'checked' : ''} style="width:14px; height:14px;"
            onchange="updateExportState('includeProjectName', this.checked)" />
          <span>Project</span>
        </label>
        <label class="exp-chk-row" style="padding:5px 7px; font-size:0.77rem;">
          <input type="checkbox" ${EXPORT_STATE.includePaidToCol ? 'checked' : ''} style="width:14px; height:14px;"
            onchange="updateExportState('includePaidToCol', this.checked)" />
          <span>Kisko Diya</span>
        </label>
        <label class="exp-chk-row" style="padding:5px 7px; font-size:0.77rem;">
          <input type="checkbox" ${EXPORT_STATE.includeReceiptThumb ? 'checked' : ''} style="width:14px; height:14px;"
            onchange="updateExportState('includeReceiptThumb', this.checked)" />
          <span>Files</span>
        </label>
      </div>
    `;
  } else if (t === 'prj_hisaab') {
    bodyControls = `
      ${renderCompactMultiDropdown({ ddId: 'projects', label: 'Projects', summaryText: prjSummary, optionsHtml: prjOptsHtml, isModal: false })}
      <div style="margin-bottom:8px;">
        <label class="modal-lbl" style="font-size:0.74rem; margin-bottom:3px;">Sort Order</label>
        <select class="modal-sel" style="height:34px; font-size:0.8rem; margin-bottom:0;" onchange="updateExportState('sortBy', this.value)">
          <option value="amount_desc" ${EXPORT_STATE.sortBy === 'amount_desc' ? 'selected' : ''}>Rakam: High → Low</option>
          <option value="amount_asc" ${EXPORT_STATE.sortBy === 'amount_asc' ? 'selected' : ''}>Rakam: Low → High</option>
          <option value="date_asc" ${EXPORT_STATE.sortBy === 'date_asc' ? 'selected' : ''}>Date: Oldest → Newest</option>
          <option value="date_desc" ${EXPORT_STATE.sortBy === 'date_desc' ? 'selected' : ''}>Date: Newest → Oldest</option>
        </select>
      </div>
    `;
  } else {
    bodyControls = `
      ${renderCompactMultiDropdown({ ddId: 'projects', label: 'Projects', summaryText: prjSummary, optionsHtml: prjOptsHtml, isModal: false })}
      ${buildQuickTaskPresetSelectHtml(false)}
      ${buildStatusAndCategoryDropdowns(false)}
      <div class="paise-grid" style="gap:7px;">
        ${buildSortOrderSelectHtml(false)}
        ${['member_tasks', 'today_tasks', 'week_tasks', 'full'].includes(t) ? `
          <div>
            <label class="modal-lbl" style="font-size:0.74rem; margin-bottom:3px;">Member</label>
            <select class="modal-sel" style="height:34px; font-size:0.8rem;" onchange="updateExportState('memberFilter', this.value)">
              <option value="all" ${EXPORT_STATE.memberFilter === 'all' ? 'selected' : ''}>All Members</option>
              ${memOpts}
            </select>
          </div>` : ''}
      </div>
      ${buildShortOptionToggles(true, true)}
    `;
  }

  return `
    <div class="ws-body">
      <div class="adm-wrap" style="padding-bottom:32px;">
        <div class="task-page-card" style="padding:12px;">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:5px;">
            <label class="modal-lbl" style="margin:0; font-size:0.74rem;">Report Type</label>
            <button type="button" class="adm-save-btn" style="font-size:0.74rem; padding:4px 9px;" onclick="saveExportDefaults()">Save Defaults</button>
          </div>
          <select class="modal-sel" style="height:36px; font-size:0.82rem; margin-bottom:8px;" onchange="selectExportType(this.value, true)">${typeOptsHtml}</select>

          ${buildHeaderCustomizeInputs()}
          ${bodyControls}

          <div class="paise-grid" style="margin-top:10px; gap:8px;">
            <button id="expPdfBtn" type="button" class="btn-primary" style="padding:9px 12px; font-size:0.84rem;"
              onclick="runExport('pdf')">PDF Download</button>
            <button id="expImgBtn" type="button" class="btn-ghost" style="padding:9px 12px; font-size:0.84rem;"
              onclick="runExport('image')">Image (PNG)</button>
          </div>
        </div>
      </div>
    </div>
  `;
}

let _activeExportModalKind = '';
let _activeExportModalPid = '';

function _refreshActiveExportDialog() {
  if (_activeExportModalKind === 'project') openProjectExportDialog(_activeExportModalPid, false);
  else if (_activeExportModalKind === 'kaam') openKaamTabExportDialog(false);
}

function openProjectExportDialog(pid, resetFilters = true) {
  const prj = (APP.projects || []).find(p => p.project_id === pid);
  if (!prj) return;
  _activeExportModalKind = 'project';
  _activeExportModalPid = pid;
  EXPORT_STATE.selectedProjects = [pid];
  EXPORT_STATE.customTitle = prj.naam;
  if (resetFilters) {
    EXPORT_STATE.memberFilter = 'all';
    EXPORT_STATE.onlyMoneyTasks = false;
    EXPORT_STATE.taskScopePreset = 'all';
    EXPORT_STATE.includePending = true;
    EXPORT_STATE.includeTodo = true;
    EXPORT_STATE.includeDone = true;
    EXPORT_STATE.selectedWorkTypes = ['Booking', 'Shopping', 'Vyavastha', ''];
    EXPORT_STATE.openMultiDd = '';
  }

  openModal(`
    <div class="inv-modal-head" style="margin-bottom:8px;">
      <h3 class="modal-title" style="margin:0; font-size:0.96rem;">Export: ${esc(prj.naam)}</h3>
      <button type="button" class="inv-modal-close" onclick="_activeExportModalKind=''; closeModal()">✕</button>
    </div>
    ${buildHeaderCustomizeInputs()}
    ${buildQuickTaskPresetSelectHtml(true)}
    ${buildStatusAndCategoryDropdowns(true)}
    ${buildSortOrderSelectHtml(true)}
    ${buildShortOptionToggles(false)}
    <div class="paise-grid" style="gap:7px;">
      <button type="button" class="btn-primary" style="padding:9px; font-size:0.82rem;" onclick="_activeExportModalKind=''; closeModal(); EXPORT_STATE.selectedType='full'; runExport('pdf', 'Project')">PDF</button>
      <button type="button" class="btn-ghost" style="padding:9px; font-size:0.82rem;" onclick="_activeExportModalKind=''; closeModal(); EXPORT_STATE.selectedType='full'; runExport('image', 'Project')">Image (PNG)</button>
    </div>
  `);
}

function openKaamTabExportDialog(resetFilters = true) {
  _activeExportModalKind = 'kaam';
  EXPORT_STATE.selectedProjects = [];
  EXPORT_STATE.customTitle = 'Kaam Report';
  if (resetFilters) {
    EXPORT_STATE.memberFilter = 'all';
    EXPORT_STATE.onlyMoneyTasks = false;
    EXPORT_STATE.taskScopePreset = 'all';
    EXPORT_STATE.includePending = true;
    EXPORT_STATE.includeTodo = true;
    EXPORT_STATE.includeDone = true;
    EXPORT_STATE.selectedWorkTypes = ['Booking', 'Shopping', 'Vyavastha', ''];
    EXPORT_STATE.openMultiDd = '';
  }

  openModal(`
    <div class="inv-modal-head" style="margin-bottom:8px;">
      <h3 class="modal-title" style="margin:0; font-size:0.96rem;">Export Kaam</h3>
      <button type="button" class="inv-modal-close" onclick="_activeExportModalKind=''; closeModal()">✕</button>
    </div>
    ${buildHeaderCustomizeInputs()}
    ${buildQuickTaskPresetSelectHtml(true)}
    ${buildStatusAndCategoryDropdowns(true)}
    ${buildSortOrderSelectHtml(true)}
    ${buildShortOptionToggles(true)}
    <div class="paise-grid" style="gap:7px;">
      <button type="button" class="btn-primary" style="padding:9px; font-size:0.82rem;" onclick="_activeExportModalKind=''; closeModal(); EXPORT_STATE.selectedType='all_tasks'; runExport('pdf', 'Kaam')">PDF</button>
      <button type="button" class="btn-ghost" style="padding:9px; font-size:0.82rem;" onclick="_activeExportModalKind=''; closeModal(); EXPORT_STATE.selectedType='all_tasks'; runExport('image', 'Kaam')">Image (PNG)</button>
    </div>
  `);
}


function openHisaabTabExportDialog() {
  EXPORT_STATE.selectedProjects = [];
  EXPORT_STATE.customTitle = 'Hisaab Report';
  const memOpts = (APP.members || []).map(m =>
    `<option value="${esc(m.id)}" ${EXPORT_STATE.memberFilter === m.id ? 'selected' : ''}>${esc(firstName(m.name))}</option>`
  ).join('');

  openModal(`
    <div class="inv-modal-head" style="margin-bottom:8px;">
      <h3 class="modal-title" style="margin:0; font-size:0.96rem;">Export Hisaab</h3>
      <button type="button" class="inv-modal-close" onclick="closeModal()">✕</button>
    </div>
    ${buildHeaderCustomizeInputs()}
    <div class="paise-grid" style="gap:7px;">
      <div>
        <label class="modal-lbl" style="font-size:0.74rem; margin-bottom:3px;">Kisne Diya</label>
        <select class="modal-sel" style="height:34px; font-size:0.8rem;" onchange="updateExportState('memberFilter', this.value)">
          <option value="all">All Members</option>
          ${memOpts}
        </select>
      </div>
      <div>
        <label class="modal-lbl" style="font-size:0.74rem; margin-bottom:3px;">Kisko Diya</label>
        <input class="modal-inp" style="height:34px; font-size:0.8rem; margin-bottom:6px;" value="${esc(EXPORT_STATE.paidToFilter || '')}"
          oninput="updateExportState('paidToFilter', this.value)" placeholder="Naam likhein..." />
      </div>
    </div>
    <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:5px; margin-bottom:10px;">
      <label class="exp-chk-row" style="padding:5px 7px; font-size:0.77rem;">
        <input type="checkbox" ${EXPORT_STATE.includeProjectName ? 'checked' : ''} style="width:14px; height:14px;"
          onchange="updateExportState('includeProjectName', this.checked)" />
        <span>Project</span>
      </label>
      <label class="exp-chk-row" style="padding:5px 7px; font-size:0.77rem;">
        <input type="checkbox" ${EXPORT_STATE.includePaidToCol ? 'checked' : ''} style="width:14px; height:14px;"
          onchange="updateExportState('includePaidToCol', this.checked)" />
        <span>Kisko</span>
      </label>
      <label class="exp-chk-row" style="padding:5px 7px; font-size:0.77rem;">
        <input type="checkbox" ${EXPORT_STATE.includeReceiptThumb ? 'checked' : ''} style="width:14px; height:14px;"
          onchange="updateExportState('includeReceiptThumb', this.checked)" />
        <span>Files</span>
      </label>
    </div>
    <div class="paise-grid" style="gap:7px;">
      <button type="button" class="btn-primary" style="padding:9px; font-size:0.82rem;" onclick="closeModal(); EXPORT_STATE.selectedType='hisaab'; runExport('pdf', 'Hisaab')">PDF</button>
      <button type="button" class="btn-ghost" style="padding:9px; font-size:0.82rem;" onclick="closeModal(); EXPORT_STATE.selectedType='hisaab'; runExport('image', 'Hisaab')">Image (PNG)</button>
    </div>
  `);
}

function showExportBusyOverlay(label) {
  let el = document.getElementById('exportBusyOverlay');
  if (!el) {
    el = document.createElement('div');
    el.id = 'exportBusyOverlay';
    el.className = 'exp-busy-overlay';
    document.body.appendChild(el);
  }
  el.innerHTML = `
    <div class="exp-busy-card">
      <div class="exp-ring-spin"></div>
      <div style="font-size:0.88rem; font-weight:700; color:var(--ink); margin-top:10px;">${esc(label || 'Taiyar ho raha hai...')}</div>
    </div>
  `;
  el.classList.remove('hidden');
}

function hideExportBusyOverlay() {
  const el = document.getElementById('exportBusyOverlay');
  if (el) el.classList.add('hidden');
}

// File naming format: `Prefix_DDMMYYHHMMSS` (24-hr, NO AM/PM, keeps `26` year! e.g. `Kaam_131226174520`)
function buildExportStamp() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST,
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  }).formatToParts(new Date());
  const get = t => (parts.find(p => p.type === t) || {}).value || '';
  return `${get('day')}${get('month')}${get('year')}${get('hour')}${get('minute')}${get('second')}`;
}

function ordinalDay(dNum) {
  const n = Number(dNum);
  if (n >= 11 && n <= 13) return n + 'th';
  const rem = n % 10;
  if (rem === 1) return n + 'st';
  if (rem === 2) return n + 'nd';
  if (rem === 3) return n + 'rd';
  return n + 'th';
}

// Banner Top-Right: Top = `13th December 2026`, Bottom = `05:45:20 PM` (normal weight)
function buildBannerDateAndTime() {
  const now = new Date();
  const dParts = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST,
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  }).formatToParts(now);
  const getD = t => (dParts.find(p => p.type === t) || {}).value || '';
  const dateStr = `${ordinalDay(getD('day'))} ${getD('month')} ${getD('year')}`;

  const tParts = new Intl.DateTimeFormat('en-US', {
    timeZone: IST,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true
  }).formatToParts(now);
  const getT = t => (tParts.find(p => p.type === t) || {}).value || '';
  const timeStr = `${getT('hour')}:${getT('minute')}:${getT('second')} ${String(getT('dayPeriod') || '').toUpperCase()}`;

  return { dateStr, timeStr };
}

async function loadHtml2PdfLib() {
  if (window.html2pdf) return window.html2pdf;
  await new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js';
    s.onload = resolve;
    s.onerror = reject;
    document.head.appendChild(s);
  });
  return window.html2pdf;
}

function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2500);
}

function sortExportTasks(list) {
  const mode = EXPORT_STATE.sortBy;
  return list.slice().sort((a, b) => {
    if (mode === 'status_pending_first') {
      const rank = st => (st === 'Raay' ? 0 : (st === 'Pakka' ? 1 : (st === 'Ho gaya' ? 2 : 3)));
      const d = rank(taskStage(a)) - rank(taskStage(b));
      if (d !== 0) return d;
      return compareByDateAsc(a, b);
    }
    if (mode === 'status_todo_first') {
      const rank = st => (st === 'Pakka' ? 0 : (st === 'Raay' ? 1 : (st === 'Ho gaya' ? 2 : 3)));
      const d = rank(taskStage(a)) - rank(taskStage(b));
      if (d !== 0) return d;
      return compareByDateAsc(a, b);
    }
    if (mode === 'amount_desc') {
      const ba = Number(a.budget) || 0;
      const bb = Number(b.budget) || 0;
      if (bb !== ba) return bb - ba;
      return String(b.tarikh || '').localeCompare(String(a.tarikh || ''));
    }
    if (mode === 'amount_asc') {
      const ba = Number(a.budget) || 0;
      const bb = Number(b.budget) || 0;
      if (ba !== bb) return ba - bb;
      return compareByDateAsc(a, b);
    }
    if (mode === 'date_desc') {
      return String(b.tarikh || '0000-00-00').localeCompare(String(a.tarikh || '0000-00-00'));
    }
    if (mode === 'az') {
      return String(a.kaam || '').localeCompare(String(b.kaam || ''));
    }
    return compareByDateAsc(a, b);
  });
}

// ==========================================================
// UNIFIED GREY CIRCLE STATUS SVG ICONS (ONLY GREEN WHEN DONE!)
// - Pending ('Raay'): Dotted grey circle
// - To Do ('Pakka'): Dotted grey circle with faint grey tick
// - Done ('Ho gaya'): Solid filled green circle with crisp white tick
// ==========================================================
function exportStatusSvgIcon(st) {
  if (st === 'Ho gaya') {
    return `<svg width="14" height="14" viewBox="0 0 24 24" style="vertical-align:-2px; flex-shrink:0;">
      <circle cx="12" cy="12" r="9.5" fill="#16A34A"></circle>
      <polyline points="7.5 12.5 10.5 15.5 16.5 9" fill="none" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"></polyline>
    </svg>`;
  }
  if (st === 'Pakka') {
    return `<svg width="14" height="14" viewBox="0 0 24 24" style="vertical-align:-2px; flex-shrink:0;">
      <circle cx="12" cy="12" r="9" fill="none" stroke="#9CA3AF" stroke-width="1.5" stroke-dasharray="2.4 2.2"></circle>
      <polyline points="7.8 12.4 10.6 15.2 16.2 9.2" fill="none" stroke="#B0B7C3" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"></polyline>
    </svg>`;
  }
  // Pending ('Raay'): Dotted grey circle
  return `<svg width="14" height="14" viewBox="0 0 24 24" style="vertical-align:-2px; flex-shrink:0;">
    <circle cx="12" cy="12" r="9" fill="none" stroke="#9CA3AF" stroke-width="1.5" stroke-dasharray="2.4 2.2"></circle>
  </svg>`;
}

function topPinnedNoteItalicHtml(pid) {
  if (!EXPORT_STATE.includePinnedNote || !pid) return '';
  const list = (APP.notesByProject && APP.notesByProject[pid]) || [];
  const pinned = list.find(n => n.pinned);
  if (!pinned) return '';
  const raw = String(pinned.body || pinned.title || '').replace(/\s+/g, ' ').trim();
  if (!raw) return '';
  const clipped = raw.length > 75 ? raw.slice(0, 72) + '...' : raw;
  return `<div style="font-size:10.5px; font-style:italic; color:#6B7280; padding:4px 10px; background:#FFFDF9; border-left:1px solid #EBD9C5; border-right:1px solid #EBD9C5;">${esc(clipped)}</div>`;
}

// Count total attached files across BOTH the task AND its linked payments
function countAllTaskAndHisaabFiles(projectId, taskId) {
  const all = Array.isArray(APP.files) ? APP.files : [];
  const taskPayIds = new Set((APP.payments || []).filter(p => p.task_id === taskId).map(p => p.pay_id));
  return all.filter(f =>
    f.task_id === taskId || (f.payment_id && taskPayIds.has(f.payment_id))
  ).length;
}

function renderDetailedTasksTable(tasks, prjMap, showPrjCol) {
  const showMoney = Boolean(EXPORT_STATE.includeMoneyCols);
  const showCat = Boolean(EXPORT_STATE.includeCategoryCol);
  const showDate = Boolean(EXPORT_STATE.includeDateCol);
  const showPrjChip = Boolean(showPrjCol && EXPORT_STATE.includeProjectName);
  const showOwnerAsCol = Boolean(EXPORT_STATE.includeOwnerCol);
  const showFilesChip = Boolean(EXPORT_STATE.includeReceiptThumb);
  let sumTay = 0, sumDiya = 0, sumBaaki = 0;

  const rows = tasks.map((t, i) => {
    const tay = t.budget != null && t.budget !== '' ? (Number(t.budget) || 0) : 0;
    const diya = taskPaidSum(t.task_id);
    const baaki = Math.max(0, tay - diya);
    sumTay += tay;
    sumDiya += diya;
    sumBaaki += baaki;
    const st = taskStage(t);
    const who = resolvePersonName(t.owner_id, t.owner_name) || 'Undecided';
    const dt = formatDayMon(t.tarikh) || '—';
    const catLbl = typeof workTypeDisplayLabel === 'function' ? workTypeDisplayLabel(t.work_type, st) : (t.work_type || 'Other');
    const statusSvg = exportStatusSvgIcon(st);

    const chips = [];
    if (showPrjChip && prjMap[t.project_id]) {
      chips.push(`<span style="display:inline-block; padding:1px 6px; border-radius:4px; background:#F4F1EA; color:#5B6270; font-size:9.5px; font-weight:400;">${esc(prjMap[t.project_id])}</span>`);
    }
    if (!showOwnerAsCol) {
      chips.push(`<span style="display:inline-block; padding:1px 6px; border-radius:4px; background:#FAF8F5; border:1px solid #E4DFD7; color:#3F3F46; font-size:9.5px; font-weight:400;">${esc(who)}</span>`);
    }
    if (showFilesChip) {
      const fCnt = countAllTaskAndHisaabFiles(t.project_id, t.task_id);
      if (fCnt > 0) {
        chips.push(`<span style="display:inline-block; padding:1px 6px; border-radius:4px; background:#EFF6FF; color:#1D4ED8; font-size:9.5px; font-weight:400;">Files: ${fCnt}</span>`);
      }
    }

    const chkList = EXPORT_STATE.includeChecklist && Array.isArray(t.checklist) && t.checklist.length
      ? `<div style="margin-top:4px; padding-left:6px; border-left:2px solid #E4DFD7;">
          ${t.checklist.map(c => {
            const clippedTxt = String(c.text || '').length > 36 ? String(c.text).slice(0, 33) + '...' : String(c.text || '');
            const amtPart = showMoney && Number(c.budget) > 0 ? ` — <b>${formatINR(c.budget)}</b>` : '';
            return `<div style="font-size:10px; color:#3F3F46; line-height:1.35;">${c.done ? '☑' : '☐'} ${esc(clippedTxt)}${amtPart}</div>`;
          }).join('')}
        </div>`
      : '';

    return `
      <tr>
        <td class="c-num nowrap" style="width:42px;">
          <span style="display:inline-flex; align-items:center; gap:5px;">
            <span>${i + 1}</span>
            ${statusSvg}
          </span>
        </td>
        <td>
          <div><b>${esc(t.kaam)}</b></div>
          ${chips.length ? `<div style="display:flex; flex-wrap:wrap; gap:4px; margin-top:3px;">${chips.join('')}</div>` : ''}
          ${chkList}
        </td>
        ${showOwnerAsCol ? `<td class="nowrap" style="font-size:10.5px; color:#3F3F46;">${esc(who)}</td>` : ''}
        ${showCat ? `<td class="nowrap" style="font-size:10.5px; font-weight:500; color:#5B6270;">${esc(catLbl)}</td>` : ''}
        ${showDate ? `<td class="nowrap" style="font-size:10.5px; color:#3F3F46;">${esc(dt)}</td>` : ''}
        ${showMoney ? `
          <td class="num nowrap">${tay > 0 ? formatINR(tay) : '—'}</td>
          <td class="num nowrap ${diya > 0 ? 'ok' : ''}">${diya > 0 ? formatINR(diya) : '—'}</td>
          <td class="num nowrap ${baaki > 0 ? 'due' : ''}">${tay > 0 ? formatINR(baaki) : '—'}</td>
        ` : ''}
      </tr>
    `;
  }).join('');

  const baseCols = 2 + (showOwnerAsCol ? 1 : 0) + (showCat ? 1 : 0) + (showDate ? 1 : 0);
  const colSpanEmpty = baseCols + (showMoney ? 3 : 0);

  return `
    <table>
      <thead>
        <tr>
          <th style="width:42px;">#</th>
          <th>Kaam</th>
          ${showOwnerAsCol ? '<th>Zimmedar</th>' : ''}
          ${showCat ? '<th>Category</th>' : ''}
          ${showDate ? '<th>Date</th>' : ''}
          ${showMoney ? '<th class="num">Tay</th><th class="num">Diya</th><th class="num">Baaki</th>' : ''}
        </tr>
      </thead>
      <tbody>${rows || `<tr><td colspan="${colSpanEmpty}" class="empty-line">Is filter mein koi kaam nahi mila.</td></tr>`}</tbody>
      ${tasks.length && showMoney ? `
        <tfoot>
          <tr class="tot-row">
            <td colspan="${baseCols}"><b>TOTAL (${tasks.length} Kaam)</b></td>
            <td class="num nowrap"><b>${formatINR(sumTay)}</b></td>
            <td class="num nowrap ok"><b>${formatINR(sumDiya)}</b></td>
            <td class="num nowrap due"><b>${formatINR(sumBaaki)}</b></td>
          </tr>
        </tfoot>` : ''}
    </table>
  `;
}

function buildReportSectionsHtml(type) {
  const prjMap = {};
  (APP.projects || []).forEach(p => { prjMap[p.project_id] = p.naam; });
  const taskMap = {};
  (APP.tasks || []).forEach(t => { taskMap[t.task_id] = t.kaam; });

  const allSortedProjects = (typeof sortProjectsList === 'function' ? sortProjectsList(APP.projects || []) : (APP.projects || []));
  const selPrjs = EXPORT_STATE.selectedProjects || [];
  const scopedProjects = selPrjs.length > 0
    ? allSortedProjects.filter(p => selPrjs.includes(p.project_id))
    : allSortedProjects;
  const scopedPids = new Set(scopedProjects.map(p => p.project_id));

  const filterTasksCommon = base => {
    const preset = EXPORT_STATE.taskScopePreset || 'all';
    let out = base.filter(t => {
      const st = taskStage(t);
      if (st === 'Archive') return false;
      if (!scopedPids.has(t.project_id)) return false;

      const w = typeof normWorkType === 'function' ? normWorkType(t.work_type) : '';
      if (preset === 'actionable_todo') {
        if (st === 'Ho gaya') return false;
        if (st === 'Pakka' && (w === 'Booking' || w === 'Vyavastha')) return false;
      } else if (preset === 'booked_planned_done') {
        const isDone = st === 'Ho gaya';
        const isBookedOrPlanned = st === 'Pakka' && (w === 'Booking' || w === 'Vyavastha');
        if (!isDone && !isBookedOrPlanned) return false;
      } else {
        if (st === 'Raay' && !EXPORT_STATE.includePending) return false;
        if (st === 'Pakka' && !EXPORT_STATE.includeTodo) return false;
        if (st === 'Ho gaya' && !EXPORT_STATE.includeDone) return false;
        if (Array.isArray(EXPORT_STATE.selectedWorkTypes)) {
          if (EXPORT_STATE.selectedWorkTypes.length === 0) return false;
          if (EXPORT_STATE.selectedWorkTypes.length < 4) {
            if (!EXPORT_STATE.selectedWorkTypes.includes(w)) return false;
          }
        }
      }
      return true;
    });
    if (EXPORT_STATE.memberFilter !== 'all') {
      out = out.filter(t => t.owner_id === EXPORT_STATE.memberFilter);
    }
    if (EXPORT_STATE.onlyMoneyTasks || preset === 'money_only') {
      out = out.filter(t => (Number(t.budget) || 0) > 0 || taskPaidSum(t.task_id) > 0);
    }
    return sortExportTasks(out);
  };

  if (type === 'today_tasks') {
    const today = todayIsoIN();
    const list = filterTasksCommon((APP.tasks || []).filter(t => String(t.tarikh || '').slice(0, 10) === today));
    return renderDetailedTasksTable(list, prjMap, true);
  }

  if (type === 'week_tasks') {
    const today = todayIsoIN();
    const end7 = addDaysIso(today, 7);
    const list = filterTasksCommon((APP.tasks || []).filter(t => {
      const d = String(t.tarikh || '').slice(0, 10);
      return d && d >= today && d <= end7;
    }));
    return renderDetailedTasksTable(list, prjMap, true);
  }

  if (type === 'member_tasks') {
    const list = filterTasksCommon(APP.tasks || []);
    const groups = {};
    list.forEach(t => {
      const who = resolvePersonName(t.owner_id, t.owner_name) || 'Undecided';
      if (!groups[who]) groups[who] = [];
      groups[who].push(t);
    });

    const keys = Object.keys(groups).sort((a, b) => a.localeCompare(b));
    if (!keys.length) return '<div class="empty-line">Is filter mein koi kaam nahi mila.</div>';

    return keys.map(who => `
      <div style="margin-bottom:14px;">
        <div class="prj-sec-hdr">
          <div><b>${esc(who)}</b></div>
          <div>Kul Kaam: <b>${groups[who].length}</b></div>
        </div>
        ${renderDetailedTasksTable(groups[who], prjMap, true)}
      </div>
    `).join('');
  }

  if (type === 'prj_hisaab') {
    let sumTay = 0, sumDiya = 0, sumBaaki = 0;
    const prjRowsData = scopedProjects.map(p => ({ p, ...projectMoneyTotals(p.project_id) }));
    if (EXPORT_STATE.sortBy === 'amount_desc') prjRowsData.sort((a, b) => b.budget - a.budget);
    else if (EXPORT_STATE.sortBy === 'amount_asc') prjRowsData.sort((a, b) => a.budget - b.budget);
    else if (EXPORT_STATE.sortBy === 'date_desc') prjRowsData.sort((a, b) => String(b.p.tarikh || '').localeCompare(String(a.p.tarikh || '')));

    const rows = prjRowsData.map((item, i) => {
      sumTay += item.budget;
      sumDiya += item.paid;
      sumBaaki += item.baaki;
      return `
        <tr>
          <td class="c-num">${i + 1}</td>
          <td><b>${esc(item.p.naam)}</b><div class="sub-note">${esc(formatDayMon(item.p.tarikh) || '—')}</div></td>
          <td class="num nowrap">${item.budget > 0 ? formatINR(item.budget) : '—'}</td>
          <td class="num nowrap ${item.paid > 0 ? 'ok' : ''}">${item.paid > 0 ? formatINR(item.paid) : '—'}</td>
          <td class="num nowrap ${item.baaki > 0 ? 'due' : ''}">${item.baaki > 0 ? formatINR(item.baaki) : '—'}</td>
        </tr>
      `;
    }).join('');

    return `
      <div class="sum-strip">
        <div class="sum-cell"><span>Kul Tay</span><b>${formatINR(sumTay)}</b></div>
        <div class="sum-cell"><span>Kul Diya</span><b class="ok">${formatINR(sumDiya)}</b></div>
        <div class="sum-cell"><span>Kul Baaki</span><b class="due">${formatINR(sumBaaki)}</b></div>
      </div>
      <table>
        <thead>
          <tr>
            <th style="width:28px;">#</th>
            <th>Project</th>
            <th class="num">Tay</th>
            <th class="num">Diya</th>
            <th class="num">Baaki</th>
          </tr>
        </thead>
        <tbody>${rows || '<tr><td colspan="5" class="empty-line">Koi project nahi hai.</td></tr>'}</tbody>
        <tfoot>
          <tr class="tot-row">
            <td colspan="2"><b>TOTAL (${prjRowsData.length} Projects)</b></td>
            <td class="num nowrap"><b>${formatINR(sumTay)}</b></td>
            <td class="num nowrap ok"><b>${formatINR(sumDiya)}</b></td>
            <td class="num nowrap due"><b>${formatINR(sumBaaki)}</b></td>
          </tr>
        </tfoot>
      </table>
    `;
  }

  if (type === 'all_tasks' || type === 'task_hisaab') {
    EXPORT_STATE.onlyMoneyTasks = (type === 'task_hisaab');
    const sortedTasks = filterTasksCommon(APP.tasks || []);
    return renderDetailedTasksTable(sortedTasks, prjMap, true);
  }

  if (type === 'guests') {
    let list = Array.isArray(APP.guests) ? APP.guests.slice() : [];
    const selBatches = EXPORT_STATE.selectedBatches || [];

    if (selBatches.length > 0) {
      list = list.filter(g => {
        const b = typeof normBatchLabel === 'function' ? normBatchLabel(g.route_batch) : (g.route_batch || '');
        return selBatches.includes(b);
      });
    }
    if (EXPORT_STATE.guestStatusFilter === 'Baaki') {
      list = list.filter(g => (g.status || 'Baaki') === 'Baaki');
    } else if (EXPORT_STATE.guestStatusFilter === 'Bheja gaya') {
      list = list.filter(g => g.status === 'Bheja gaya' || g.status === 'Confirm');
    }

    const sentN = list.filter(g => g.status === 'Bheja gaya' || g.status === 'Confirm').length;
    const totalApprox = list.reduce((s, g) => s + (Number(g.approx_count) > 0 ? Math.round(Number(g.approx_count)) : 1), 0);
    const baakiN = Math.max(0, list.length - sentN);

    const renderGuestTbl = items => {
      const rows = items.map((g, i) => {
        const sent = g.status === 'Bheja gaya' || g.status === 'Confirm';
        const approxN = Number(g.approx_count) > 0 ? Math.round(Number(g.approx_count)) : 1;
        const batchLbl = typeof normBatchLabel === 'function' ? normBatchLabel(g.route_batch || g.side) : (g.route_batch || g.side || '—');
        return `
          <tr>
            <td class="c-num">${i + 1}</td>
            <td><b>${esc(g.guest_name)}</b></td>
            <td>${esc(g.city || '—')}</td>
            <td>${esc(batchLbl || '—')}</td>
            <td class="num">~${approxN}</td>
            <td class="nowrap ${sent ? 'ok' : 'due'}"><b>${sent ? 'Bheja Gaya' : 'Baaki'}</b></td>
          </tr>
        `;
      }).join('');

      return `
        <table>
          <thead>
            <tr>
              <th style="width:26px;">#</th>
              <th>Atithi</th>
              <th>Location</th>
              <th>Batch</th>
              <th class="num">Log</th>
              <th>Card</th>
            </tr>
          </thead>
          <tbody>${rows || '<tr><td colspan="6" class="empty-line">Koi atithi nahi mila.</td></tr>'}</tbody>
        </table>
      `;
    };

    let tablesHtml = '';
    if (EXPORT_STATE.guestGroupMode === 'grouped' && list.length) {
      const groups = {};
      list.forEach(g => {
        const k = (typeof normBatchLabel === 'function' ? normBatchLabel(g.route_batch || g.side) : (g.route_batch || g.side)) || 'Other';
        if (!groups[k]) groups[k] = [];
        groups[k].push(g);
      });
      const orderRef = typeof GUEST_ROUTE_PRESETS !== 'undefined' ? GUEST_ROUTE_PRESETS : [];
      const keys = Object.keys(groups).sort((a, b) => {
        const ia = orderRef.indexOf(a);
        const ib = orderRef.indexOf(b);
        if (ia !== -1 && ib !== -1) return ia - ib;
        if (ia !== -1) return -1;
        if (ib !== -1) return 1;
        return a.localeCompare(b);
      });
      tablesHtml = keys.map(k => {
        const grpApprox = groups[k].reduce((s, x) => s + (Number(x.approx_count) > 0 ? Math.round(Number(x.approx_count)) : 1), 0);
        return `
          <div style="margin-bottom:14px;">
            <div class="prj-sec-hdr">
              <div><b>${esc(k)}</b></div>
              <div>${groups[k].length} Parivar · ~${grpApprox} Log</div>
            </div>
            ${renderGuestTbl(groups[k])}
          </div>
        `;
      }).join('');
    } else {
      tablesHtml = renderGuestTbl(list);
    }

    return `
      <div class="sum-strip" style="grid-template-columns:repeat(4,1fr);">
        <div class="sum-cell"><span>Kul Parivar</span><b>${list.length}</b></div>
        <div class="sum-cell"><span>Anumanit Log</span><b>~${totalApprox}</b></div>
        <div class="sum-cell"><span>Bheja Gaya</span><b class="ok">${sentN}</b></div>
        <div class="sum-cell"><span>Baaki</span><b class="due">${baakiN}</b></div>
      </div>
      ${tablesHtml}
    `;
  }

  if (type === 'hisaab') {
    const qPaidTo = String(EXPORT_STATE.paidToFilter || '').trim().toLowerCase();
    const pays = (APP.payments || [])
      .filter(p => scopedPids.has(p.project_id))
      .filter(p => EXPORT_STATE.memberFilter === 'all' || p.paid_by === EXPORT_STATE.memberFilter)
      .filter(p => !qPaidTo || String(p.paid_to || '').toLowerCase().includes(qPaidTo))
      .slice()
      .sort((a, b) => {
        if (EXPORT_STATE.sortBy === 'amount_desc') return (Number(b.amount) || 0) - (Number(a.amount) || 0);
        if (EXPORT_STATE.sortBy === 'amount_asc') return (Number(a.amount) || 0) - (Number(b.amount) || 0);
        if (EXPORT_STATE.sortBy === 'date_asc') return String(a.paid_on || '').localeCompare(String(b.paid_on || ''));
        return String(b.paid_on || '').localeCompare(String(a.paid_on || ''));
      });
    const sumPaid = pays.reduce((s, p) => s + (Number(p.amount) || 0), 0);
    const showPrjChip = Boolean(EXPORT_STATE.includeProjectName);
    const showPaidTo = Boolean(EXPORT_STATE.includePaidToCol);

    const rows = pays.map((p, i) => {
      const by = resolvePersonName(p.paid_by, p.paid_by_name) || '—';
      const desc = p.task_id ? (taskMap[p.task_id] || p.task_id) : (p.paid_to || prjMap[p.project_id] || 'Kharch');
      const fCnt = (APP.files || []).filter(f => f.payment_id === p.pay_id).length;
      const chips = [];
      if (showPrjChip && prjMap[p.project_id]) {
        chips.push(`<span style="display:inline-block; padding:1px 6px; border-radius:4px; background:#F4F1EA; color:#5B6270; font-size:9.5px; font-weight:400;">${esc(prjMap[p.project_id])}</span>`);
      }
      if (EXPORT_STATE.includeReceiptThumb && fCnt > 0) {
        chips.push(`<span style="display:inline-block; padding:1px 6px; border-radius:4px; background:#EFF6FF; color:#1D4ED8; font-size:9.5px; font-weight:400;">Files: ${fCnt}</span>`);
      }
      return `
        <tr>
          <td class="c-num">${i + 1}</td>
          <td class="nowrap">${esc(formatDayMon(p.paid_on) || '—')}</td>
          <td>
            <div><b>${esc(desc)}</b></div>
            ${chips.length ? `<div style="display:flex; flex-wrap:wrap; gap:4px; margin-top:2px;">${chips.join('')}</div>` : ''}
          </td>
          <td>${esc(by)}</td>
          ${showPaidTo ? `<td>${esc(p.paid_to || '—')}</td>` : ''}
          <td class="num nowrap ok">${formatINR(p.amount)}</td>
        </tr>
      `;
    }).join('');

    const footColSpan = showPaidTo ? 5 : 4;
    return `
      <table>
        <thead>
          <tr>
            <th style="width:28px;">#</th>
            <th>Tarikh</th>
            <th>Vivaran</th>
            <th>Kisne</th>
            ${showPaidTo ? '<th>Kisko</th>' : ''}
            <th class="num">Rakam</th>
          </tr>
        </thead>
        <tbody>${rows || `<tr><td colspan="${footColSpan + 1}" class="empty-line">Koi bhugtan nahi.</td></tr>`}</tbody>
        <tfoot>
          <tr class="tot-row">
            <td colspan="${footColSpan}"><b>TOTAL (${pays.length} Bhugtan)</b></td>
            <td class="num nowrap ok"><b>${formatINR(sumPaid)}</b></td>
          </tr>
        </tfoot>
      </table>
    `;
  }

  // Sampoorna Report
  let grandTay = 0, grandDiya = 0, grandBaaki = 0;
  const sections = scopedProjects.map(p => {
    const m = projectMoneyTotals(p.project_id);
    grandTay += m.budget;
    grandDiya += m.paid;
    grandBaaki += m.baaki;

    const pTasks = filterTasksCommon((APP.tasks || []).filter(t => t.project_id === p.project_id));
    if (!pTasks.length && selPrjs.length === 0) return '';

    return `
      <div style="margin-bottom:14px;">
        <div class="prj-sec-hdr">
          <div><b>${esc(p.naam)}</b> <span style="font-weight:400; opacity:0.85;">(${esc(formatDayMon(p.tarikh) || 'No date')})</span></div>
          ${EXPORT_STATE.includeMoneyCols ? `<div>Tay: <b>${formatINR(m.budget)}</b> · Diya: <b>${formatINR(m.paid)}</b> · Baaki: <b>${formatINR(m.baaki)}</b></div>` : ''}
        </div>
        ${topPinnedNoteItalicHtml(p.project_id)}
        ${renderDetailedTasksTable(pTasks, prjMap, false)}
      </div>
    `;
  }).join('');

  return `
    ${EXPORT_STATE.includeMoneyCols ? `
      <div class="sum-strip">
        <div class="sum-cell"><span>Grand Tay</span><b>${formatINR(grandTay)}</b></div>
        <div class="sum-cell"><span>Grand Diya</span><b class="ok">${formatINR(grandDiya)}</b></div>
        <div class="sum-cell"><span>Grand Baaki</span><b class="due">${formatINR(grandBaaki)}</b></div>
      </div>` : ''}
    ${sections || '<div class="empty-line">Is filter mein koi project ya kaam nahi mila.</div>'}
  `;
}

function insertCleanA4PageBreaks(rootEl) {
  const PAGE_HEIGHT_PX = 1002;
  const rootRect = rootEl.getBoundingClientRect();
  const blocks = Array.from(rootEl.querySelectorAll('.rep-banner, .action-note-box, .sum-strip, .prj-sec-hdr, tr, .empty-line'));

  let pageStartTop = rootRect.top;

  for (let i = 0; i < blocks.length; i++) {
    const el = blocks[i];
    const rect = el.getBoundingClientRect();
    const relTop = rect.top - pageStartTop;
    const relBottom = rect.bottom - pageStartTop;

    if (relTop > 30 && relBottom > PAGE_HEIGHT_PX) {
      let targetEl = el;
      if (el.tagName === 'TR' && el.parentElement && el.parentElement.tagName === 'TBODY' && el === el.parentElement.firstElementChild) {
        const tbl = el.closest('table');
        const prevSec = tbl && tbl.previousElementSibling;
        if (prevSec && prevSec.classList.contains('prj-sec-hdr')) {
          targetEl = prevSec;
        }
      }
      const targetTop = targetEl.getBoundingClientRect().top - pageStartTop;
      const spacerH = Math.max(0, PAGE_HEIGHT_PX - targetTop + 6);
      const spacer = document.createElement('div');
      spacer.style.cssText = `height:${spacerH}px; width:100%; display:block;`;
      targetEl.parentNode.insertBefore(spacer, targetEl);

      pageStartTop = targetEl.getBoundingClientRect().top;
    }
  }
}

function createExportHostDom(titleText, innerHtml) {
  const finalTitle = (EXPORT_STATE.customTitle || '').trim() || titleText;
  const finalSubText = (EXPORT_STATE.customSubText || '').trim() || 'Vivah 2027 · 05 May 2027';
  const { dateStr, timeStr } = buildBannerDateAndTime();
  const actionNote = (EXPORT_STATE.customActionNote || '').trim();

  const host = document.createElement('div');
  host.style.cssText = 'position:fixed; left:0; top:0; width:680px; margin:0; padding:0; z-index:-1; pointer-events:none; background:#FFFFFF;';
  host.innerHTML = `
    <div id="pdfRenderRoot" style="width:680px; background:#FFFFFF; color:#18181B; font-family:'Roboto',sans-serif; padding:18px; box-sizing:border-box;">
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Roboto:wght@400;500;700&display=swap" />
      <style>
        #pdfRenderRoot, #pdfRenderRoot * { font-family: 'Roboto', sans-serif !important; font-variant-numeric: normal !important; }
        #pdfRenderRoot .rep-banner { background:linear-gradient(135deg,#680D28 0%,#9E1F3B 60%,#C97A16 100%); color:#FFF; border-radius:12px; padding:13px 16px; margin-bottom:10px; display:flex; justify-content:space-between; align-items:center; }
        #pdfRenderRoot .rep-banner h1 { margin:0; font-size:17px; font-weight:700; }
        #pdfRenderRoot .rep-banner .sub-b { font-size:11px; opacity:0.92; font-weight:400; margin-top:2px; }
        #pdfRenderRoot .rep-meta-r { text-align:right; font-size:11px; line-height:1.4; }
        #pdfRenderRoot .action-note-box { background:#FFFBEB; border:1px solid #FDE68A; border-left:4px solid #D97706; border-radius:8px; padding:8px 12px; margin-bottom:11px; font-size:11.5px; color:#78350F; font-weight:400; }
        #pdfRenderRoot .prj-sec-hdr { background:#FFF8F1; border:1px solid #EBD9C5; border-bottom:none; border-radius:8px 8px 0 0; padding:6px 10px; display:flex; justify-content:space-between; align-items:center; font-size:11.5px; color:#881337; }
        #pdfRenderRoot .sum-strip { display:grid; grid-template-columns:repeat(3,1fr); gap:8px; margin-bottom:10px; }
        #pdfRenderRoot .sum-cell { background:#FFF8F1; border:1px solid #EBD9C5; border-radius:9px; padding:7px 10px; }
        #pdfRenderRoot .sum-cell span { display:block; font-size:10px; color:#5B6270; font-weight:500; }
        #pdfRenderRoot .sum-cell b { font-size:13.5px; font-weight:700; color:#18181B; }
        #pdfRenderRoot .sum-cell b.ok, #pdfRenderRoot .ok { color:#15803D; }
        #pdfRenderRoot .sum-cell b.due, #pdfRenderRoot .due { color:#DC2626; }
        #pdfRenderRoot table { width:100%; border-collapse:collapse; font-size:11.5px; border:1px solid #E4DFD7; }
        #pdfRenderRoot th { background:#FAF8F5; color:#5B6270; font-weight:700; text-align:left; padding:6px 9px; border-bottom:1.5px solid #E4DFD7; }
        #pdfRenderRoot td { padding:6px 9px; border-bottom:1px solid #EFECE6; vertical-align:middle; line-height:1.3; }
        #pdfRenderRoot .tot-row td { background:#FFF8F1; border-top:1.5px solid #881337; }
        #pdfRenderRoot .num { text-align:right; }
        #pdfRenderRoot .nowrap { white-space:nowrap; }
        #pdfRenderRoot .c-num { color:#5B6270; font-weight:400; }
        #pdfRenderRoot .sub-note { font-size:10px; color:#5B6270; margin-top:1px; }
        #pdfRenderRoot .empty-line { text-align:center; color:#5B6270; padding:12px; }
      </style>
      <div class="rep-banner">
        <div>
          <h1>${esc(finalTitle)}</h1>
          <div class="sub-b">${esc(finalSubText)}</div>
        </div>
        <div class="rep-meta-r">
          <div style="font-weight:700;">${esc(dateStr)}</div>
          <div style="font-weight:400; opacity:0.92;">${esc(timeStr)}</div>
        </div>
      </div>
      ${actionNote ? `<div class="action-note-box"><b>Action Note:</b> ${esc(actionNote)}</div>` : ''}
      ${innerHtml}
    </div>
  `;
  document.body.appendChild(host);
  return host;
}

async function runExport(format, overridePrefix = '') {
  const meta = EXPORT_TYPES.find(x => x.id === EXPORT_STATE.selectedType) || EXPORT_TYPES[0];
  const prefix = overridePrefix || meta.prefix || 'All';
  const btn = document.getElementById(format === 'pdf' ? 'expPdfBtn' : 'expImgBtn');
  setBtnBusy(btn, true, format === 'pdf' ? 'PDF...' : 'Image...');
  showExportBusyOverlay(format === 'pdf' ? 'PDF ban raha hai...' : 'Image ban rahi hai...');

  let host = null;
  try {
    await new Promise(r => setTimeout(r, 40));
    const html2pdf = await loadHtml2PdfLib();
    if (meta.id === 'guests' && typeof ensureGuestsLoaded === 'function' && !isAppOffline()) {
      await ensureGuestsLoaded();
    }
    const bodyHtml = buildReportSectionsHtml(meta.id);
    host = createExportHostDom(meta.title, bodyHtml);
    const rootEl = host.querySelector('#pdfRenderRoot');
    const stamp = buildExportStamp();
    // Exact format: `Prefix_DDMMYYHHMMSS` (e.g. `Kaam_131226174520.pdf`)
    const fileBase = `${prefix}_${stamp}`;

    if (format === 'pdf') {
      insertCleanA4PageBreaks(rootEl);

      const blob = await html2pdf().set({
        margin: [6, 6, 6, 6],
        filename: `${fileBase}.pdf`,
        image: { type: 'jpeg', quality: 0.96 },
        html2canvas: { scale: 2, x: 0, y: 0, scrollX: 0, scrollY: 0, width: 680, windowWidth: 680, useCORS: true, logging: false, backgroundColor: '#FFFFFF' },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
      }).from(rootEl).outputPdf('blob');
      host.remove();
      host = null;
      triggerBlobDownload(blob, `${fileBase}.pdf`);
      showToast('PDF downloaded');
    } else {
      const canvas = await html2pdf().set({
        html2canvas: { scale: 2, x: 0, y: 0, scrollX: 0, scrollY: 0, width: 680, windowWidth: 680, useCORS: true, logging: false, backgroundColor: '#FFFFFF' }
      }).from(rootEl).toCanvas().get('canvas');
      const pngBlob = await new Promise(res => canvas.toBlob(b => res(b), 'image/png'));
      host.remove();
      host = null;
      if (pngBlob) {
        triggerBlobDownload(pngBlob, `${fileBase}.png`);
        showToast('Image downloaded');
      }
    }
  } catch (e) {
    if (host) host.remove();
    showToast('Export failed');
  } finally {
    hideExportBusyOverlay();
    setBtnBusy(btn, false);
  }
}

function openTaskShareImageDialog(taskId) {
  const t = (APP.tasks || []).find(x => x.task_id === taskId);
  if (!t) return;
  openModal(`
    <div class="inv-modal-head" style="margin-bottom:8px;">
      <h3 class="modal-title" style="margin:0; font-size:0.96rem;">Share Image</h3>
      <button type="button" class="inv-modal-close" onclick="closeModal()">✕</button>
    </div>
    <div class="task-sub" style="margin-bottom:8px; font-size:0.82rem;"><b>${esc(t.kaam)}</b></div>

    <div style="display:grid; grid-template-columns:repeat(3,1fr); gap:6px; margin-bottom:12px;">
      <label class="exp-chk-row" style="padding:6px 8px; font-size:0.78rem;">
        <input id="shrTskSubChk" type="checkbox" checked style="width:14px; height:14px;" />
        <span>Sub-Tasks</span>
      </label>
      <label class="exp-chk-row" style="padding:6px 8px; font-size:0.78rem;">
        <input id="shrTskPayChk" type="checkbox" checked style="width:14px; height:14px;" />
        <span>Hisaab</span>
      </label>
      <label class="exp-chk-row" style="padding:6px 8px; font-size:0.78rem;">
        <input id="shrTskNoteChk" type="checkbox" ${t.note ? 'checked' : ''} style="width:14px; height:14px;" />
        <span>Note</span>
      </label>
    </div>

    <button type="button" class="btn-primary" style="width:100%; padding:9px; font-size:0.84rem;"
      onclick="execShareTaskCustomImage('${esc(t.task_id)}')">Share / Download PNG</button>
  `);
}

async function execShareTaskCustomImage(taskId) {
  const t = (APP.tasks || []).find(x => x.task_id === taskId);
  if (!t) return;
  const incSub = Boolean(document.getElementById('shrTskSubChk')?.checked);
  const incPay = Boolean(document.getElementById('shrTskPayChk')?.checked);
  const incNote = Boolean(document.getElementById('shrTskNoteChk')?.checked);
  closeModal();

  const prj = (APP.projects || []).find(p => p.project_id === t.project_id);
  const st = taskStage(t);
  const stLbl = typeof stageDisplayLabel === 'function' ? stageDisplayLabel(st) : st;
  const catLbl = typeof workTypeDisplayLabel === 'function' ? workTypeDisplayLabel(t.work_type, st) : '';
  const ownerNm = resolvePersonName(t.owner_id, t.owner_name) || 'Undecided';
  const dateTxt = t.tarikh ? (formatDayMon(t.tarikh) || formatDateIN(t.tarikh)) : 'No Date';
  const budgetNum = t.budget != null && t.budget !== '' ? Number(t.budget) : 0;
  const paidNum = taskPaidSum(t.task_id);
  const baakiNum = Math.max(0, budgetNum - paidNum);
  const payList = (APP.payments || []).filter(p => p.task_id === t.task_id);
  const subList = Array.isArray(t.checklist) ? t.checklist : [];

  const subSectionHtml = incSub && subList.length ? `
    <div style="margin-top:10px; border:1px solid #E4DFD7; border-radius:8px; overflow:hidden;">
      <div style="background:#FAF8F5; padding:6px 10px; font-size:11px; font-weight:700; color:#5B6270; border-bottom:1px solid #E4DFD7;">Sub-Tasks (${subList.filter(x => x.done).length}/${subList.length})</div>
      ${subList.map(s => `
        <div style="display:flex; justify-content:space-between; padding:6px 10px; border-bottom:1px solid #EFECE6; font-size:11px;">
          <span>${s.done ? '☑' : '☐'} ${esc(s.text)}</span>
          ${Number(s.budget) > 0 ? `<b>${formatINR(s.budget)}</b>` : ''}
        </div>
      `).join('')}
    </div>
  ` : '';

  const paySectionHtml = incPay ? `
    <div class="sum-strip" style="margin-top:10px; grid-template-columns:repeat(3,1fr);">
      <div class="sum-cell"><span>Tay</span><b>${formatINR(budgetNum)}</b></div>
      <div class="sum-cell"><span>Diya</span><b class="ok">${formatINR(paidNum)}</b></div>
      <div class="sum-cell"><span>Baaki</span><b class="due">${formatINR(baakiNum)}</b></div>
    </div>
    ${payList.length ? `
      <table>
        <thead>
          <tr>
            <th style="width:26px;">#</th>
            <th>Tarikh</th>
            <th>Kisne / Kisko</th>
            <th class="num">Rakam</th>
          </tr>
        </thead>
        <tbody>
          ${payList.map((p, i) => `
            <tr>
              <td class="c-num">${i + 1}</td>
              <td class="nowrap">${esc(formatDayMon(p.paid_on) || formatDateIN(p.paid_on) || '—')}</td>
              <td>${esc(resolvePersonName(p.paid_by, p.paid_by_name) || '—')}${p.paid_to ? ' → ' + esc(p.paid_to) : ''}${p.sub_task_label ? ' (' + esc(p.sub_task_label) + ')' : ''}</td>
              <td class="num nowrap ok">${formatINR(p.amount)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    ` : ''}
  ` : '';

  const prevTitle = EXPORT_STATE.customTitle;
  EXPORT_STATE.customTitle = t.kaam;
  const bodyHtml = `
    <div class="prj-sec-hdr">
      <div><b>${esc(prj ? prj.naam : t.project_id)}</b>${catLbl && catLbl !== 'Other' ? ` · ${esc(catLbl)}` : ''}</div>
      <div><b>${esc(stLbl)}</b> · ${esc(dateTxt)} · ${esc(ownerNm)}</div>
    </div>
    ${incNote && t.note ? `<div style="background:#FAF8F5; border:1px solid #E4DFD7; border-top:none; padding:8px 10px; font-size:11px;">${esc(t.note)}</div>` : ''}
    ${subSectionHtml}
    ${paySectionHtml}
  `;

  showExportBusyOverlay('Image ban rahi hai...');
  let host = null;
  try {
    await new Promise(r => setTimeout(r, 40));
    const html2pdf = await loadHtml2PdfLib();
    host = createExportHostDom(t.kaam, bodyHtml);
    EXPORT_STATE.customTitle = prevTitle;
    const rootEl = host.querySelector('#pdfRenderRoot');
    const stamp = buildExportStamp();
    const fileName = `Kaam_${stamp}.png`;

    const canvas = await html2pdf().set({
      html2canvas: { scale: 2, x: 0, y: 0, scrollX: 0, scrollY: 0, width: 680, windowWidth: 680, useCORS: true, logging: false, backgroundColor: '#FFFFFF' }
    }).from(rootEl).toCanvas().get('canvas');
    const pngBlob = await new Promise(res => canvas.toBlob(b => res(b), 'image/png'));
    host.remove();
    host = null;

    if (pngBlob) {
      if (navigator.share && navigator.canShare) {
        const fileObj = new File([pngBlob], fileName, { type: 'image/png' });
        if (navigator.canShare({ files: [fileObj] })) {
          await navigator.share({ files: [fileObj], title: t.kaam });
          return;
        }
      }
      triggerBlobDownload(pngBlob, fileName);
      showToast('Image downloaded');
    }
  } catch (e) {
    EXPORT_STATE.customTitle = prevTitle;
    if (host) host.remove();
    showToast('Share failed');
  } finally {
    hideExportBusyOverlay();
  }
}
