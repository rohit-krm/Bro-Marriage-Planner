const EXPORT_STATE = {
  scope: 'all_projects', // 'all_projects' | 'single_project' | 'kaam_only' | 'hisaab_only'
  projectId: '',
  progress: 0,
  statusText: '',
  busy: false,
  lastBlobUrl: '',
  lastFileName: '',
  lastKind: '' // 'pdf' | 'png'
};

let _expSmoothTimer = null;

function stopExportSmoothTimer() {
  if (_expSmoothTimer) {
    clearInterval(_expSmoothTimer);
    _expSmoothTimer = null;
  }
}

function revokeLastExportUrl() {
  if (EXPORT_STATE.lastBlobUrl) {
    try { URL.revokeObjectURL(EXPORT_STATE.lastBlobUrl); } catch (e) {}
    EXPORT_STATE.lastBlobUrl = '';
  }
}

function buildExportStamp() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST,
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  }).formatToParts(new Date());
  const get = t => (parts.find(p => p.type === t) || {}).value || '00';
  return `${get('day')}${get('month')}_${get('hour')}${get('minute')}${get('second')}`;
}

function openExportModal() {
  if (APP.authState !== 'ready') return;
  stopExportSmoothTimer();
  revokeLastExportUrl();
  EXPORT_STATE.progress = 0;
  EXPORT_STATE.statusText = '';
  EXPORT_STATE.busy = false;
  EXPORT_STATE.lastFileName = '';
  EXPORT_STATE.lastKind = '';

  if (!EXPORT_STATE.projectId && APP.projectId) {
    EXPORT_STATE.scope = 'single_project';
    EXPORT_STATE.projectId = APP.projectId;
  } else if (!EXPORT_STATE.projectId && APP.projects.length) {
    EXPORT_STATE.projectId = APP.projects[0].project_id;
  }
  renderExportModal();
}

function setExportScope(scope) {
  if (EXPORT_STATE.busy) return;
  stopExportSmoothTimer();
  revokeLastExportUrl();
  EXPORT_STATE.scope = scope;
  EXPORT_STATE.progress = 0;
  EXPORT_STATE.statusText = '';
  renderExportModal();
}

function setExportProject(pid) {
  EXPORT_STATE.projectId = pid;
}

function paintExportProgress(pct, label) {
  EXPORT_STATE.progress = Math.min(100, Math.max(0, Math.round(pct)));
  if (label !== undefined) EXPORT_STATE.statusText = label;

  const box = document.getElementById('expProgBox');
  const fill = document.getElementById('expProgFill');
  const txt = document.getElementById('expProgTxt');
  const pctEl = document.getElementById('expProgPct');
  const spinEl = document.getElementById('expProgSpin');

  if (box) box.classList.remove('hidden');
  if (fill) {
    fill.style.transition = 'width 0.22s ease';
    fill.style.width = EXPORT_STATE.progress + '%';
  }
  if (txt) txt.innerText = EXPORT_STATE.statusText;
  if (pctEl) pctEl.innerText = EXPORT_STATE.progress + '%';
  if (spinEl) spinEl.classList.toggle('hidden', !EXPORT_STATE.busy);
}

function startSmoothProgressTo(targetPct, label) {
  stopExportSmoothTimer();
  if (label !== undefined) EXPORT_STATE.statusText = label;
  paintExportProgress(EXPORT_STATE.progress, EXPORT_STATE.statusText);

  _expSmoothTimer = setInterval(() => {
    if (EXPORT_STATE.progress >= targetPct) {
      stopExportSmoothTimer();
      return;
    }
    const step = Math.max(1, Math.ceil((targetPct - EXPORT_STATE.progress) / 6));
    paintExportProgress(Math.min(targetPct, EXPORT_STATE.progress + step));
  }, 90);
}

function openGeneratedExportFile() {
  if (!EXPORT_STATE.lastBlobUrl) return;
  window.open(EXPORT_STATE.lastBlobUrl, '_blank', 'noopener');
}

function triggerBlobDownload(blob, filename) {
  revokeLastExportUrl();
  const url = URL.createObjectURL(blob);
  EXPORT_STATE.lastBlobUrl = url;
  EXPORT_STATE.lastFileName = filename;

  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();

  try {
    window.open(url, '_blank', 'noopener');
  } catch (e) {}
}

