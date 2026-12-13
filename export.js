const EXPORT_STATE = {
  open: location.pathname.replace(/^\/+|\/+$/g, '') === 'export',
  selectedType: 'full',
  // Multi-select arrays ([] means ALL)
  selectedProjects: [],
  selectedWorkType: 'all',
  selectedBatches: [],
  selectedLocations: [],
  memberFilter: 'all',
  sortBy: 'amount_desc',
  includePending: true,
  includeTodo: true,
  includeDone: true,
  includeMoneyCols: true,
  onlyMoneyTasks: false,
  includeReceiptThumb: false,
  includeChecklist: false,
  includeCategoryCol: false,
  selectedWorkTypes: ['Booking', 'Shopping', 'Ghar', ''],
  includePinnedNote: false,
  guestStatusFilter: 'all', // 'all' | 'Baaki' | 'Bheja gaya'
  guestGroupMode: 'grouped' // 'grouped' | 'flat'
};

const EXPORT_TYPES = [
  {
    id: 'full',
    title: 'Sampoorna Vivah Report',
    sub: 'Har project ke andar uske kaam, hisaab aur kul yog'
  },
  {
    id: 'today_tasks',
    title: 'Aaj ka Kaam (Today)',
    sub: 'Aaj ki tarikh ke kaam, zimmedar aur bhugtan vivaran'
  },
  {
    id: 'week_tasks',
    title: 'Is Hafte ka Kaam (This Week)',
    sub: 'Agle 7 dinon ke kaam, zimmedar aur bhugtan vivaran'
  },
  {
    id: 'member_tasks',
    title: 'Member-Wise Kaam Report',
    sub: 'Har sadasya ke alag-alag kaam ya kisi ek member ki list'
  },
  {
    id: 'prj_hisaab',
    title: 'Project-Wise Hisaab Report',
    sub: 'Har project ka Tay, Diya, Baaki aur total sum'
  },
  {
    id: 'task_hisaab',
    title: 'Kaam-Wise Hisaab Report',
    sub: 'Paise wale kaam ka Tay, Diya, Baaki aur total sum'
  },
  {
    id: 'guests',
    title: 'Nimantran List Report',
    sub: 'Batch-wise ya location-wise poori atithi soochi'
  },
  {
    id: 'hisaab',
    title: 'Bhugtan Ledger',
    sub: 'Tarikh-wise saare len-den, parchi preview aur total kharch'
  }
];

async function openExportModal(pushUrl = true, presetType = '') {
  if (typeof isRestrictedReadOnlyRole === 'function' && isRestrictedReadOnlyRole()) {
    return showToast('Aapko Report Export ki anumati nahi hai');
  }
  if (typeof ADMIN_STATE !== 'undefined' && ADMIN_STATE.open) {
    if (typeof stopAdminPreviewAudio === 'function') stopAdminPreviewAudio();
    ADMIN_STATE.open = false;
  }
  if (typeof ACTIVITY_STATE !== 'undefined') ACTIVITY_STATE.open = false;
  if (typeof AI_STATE !== 'undefined') AI_STATE.open = false;
  if (typeof INVITE_STUDIO_STATE !== 'undefined') INVITE_STUDIO_STATE.open = false;

  if (presetType) {
    selectExportType(presetType, false);
  }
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
  EXPORT_STATE.onlyMoneyTasks = id === 'task_hisaab';
  EXPORT_STATE.includeMoneyCols = true;
  if (shouldRender) renderAll();
}

function updateExportState(key, val, shouldRender = false) {
  EXPORT_STATE[key] = val;
  if (shouldRender) renderAll();
}

function toggleExportMultiItem(arrayKey, val) {
  const arr = EXPORT_STATE[arrayKey];
  if (!Array.isArray(arr)) return;
  const idx = arr.indexOf(val);
  if (idx >= 0) arr.splice(idx, 1);
  else arr.push(val);
  renderAll();
}

function clearExportMulti(arrayKey) {
  EXPORT_STATE[arrayKey] = [];
  renderAll();
}

function renderMultiChipSelector(label, arrayKey, optionsList) {
  const selected = EXPORT_STATE[arrayKey] || [];
  const chipsHtml = optionsList.map(opt => {
    const val = typeof opt === 'string' ? opt : opt.value;
    const lbl = typeof opt === 'string' ? opt : opt.label;
    const active = selected.includes(val);
    return `
      <button type="button" class="exp-pill-chk ${active ? 'active' : ''}"
        style="${active ? 'background:var(--accent); color:#FFF; border-color:var(--accent);' : ''}"
        onclick="toggleExportMultiItem('${arrayKey}', '${esc(val)}')">
        <span>${active ? '✓ ' : ''}${esc(lbl)}</span>
      </button>
    `;
  }).join('');

  return `
    <div style="margin-bottom:10px;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:5px;">
        <label class="modal-lbl" style="margin:0;">${esc(label)} ${selected.length ? `(${selected.length} selected)` : '(All)'}</label>
        ${selected.length > 0 ? `<button type="button" style="border:none; background:transparent; color:var(--no); font-size:0.74rem; font-weight:800; cursor:pointer;" onclick="clearExportMulti('${arrayKey}')">Select All</button>` : ''}
      </div>
      <div style="display:flex; flex-wrap:wrap; gap:6px;">${chipsHtml}</div>
    </div>
  `;
}

