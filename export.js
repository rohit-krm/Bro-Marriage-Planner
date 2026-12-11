const EXPORT_STATE = {
  open: location.pathname.replace(/^\/+|\/+$/g, '') === 'export',
  selectedType: 'full',
  projectFilter: 'all', // 'all' or specific project_id
  sortBy: 'amount_desc', // 'amount_desc' | 'date_desc' | 'date_asc'
  onlyMoneyTasks: true
};

const EXPORT_TYPES = [
  {
    id: 'full',
    title: 'Sampoorna Vivah Report',
    sub: 'Har project ke andar uske sabhi kaam, hisaab aur kul yog'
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
    sub: 'Samuh-wise poori atithi soochi aur card/WA status'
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

  if (presetType) EXPORT_STATE.selectedType = presetType;
  EXPORT_STATE.open = true;
  if (pushUrl && location.pathname !== '/export') {
    history.pushState({ exportPage: true }, '', '/export');
  }
  if (typeof ensureGuestsLoaded === 'function') {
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
  if (id === 'task_hisaab') EXPORT_STATE.onlyMoneyTasks = true;
  renderAll();
}

function setExportProjectFilter(pid) {
  EXPORT_STATE.projectFilter = pid || 'all';
}

function setExportSortBy(val) {
  EXPORT_STATE.sortBy = val || 'amount_desc';
}

function toggleExportOnlyMoney(checked) {
  EXPORT_STATE.onlyMoneyTasks = Boolean(checked);
}

function renderExportPageView() {
  const sortedPrjs = typeof sortProjectsList === 'function' ? sortProjectsList(APP.projects || []) : (APP.projects || []);
  const prjOpts = sortedPrjs.map(p =>
    `<option value="${esc(p.project_id)}" ${EXPORT_STATE.projectFilter === p.project_id ? 'selected' : ''}>${esc(p.naam)}</option>`
  ).join('');

  const showProjectFilter = ['full', 'prj_hisaab', 'task_hisaab', 'hisaab'].includes(EXPORT_STATE.selectedType);
  const showMoneyToggle = ['full', 'task_hisaab'].includes(EXPORT_STATE.selectedType);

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
          <div class="modal-title" style="margin-bottom:8px;">2. Filter aur Kram (Controls)</div>

          <div class="paise-grid">
            ${showProjectFilter ? `
              <div>
                <label class="modal-lbl">Project Chunein</label>
                <select class="modal-sel" onchange="setExportProjectFilter(this.value)">
                  <option value="all" ${EXPORT_STATE.projectFilter === 'all' ? 'selected' : ''}>Sabhi Projects (All)</option>
                  ${prjOpts}
                </select>
              </div>` : ''}

            <div>
              <label class="modal-lbl">Kram (Sort Order)</label>
              <select class="modal-sel" onchange="setExportSortBy(this.value)">
                <option value="amount_desc" ${EXPORT_STATE.sortBy === 'amount_desc' ? 'selected' : ''}>Rakam: Zyada se Kam (Desc)</option>
                <option value="date_desc" ${EXPORT_STATE.sortBy === 'date_desc' ? 'selected' : ''}>Tarikh: Nayi pehle (Desc)</option>
                <option value="date_asc" ${EXPORT_STATE.sortBy === 'date_asc' ? 'selected' : ''}>Tarikh: Purani pehle (Asc)</option>
              </select>
            </div>
          </div>

          ${showMoneyToggle ? `
            <label style="display:flex; align-items:center; gap:8px; padding:8px 10px; border-radius:10px; background:#FAF8F5; border:1px solid var(--line); font-size:0.84rem; font-weight:700; cursor:pointer; margin-top:2px;">
              <input type="checkbox" ${EXPORT_STATE.onlyMoneyTasks ? 'checked' : ''}
                onchange="toggleExportOnlyMoney(this.checked)" style="accent-color:var(--accent); width:16px; height:16px;" />
              <span>Sirf paise wale kaam dikhayein (jisme Tay rakam hai)</span>
            </label>
          ` : ''}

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

  // 1. Project-Wise Hisaab Report
  if (type === 'prj_hisaab') {
    let sumTay = 0, sumDiya = 0, sumBaaki = 0;
    const prjRowsData = scopedProjects.map(p => {
      const m = projectMoneyTotals(p.project_id);
      return { p, ...m };
    });
    if (EXPORT_STATE.sortBy === 'amount_desc') {
      prjRowsData.sort((a, b) => b.budget - a.budget);
    } else if (EXPORT_STATE.sortBy === 'date_desc') {
      prjRowsData.sort((a, b) => String(b.p.tarikh || '').localeCompare(String(a.p.tarikh || '')));
    }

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

  // 2. Kaam-Wise Hisaab Report (Only tasks with Tay rakam > 0, sorted descending)
  if (type === 'task_hisaab') {
    let tasksPool = (APP.tasks || []).filter(t => taskStage(t) !== 'Archive' && scopedPids.has(t.project_id));
    if (EXPORT_STATE.onlyMoneyTasks) {
      tasksPool = tasksPool.filter(t => t.budget != null && t.budget !== '' && Number(t.budget) > 0);
    }
    const sortedTasks = sortExportTasks(tasksPool);

    let sumTay = 0, sumDiya = 0, sumBaaki = 0;
    const rows = sortedTasks.map((t, i) => {
      const tay = t.budget != null && t.budget !== '' ? (Number(t.budget) || 0) : 0;
      const diya = taskPaidSum(t.task_id);
      const baaki = Math.max(0, tay - diya);
      sumTay += tay;
      sumDiya += diya;
      sumBaaki += baaki;
      const stLbl = typeof stageDisplayLabel === 'function' ? stageDisplayLabel(taskStage(t)) : taskStage(t);
      const dt = formatDayMon(t.tarikh);
      return `
        <tr>
          <td class="c-num">${i + 1}</td>
          <td><b>${esc(t.kaam)}</b><div class="sub-note">${esc(prjMap[t.project_id] || t.project_id)}${dt ? ' · ' + esc(dt) : ''} · ${esc(stLbl)}</div></td>
          <td class="num nowrap">${formatINR(tay)}</td>
          <td class="num nowrap ok">${formatINR(diya)}</td>
          <td class="num nowrap ${baaki > 0 ? 'due' : ''}">${formatINR(baaki)}</td>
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
            <th>Kaam (Project)</th>
            <th class="num">Tay</th>
            <th class="num">Diya</th>
            <th class="num">Baaki</th>
          </tr>
        </thead>
        <tbody>${rows || '<tr><td colspan="5" class="empty-line">Koi paise wala kaam nahi mila.</td></tr>'}</tbody>
        <tfoot>
          <tr class="tot-row">
            <td colspan="2"><b>TOTAL (${sortedTasks.length} Kaam)</b></td>
            <td class="num nowrap"><b>${formatINR(sumTay)}</b></td>
            <td class="num nowrap ok"><b>${formatINR(sumDiya)}</b></td>
            <td class="num nowrap due"><b>${formatINR(sumBaaki)}</b></td>
          </tr>
        </tfoot>
      </table>
    `;
  }

  // 3. Nimantran List Report
  if (type === 'guests') {
    const list = Array.isArray(APP.guests) ? APP.guests : [];
    const sentN = list.filter(g => g.status === 'Bheja gaya' || g.status === 'Confirm').length;
    const baakiN = list.length - sentN;
    const rows = list.map((g, i) => {
      const by = resolvePersonName(g.given_by, g.given_by_name) || '—';
      const sent = g.status === 'Bheja gaya' || g.status === 'Confirm';
      return `
        <tr>
          <td class="c-num">${i + 1}</td>
          <td><b>${esc(g.guest_name)}</b></td>
          <td>${esc([g.city, g.side].filter(Boolean).join(' · ') || '—')}</td>
          <td>${esc(by)}</td>
          <td class="nowrap ${sent ? 'ok' : 'due'}"><b>${sent ? 'Bheja gaya' : 'Baaki'}</b></td>
        </tr>
      `;
    }).join('');

    return `
      <div class="sum-strip">
        <div class="sum-cell"><span>Kul Atithi</span><b>${list.length}</b></div>
        <div class="sum-cell"><span>Bheja gaya</span><b class="ok">${sentN}</b></div>
        <div class="sum-cell"><span>Baaki</span><b class="due">${baakiN}</b></div>
      </div>
      <table>
        <thead>
          <tr>
            <th style="width:28px;">#</th>
            <th>Atithi ka Naam</th>
            <th>Shahar / Samooh</th>
            <th>Zimmedar</th>
            <th>Card Status</th>
          </tr>
        </thead>
        <tbody>${rows || '<tr><td colspan="5" class="empty-line">Koi atithi darj nahi hai.</td></tr>'}</tbody>
      </table>
    `;
  }

  // 4. Bhugtan Ledger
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

  // 5. Sampoorna Report: Project-wise grouped tasks with complete breakdown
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

    const tRows = pTasks.map((t, i) => {
      const tay = t.budget != null && t.budget !== '' ? (Number(t.budget) || 0) : 0;
      const diya = taskPaidSum(t.task_id);
      const baaki = Math.max(0, tay - diya);
      const who = resolvePersonName(t.owner_id, t.owner_name) || 'Undecided';
      const stLbl = typeof stageDisplayLabel === 'function' ? stageDisplayLabel(taskStage(t)) : taskStage(t);
      return `
        <tr>
          <td class="c-num">${i + 1}</td>
          <td><b>${esc(t.kaam)}</b><div class="sub-note">${esc(formatDayMon(t.tarikh) || '—')} · ${esc(who)} · ${esc(stLbl)}</div></td>
          <td class="num nowrap">${tay > 0 ? formatINR(tay) : '—'}</td>
          <td class="num nowrap ok">${diya > 0 ? formatINR(diya) : '₹0'}</td>
          <td class="num nowrap ${baaki > 0 ? 'due' : ''}">${tay > 0 ? formatINR(baaki) : '—'}</td>
        </tr>
      `;
    }).join('');

    return `
      <div style="margin-bottom:14px; page-break-inside:avoid;">
        <div class="prj-sec-hdr">
          <div><b>${esc(p.naam)}</b> <span style="font-weight:500; opacity:0.85;">(${esc(formatDayMon(p.tarikh) || 'No date')})</span></div>
          <div>Tay: <b>${formatINR(m.budget)}</b> · Diya: <b>${formatINR(m.paid)}</b> · Baaki: <b>${formatINR(m.baaki)}</b></div>
        </div>
        <table>
          <thead>
            <tr>
              <th style="width:26px;">#</th>
              <th>Kaam & Zimmedar</th>
              <th class="num">Tay</th>
              <th class="num">Diya</th>
              <th class="num">Baaki</th>
            </tr>
          </thead>
          <tbody>${tRows || '<tr><td colspan="5" class="empty-line">Is filter mein koi kaam nahi.</td></tr>'}</tbody>
        </table>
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
  setBtnBusy(btn, true, format === 'pdf' ? 'PDF ban raha hai...' : 'Image ban rahi hai...');

  let host = null;
  try {
    const html2pdf = await loadHtml2PdfLib();
    if (meta.id === 'guests' && typeof ensureGuestsLoaded === 'function') {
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
    setBtnBusy(btn, false);
  }
}