function renderExportModal() {
  const sc = EXPORT_STATE.scope;
  const prjOpts = (APP.projects || []).map(p =>
    `<option value="${esc(p.project_id)}" ${p.project_id === EXPORT_STATE.projectId ? 'selected' : ''}>${esc(p.naam)}</option>`
  ).join('');

  const showProg = EXPORT_STATE.busy || EXPORT_STATE.progress > 0 || Boolean(EXPORT_STATE.lastBlobUrl);

  openModal(`
    <div class="inv-modal-head">
      <h3 class="modal-title" style="margin:0;">Report Export</h3>
      <button type="button" class="inv-modal-close" onclick="stopExportSmoothTimer(); closeModal()" aria-label="Close">✕</button>
    </div>

    <div class="exp-opt-list">
      <button type="button" class="exp-opt ${sc === 'all_projects' ? 'active' : ''}" onclick="setExportScope('all_projects')">
        <div class="exp-opt-top">
          <b>Sampoorna Report</b>
          <span>${sc === 'all_projects' ? '●' : '○'}</span>
        </div>
        <div class="exp-opt-sub">Sabhi projects ka compact summary</div>
      </button>

      <button type="button" class="exp-opt ${sc === 'single_project' ? 'active' : ''}" onclick="setExportScope('single_project')">
        <div class="exp-opt-top">
          <b>Project Report</b>
          <span>${sc === 'single_project' ? '●' : '○'}</span>
        </div>
        <div class="exp-opt-sub">Ek project ke kaam, hisaab aur parchi</div>
      </button>

      ${sc === 'single_project' ? `
        <select id="expPrjSel" class="modal-sel" style="margin:2px 0 4px;" onchange="setExportProject(this.value)">
          ${prjOpts || '<option value="">No project</option>'}
        </select>
      ` : ''}

      <button type="button" class="exp-opt ${sc === 'kaam_only' ? 'active' : ''}" onclick="setExportScope('kaam_only')">
        <div class="exp-opt-top">
          <b>Kaam Report</b>
          <span>${sc === 'kaam_only' ? '●' : '○'}</span>
        </div>
        <div class="exp-opt-sub">Date-wise sabhi pakka aur done kaam</div>
      </button>

      <button type="button" class="exp-opt ${sc === 'hisaab_only' ? 'active' : ''}" onclick="setExportScope('hisaab_only')">
        <div class="exp-opt-top">
          <b>Hisaab Report</b>
          <span>${sc === 'hisaab_only' ? '●' : '○'}</span>
        </div>
        <div class="exp-opt-sub">Total budget, paid, baaki aur major kharch</div>
      </button>
    </div>

    <div id="expProgBox" class="${showProg ? '' : 'hidden'}" style="margin-top:12px; padding:10px 12px; border-radius:12px; background:#FAF8F5; border:1px solid var(--line);">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:6px;">
        <div style="display:flex; align-items:center; gap:7px; min-width:0;">
          <span id="expProgSpin" class="mini-spin ${EXPORT_STATE.busy ? '' : 'hidden'}" style="border-color:rgba(136,19,55,0.25); border-top-color:var(--accent);"></span>
          <span id="expProgTxt" style="font-size:0.8rem; font-weight:700; color:var(--ink); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${esc(EXPORT_STATE.statusText)}</span>
        </div>
        <div style="display:flex; align-items:center; gap:8px; flex-shrink:0;">
          <span id="expProgPct" style="font-size:0.8rem; font-weight:800; color:var(--accent); font-variant-numeric:tabular-nums;">${EXPORT_STATE.progress}%</span>
          ${EXPORT_STATE.lastBlobUrl && !EXPORT_STATE.busy
            ? `<button type="button" class="adm-save-btn" onclick="openGeneratedExportFile()">Open</button>`
            : ''}
        </div>
      </div>
      <div class="geo-track" style="height:8px;">
        <div id="expProgFill" class="geo-fill" style="width:${EXPORT_STATE.progress}%; transition:width 0.22s ease;"></div>
      </div>
    </div>

    <div class="modal-actions" style="justify-content:space-between; margin-top:14px;">
      <button type="button" class="btn-ghost" ${EXPORT_STATE.busy ? 'disabled' : ''}
        onclick="closeModal(); exportTasksCsv();">CSV</button>
      <div style="display:flex; gap:8px;">
        <button id="runImgExportBtn" type="button" class="btn-ghost" ${EXPORT_STATE.busy ? 'disabled' : ''}
          onclick="generateImageReport()">Image</button>
        <button id="runPdfExportBtn" type="button" class="btn-primary" ${EXPORT_STATE.busy ? 'disabled' : ''}
          onclick="generatePdfReport()">PDF</button>
      </div>
    </div>
  `);
}