function renderExportPageView() {
  const t = EXPORT_STATE.selectedType;
  const sortedPrjs = typeof sortProjectsList === 'function' ? sortProjectsList(APP.projects || []) : (APP.projects || []);
  const prjChipOpts = sortedPrjs.map(p => ({ value: p.project_id, label: p.naam }));

  const memOpts = (APP.members || []).map(m =>
    `<option value="${esc(m.id)}" ${EXPORT_STATE.memberFilter === m.id ? 'selected' : ''}>${esc(firstName(m.name))}</option>`
  ).join('');

  const optsHtml = EXPORT_TYPES.map(o => `
    <button type="button" class="exp-opt ${t === o.id ? 'active' : ''}"
      data-exp-id="${o.id}" onclick="selectExportType('${o.id}')">
      <div class="exp-opt-top">
        <b>${esc(o.title)}</b>
        <span class="exp-chk">${t === o.id ? '✓' : ''}</span>
      </div>
      <div class="exp-opt-sub">${esc(o.sub)}</div>
    </button>
  `).join('');

  let controlsHtml = '';

  if (t === 'guests') {
    const guestList = Array.isArray(APP.guests) ? APP.guests : [];
    const batchSet = new Set(typeof GUEST_ROUTE_PRESETS !== 'undefined' ? GUEST_ROUTE_PRESETS : []);
    guestList.forEach(g => {
      const b = typeof normBatchLabel === 'function' ? normBatchLabel(g.route_batch) : (g.route_batch || '');
      if (b) batchSet.add(b);
    });

    const citySet = new Set();
    guestList.forEach(g => { if (g.city) citySet.add(String(g.city).trim()); });
    const cityOpts = Array.from(citySet).sort((a, b) => a.localeCompare(b));

    controlsHtml = `
      ${renderMultiChipSelector('Batch Filter (1 ya zyada chunein)', 'selectedBatches', Array.from(batchSet))}
      ${renderMultiChipSelector('Location Filter (1 ya zyada chunein)', 'selectedLocations', cityOpts)}

      <div class="paise-grid">
        <div>
          <label class="modal-lbl">Card Status</label>
          <select class="modal-sel" onchange="updateExportState('guestStatusFilter', this.value)">
            <option value="all" ${EXPORT_STATE.guestStatusFilter === 'all' ? 'selected' : ''}>All</option>
            <option value="Baaki" ${EXPORT_STATE.guestStatusFilter === 'Baaki' ? 'selected' : ''}>Baaki</option>
            <option value="Bheja gaya" ${EXPORT_STATE.guestStatusFilter === 'Bheja gaya' ? 'selected' : ''}>Bheja Gaya</option>
          </select>
        </div>
        <div>
          <label class="modal-lbl">Layout</label>
          <select class="modal-sel" onchange="updateExportState('guestGroupMode', this.value)">
            <option value="grouped" ${EXPORT_STATE.guestGroupMode === 'grouped' ? 'selected' : ''}>Batch-Wise Grouped</option>
            <option value="flat" ${EXPORT_STATE.guestGroupMode === 'flat' ? 'selected' : ''}>Single Flat Table</option>
          </select>
        </div>
      </div>
    `;
  } else if (t === 'prj_hisaab') {
    controlsHtml = `
      ${renderMultiChipSelector('Projects Filter', 'selectedProjects', prjChipOpts)}
      <label class="modal-lbl">Sort Order</label>
      <select class="modal-sel" onchange="updateExportState('sortBy', this.value)">
        <option value="amount_desc" ${EXPORT_STATE.sortBy === 'amount_desc' ? 'selected' : ''}>Rakam: Zyada se Kam</option>
        <option value="amount_asc" ${EXPORT_STATE.sortBy === 'amount_asc' ? 'selected' : ''}>Rakam: Kam se Zyada</option>
        <option value="date_desc" ${EXPORT_STATE.sortBy === 'date_desc' ? 'selected' : ''}>Tarikh: Nayi pehle</option>
        <option value="date_asc" ${EXPORT_STATE.sortBy === 'date_asc' ? 'selected' : ''}>Tarikh: Purani pehle</option>
      </select>
    `;
  } else if (t === 'hisaab') {
    controlsHtml = `
      ${renderMultiChipSelector('Projects Filter', 'selectedProjects', prjChipOpts)}
      <label class="modal-lbl">Sort Order</label>
      <select class="modal-sel" onchange="updateExportState('sortBy', this.value)">
        <option value="date_desc" ${EXPORT_STATE.sortBy === 'date_desc' ? 'selected' : ''}>Tarikh: Nayi pehle</option>
        <option value="date_asc" ${EXPORT_STATE.sortBy === 'date_asc' ? 'selected' : ''}>Tarikh: Purani pehle</option>
        <option value="amount_desc" ${EXPORT_STATE.sortBy === 'amount_desc' ? 'selected' : ''}>Rakam: Zyada se Kam</option>
        <option value="amount_asc" ${EXPORT_STATE.sortBy === 'amount_asc' ? 'selected' : ''}>Rakam: Kam se Zyada</option>
      </select>
      <label class="exp-chk-row">
        <input type="checkbox" ${EXPORT_STATE.includeReceiptThumb ? 'checked' : ''}
          onchange="updateExportState('includeReceiptThumb', this.checked)" />
        <span>🖼️ Attached Parchi (Square Box Preview) dikhayein</span>
      </label>
    `;
  } else {
    const showMemberSel = ['member_tasks', 'today_tasks', 'week_tasks', 'full'].includes(t);
    controlsHtml = `
      ${renderMultiChipSelector('Projects Filter', 'selectedProjects', prjChipOpts)}

      <div class="paise-grid">
        ${showMemberSel ? `
          <div>
            <label class="modal-lbl">Zimmedar (Member)</label>
            <select class="modal-sel" onchange="updateExportState('memberFilter', this.value)">
              <option value="all" ${EXPORT_STATE.memberFilter === 'all' ? 'selected' : ''}>All Members</option>
              ${memOpts}
            </select>
          </div>` : ''}
        <div>
          <label class="modal-lbl">Sort Order</label>
          <select class="modal-sel" onchange="updateExportState('sortBy', this.value)">
            <option value="amount_desc" ${EXPORT_STATE.sortBy === 'amount_desc' ? 'selected' : ''}>Rakam: Zyada se Kam</option>
            <option value="amount_asc" ${EXPORT_STATE.sortBy === 'amount_asc' ? 'selected' : ''}>Rakam: Kam se Zyada</option>
            <option value="date_desc" ${EXPORT_STATE.sortBy === 'date_desc' ? 'selected' : ''}>Tarikh: Nayi pehle</option>
            <option value="date_asc" ${EXPORT_STATE.sortBy === 'date_asc' ? 'selected' : ''}>Tarikh: Purani pehle</option>
            <option value="az" ${EXPORT_STATE.sortBy === 'az' ? 'selected' : ''}>Naam: A → Z</option>
          </select>
        </div>
      </div>

      <label class="modal-lbl" style="margin-top:4px;">Kaam Status Filter:</label>
      <div style="display:flex; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
        <label class="exp-pill-chk">
          <input type="checkbox" ${EXPORT_STATE.includePending ? 'checked' : ''}
            onchange="updateExportState('includePending', this.checked)" />
          <span>⏳ Pending</span>
        </label>
        <label class="exp-pill-chk">
          <input type="checkbox" ${EXPORT_STATE.includeTodo ? 'checked' : ''}
            onchange="updateExportState('includeTodo', this.checked)" />
          <span>📌 To Do</span>
        </label>
        <label class="exp-pill-chk">
          <input type="checkbox" ${EXPORT_STATE.includeDone ? 'checked' : ''}
            onchange="updateExportState('includeDone', this.checked)" />
          <span>✅ Done</span>
        </label>
      </div>

      <div style="display:flex; flex-direction:column; gap:6px;">
        <label class="exp-chk-row">
          <input type="checkbox" ${EXPORT_STATE.includeMoneyCols ? 'checked' : ''}
            onchange="updateExportState('includeMoneyCols', this.checked)" />
          <span>💰 Hisaab (Tay / Diya / Baaki) columns shamil karein</span>
        </label>
        <label class="exp-chk-row">
          <input type="checkbox" ${EXPORT_STATE.onlyMoneyTasks ? 'checked' : ''}
            onchange="updateExportState('onlyMoneyTasks', this.checked)" />
          <span>🎯 Sirf paise wale kaam dikhayein (jisme Tay rakam hai)</span>
        </label>
        <label class="exp-chk-row">
          <input type="checkbox" ${EXPORT_STATE.includeReceiptThumb ? 'checked' : ''}
            onchange="updateExportState('includeReceiptThumb', this.checked)" />
          <span>🖼️ Attached Parchi (Square Box Preview) dikhayein</span>
        </label>
        <label class="exp-chk-row">
          <input type="checkbox" ${EXPORT_STATE.includePinnedNote ? 'checked' : ''}
            onchange="updateExportState('includePinnedNote', this.checked)" />
          <span>📌 Top Pinned Note preview jodein (italic)</span>
        </label>
      </div>
    `;
  }

  return `
    <div class="ws-body">
      <div class="adm-wrap" style="padding-bottom:32px;">
        <div class="task-page-card" style="margin-bottom:12px;">
          <div class="modal-title" style="margin-bottom:6px;">1. Report Type Chunein</div>
          <div class="exp-opt-list">${optsHtml}</div>
        </div>

        <div class="task-page-card">
          <div class="modal-title" style="margin-bottom:8px;">2. Filters aur Options</div>
          ${controlsHtml}
          <div class="paise-grid" style="margin-top:14px;">
            <button id="expPdfBtn" type="button" class="btn-primary" style="padding:11px 14px;"
              onclick="runExport('pdf')">📄 PDF Download</button>
            <button id="expImgBtn" type="button" class="btn-ghost" style="padding:11px 14px;"
              onclick="runExport('image')">🖼️ Image (PNG)</button>
          </div>
        </div>
      </div>
    </div>
  `;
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
      <div style="font-size:0.92rem; font-weight:800; color:var(--ink); margin-top:10px;">${esc(label || 'Report taiyar ho rahi hai...')}</div>
    </div>
  `;
  el.classList.remove('hidden');
}

function hideExportBusyOverlay() {
  const el = document.getElementById('exportBusyOverlay');
  if (el) el.classList.add('hidden');
}

function buildExportStamp() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  }).formatToParts(new Date());
  const get = t => (parts.find(p => p.type === t) || {}).value || '';
  return `${get('day')}${get('month')}${get('year')}_${get('hour')}-${get('minute')}${get('dayPeriod')}`.replace(/\s+/g, '');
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

function topPinnedNoteItalicHtml(pid) {
  if (!EXPORT_STATE.includePinnedNote || !pid) return '';
  const list = (APP.notesByProject && APP.notesByProject[pid]) || [];
  const pinned = list.find(n => n.pinned);
  if (!pinned) return '';
  const raw = String(pinned.body || pinned.title || '').replace(/\s+/g, ' ').trim();
  if (!raw) return '';
  const clipped = raw.length > 70 ? raw.slice(0, 67) + '...' : raw;
  return `<div style="font-size:10.5px; font-style:italic; color:#6B7280; padding:4px 10px; background:#FFFDF9; border-left:1px solid #EBD9C5; border-right:1px solid #EBD9C5;">📌 ${esc(clipped)}</div>`;
}

function receiptSquareThumbsHtml(projectId, taskId, payId) {
  if (!EXPORT_STATE.includeReceiptThumb) return '';
  if (typeof projectFilesFor !== 'function') return '';
  const files = projectFilesFor(projectId, taskId, payId);
  if (!files || !files.length) return '';
  const shown = files.slice(0, 3);
  const imgs = shown.map(f =>
    `<img src="${esc(f.file_url)}" crossorigin="anonymous" alt="" style="width:28px; height:28px; object-fit:cover; border-radius:5px; border:1px solid #D6D3D1; flex-shrink:0;" />`
  ).join('');
  const extra = files.length > 3 ? `<span style="font-size:9.5px; font-weight:700; color:#5B6270;">+${files.length - 3}</span>` : '';
  return `<div style="display:inline-flex; align-items:center; gap:4px; margin-top:4px;">${imgs}${extra}</div>`;
}

function renderDetailedTasksTable(tasks, prjMap, showPrjCol) {
  const showMoney = Boolean(EXPORT_STATE.includeMoneyCols);
  const showCat = Boolean(EXPORT_STATE.includeCategoryCol);
  let sumTay = 0, sumDiya = 0, sumBaaki = 0;

  const rows = tasks.map((t, i) => {
    const tay = t.budget != null && t.budget !== '' ? (Number(t.budget) || 0) : 0;
    const diya = taskPaidSum(t.task_id);
    const baaki = Math.max(0, tay - diya);
    sumTay += tay;
    sumDiya += diya;
    sumBaaki += baaki;
    const who = resolvePersonName(t.owner_id, t.owner_name) || 'Undecided';
    const stLbl = typeof stageDisplayLabel === 'function' ? stageDisplayLabel(taskStage(t)) : taskStage(t);
    const dt = formatDayMon(t.tarikh) || '—';
    const catLbl = typeof workTypeDisplayLabel === 'function' ? workTypeDisplayLabel(t.work_type) : (t.work_type || 'General');
    const parchiHtml = receiptSquareThumbsHtml(t.project_id, t.task_id, null);
    const chkList = EXPORT_STATE.includeChecklist && Array.isArray(t.checklist) && t.checklist.length
      ? `<div style="margin-top:4px; padding-left:6px; border-left:2px solid #E4DFD7;">
          ${t.checklist.map(c => {
            const clippedTxt = String(c.text || '').length > 36 ? String(c.text).slice(0, 33) + '...' : String(c.text || '');
            const amtPart = showMoney && Number(c.budget) > 0 ? ` — <b>${formatINR(c.budget)}</b>` : '';
            return `<div style="font-size:10px; color:#3F3F46; line-height:1.4;">${c.done ? '☑' : '☐'} ${esc(clippedTxt)}${amtPart}</div>`;
          }).join('')}
        </div>`
      : '';

    return `
      <tr>
        <td class="c-num">${i + 1}</td>
        <td>
          <div><b>${esc(t.kaam)}</b></div>
          <div class="sub-note">${showPrjCol ? esc(prjMap[t.project_id] || '') + ' · ' : ''}${esc(who)} · ${esc(stLbl)}</div>
          ${chkList}
          ${parchiHtml}
        </td>
        ${showCat ? `<td class="nowrap" style="font-size:10.5px; font-weight:700; color:#5B6270;">${esc(catLbl)}</td>` : ''}
        <td class="nowrap" style="font-size:11px; color:#3F3F46;">${esc(dt)}</td>
        ${showMoney ? `
          <td class="num nowrap">${tay > 0 ? formatINR(tay) : '—'}</td>
          <td class="num nowrap ok">${formatINR(diya)}</td>
          <td class="num nowrap ${baaki > 0 ? 'due' : ''}">${tay > 0 ? formatINR(baaki) : '—'}</td>
        ` : ''}
      </tr>
    `;
  }).join('');

  const baseCols = 3 + (showCat ? 1 : 0);
  const colSpanEmpty = baseCols + (showMoney ? 3 : 0);

  return `
    <table>
      <thead>
        <tr>
          <th style="width:26px;">#</th>
          <th>Kaam & Vivaran</th>
          ${showCat ? '<th>Category</th>' : ''}
          <th>Date</th>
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
    let out = base.filter(t => {
      const st = taskStage(t);
      if (st === 'Archive') return false;
      if (st === 'Raay' && !EXPORT_STATE.includePending) return false;
      if (st === 'Pakka' && !EXPORT_STATE.includeTodo) return false;
      if (st === 'Ho gaya' && !EXPORT_STATE.includeDone) return false;
      if (Array.isArray(EXPORT_STATE.selectedWorkTypes) && EXPORT_STATE.selectedWorkTypes.length > 0 && EXPORT_STATE.selectedWorkTypes.length < 4) {
        const w = typeof normWorkType === 'function' ? normWorkType(t.work_type) : '';
        if (!EXPORT_STATE.selectedWorkTypes.includes(w)) return false;
      }
      return scopedPids.has(t.project_id);
    });
    if (EXPORT_STATE.memberFilter !== 'all') {
      out = out.filter(t => t.owner_id === EXPORT_STATE.memberFilter);
    }
    if (EXPORT_STATE.onlyMoneyTasks) {
      out = out.filter(t => t.budget != null && t.budget !== '' && Number(t.budget) > 0);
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
          <div><b>👤 ${esc(who)}</b></div>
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
          <td class="num nowrap">${formatINR(item.budget)}</td>
          <td class="num nowrap ok">${formatINR(item.paid)}</td>
          <td class="num nowrap ${item.baaki > 0 ? 'due' : ''}">${formatINR(item.baaki)}</td>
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

  if (type === 'task_hisaab') {
    const sortedTasks = filterTasksCommon(APP.tasks || []);
    return renderDetailedTasksTable(sortedTasks, prjMap, true);
  }

  // Nimantran List Report (Pure Hinglish, Multi-Select Batch & Location, No Abrupt Cuts)
  if (type === 'guests') {
    let list = Array.isArray(APP.guests) ? APP.guests.slice() : [];
    const selBatches = EXPORT_STATE.selectedBatches || [];
    const selLocs = EXPORT_STATE.selectedLocations || [];

    if (selBatches.length > 0) {
      list = list.filter(g => {
        const b = typeof normBatchLabel === 'function' ? normBatchLabel(g.route_batch) : (g.route_batch || '');
        return selBatches.includes(b);
      });
    }
    if (selLocs.length > 0) {
      list = list.filter(g => selLocs.includes(String(g.city || '').trim()));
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

  // Bhugtan Ledger
  if (type === 'hisaab') {
    const pays = (APP.payments || [])
      .filter(p => scopedPids.has(p.project_id))
      .slice()
      .sort((a, b) => {
        if (EXPORT_STATE.sortBy === 'amount_desc') return (Number(b.amount) || 0) - (Number(a.amount) || 0);
        if (EXPORT_STATE.sortBy === 'amount_asc') return (Number(a.amount) || 0) - (Number(b.amount) || 0);
        if (EXPORT_STATE.sortBy === 'date_asc') return String(a.paid_on || '').localeCompare(String(b.paid_on || ''));
        return String(b.paid_on || '').localeCompare(String(a.paid_on || ''));
      });
    const sumPaid = pays.reduce((s, p) => s + (Number(p.amount) || 0), 0);

    const rows = pays.map((p, i) => {
      const by = resolvePersonName(p.paid_by, p.paid_by_name) || '—';
      const desc = p.task_id ? (taskMap[p.task_id] || p.task_id) : (p.paid_to || prjMap[p.project_id] || 'Kharch');
      const parchiHtml = receiptSquareThumbsHtml(p.project_id, null, p.pay_id);
      return `
        <tr>
          <td class="c-num">${i + 1}</td>
          <td class="nowrap">${esc(formatDayMon(p.paid_on) || '—')}</td>
          <td>
            <div><b>${esc(desc)}</b></div>
            <div class="sub-note">${esc(prjMap[p.project_id] || '')}</div>
            ${parchiHtml}
          </td>
          <td>${esc(by)}</td>
          <td class="num nowrap ok">${formatINR(p.amount)}</td>
        </tr>
      `;
    }).join('');

    return `
      <table>
        <thead>
          <tr>
            <th style="width:28px;">#</th>
            <th>Tarikh</th>
            <th>Vivaran</th>
            <th>Kisne</th>
            <th class="num">Rakam</th>
          </tr>
        </thead>
        <tbody>${rows || '<tr><td colspan="5" class="empty-line">Koi bhugtan nahi.</td></tr>'}</tbody>
        <tfoot>
          <tr class="tot-row">
            <td colspan="4"><b>TOTAL (${pays.length} Bhugtan)</b></td>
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
          <div><b>${esc(p.naam)}</b> <span style="font-weight:500; opacity:0.85;">(${esc(formatDayMon(p.tarikh) || 'No date')})</span></div>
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

// ==========================================================
// SMART A4 PAGE-BREAK ENGINE:
// Pre-calculates exact A4 page height (980px at 680px width) and inserts clean page breaks
// BEFORE any table row or section header that would cross a page boundary — ZERO cut lines!
// ==========================================================
function insertCleanA4PageBreaks(rootEl) {
  const PAGE_HEIGHT_PX = 960; // Safe printable height per A4 portrait page at 680px render width
  const rootRect = rootEl.getBoundingClientRect();
  const blocks = Array.from(rootEl.querySelectorAll('.rep-banner, .sum-strip, .prj-sec-hdr, tr, .empty-line'));

  let pageStartTop = rootRect.top;

  for (let i = 0; i < blocks.length; i++) {
    const el = blocks[i];
    const rect = el.getBoundingClientRect();
    const relTop = rect.top - pageStartTop;
    const relBottom = rect.bottom - pageStartTop;

    // If element overflows the current page height, push it cleanly to the next page!
    if (relTop > 40 && relBottom > PAGE_HEIGHT_PX) {
      // If it's the first data row right after a section header + thead, push the section header instead so header isn't orphaned
      let targetEl = el;
      if (el.tagName === 'TR' && el.parentElement && el.parentElement.tagName === 'TBODY' && el === el.parentElement.firstElementChild) {
        const tbl = el.closest('table');
        const prevSec = tbl && tbl.previousElementSibling;
        if (prevSec && prevSec.classList.contains('prj-sec-hdr')) {
          targetEl = prevSec;
        }
      }
      const targetTop = targetEl.getBoundingClientRect().top - pageStartTop;
      const spacerH = Math.max(0, PAGE_HEIGHT_PX - targetTop + 14);
      const spacer = document.createElement('div');
      spacer.style.cssText = `height:${spacerH}px; width:100%; display:block;`;
      targetEl.parentNode.insertBefore(spacer, targetEl);

      // Reset pageStartTop to the newly pushed element's top
      pageStartTop = targetEl.getBoundingClientRect().top;
    }
  }
}

function createExportHostDom(titleText, innerHtml) {
  const downloadedBy = (APP.profile && APP.profile.name) ? APP.profile.name : 'Member';
  const dateNowStr = formatDateIN(todayIsoIN());

  const host = document.createElement('div');
  host.style.cssText = 'position:fixed; left:0; top:0; width:680px; margin:0; padding:0; z-index:-1; pointer-events:none; background:#FFFFFF;';
  host.innerHTML = `
    <div id="pdfRenderRoot" style="width:680px; background:#FFFFFF; color:#18181B; font-family:'Plus Jakarta Sans',sans-serif; padding:20px; box-sizing:border-box;">
      <style>
        #pdfRenderRoot .rep-banner { background:linear-gradient(135deg,#680D28 0%,#9E1F3B 60%,#C97A16 100%); color:#FFF; border-radius:12px; padding:14px 18px; margin-bottom:14px; display:flex; justify-content:space-between; align-items:center; }
        #pdfRenderRoot .rep-banner h1 { margin:0; font-size:18px; font-weight:800; }
        #pdfRenderRoot .rep-banner .sub-b { font-size:11px; opacity:0.92; font-weight:700; margin-top:2px; }
        #pdfRenderRoot .rep-meta-r { text-align:right; font-size:11px; line-height:1.45; }
        #pdfRenderRoot .prj-sec-hdr { background:#FFF8F1; border:1px solid #EBD9C5; border-bottom:none; border-radius:8px 8px 0 0; padding:7px 10px; display:flex; justify-content:space-between; align-items:center; font-size:11.5px; color:#881337; }
        #pdfRenderRoot .sum-strip { display:grid; grid-template-columns:repeat(3,1fr); gap:8px; margin-bottom:12px; }
        #pdfRenderRoot .sum-cell { background:#FFF8F1; border:1px solid #EBD9C5; border-radius:9px; padding:8px 11px; }
        #pdfRenderRoot .sum-cell span { display:block; font-size:10.5px; color:#5B6270; font-weight:700; }
        #pdfRenderRoot .sum-cell b { font-size:14px; font-weight:800; color:#18181B; }
        #pdfRenderRoot .sum-cell b.ok, #pdfRenderRoot .ok { color:#15803D; }
        #pdfRenderRoot .sum-cell b.due, #pdfRenderRoot .due { color:#DC2626; }
        #pdfRenderRoot table { width:100%; border-collapse:collapse; font-size:11.5px; border:1px solid #E4DFD7; }
        #pdfRenderRoot th { background:#FAF8F5; color:#5B6270; font-weight:800; text-align:left; padding:7px 9px; border-bottom:1.5px solid #E4DFD7; }
        #pdfRenderRoot td { padding:7px 9px; border-bottom:1px solid #EFECE6; vertical-align:middle; line-height:1.35; }
        #pdfRenderRoot .tot-row td { background:#FFF8F1; border-top:1.5px solid #881337; }
        #pdfRenderRoot .num { text-align:right; font-variant-numeric:tabular-nums; }
        #pdfRenderRoot .nowrap { white-space:nowrap; }
        #pdfRenderRoot .c-num { color:#5B6270; font-weight:700; width:24px; }
        #pdfRenderRoot .sub-note { font-size:10px; color:#5B6270; margin-top:1px; }
        #pdfRenderRoot .empty-line { text-align:center; color:#5B6270; padding:14px; }
      </style>
      <div class="rep-banner">
        <div>
          <h1>${esc(titleText)}</h1>
          <div class="sub-b">${esc(APP.appName || 'Vivah 2027')} · 05 May 2027</div>
        </div>
        <div class="rep-meta-r">
          <div><b>Date:</b> ${esc(dateNowStr)}</div>
          <div><b>Downloaded by:</b> ${esc(downloadedBy)}</div>
        </div>
      </div>
      ${innerHtml}
    </div>
  `;
  document.body.appendChild(host);
  return host;
}

async function runExport(format) {
  const meta = EXPORT_TYPES.find(x => x.id === EXPORT_STATE.selectedType) || EXPORT_TYPES[0];
  const btn = document.getElementById(format === 'pdf' ? 'expPdfBtn' : 'expImgBtn');
  setBtnBusy(btn, true, format === 'pdf' ? 'PDF...' : 'Image...');
  showExportBusyOverlay(format === 'pdf' ? 'PDF Report ban raha hai...' : 'Image Report ban rahi hai...');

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

    if (format === 'pdf') {
      // Pre-align rows cleanly to A4 page boundaries so zero lines ever get sliced
      insertCleanA4PageBreaks(rootEl);

      const blob = await html2pdf().set({
        margin: [8, 8, 8, 8],
        filename: `${meta.id}_${stamp}.pdf`,
        image: { type: 'jpeg', quality: 0.96 },
        html2canvas: { scale: 2, x: 0, y: 0, scrollX: 0, scrollY: 0, width: 680, windowWidth: 680, useCORS: true, logging: false, backgroundColor: '#FFFFFF' },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
      }).from(rootEl).outputPdf('blob');
      host.remove();
      host = null;
      triggerBlobDownload(blob, `Vivah2027_${meta.id}_${stamp}.pdf`);
      showToast('PDF download ho gaya');
    } else {
      const canvas = await html2pdf().set({
        html2canvas: { scale: 2, x: 0, y: 0, scrollX: 0, scrollY: 0, width: 680, windowWidth: 680, useCORS: true, logging: false, backgroundColor: '#FFFFFF' }
      }).from(rootEl).toCanvas().get('canvas');
      const pngBlob = await new Promise(res => canvas.toBlob(b => res(b), 'image/png'));
      host.remove();
      host = null;
      if (pngBlob) {
        triggerBlobDownload(pngBlob, `Vivah2027_${meta.id}_${stamp}.png`);
        showToast('Image download ho gayi');
      }
    }
  } catch (e) {
    if (host) host.remove();
    showToast('Export fail ho gaya');
  } finally {
    hideExportBusyOverlay();
    setBtnBusy(btn, false);
  }
}

function toggleExportWorkType(wt) {
  if (!Array.isArray(EXPORT_STATE.selectedWorkTypes)) {
    EXPORT_STATE.selectedWorkTypes = ['Booking', 'Shopping', 'Ghar', ''];
  }
  const idx = EXPORT_STATE.selectedWorkTypes.indexOf(wt);
  if (idx >= 0) EXPORT_STATE.selectedWorkTypes.splice(idx, 1);
  else EXPORT_STATE.selectedWorkTypes.push(wt);
}

function buildCleanExportFilterBody(preselectedWt) {
  const allWt = ['Booking', 'Shopping', 'Ghar', ''];
  EXPORT_STATE.selectedWorkTypes = preselectedWt && preselectedWt !== 'all' ? [preselectedWt] : allWt.slice();
  const isWtChecked = w => EXPORT_STATE.selectedWorkTypes.includes(w);

  return `
    <label class="modal-lbl">Status Filter</label>
    <div style="display:flex; flex-wrap:wrap; gap:6px; margin-bottom:10px;">
      <label class="exp-pill-chk">
        <input type="checkbox" ${EXPORT_STATE.includePending ? 'checked' : ''}
          onchange="updateExportState('includePending', this.checked)" />
        <span>Pending</span>
      </label>
      <label class="exp-pill-chk">
        <input type="checkbox" ${EXPORT_STATE.includeTodo ? 'checked' : ''}
          onchange="updateExportState('includeTodo', this.checked)" />
        <span>To Do</span>
      </label>
      <label class="exp-pill-chk">
        <input type="checkbox" ${EXPORT_STATE.includeDone ? 'checked' : ''}
          onchange="updateExportState('includeDone', this.checked)" />
        <span>Done</span>
      </label>
    </div>

    <label class="modal-lbl">Category Filter</label>
    <div style="display:flex; flex-wrap:wrap; gap:6px; margin-bottom:10px;">
      <label class="exp-pill-chk">
        <input type="checkbox" ${isWtChecked('Booking') ? 'checked' : ''}
          onchange="toggleExportWorkType('Booking')" />
        <span>Booking</span>
      </label>
      <label class="exp-pill-chk">
        <input type="checkbox" ${isWtChecked('Shopping') ? 'checked' : ''}
          onchange="toggleExportWorkType('Shopping')" />
        <span>Shopping</span>
      </label>
      <label class="exp-pill-chk">
        <input type="checkbox" ${isWtChecked('Ghar') ? 'checked' : ''}
          onchange="toggleExportWorkType('Ghar')" />
        <span>Ghar Taiyari</span>
      </label>
      <label class="exp-pill-chk">
        <input type="checkbox" ${isWtChecked('') ? 'checked' : ''}
          onchange="toggleExportWorkType('')" />
        <span>General</span>
      </label>
    </div>

    <div style="display:flex; flex-direction:column; gap:6px; margin-bottom:12px;">
      <label class="exp-chk-row">
        <input type="checkbox" ${EXPORT_STATE.includeCategoryCol ? 'checked' : ''}
          onchange="updateExportState('includeCategoryCol', this.checked)" />
        <span>Category column table mein dikhayein</span>
      </label>
      <label class="exp-chk-row">
        <input type="checkbox" ${EXPORT_STATE.includeMoneyCols ? 'checked' : ''}
          onchange="updateExportState('includeMoneyCols', this.checked)" />
        <span>Hisaab (Tay / Diya / Baaki) columns</span>
      </label>
      <label class="exp-chk-row">
        <input type="checkbox" ${EXPORT_STATE.includeChecklist ? 'checked' : ''}
          onchange="updateExportState('includeChecklist', this.checked)" />
        <span>Sub-tasks (Decided amount ke saath)</span>
      </label>
      <label class="exp-chk-row">
        <input type="checkbox" ${EXPORT_STATE.includeReceiptThumb ? 'checked' : ''}
          onchange="updateExportState('includeReceiptThumb', this.checked)" />
        <span>Attached Parchi (Square Box Preview)</span>
      </label>
    </div>
  `;
}

function openProjectExportDialog(pid) {
  const prj = (APP.projects || []).find(p => p.project_id === pid);
  if (!prj) return;
  EXPORT_STATE.selectedProjects = [pid];
  const curPrjWt = typeof PRJ_WORK_TYPE !== 'undefined' ? PRJ_WORK_TYPE : 'all';

  openModal(`
    <div class="inv-modal-head">
      <h3 class="modal-title" style="margin:0;">Export: ${esc(prj.naam)}</h3>
      <button type="button" class="inv-modal-close" onclick="closeModal()">✕</button>
    </div>
    ${buildCleanExportFilterBody(curPrjWt)}
    <div class="paise-grid">
      <button type="button" class="btn-primary" onclick="closeModal(); EXPORT_STATE.selectedType='full'; runExport('pdf')">PDF Report</button>
      <button type="button" class="btn-ghost" onclick="closeModal(); EXPORT_STATE.selectedType='full'; runExport('image')">Image (PNG)</button>
    </div>
  `);
}

function openKaamTabExportDialog() {
  const curWt = typeof KAAM_WORK_TYPE !== 'undefined' ? KAAM_WORK_TYPE : 'all';
  EXPORT_STATE.selectedProjects = [];

  openModal(`
    <div class="inv-modal-head">
      <h3 class="modal-title" style="margin:0;">Export Kaam List</h3>
      <button type="button" class="inv-modal-close" onclick="closeModal()">✕</button>
    </div>
    ${buildCleanExportFilterBody(curWt)}
    <div class="paise-grid">
      <button type="button" class="btn-primary" onclick="closeModal(); EXPORT_STATE.selectedType='task_hisaab'; runExport('pdf')">PDF Report</button>
      <button type="button" class="btn-ghost" onclick="closeModal(); EXPORT_STATE.selectedType='task_hisaab'; runExport('image')">Image (PNG)</button>
    </div>
  `);
}

function openTaskShareImageDialog(taskId) {
  const t = (APP.tasks || []).find(x => x.task_id === taskId);
  if (!t) return;
  openModal(`
    <div class="inv-modal-head">
      <h3 class="modal-title" style="margin:0;">Share Kaam Image</h3>
      <button type="button" class="inv-modal-close" onclick="closeModal()">✕</button>
    </div>
    <div class="task-sub" style="margin-bottom:10px;"><b>${esc(t.kaam)}</b> ki PNG image mein kya-kya dikhana hai:</div>

    <div style="display:flex; flex-direction:column; gap:6px; margin-bottom:14px;">
      <label class="exp-chk-row">
        <input id="shrTskSubChk" type="checkbox" checked />
        <span>Sub-Tasks list (${Array.isArray(t.checklist) ? t.checklist.length : 0})</span>
      </label>
      <label class="exp-chk-row">
        <input id="shrTskPayChk" type="checkbox" checked />
        <span>Hisaab (Tay / Diya / Baaki aur Bhugtan table)</span>
      </label>
      <label class="exp-chk-row">
        <input id="shrTskNoteChk" type="checkbox" ${t.note ? 'checked' : ''} />
        <span>Default Note</span>
      </label>
    </div>

    <button type="button" class="btn-primary" style="width:100%; padding:11px;"
      onclick="execShareTaskCustomImage('${esc(t.task_id)}')">Share / Download Image (PNG)</button>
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
  const stLbl = typeof stageDisplayLabel === 'function' ? stageDisplayLabel(taskStage(t)) : taskStage(t);
  const ownerNm = resolvePersonName(t.owner_id, t.owner_name) || 'Undecided';
  const dateTxt = t.tarikh ? (formatDayMon(t.tarikh) || formatDateIN(t.tarikh)) : 'Tarikh tay nahi';
  const budgetNum = t.budget != null && t.budget !== '' ? Number(t.budget) : 0;
  const paidNum = taskPaidSum(t.task_id);
  const baakiNum = Math.max(0, budgetNum - paidNum);
  const payList = (APP.payments || []).filter(p => p.task_id === t.task_id);
  const subList = Array.isArray(t.checklist) ? t.checklist : [];

  const subSectionHtml = incSub && subList.length ? `
    <div style="margin-top:10px; border:1px solid #E4DFD7; border-radius:8px; overflow:hidden;">
      <div style="background:#FAF8F5; padding:6px 10px; font-size:11px; font-weight:800; color:#5B6270; border-bottom:1px solid #E4DFD7;">Sub-Tasks (${subList.filter(x => x.done).length}/${subList.length})</div>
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

  const bodyHtml = `
    <div class="prj-sec-hdr">
      <div><b>${esc(t.kaam)}</b> (${esc(prj ? prj.naam : t.project_id)})</div>
      <div><b>${esc(stLbl)}</b> · ${esc(dateTxt)} · ${esc(ownerNm)}</div>
    </div>
    ${incNote && t.note ? `<div style="background:#FAF8F5; border:1px solid #E4DFD7; border-top:none; padding:8px 10px; font-size:11px;">${esc(t.note)}</div>` : ''}
    ${subSectionHtml}
    ${paySectionHtml}
  `;

  showExportBusyOverlay('Kaam Image taiyar ho rahi hai...');
  let host = null;
  try {
    await new Promise(r => setTimeout(r, 40));
    const html2pdf = await loadHtml2PdfLib();
    host = createExportHostDom('Kaam Vivaran', bodyHtml);
    const rootEl = host.querySelector('#pdfRenderRoot');
    const stamp = buildExportStamp();

    const canvas = await html2pdf().set({
      html2canvas: { scale: 2, x: 0, y: 0, scrollX: 0, scrollY: 0, width: 680, windowWidth: 680, useCORS: true, logging: false, backgroundColor: '#FFFFFF' }
    }).from(rootEl).toCanvas().get('canvas');
    const pngBlob = await new Promise(res => canvas.toBlob(b => res(b), 'image/png'));
    host.remove();
    host = null;

    if (pngBlob) {
      const fileName = `${t.task_id}_${stamp}.png`;
      if (navigator.share && navigator.canShare) {
        const fileObj = new File([pngBlob], fileName, { type: 'image/png' });
        if (navigator.canShare({ files: [fileObj] })) {
          await navigator.share({ files: [fileObj], title: t.kaam });
          return;
        }
      }
      triggerBlobDownload(pngBlob, fileName);
      showToast('Image download ho gayi');
    }
  } catch (e) {
    if (host) host.remove();
    showToast('Image share fail ho gaya');
  } finally {
    hideExportBusyOverlay();
  }
}
