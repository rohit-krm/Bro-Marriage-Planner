const EXPORT_STATE = {
  open: location.pathname.replace(/^\/+|\/+$/g, '') === 'export',
  selectedType: 'full',
  projectFilter: 'all',
  memberFilter: 'all',
  sortBy: 'amount_desc',
  onlyMoneyTasks: false,
  includePinnedNote: false
};

const EXPORT_TYPES = [
  {
    id: 'full',
    title: 'Sampoorna Vivah Report',
    sub: 'Har project ke andar uske sabhi kaam, hisaab aur kul yog'
  },
  {
    id: 'today_tasks',
    title: 'Aaj ka Kaam (Today)',
    sub: 'Aaj ki tarikh ke saare kaam, zimmedar aur bhugtan vivaran'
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
    sub: 'Jis kaam mein tay rakam hai unka Tay, Diya, Baaki aur sum'
  },
  {
    id: 'guests',
    title: 'Nimantran (Guest) List Report',
    sub: 'Poori atithi soochi aur card / WhatsApp status'
  },
  {
    id: 'hisaab',
    title: 'Bhugtan (Payments) Ledger',
    sub: 'Tarikh-wise saare len-den aur total kharch'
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
    EXPORT_STATE.selectedType = presetType;
    if (presetType === 'task_hisaab') EXPORT_STATE.onlyMoneyTasks = true;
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

function selectExportType(id) {
  EXPORT_STATE.selectedType = id;
  EXPORT_STATE.onlyMoneyTasks = id === 'task_hisaab';
  renderAll();
}

function setExportProjectFilter(pid) {
  EXPORT_STATE.projectFilter = pid || 'all';
}

function setExportMemberFilter(uid) {
  EXPORT_STATE.memberFilter = uid || 'all';
}

function setExportSortBy(val) {
  EXPORT_STATE.sortBy = val || 'amount_desc';
}

function toggleExportOnlyMoney(checked) {
  EXPORT_STATE.onlyMoneyTasks = Boolean(checked);
}

function toggleExportPinnedNote(checked) {
  EXPORT_STATE.includePinnedNote = Boolean(checked);
}

function renderExportPageView() {
  const sortedPrjs = typeof sortProjectsList === 'function' ? sortProjectsList(APP.projects || []) : (APP.projects || []);
  const prjOpts = sortedPrjs.map(p =>
    `<option value="${esc(p.project_id)}" ${EXPORT_STATE.projectFilter === p.project_id ? 'selected' : ''}>${esc(p.naam)}</option>`
  ).join('');

  const memOpts = (APP.members || []).map(m =>
    `<option value="${esc(m.id)}" ${EXPORT_STATE.memberFilter === m.id ? 'selected' : ''}>${esc(firstName(m.name))}</option>`
  ).join('');

  const showProjectFilter = ['full', 'today_tasks', 'week_tasks', 'member_tasks', 'prj_hisaab', 'task_hisaab', 'hisaab'].includes(EXPORT_STATE.selectedType);
  const showMemberFilter = ['member_tasks', 'today_tasks', 'week_tasks'].includes(EXPORT_STATE.selectedType);
  const showMoneyToggle = ['full', 'task_hisaab', 'today_tasks', 'week_tasks', 'member_tasks'].includes(EXPORT_STATE.selectedType);

  const optsHtml = EXPORT_TYPES.map(o => `
    <button type="button" class="exp-opt ${EXPORT_STATE.selectedType === o.id ? 'active' : ''}"
      data-exp-id="${o.id}" onclick="selectExportType('${o.id}')">
      <div class="exp-opt-top">
        <b>${esc(o.title)}</b>
        <span class="exp-chk">${EXPORT_STATE.selectedType === o.id ? '✓' : ''}</span>
      </div>
      <div class="exp-opt-sub">${esc(o.sub)}</div>
    </button>
  `).join('');

  return `
    <div class="ws-body">
      <div class="adm-wrap" style="padding-bottom:32px;">
        <div class="task-page-card" style="margin-bottom:12px;">
          <div class="modal-title" style="margin-bottom:6px;">1. Report ka Prakar Chunein</div>
          <div class="exp-opt-list">${optsHtml}</div>
        </div>

        <div class="task-page-card">
          <div class="modal-title" style="margin-bottom:8px;">2. Filter aur Options</div>

          <div class="paise-grid">
            ${showProjectFilter ? `
              <div>
                <label class="modal-lbl">Project</label>
                <select class="modal-sel" onchange="setExportProjectFilter(this.value)">
                  <option value="all" ${EXPORT_STATE.projectFilter === 'all' ? 'selected' : ''}>Sabhi Projects</option>
                  ${prjOpts}
                </select>
              </div>` : ''}

            ${showMemberFilter ? `
              <div>
                <label class="modal-lbl">Member (Zimmedar)</label>
                <select class="modal-sel" onchange="setExportMemberFilter(this.value)">
                  <option value="all" ${EXPORT_STATE.memberFilter === 'all' ? 'selected' : ''}>Sabhi Members (Categorized)</option>
                  ${memOpts}
                </select>
              </div>` : ''}

            <div>
              <label class="modal-lbl">Kram (Sort Order)</label>
              <select class="modal-sel" onchange="setExportSortBy(this.value)">
                <option value="amount_desc" ${EXPORT_STATE.sortBy === 'amount_desc' ? 'selected' : ''}>Rakam: Zyada se Kam</option>
                <option value="date_desc" ${EXPORT_STATE.sortBy === 'date_desc' ? 'selected' : ''}>Tarikh: Nayi pehle</option>
                <option value="date_asc" ${EXPORT_STATE.sortBy === 'date_asc' ? 'selected' : ''}>Tarikh: Purani pehle</option>
              </select>
            </div>
          </div>

          ${showMoneyToggle ? `
            <label style="display:flex; align-items:center; gap:8px; padding:8px 10px; border-radius:10px; background:#FAF8F5; border:1px solid var(--line); font-size:0.84rem; font-weight:700; cursor:pointer; margin-bottom:7px;">
              <input type="checkbox" ${EXPORT_STATE.onlyMoneyTasks ? 'checked' : ''}
                onchange="toggleExportOnlyMoney(this.checked)" style="accent-color:var(--accent); width:16px; height:16px;" />
              <span>Sirf paise wale kaam (jisme Tay rakam hai)</span>
            </label>
          ` : ''}

          <label style="display:flex; align-items:center; gap:8px; padding:8px 10px; border-radius:10px; background:#FAF8F5; border:1px solid var(--line); font-size:0.84rem; font-weight:700; cursor:pointer;">
            <input type="checkbox" ${EXPORT_STATE.includePinnedNote ? 'checked' : ''}
              onchange="toggleExportPinnedNote(this.checked)" style="accent-color:var(--accent); width:16px; height:16px;" />
            <span>Top Pinned Note ka short preview jodein (italic)</span>
          </label>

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
    if (mode === 'date_desc') {
      return String(b.tarikh || '0000-00-00').localeCompare(String(a.tarikh || '0000-00-00'));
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
  const clipped = raw.length > 65 ? raw.slice(0, 62) + '...' : raw;
  return `<div style="font-size:10.5px; font-style:italic; color:#6B7280; padding:4px 10px; background:#FFFDF9; border-left:1px solid #EBD9C5; border-right:1px solid #EBD9C5;">📌 ${esc(clipped)}</div>`;
}

function renderDetailedTasksTable(tasks, prjMap, showPrjCol) {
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

    return `
      <tr>
        <td class="c-num">${i + 1}</td>
        <td>
          <b>${esc(t.kaam)}</b>
          <div class="sub-note">${showPrjCol ? esc(prjMap[t.project_id] || '') + ' · ' : ''}${esc(dt)} · ${esc(who)} · ${esc(stLbl)}</div>
        </td>
        <td class="num nowrap">${tay > 0 ? formatINR(tay) : '—'}</td>
        <td class="num nowrap ok">${formatINR(diya)}</td>
        <td class="num nowrap ${baaki > 0 ? 'due' : ''}">${tay > 0 ? formatINR(baaki) : '—'}</td>
      </tr>
    `;
  }).join('');

  return `
    <table>
      <thead>
        <tr>
          <th style="width:26px;">#</th>
          <th>Kaam & Vivaran</th>
          <th class="num">Tay</th>
          <th class="num">Diya</th>
          <th class="num">Baaki</th>
        </tr>
      </thead>
      <tbody>${rows || '<tr><td colspan="5" class="empty-line">Koi kaam nahi mila.</td></tr>'}</tbody>
      ${tasks.length ? `
        <tfoot>
          <tr class="tot-row">
            <td colspan="2"><b>TOTAL (${tasks.length} Kaam)</b></td>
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
  const scopedProjects = EXPORT_STATE.projectFilter !== 'all'
    ? allSortedProjects.filter(p => p.project_id === EXPORT_STATE.projectFilter)
    : allSortedProjects;
  const scopedPids = new Set(scopedProjects.map(p => p.project_id));

  const filterTasksCommon = base => {
    let out = base.filter(t => taskStage(t) !== 'Archive' && scopedPids.has(t.project_id));
    if (EXPORT_STATE.memberFilter !== 'all') {
      out = out.filter(t => t.owner_id === EXPORT_STATE.memberFilter);
    }
    if (EXPORT_STATE.onlyMoneyTasks) {
      out = out.filter(t => t.budget != null && t.budget !== '' && Number(t.budget) > 0);
    }
    return sortExportTasks(out);
  };

  // Aaj ka Kaam (Today)
  if (type === 'today_tasks') {
    const today = todayIsoIN();
    const list = filterTasksCommon((APP.tasks || []).filter(t => String(t.tarikh || '').slice(0, 10) === today));
    return renderDetailedTasksTable(list, prjMap, true);
  }

  // Is Hafte ka Kaam (This Week)
  if (type === 'week_tasks') {
    const today = todayIsoIN();
    const end7 = addDaysIso(today, 7);
    const list = filterTasksCommon((APP.tasks || []).filter(t => {
      const d = String(t.tarikh || '').slice(0, 10);
      return d && d >= today && d <= end7;
    }));
    return renderDetailedTasksTable(list, prjMap, true);
  }

  // Member-Wise Categorized Kaam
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
      <div style="margin-bottom:14px; page-break-inside:avoid;">
        <div class="prj-sec-hdr">
          <div><b>👤 ${esc(who)}</b></div>
          <div>Kul Kaam: <b>${groups[who].length}</b></div>
        </div>
        ${renderDetailedTasksTable(groups[who], prjMap, true)}
      </div>
    `).join('');
  }

  // Project-Wise Hisaab Report
  if (type === 'prj_hisaab') {
    let sumTay = 0, sumDiya = 0, sumBaaki = 0;
    const prjRowsData = scopedProjects.map(p => ({ p, ...projectMoneyTotals(p.project_id) }));
    if (EXPORT_STATE.sortBy === 'amount_desc') prjRowsData.sort((a, b) => b.budget - a.budget);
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

  // Kaam-Wise Hisaab Report
  if (type === 'task_hisaab') {
    const sortedTasks = filterTasksCommon(APP.tasks || []);
    return renderDetailedTasksTable(sortedTasks, prjMap, true);
  }

  // Nimantran List Report (Compact Table — Privacy Protected, No Phone Numbers)
  if (type === 'guests') {
    const list = Array.isArray(APP.guests) ? APP.guests : [];
    const sentN = list.filter(g => g.status === 'Bheja gaya' || g.status === 'Confirm').length;
    const totalApprox = list.reduce((s, g) => s + (Number(g.approx_count) > 0 ? Math.round(Number(g.approx_count)) : 1), 0);
    const baakiN = Math.max(0, list.length - sentN);
    const rows = list.map((g, i) => {
      const sent = g.status === 'Bheja gaya' || g.status === 'Confirm';
      const approxN = Number(g.approx_count) > 0 ? Math.round(Number(g.approx_count)) : 1;
      return `
        <tr>
          <td class="c-num">${i + 1}</td>
          <td><b>${esc(g.guest_name)}</b></td>
          <td>${esc(g.city || '—')}</td>
          <td>${esc(g.route_batch || g.side || '—')}</td>
          <td class="num">~${approxN}</td>
          <td class="nowrap ${sent ? 'ok' : 'due'}"><b>${sent ? 'भेजा गया' : 'बाकी'}</b></td>
        </tr>
      `;
    }).join('');

    return `
      <div class="sum-strip" style="grid-template-columns:repeat(4,1fr);">
        <div class="sum-cell"><span>कुल परिवार</span><b>${list.length}</b></div>
        <div class="sum-cell"><span>अनुमानित लोग</span><b>~${totalApprox}</b></div>
        <div class="sum-cell"><span>भेजा गया</span><b class="ok">${sentN}</b></div>
        <div class="sum-cell"><span>बाकी</span><b class="due">${baakiN}</b></div>
      </div>
      <table>
        <thead>
          <tr>
            <th style="width:24px;">#</th>
            <th>अतिथि</th>
            <th>स्थान</th>
            <th>बैच / समूह</th>
            <th class="num">लोग</th>
            <th>कार्ड</th>
          </tr>
        </thead>
        <tbody>${rows || '<tr><td colspan="6" class="empty-line">कोई अतिथि दर्ज नहीं है।</td></tr>'}</tbody>
      </table>
    `;
  }

  // Bhugtan Ledger
  if (type === 'hisaab') {
    const pays = (APP.payments || [])
      .filter(p => EXPORT_STATE.projectFilter === 'all' || p.project_id === EXPORT_STATE.projectFilter)
      .slice()
      .sort((a, b) => {
        if (EXPORT_STATE.sortBy === 'amount_desc') return (Number(b.amount) || 0) - (Number(a.amount) || 0);
        if (EXPORT_STATE.sortBy === 'date_asc') return String(a.paid_on || '').localeCompare(String(b.paid_on || ''));
        return String(b.paid_on || '').localeCompare(String(a.paid_on || ''));
      });
    const sumPaid = pays.reduce((s, p) => s + (Number(p.amount) || 0), 0);

    const rows = pays.map((p, i) => {
      const by = resolvePersonName(p.paid_by, p.paid_by_name) || '—';
      const desc = p.task_id ? (taskMap[p.task_id] || p.task_id) : (p.paid_to || prjMap[p.project_id] || 'Kharch');
      return `
        <tr>
          <td class="c-num">${i + 1}</td>
          <td class="nowrap">${esc(formatDayMon(p.paid_on) || '—')}</td>
          <td><b>${esc(desc)}</b><div class="sub-note">${esc(prjMap[p.project_id] || '')}</div></td>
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

  // Sampoorna Report (Project-wise grouped tasks + optional Top Pinned Note italic preview)
  let grandTay = 0, grandDiya = 0, grandBaaki = 0;
  const sections = scopedProjects.map(p => {
    const m = projectMoneyTotals(p.project_id);
    grandTay += m.budget;
    grandDiya += m.paid;
    grandBaaki += m.baaki;

    let pTasks = (APP.tasks || []).filter(t => t.project_id === p.project_id && taskStage(t) !== 'Archive');
    if (EXPORT_STATE.onlyMoneyTasks) {
      pTasks = pTasks.filter(t => t.budget != null && t.budget !== '' && Number(t.budget) > 0);
    }
    pTasks = sortExportTasks(pTasks);

    return `
      <div style="margin-bottom:14px; page-break-inside:avoid;">
        <div class="prj-sec-hdr">
          <div><b>${esc(p.naam)}</b> <span style="font-weight:500; opacity:0.85;">(${esc(formatDayMon(p.tarikh) || 'No date')})</span></div>
          <div>Tay: <b>${formatINR(m.budget)}</b> · Diya: <b>${formatINR(m.paid)}</b> · Baaki: <b>${formatINR(m.baaki)}</b></div>
        </div>
        ${topPinnedNoteItalicHtml(p.project_id)}
        ${renderDetailedTasksTable(pTasks, prjMap, false)}
      </div>
    `;
  }).join('');

  return `
    <div class="sum-strip">
      <div class="sum-cell"><span>Grand Tay</span><b>${formatINR(grandTay)}</b></div>
      <div class="sum-cell"><span>Grand Diya</span><b class="ok">${formatINR(grandDiya)}</b></div>
      <div class="sum-cell"><span>Grand Baaki</span><b class="due">${formatINR(grandBaaki)}</b></div>
    </div>
    ${sections || '<div class="empty-line">Koi project nahi mila.</div>'}
  `;
}

function createExportHostDom(titleText, innerHtml) {
  const downloadedBy = (APP.profile && APP.profile.name) ? APP.profile.name : 'Member';
  const dateNowStr = formatDateIN(todayIsoIN());

  const host = document.createElement('div');
  host.style.cssText = 'position:fixed; left:0; top:0; width:680px; margin:0; padding:0; z-index:-1; pointer-events:none; background:#FFFFFF;';
  host.innerHTML = `
    <div id="pdfRenderRoot" style="width:680px; background:#FFFFFF; color:#18181B; font-family:'Plus Jakarta Sans',sans-serif; padding:22px; box-sizing:border-box;">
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
        #pdfRenderRoot td { padding:7px 9px; border-bottom:1px solid #EFECE6; vertical-align:top; }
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

function openSingleTaskExportModal(taskId) {
  const t = (APP.tasks || []).find(x => x.task_id === taskId);
  if (!t) return;
  openModal(`
    <div class="inv-modal-head">
      <h3 class="modal-title" style="margin:0;">Task Export</h3>
      <button type="button" class="inv-modal-close" onclick="closeModal()">✕</button>
    </div>
    <div class="task-sub" style="margin-bottom:12px;"><b>${esc(t.kaam)}</b> ki poori detail (tarikh, zimmedar aur bhugtan) download karein:</div>
    <div class="paise-grid">
      <button type="button" class="btn-primary" onclick="closeModal(); runSingleTaskExport('${esc(t.task_id)}', 'pdf')">📄 PDF</button>
      <button type="button" class="btn-ghost" onclick="closeModal(); runSingleTaskExport('${esc(t.task_id)}', 'image')">🖼️ Image (PNG)</button>
    </div>
  `);
}

async function runSingleTaskExport(taskId, format) {
  const t = (APP.tasks || []).find(x => x.task_id === taskId);
  if (!t) return;
  const prj = (APP.projects || []).find(p => p.project_id === t.project_id);
  const stLbl = typeof stageDisplayLabel === 'function' ? stageDisplayLabel(taskStage(t)) : taskStage(t);
  const ownerNm = resolvePersonName(t.owner_id, t.owner_name) || 'Undecided';
  const dateTxt = t.tarikh ? (formatDayMon(t.tarikh) || formatDateIN(t.tarikh)) : 'Tarikh tay nahi';
  const budgetNum = t.budget != null && t.budget !== '' ? Number(t.budget) : 0;
  const paidNum = taskPaidSum(t.task_id);
  const baakiNum = Math.max(0, budgetNum - paidNum);
  const payList = (APP.payments || []).filter(p => p.task_id === t.task_id);
  const files = typeof projectFilesFor === 'function' ? projectFilesFor(t.project_id, t.task_id) : [];

  const payRows = payList.map((p, i) => `
    <tr>
      <td class="c-num">${i + 1}</td>
      <td class="nowrap">${esc(formatDayMon(p.paid_on) || formatDateIN(p.paid_on) || '—')}</td>
      <td>${esc(resolvePersonName(p.paid_by, p.paid_by_name) || '—')}${p.paid_to ? ' → ' + esc(p.paid_to) : ''}</td>
      <td class="num nowrap ok">${formatINR(p.amount)}</td>
    </tr>
  `).join('');

  const bodyHtml = `
    <div class="prj-sec-hdr">
      <div><b>${esc(t.kaam)}</b> (${esc(prj ? prj.naam : t.project_id)})</div>
      <div><b>${esc(stLbl)}</b> · 📅 ${esc(dateTxt)} · 👤 ${esc(ownerNm)}</div>
    </div>
    ${t.note ? `<div style="background:#FAF8F5; border:1px solid #E4DFD7; border-top:none; padding:8px 10px; font-size:11px;">${esc(t.note)}</div>` : ''}
    <div class="sum-strip" style="margin-top:10px; grid-template-columns:repeat(4,1fr);">
      <div class="sum-cell"><span>Tay</span><b>${formatINR(budgetNum)}</b></div>
      <div class="sum-cell"><span>Diya</span><b class="ok">${formatINR(paidNum)}</b></div>
      <div class="sum-cell"><span>Baaki</span><b class="due">${formatINR(baakiNum)}</b></div>
      <div class="sum-cell"><span>Parchiyan</span><b>${files.length}</b></div>
    </div>
    <table>
      <thead>
        <tr>
          <th style="width:26px;">#</th>
          <th>Tarikh</th>
          <th>Kisne / Kisko</th>
          <th class="num">Rakam</th>
        </tr>
      </thead>
      <tbody>${payRows || '<tr><td colspan="4" class="empty-line">Is kaam mein koi bhugtan darj nahi hai.</td></tr>'}</tbody>
    </table>
  `;

  showExportBusyOverlay(format === 'pdf' ? 'Task PDF ban raha hai...' : 'Task Image ban rahi hai...');
  let host = null;
  try {
    await new Promise(r => setTimeout(r, 40));
    const html2pdf = await loadHtml2PdfLib();
    host = createExportHostDom('Kaam Vivaran Report', bodyHtml);
    const rootEl = host.querySelector('#pdfRenderRoot');
    const stamp = buildExportStamp();

    if (format === 'pdf') {
      const blob = await html2pdf().set({
        margin: [8, 8, 8, 8],
        filename: `${t.task_id}_${stamp}.pdf`,
        image: { type: 'jpeg', quality: 0.96 },
        html2canvas: { scale: 2, x: 0, y: 0, scrollX: 0, scrollY: 0, width: 680, windowWidth: 680, useCORS: true, logging: false, backgroundColor: '#FFFFFF' },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
      }).from(rootEl).outputPdf('blob');
      host.remove();
      host = null;
      triggerBlobDownload(blob, `${t.task_id}_${stamp}.pdf`);
      showToast('Task PDF download ho gaya');
    } else {
      const canvas = await html2pdf().set({
        html2canvas: { scale: 2, x: 0, y: 0, scrollX: 0, scrollY: 0, width: 680, windowWidth: 680, useCORS: true, logging: false, backgroundColor: '#FFFFFF' }
      }).from(rootEl).toCanvas().get('canvas');
      const pngBlob = await new Promise(res => canvas.toBlob(b => res(b), 'image/png'));
      host.remove();
      host = null;
      if (pngBlob) {
        triggerBlobDownload(pngBlob, `${t.task_id}_${stamp}.png`);
        showToast('Task Image download ho gayi');
      }
    }
  } catch (e) {
    if (host) host.remove();
    showToast('Export fail ho gaya');
  } finally {
    hideExportBusyOverlay();
  }
}