function expShortText(str, max) {
  const clean = String(str || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  return clean.length > max ? clean.slice(0, max - 1) + '…' : clean;
}

function loadHtml2PdfLib() {
  if (window.html2pdf) return Promise.resolve(window.html2pdf);
  return new Promise((resolve, reject) => {
    const existing = document.getElementById('html2pdfCdnScript');
    if (existing) {
      existing.addEventListener('load', () => resolve(window.html2pdf));
      existing.addEventListener('error', reject);
      return;
    }
    const s = document.createElement('script');
    s.id = 'html2pdfCdnScript';
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js';
    s.onload = () => resolve(window.html2pdf);
    s.onerror = () => reject(new Error('PDF library failed'));
    document.head.appendChild(s);
  });
}

// 1. Compact Sampoorna Report
function buildSampoornaCompactHtml() {
  const projects = APP.projects || [];
  if (!projects.length) return '<div class="empty-line">Koi project nahi hai.</div>';

  const tot = overallMoneyTotals();
  const activeTasks = (APP.tasks || []).filter(t => taskStage(t) !== 'Archive');
  const pakkaTotal = activeTasks.filter(t => taskStage(t) === 'Pakka').length;
  const doneTotal = activeTasks.filter(t => taskStage(t) === 'Ho gaya').length;

  const cards = projects.map(prj => {
    const pid = prj.project_id;
    const tasks = activeTasks.filter(t => t.project_id === pid).slice().sort(compareByDateAsc);
    const pakka = tasks.filter(t => taskStage(t) === 'Pakka').length;
    const done = tasks.filter(t => taskStage(t) === 'Ho gaya').length;
    const raay = tasks.filter(t => taskStage(t) === 'Raay').length;
    const filesCnt = typeof projectFilesFor === 'function' ? projectFilesFor(pid).length : 0;
    const money = projectMoneyTotals(pid);
    const dt = formatDayMon(prj.tarikh);

    const keyTasks = tasks
      .filter(t => taskStage(t) === 'Pakka' || taskStage(t) === 'Ho gaya')
      .slice(0, 4)
      .map(t => {
        const who = resolvePersonName(t.owner_id, t.owner_name);
        const stMark = taskStage(t) === 'Ho gaya' ? '✓' : '•';
        return `<span class="mini-tag ${taskStage(t) === 'Ho gaya' ? 'done' : ''}">${stMark} ${esc(expShortText(t.kaam, 24))}${who ? ` (${esc(who)})` : ''}</span>`;
      }).join('');

    return `
      <div class="cmp-card keep-one-page">
        <div class="cmp-top">
          <div>
            <b>${esc(prj.naam)}</b>
            ${dt ? `<span class="cmp-dt">· ${esc(dt)}</span>` : ''}
          </div>
          <span class="prj-code">${esc(pid)}</span>
        </div>
        <div class="cmp-metrics">
          <span>Kaam: <b>${tasks.length}</b> (Pakka ${pakka} · Done ${done}${raay ? ` · Raay ${raay}` : ''})</span>
          <span>Files: <b>${filesCnt}</b></span>
          <span>Tay: <b>${formatINR(money.budget)}</b></span>
          <span>Diya: <b class="ok">${formatINR(money.paid)}</b></span>
          <span>Baaki: <b class="due">${formatINR(money.baaki)}</b></span>
        </div>
        ${keyTasks ? `<div class="cmp-tags">${keyTasks}</div>` : ''}
      </div>
    `;
  }).join('');

  return `
    <div class="sum-strip" style="grid-template-columns:repeat(5,1fr); margin-bottom:12px;">
      <div class="sum-cell"><span>Projects</span><b>${projects.length}</b></div>
      <div class="sum-cell"><span>Pakka / Done</span><b>${pakkaTotal} / ${doneTotal}</b></div>
      <div class="sum-cell"><span>Total Tay</span><b>${formatINR(tot.budget)}</b></div>
      <div class="sum-cell"><span>Total Diya</span><b class="ok">${formatINR(tot.paid)}</b></div>
      <div class="sum-cell"><span>Total Baaki</span><b class="due">${formatINR(tot.baaki)}</b></div>
    </div>
    <div class="cmp-list">${cards}</div>
  `;
}

// 2. Single Project Detailed Report
function buildProjectSectionHtml(prj, forImage = false) {
  const pid = prj.project_id;
  const tasks = (APP.tasks || [])
    .filter(t => t.project_id === pid)
    .slice()
    .sort((a, b) => {
      const diff = stageOrder(taskStage(a)) - stageOrder(taskStage(b));
      return diff !== 0 ? diff : compareByDateAsc(a, b);
    });

  const taskIds = new Set(tasks.map(t => t.task_id));
  const payments = (APP.payments || [])
    .filter(p => p.project_id === pid || (p.task_id && taskIds.has(p.task_id)))
    .slice()
    .sort((a, b) => String(b.paid_on || '').localeCompare(String(a.paid_on || '')));

  const files = typeof projectFilesFor === 'function' ? projectFilesFor(pid) : [];
  const money = projectMoneyTotals(pid);

  const totalTasks = tasks.length;
  const pakkaCount = tasks.filter(t => taskStage(t) === 'Pakka').length;
  const doneCount = tasks.filter(t => taskStage(t) === 'Ho gaya').length;
  const raayCount = tasks.filter(t => taskStage(t) === 'Raay').length;

  const taskMap = {};
  tasks.forEach(t => { taskMap[t.task_id] = t.kaam; });

  const taskRows = tasks.map((t, i) => {
    const st = taskStage(t);
    const dt = formatDayMon(t.tarikh) || '—';
    const who = resolvePersonName(t.owner_id, t.owner_name) || '—';
    const hasB = t.budget != null && t.budget !== '' && Number(t.budget) > 0;
    const paidT = taskPaidSum(t.task_id);
    const moneyTxt = hasB
      ? `${formatINR(paidT)} / ${formatINR(t.budget)}`
      : (paidT > 0 ? formatINR(paidT) : '—');
    const noteClip = expShortText(t.note, 40);
    const fCount = typeof projectFilesFor === 'function' ? projectFilesFor(pid, t.task_id).length : 0;

    return `
      <tr>
        <td class="c-num">${i + 1}</td>
        <td>
          <div class="t-main">${esc(t.kaam)}${fCount > 0 ? ` <span class="att-ic">(${fCount} file)</span>` : ''}</div>
          ${noteClip ? `<div class="t-note">${esc(noteClip)}</div>` : ''}
        </td>
        <td><span class="st-pill st-${st.toLowerCase().replace(/\s+/g, '')}">${esc(st)}</span></td>
        <td class="nowrap">${esc(dt)}</td>
        <td>${esc(who)}</td>
        <td class="num nowrap">${esc(moneyTxt)}</td>
      </tr>
    `;
  }).join('');

  const payRows = payments.map((p, i) => {
    const dt = formatDayMon(p.paid_on) || formatDateIN(p.paid_on) || '—';
    const by = resolvePersonName(p.paid_by, p.paid_by_name) || '—';
    const desc = p.task_id ? (taskMap[p.task_id] || p.task_id) : (p.paid_to || 'Seedha kharch');
    const hasRec = typeof projectFilesFor === 'function' && projectFilesFor(pid, null, p.pay_id).length > 0;
    return `
      <tr>
        <td class="c-num">${i + 1}</td>
        <td class="nowrap">${esc(dt)}</td>
        <td>${esc(desc)}${p.task_id && p.paid_to ? ` → ${esc(p.paid_to)}` : ''}${hasRec ? ' <span class="att-ic">[Receipt]</span>' : ''}</td>
        <td>${esc(by)}</td>
        <td class="num nowrap">${formatINR(p.amount)}</td>
      </tr>
    `;
  }).join('');

  const shownFiles = forImage ? [] : files.slice(0, 4);
  const extraFilesCount = Math.max(0, files.length - shownFiles.length);
  const filesGrid = !forImage && files.length ? `
    <div class="sub-hd">Parchi / Receipts (${files.length})</div>
    <div class="thumb-grid">
      ${shownFiles.map(f => `
        <div class="thumb-item">
          <div class="thumb-img-box">
            <img src="${esc(f.file_url)}" crossorigin="anonymous" alt="" />
          </div>
          <div class="thumb-cap">${esc(expShortText(f.title || 'File', 20))}</div>
        </div>
      `).join('')}
    </div>
    ${extraFilesCount > 0 ? `<div class="more-files-note">+${extraFilesCount} aur files app mein available hain.</div>` : ''}
  ` : '';

  return `
    <section class="prj-sec">
      <div class="prj-head">
        <div>
          <h2>${esc(prj.naam)}</h2>
          ${prj.tarikh ? `<div class="prj-dt">Date: ${esc(formatDateIN(prj.tarikh))}</div>` : ''}
        </div>
        <div class="prj-code">${esc(pid)}</div>
      </div>

      <div class="sum-strip">
        <div class="sum-cell"><span>Total Kaam</span><b>${totalTasks}</b></div>
        <div class="sum-cell"><span>Pakka / Done</span><b>${pakkaCount} / ${doneCount}</b></div>
        <div class="sum-cell"><span>Raay / Files</span><b>${raayCount} / ${files.length}</b></div>
        <div class="sum-cell"><span>Tay Budget</span><b>${formatINR(money.budget)}</b></div>
        <div class="sum-cell"><span>Diya</span><b class="ok">${formatINR(money.paid)}</b></div>
        <div class="sum-cell"><span>Baaki</span><b class="due">${formatINR(money.baaki)}</b></div>
      </div>

      <div class="sub-hd">Kaam List (${totalTasks})</div>
      ${taskRows ? `
        <table>
          <thead>
            <tr>
              <th style="width:24px;">#</th>
              <th>Kaam</th>
              <th style="width:66px;">Status</th>
              <th style="width:58px;">Date</th>
              <th style="width:74px;">Zimmedar</th>
              <th class="num" style="width:102px;">Rashi</th>
            </tr>
          </thead>
          <tbody>${taskRows}</tbody>
        </table>` : '<div class="empty-line">Koi kaam nahi hai.</div>'}

      <div class="sub-hd">Hisaab (${payments.length})</div>
      ${payRows ? `
        <table>
          <thead>
            <tr>
              <th style="width:24px;">#</th>
              <th style="width:58px;">Date</th>
              <th>Vivaran</th>
              <th style="width:74px;">Kisne</th>
              <th class="num" style="width:84px;">Rakam</th>
            </tr>
          </thead>
          <tbody>${payRows}</tbody>
        </table>` : '<div class="empty-line">Koi len-den nahi hai.</div>'}

      ${filesGrid}
    </section>
  `;
}

// 3. Kaam Report
function buildKaamOnlyHtml() {
  const prjMap = {};
  (APP.projects || []).forEach(p => { prjMap[p.project_id] = p.naam; });

  const sorted = (APP.tasks || [])
    .filter(t => taskStage(t) !== 'Archive')
    .slice()
    .sort((a, b) => {
      const diff = stageOrder(taskStage(a)) - stageOrder(taskStage(b));
      return diff !== 0 ? diff : compareByDateAsc(a, b);
    });

  const pakka = sorted.filter(t => taskStage(t) === 'Pakka').length;
  const done = sorted.filter(t => taskStage(t) === 'Ho gaya').length;
  const raay = sorted.filter(t => taskStage(t) === 'Raay').length;

  const rows = sorted.map((t, i) => {
    const st = taskStage(t);
    const dt = formatDayMon(t.tarikh) || '—';
    const who = resolvePersonName(t.owner_id, t.owner_name) || '—';
    const hasB = t.budget != null && t.budget !== '' && Number(t.budget) > 0;
    const paidT = taskPaidSum(t.task_id);
    const moneyTxt = hasB
      ? `${formatINR(paidT)} / ${formatINR(t.budget)}`
      : (paidT > 0 ? formatINR(paidT) : '—');
    const fCount = typeof projectFilesFor === 'function' ? projectFilesFor(t.project_id, t.task_id).length : 0;

    return `
      <tr>
        <td class="c-num">${i + 1}</td>
        <td class="nowrap">${esc(dt)}</td>
        <td>
          <div class="t-main">${esc(t.kaam)}${fCount > 0 ? ` <span class="att-ic">(${fCount} file)</span>` : ''}</div>
          <div class="t-note">${esc(prjMap[t.project_id] || t.project_id)}</div>
        </td>
        <td><span class="st-pill st-${st.toLowerCase().replace(/\s+/g, '')}">${esc(st)}</span></td>
        <td>${esc(who)}</td>
        <td class="num nowrap">${esc(moneyTxt)}</td>
      </tr>
    `;
  }).join('');

  return `
    <section class="prj-sec">
      <div class="sum-strip" style="grid-template-columns:repeat(4,1fr);">
        <div class="sum-cell"><span>Total Kaam</span><b>${sorted.length}</b></div>
        <div class="sum-cell"><span>Pakka</span><b>${pakka}</b></div>
        <div class="sum-cell"><span>Ho gaya</span><b class="ok">${done}</b></div>
        <div class="sum-cell"><span>Raay</span><b>${raay}</b></div>
      </div>
      ${rows ? `
        <table>
          <thead>
            <tr>
              <th style="width:24px;">#</th>
              <th style="width:58px;">Date</th>
              <th>Kaam & Project</th>
              <th style="width:66px;">Status</th>
              <th style="width:74px;">Zimmedar</th>
              <th class="num" style="width:102px;">Rashi</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>` : '<div class="empty-line">Koi kaam nahi hai.</div>'}
    </section>
  `;
}

// 4. Hisaab Report
function buildHisaabOnlyHtml() {
  const tot = overallMoneyTotals();
  const prjMap = {};
  (APP.projects || []).forEach(p => { prjMap[p.project_id] = p.naam; });
  const taskMap = {};
  (APP.tasks || []).forEach(t => { taskMap[t.task_id] = t.kaam; });

  const prjRows = (APP.projects || []).map((p, i) => {
    const m = projectMoneyTotals(p.project_id);
    if (!m.hasMoney) return '';
    return `
      <tr>
        <td class="c-num">${i + 1}</td>
        <td><b>${esc(p.naam)}</b></td>
        <td class="num nowrap">${formatINR(m.budget)}</td>
        <td class="num nowrap" style="color:#15803D;">${formatINR(m.paid)}</td>
        <td class="num nowrap" style="color:#DC2626;">${formatINR(m.baaki)}</td>
      </tr>
    `;
  }).filter(Boolean).join('');

  const MAJOR_MIN = 40000;
  const majorList = (APP.payments || [])
    .filter(p => Number(p.amount) >= MAJOR_MIN)
    .slice()
    .sort((a, b) => Number(b.amount) - Number(a.amount));

  const majorRows = majorList.map((p, i) => {
    const dt = formatDayMon(p.paid_on) || formatDateIN(p.paid_on) || '—';
    const by = resolvePersonName(p.paid_by, p.paid_by_name) || '—';
    const desc = p.task_id ? (taskMap[p.task_id] || p.task_id) : (p.paid_to || 'Major kharch');
    const prjNm = p.project_id ? (prjMap[p.project_id] || p.project_id) : '';
    return `
      <tr>
        <td class="c-num">${i + 1}</td>
        <td class="nowrap">${esc(dt)}</td>
        <td>
          <div class="t-main">${esc(desc)}</div>
          ${prjNm ? `<div class="t-note">${esc(prjNm)}</div>` : ''}
        </td>
        <td>${esc(by)}</td>
        <td class="num nowrap">${formatINR(p.amount)}</td>
      </tr>
    `;
  }).join('');

  return `
    <section class="prj-sec">
      <div class="sum-strip" style="grid-template-columns:repeat(3,1fr);">
        <div class="sum-cell"><span>Total Tay Budget</span><b>${formatINR(tot.budget)}</b></div>
        <div class="sum-cell"><span>Total Diya</span><b class="ok">${formatINR(tot.paid)}</b></div>
        <div class="sum-cell"><span>Total Baaki</span><b class="due">${formatINR(tot.baaki)}</b></div>
      </div>

      <div class="sub-hd">Project-wise Hisaab</div>
      ${prjRows ? `
        <table>
          <thead>
            <tr>
              <th style="width:24px;">#</th>
              <th>Project</th>
              <th class="num" style="width:94px;">Tay</th>
              <th class="num" style="width:94px;">Diya</th>
              <th class="num" style="width:94px;">Baaki</th>
            </tr>
          </thead>
          <tbody>${prjRows}</tbody>
        </table>` : '<div class="empty-line">Abhi koi budget ya kharch darj nahi hai.</div>'}

      <div class="sub-hd">Major Kharch (₹40,000+ · ${majorList.length})</div>
      ${majorRows ? `
        <table>
          <thead>
            <tr>
              <th style="width:24px;">#</th>
              <th style="width:60px;">Date</th>
              <th>Vivaran</th>
              <th style="width:78px;">Kisne</th>
              <th class="num" style="width:92px;">Rakam</th>
            </tr>
          </thead>
          <tbody>${majorRows}</tbody>
        </table>` : '<div class="empty-line">₹40,000 ya usse bada koi transaction abhi nahi hai.</div>'}
    </section>
  `;
}

function createExportHostDom(reportTitle, bodyHtml) {
  const timeText = new Intl.DateTimeFormat('en-IN', {
    timeZone: IST,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  }).format(new Date());

  const userName = (APP.profile && APP.profile.name) ? APP.profile.name : 'Member';

  const host = document.createElement('div');
  host.style.cssText = 'position:fixed; left:0; top:0; width:680px; opacity:0; pointer-events:none; z-index:-9999; background:#FFFFFF;';
  host.innerHTML = `
    <div id="pdfRenderRoot" class="pdf-sheet">
      <style>
        .pdf-sheet {
          width: 680px;
          padding: 18px 20px;
          color: #18181B;
          background: #FFFFFF;
          font-family: 'Plus Jakarta Sans', 'Noto Sans Devanagari', system-ui, -apple-system, sans-serif;
          font-size: 12px;
          line-height: 1.45;
        }
        .pdf-sheet * { box-sizing: border-box; }
        .pdf-sheet .doc-top {
          display: flex;
          justify-content: space-between;
          align-items: flex-end;
          gap: 10px;
          border-bottom: 2px solid #881337;
          padding-bottom: 8px;
          margin-bottom: 14px;
        }
        .pdf-sheet .doc-top h1 { margin: 0; font-size: 17px; color: #881337; font-weight: 800; }
        .pdf-sheet .doc-wed { font-size: 11px; color: #5B6270; margin-top: 2px; font-weight: 600; }
        .pdf-sheet .doc-meta { font-size: 11px; color: #3F3F46; text-align: right; line-height: 1.45; flex-shrink: 0; }
        .pdf-sheet .prj-sec {
          width: 100%;
          border: 1px solid #D6D1C9;
          border-radius: 10px;
          padding: 12px;
          margin-bottom: 14px;
          background: #FFFFFF;
        }
        .pdf-sheet .keep-one-page {
          break-inside: avoid;
          page-break-inside: avoid;
        }
        .pdf-sheet .prj-head {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 8px;
        }
        .pdf-sheet .prj-head h2 { margin: 0; font-size: 14.5px; font-weight: 800; color: #18181B; }
        .pdf-sheet .prj-dt { font-size: 10.5px; color: #5B6270; margin-top: 1px; }
        .pdf-sheet .prj-code {
          font-size: 10px;
          font-weight: 800;
          color: #881337;
          background: #FDF2F4;
          border: 1px solid #FBCFE8;
          padding: 2px 9px;
          border-radius: 999px;
        }
        .pdf-sheet .sum-strip {
          display: grid;
          grid-template-columns: repeat(6, 1fr);
          gap: 6px;
          margin-bottom: 10px;
        }
        .pdf-sheet .sum-cell {
          background: #FAF8F5;
          border: 1px solid #E4DFD7;
          border-radius: 7px;
          padding: 6px 7px;
        }
        .pdf-sheet .sum-cell span { display: block; font-size: 9.8px; color: #5B6270; font-weight: 700; }
        .pdf-sheet .sum-cell b { display: block; font-size: 12px; color: #18181B; margin-top: 2px; }
        .pdf-sheet .sum-cell b.ok { color: #15803D; }
        .pdf-sheet .sum-cell b.due { color: #DC2626; }
        .pdf-sheet .sub-hd {
          font-size: 11.5px;
          font-weight: 800;
          color: #881337;
          margin: 10px 0 5px;
        }
        .pdf-sheet table { width: 100%; border-collapse: collapse; font-size: 11.2px; table-layout: fixed; }
        .pdf-sheet tr { break-inside: avoid; page-break-inside: avoid; }
        .pdf-sheet th {
          background: #F6F4F0;
          color: #5B6270;
          font-weight: 800;
          text-align: left;
          padding: 5px 6px;
          border-bottom: 1.5px solid #D6D1C9;
        }
        .pdf-sheet td {
          padding: 5px 6px;
          border-bottom: 1px solid #EFEAE2;
          vertical-align: top;
          word-wrap: break-word;
        }
        .pdf-sheet tr:last-child td { border-bottom: none; }
        .pdf-sheet .c-num { color: #71717A; text-align: center; }
        .pdf-sheet .num { text-align: right; font-variant-numeric: tabular-nums; font-weight: 700; }
        .pdf-sheet .nowrap { white-space: nowrap; }
        .pdf-sheet .t-main { font-weight: 700; color: #18181B; }
        .pdf-sheet .t-note { font-size: 10px; color: #71717A; font-style: italic; margin-top: 1px; }
        .pdf-sheet .att-ic { font-size: 9.8px; color: #881337; font-weight: 700; }
        .pdf-sheet .st-pill {
          display: inline-block;
          font-size: 9.5px;
          font-weight: 800;
          padding: 1.5px 6px;
          border-radius: 999px;
          background: #F4F4F5;
          color: #3F3F46;
        }
        .pdf-sheet .st-pakka { background: #FDF2F4; color: #881337; }
        .pdf-sheet .st-hogaya { background: #DCFCE7; color: #15803D; }
        .pdf-sheet .st-raay { background: #FEF3C7; color: #92400E; }
        .pdf-sheet .thumb-grid {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 8px;
          margin-top: 5px;
          break-inside: avoid;
        }
        .pdf-sheet .thumb-item {
          border: 1px solid #E4DFD7;
          border-radius: 8px;
          padding: 5px;
          background: #FAF8F5;
          text-align: center;
        }
        .pdf-sheet .thumb-img-box {
          width: 100%;
          height: 105px;
          background: #FFFFFF;
          border-radius: 6px;
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
        }
        .pdf-sheet .thumb-img-box img {
          max-width: 100%;
          max-height: 100%;
          width: auto;
          height: auto;
          object-fit: contain;
          display: block;
        }
        .pdf-sheet .thumb-cap {
          font-size: 9.5px;
          font-weight: 700;
          color: #3F3F46;
          margin-top: 4px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .pdf-sheet .more-files-note {
          font-size: 10px;
          font-weight: 700;
          color: #881337;
          margin-top: 5px;
          text-align: right;
        }
        .pdf-sheet .empty-line { font-size: 10.5px; color: #71717A; padding: 4px 0; }

        .pdf-sheet .cmp-list {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .pdf-sheet .cmp-card {
          border: 1px solid #D6D1C9;
          border-radius: 9px;
          padding: 9px 11px;
          background: #FFFFFF;
        }
        .pdf-sheet .cmp-top {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 5px;
        }
        .pdf-sheet .cmp-top b { font-size: 13px; color: #18181B; }
        .pdf-sheet .cmp-dt { font-size: 10.5px; color: #5B6270; margin-left: 5px; font-weight: 600; }
        .pdf-sheet .cmp-metrics {
          display: flex;
          flex-wrap: wrap;
          gap: 10px;
          font-size: 10.8px;
          color: #3F3F46;
          background: #FAF8F5;
          padding: 5px 8px;
          border-radius: 6px;
        }
        .pdf-sheet .cmp-metrics b.ok { color: #15803D; }
        .pdf-sheet .cmp-metrics b.due { color: #DC2626; }
        .pdf-sheet .cmp-tags {
          display: flex;
          flex-wrap: wrap;
          gap: 5px;
          margin-top: 6px;
        }
        .pdf-sheet .mini-tag {
          font-size: 9.8px;
          font-weight: 600;
          background: #FDF2F4;
          color: #881337;
          padding: 2px 7px;
          border-radius: 999px;
        }
        .pdf-sheet .mini-tag.done {
          background: #DCFCE7;
          color: #15803D;
        }
      </style>

      <div class="doc-top">
        <div>
          <h1>${esc(reportTitle)}</h1>
          <div class="doc-wed">Vivah Date: ${esc(formatDateIN(APP.weddingDate) || '05-05-2027')}</div>
        </div>
        <div class="doc-meta">
          <div><b>नाम:</b> ${esc(userName)}</div>
          <div><b>समय:</b> ${esc(timeText)}</div>
        </div>
      </div>
      ${bodyHtml}
    </div>
  `;
  document.body.appendChild(host);
  return host;
}

function resolveReportPayload(forImage = false) {
  const sc = EXPORT_STATE.scope;
  const stamp = buildExportStamp();

  if (sc === 'all_projects') {
    return {
      reportTitle: `${APP.appName} — Sampoorna Report`,
      fileSlug: `All_${stamp}`,
      bodyHtml: buildSampoornaCompactHtml()
    };
  }
  if (sc === 'single_project') {
    const pid = document.getElementById('expPrjSel')?.value || EXPORT_STATE.projectId;
    const prj = (APP.projects || []).find(p => p.project_id === pid);
    if (!prj) return null;
    const cleanCode = String(prj.project_id || 'PRJ').replace(/[^A-Za-z0-9_-]+/g, '');
    return {
      reportTitle: `${prj.naam} — Project Report`,
      fileSlug: `${cleanCode}_${stamp}`,
      bodyHtml: buildProjectSectionHtml(prj, forImage)
    };
  }
  if (sc === 'kaam_only') {
    return {
      reportTitle: `${APP.appName} — Kaam Report`,
      fileSlug: `Task_${stamp}`,
      bodyHtml: buildKaamOnlyHtml()
    };
  }
  return {
    reportTitle: `${APP.appName} — Hisaab Report`,
    fileSlug: `Budget_${stamp}`,
    bodyHtml: buildHisaabOnlyHtml()
  };
}

async function generatePdfReport() {
  const payload = resolveReportPayload(false);
  if (!payload) return showToast('Project chunein');

  EXPORT_STATE.busy = true;
  EXPORT_STATE.lastKind = 'pdf';
  EXPORT_STATE.progress = 0;
  renderExportModal();
  paintExportProgress(0, 'PDF taiyar ho raha hai...');
  startSmoothProgressTo(40, 'PDF taiyar ho raha hai...');

  let host = null;
  try {
    const html2pdf = await loadHtml2PdfLib();
    startSmoothProgressTo(68, 'Data load ho raha hai...');

    host = createExportHostDom(payload.reportTitle, payload.bodyHtml);
    const rootEl = host.querySelector('#pdfRenderRoot');
    const imgs = Array.from(rootEl.querySelectorAll('img'));
    await Promise.all(imgs.map(im => new Promise(res => {
      if (im.complete) return res();
      im.onload = res;
      im.onerror = res;
      setTimeout(res, 2000);
    })));

    startSmoothProgressTo(92, 'A4 PDF ban raha hai...');

    const opt = {
      margin: [8, 8, 8, 8],
      filename: `${payload.fileSlug}.pdf`,
      image: { type: 'jpeg', quality: 0.95 },
      html2canvas: {
        scale: 2,
        x: 0,
        y: 0,
        scrollX: 0,
        scrollY: 0,
        width: 680,
        windowWidth: 680,
        useCORS: true,
        logging: false,
        backgroundColor: '#FFFFFF'
      },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
      pagebreak: { mode: ['css', 'legacy'], avoid: ['.keep-one-page', 'tr', '.thumb-item'] }
    };

    const pdfBlob = await html2pdf().set(opt).from(rootEl).outputPdf('blob');
    host.remove();
    host = null;

    stopExportSmoothTimer();
    triggerBlobDownload(pdfBlob, `${payload.fileSlug}.pdf`);
    EXPORT_STATE.busy = false;
    paintExportProgress(100, `Ready: ${payload.fileSlug}.pdf`);
    renderExportModal();
    showToast('PDF downloaded');
  } catch (e) {
    stopExportSmoothTimer();
    if (host) host.remove();
    EXPORT_STATE.busy = false;
    paintExportProgress(0, 'PDF fail ho gaya');
    renderExportModal();
    showToast('PDF download nahi ho paya');
  }
}

async function generateImageReport() {
  const payload = resolveReportPayload(true);
  if (!payload) return showToast('Project chunein');

  EXPORT_STATE.busy = true;
  EXPORT_STATE.lastKind = 'png';
  EXPORT_STATE.progress = 0;
  renderExportModal();
  paintExportProgress(0, 'Image ban rahi hai...');
  startSmoothProgressTo(45, 'Image ban rahi hai...');

  let host = null;
  try {
    const html2pdf = await loadHtml2PdfLib();
    startSmoothProgressTo(88, 'Rendering image...');

    host = createExportHostDom(payload.reportTitle, payload.bodyHtml);
    const rootEl = host.querySelector('#pdfRenderRoot');

    const canvas = await html2pdf().set({
      html2canvas: {
        scale: 2,
        x: 0,
        y: 0,
        scrollX: 0,
        scrollY: 0,
        width: 680,
        windowWidth: 680,
        useCORS: true,
        logging: false,
        backgroundColor: '#FFFFFF'
      }
    }).from(rootEl).toCanvas().get('canvas');

    const pngBlob = await new Promise(res => canvas.toBlob(b => res(b), 'image/png'));
    host.remove();
    host = null;

    if (!pngBlob) throw new Error('Image blob failed');
    stopExportSmoothTimer();
    triggerBlobDownload(pngBlob, `${payload.fileSlug}.png`);
    EXPORT_STATE.busy = false;
    paintExportProgress(100, `Ready: ${payload.fileSlug}.png`);
    renderExportModal();
    showToast('Image downloaded');
  } catch (e) {
    stopExportSmoothTimer();
    if (host) host.remove();
    EXPORT_STATE.busy = false;
    paintExportProgress(0, 'Image fail ho gayi');
    renderExportModal();
    showToast('Image download nahi ho payi');
  }
}
