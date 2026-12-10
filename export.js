const EXPORT_STATE = {
  scope: 'all_projects', // 'all_projects' | 'single_project' | 'kaam_only' | 'hisaab_only'
  projectId: ''
};

function openExportModal() {
  if (APP.authState !== 'ready') return;
  if (!EXPORT_STATE.projectId && APP.projectId) {
    EXPORT_STATE.scope = 'single_project';
    EXPORT_STATE.projectId = APP.projectId;
  } else if (!EXPORT_STATE.projectId && APP.projects.length) {
    EXPORT_STATE.projectId = APP.projects[0].project_id;
  }
  renderExportModal();
}

function setExportScope(scope) {
  EXPORT_STATE.scope = scope;
  renderExportModal();
}

function setExportProject(pid) {
  EXPORT_STATE.projectId = pid;
}

function renderExportModal() {
  const sc = EXPORT_STATE.scope;
  const prjOpts = (APP.projects || []).map(p =>
    `<option value="${esc(p.project_id)}" ${p.project_id === EXPORT_STATE.projectId ? 'selected' : ''}>${esc(p.naam)}</option>`
  ).join('');

  openModal(`
    <div class="inv-modal-head">
      <h3 class="modal-title" style="margin:0;">रिपोर्ट एक्सपोर्ट</h3>
      <button type="button" class="inv-modal-close" onclick="closeModal()" aria-label="बंद करें">✕</button>
    </div>

    <div class="exp-opt-list">
      <button type="button" class="exp-opt ${sc === 'all_projects' ? 'active' : ''}" onclick="setExportScope('all_projects')">
        <div class="exp-opt-top">
          <b>संपूर्ण रिपोर्ट (सभी प्रोजेक्ट्स)</b>
          <span>${sc === 'all_projects' ? '●' : '○'}</span>
        </div>
        <div class="exp-opt-sub">हर प्रोजेक्ट की समरी, काम, हिसाब और पर्चियों के थंबनेल</div>
      </button>

      <button type="button" class="exp-opt ${sc === 'single_project' ? 'active' : ''}" onclick="setExportScope('single_project')">
        <div class="exp-opt-top">
          <b>एक प्रोजेक्ट की रिपोर्ट</b>
          <span>${sc === 'single_project' ? '●' : '○'}</span>
        </div>
        <div class="exp-opt-sub">चुने हुए प्रोजेक्ट का पूरा विवरण (चैट छोड़कर)</div>
      </button>

      ${sc === 'single_project' ? `
        <select id="expPrjSel" class="modal-sel" style="margin:2px 0 4px;" onchange="setExportProject(this.value)">
          ${prjOpts || '<option value="">कोई प्रोजेक्ट नहीं</option>'}
        </select>
      ` : ''}

      <button type="button" class="exp-opt ${sc === 'kaam_only' ? 'active' : ''}" onclick="setExportScope('kaam_only')">
        <div class="exp-opt-top">
          <b>सिर्फ़ काम रिपोर्ट (Kaam)</b>
          <span>${sc === 'kaam_only' ? '●' : '○'}</span>
        </div>
        <div class="exp-opt-sub">तारीख़ के क्रम में सभी तय और पूरे काम</div>
      </button>

      <button type="button" class="exp-opt ${sc === 'hisaab_only' ? 'active' : ''}" onclick="setExportScope('hisaab_only')">
        <div class="exp-opt-top">
          <b>सिर्फ़ हिसाब रिपोर्ट (Hisaab)</b>
          <span>${sc === 'hisaab_only' ? '●' : '○'}</span>
        </div>
        <div class="exp-opt-sub">कुल तय · दिया · बाकी और पूरा लेन-देन</div>
      </button>
    </div>

    <div class="modal-actions" style="justify-content:space-between; margin-top:14px;">
      <button type="button" class="btn-ghost" onclick="closeModal(); exportTasksCsv();">CSV डाउनलोड</button>
      <button id="runPdfExportBtn" type="button" class="btn-primary" onclick="generatePdfReport()">PDF डाउनलोड करें</button>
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
    s.onerror = () => reject(new Error('PDF इंजन लोड नहीं हो पाया'));
    document.head.appendChild(s);
  });
}

function buildProjectSectionHtml(prj) {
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
    const noteClip = expShortText(t.note, 44);
    const fCount = typeof projectFilesFor === 'function' ? projectFilesFor(pid, t.task_id).length : 0;

    return `
      <tr>
        <td class="c-num">${i + 1}</td>
        <td>
          <div class="t-main">${esc(t.kaam)}${fCount > 0 ? ` <span class="att-ic">📎${fCount}</span>` : ''}</div>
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
    const desc = p.task_id ? (taskMap[p.task_id] || p.task_id) : (p.paid_to || 'सीधा खर्च');
    const hasRec = typeof projectFilesFor === 'function' && projectFilesFor(pid, null, p.pay_id).length > 0;
    return `
      <tr>
        <td class="c-num">${i + 1}</td>
        <td class="nowrap">${esc(dt)}</td>
        <td>${esc(desc)}${p.task_id && p.paid_to ? ` → ${esc(p.paid_to)}` : ''}${hasRec ? ' <span class="att-ic">📎</span>' : ''}</td>
        <td>${esc(by)}</td>
        <td class="num nowrap">${formatINR(p.amount)}</td>
      </tr>
    `;
  }).join('');

  const filesGrid = files.length ? `
    <div class="sub-hd">संलग्न पर्चियाँ / रसीदें (${files.length})</div>
    <div class="thumb-grid">
      ${files.map(f => `
        <div class="thumb-item">
          <img src="${esc(f.file_url)}" crossorigin="anonymous" alt="" />
          <div class="thumb-cap">${esc(expShortText(f.title || 'फ़ाइल', 22))}</div>
        </div>
      `).join('')}
    </div>
  ` : '';

  // Keep a project block together on one page unless it is very long (>14 combined rows)
  const isCompactProject = (tasks.length + payments.length) <= 14;

  return `
    <section class="prj-sec ${isCompactProject ? 'keep-one-page' : ''}">
      <div class="prj-head">
        <div>
          <h2>${esc(prj.naam)}</h2>
          ${prj.tarikh ? `<div class="prj-dt">तिथि: ${esc(formatDateIN(prj.tarikh))}</div>` : ''}
        </div>
        <div class="prj-code">${esc(pid)}</div>
      </div>

      <div class="sum-strip">
        <div class="sum-cell"><span>कुल काम</span><b>${totalTasks}</b></div>
        <div class="sum-cell"><span>तय / पूरा</span><b>${pakkaCount} / ${doneCount}</b></div>
        <div class="sum-cell"><span>राय / फ़ाइल</span><b>${raayCount} / ${files.length}</b></div>
        <div class="sum-cell"><span>तय बजट</span><b>${formatINR(money.budget)}</b></div>
        <div class="sum-cell"><span>दिया</span><b class="ok">${formatINR(money.paid)}</b></div>
        <div class="sum-cell"><span>बाकी</span><b class="due">${formatINR(money.baaki)}</b></div>
      </div>

      <div class="sub-hd">काम सूची (${totalTasks})</div>
      ${taskRows ? `
        <table>
          <thead>
            <tr>
              <th style="width:28px;">#</th>
              <th>काम</th>
              <th style="width:74px;">स्थिति</th>
              <th style="width:68px;">तारीख़</th>
              <th style="width:92px;">ज़िम्मेदार</th>
              <th class="num" style="width:118px;">राशि</th>
            </tr>
          </thead>
          <tbody>${taskRows}</tbody>
        </table>` : '<div class="empty-line">कोई काम दर्ज नहीं है।</div>'}

      <div class="sub-hd">हिसाब / लेन-देन (${payments.length})</div>
      ${payRows ? `
        <table>
          <thead>
            <tr>
              <th style="width:28px;">#</th>
              <th style="width:68px;">तारीख़</th>
              <th>विवरण</th>
              <th style="width:92px;">किसने</th>
              <th class="num" style="width:96px;">रकम</th>
            </tr>
          </thead>
          <tbody>${payRows}</tbody>
        </table>` : '<div class="empty-line">कोई लेन-देन दर्ज नहीं है।</div>'}

      ${filesGrid}
    </section>
  `;
}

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
          <div class="t-main">${esc(t.kaam)}${fCount > 0 ? ` <span class="att-ic">📎${fCount}</span>` : ''}</div>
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
        <div class="sum-cell"><span>कुल काम</span><b>${sorted.length}</b></div>
        <div class="sum-cell"><span>तय (Pakka)</span><b>${pakka}</b></div>
        <div class="sum-cell"><span>पूरा (Ho gaya)</span><b class="ok">${done}</b></div>
        <div class="sum-cell"><span>राय (Raay)</span><b>${raay}</b></div>
      </div>
      ${rows ? `
        <table>
          <thead>
            <tr>
              <th style="width:28px;">#</th>
              <th style="width:68px;">तारीख़</th>
              <th>काम व प्रोजेक्ट</th>
              <th style="width:74px;">स्थिति</th>
              <th style="width:92px;">ज़िम्मेदार</th>
              <th class="num" style="width:118px;">राशि</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>` : '<div class="empty-line">कोई काम दर्ज नहीं है।</div>'}
    </section>
  `;
}

function buildHisaabOnlyHtml() {
  const tot = overallMoneyTotals();
  const prjMap = {};
  (APP.projects || []).forEach(p => { prjMap[p.project_id] = p.naam; });
  const taskMap = {};
  (APP.tasks || []).forEach(t => { taskMap[t.task_id] = t.kaam; });

  const sorted = (APP.payments || []).slice().sort((a, b) => {
    const d = String(b.paid_on || '').localeCompare(String(a.paid_on || ''));
    return d !== 0 ? d : String(b.created_at || '').localeCompare(String(a.created_at || ''));
  });

  const rows = sorted.map((p, i) => {
    const dt = formatDayMon(p.paid_on) || formatDateIN(p.paid_on) || '—';
    const by = resolvePersonName(p.paid_by, p.paid_by_name) || '—';
    const desc = p.task_id ? (taskMap[p.task_id] || p.task_id) : (p.paid_to || 'सीधा खर्च');
    const prjNm = p.project_id ? (prjMap[p.project_id] || p.project_id) : '';
    const hasRec = typeof projectFilesFor === 'function' && projectFilesFor(p.project_id, null, p.pay_id).length > 0;

    return `
      <tr>
        <td class="c-num">${i + 1}</td>
        <td class="nowrap">${esc(dt)}</td>
        <td>
          <div class="t-main">${esc(desc)}${hasRec ? ' <span class="att-ic">📎</span>' : ''}</div>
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
        <div class="sum-cell"><span>कुल तय बजट</span><b>${formatINR(tot.budget)}</b></div>
        <div class="sum-cell"><span>कुल दिया</span><b class="ok">${formatINR(tot.paid)}</b></div>
        <div class="sum-cell"><span>कुल बाकी</span><b class="due">${formatINR(tot.baaki)}</b></div>
      </div>
      ${rows ? `
        <table>
          <thead>
            <tr>
              <th style="width:28px;">#</th>
              <th style="width:68px;">तारीख़</th>
              <th>विवरण</th>
              <th style="width:96px;">किसने</th>
              <th class="num" style="width:100px;">रकम</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>` : '<div class="empty-line">कोई लेन-देन दर्ज नहीं है।</div>'}
    </section>
  `;
}

async function generatePdfReport() {
  const sc = EXPORT_STATE.scope;
  let reportTitle = 'संपूर्ण विवाह योजना रिपोर्ट';
  let fileSlug = 'Vivah-2027-Sampoorna-Report';
  let bodyHtml = '';

  if (sc === 'all_projects') {
    reportTitle = `${APP.appName} — संपूर्ण रिपोर्ट`;
    fileSlug = 'Vivah-2027-Sampoorna-Report';
    bodyHtml = (APP.projects || []).map(p => buildProjectSectionHtml(p)).join('') || '<div class="empty-line">कोई प्रोजेक्ट नहीं है।</div>';
  } else if (sc === 'single_project') {
    const pid = document.getElementById('expPrjSel')?.value || EXPORT_STATE.projectId;
    const prj = (APP.projects || []).find(p => p.project_id === pid);
    if (!prj) return showToast('प्रोजेक्ट चुनें');
    reportTitle = `${prj.naam} — प्रोजेक्ट रिपोर्ट`;
    fileSlug = `${prj.naam.replace(/[^\w\u0900-\u097F-]+/g, '-')}-Report`;
    bodyHtml = buildProjectSectionHtml(prj);
  } else if (sc === 'kaam_only') {
    reportTitle = `${APP.appName} — काम रिपोर्ट`;
    fileSlug = 'Vivah-2027-Kaam-Report';
    bodyHtml = buildKaamOnlyHtml();
  } else {
    reportTitle = `${APP.appName} — हिसाब रिपोर्ट`;
    fileSlug = 'Vivah-2027-Hisaab-Report';
    bodyHtml = buildHisaabOnlyHtml();
  }

  const downloadedAt = new Intl.DateTimeFormat('en-IN', {
    timeZone: IST,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  }).format(new Date());

  const downloadedBy = (APP.profile && APP.profile.name) ? APP.profile.name : 'Member';

  const btn = document.getElementById('runPdfExportBtn');
  setBtnBusy(btn, true, 'PDF बन रहा है...');

  try {
    const html2pdf = await loadHtml2PdfLib();

    const host = document.createElement('div');
    host.style.cssText = 'position:fixed; left:-9999px; top:0; width:794px; background:#FFF; z-index:-1;';
    host.innerHTML = `
      <div id="pdfRenderRoot" class="pdf-sheet">
        <style>
          .pdf-sheet {
            width: 794px;
            padding: 24px 28px;
            color: #18181B;
            background: #FFFFFF;
            font-family: 'Plus Jakarta Sans', 'Noto Sans Devanagari', system-ui, -apple-system, sans-serif;
            font-size: 13px;
            line-height: 1.48;
          }
          .pdf-sheet * { box-sizing: border-box; }
          .pdf-sheet .doc-top {
            display: flex;
            justify-content: space-between;
            align-items: flex-end;
            gap: 12px;
            border-bottom: 2.5px solid #881337;
            padding-bottom: 10px;
            margin-bottom: 16px;
          }
          .pdf-sheet .doc-top h1 { margin: 0; font-size: 19px; color: #881337; font-weight: 800; }
          .pdf-sheet .doc-wed { font-size: 12px; color: #5B6270; margin-top: 2px; font-weight: 600; }
          .pdf-sheet .doc-meta { font-size: 11px; color: #3F3F46; text-align: right; line-height: 1.45; }
          .pdf-sheet .prj-sec {
            border: 1px solid #E4DFD7;
            border-radius: 12px;
            padding: 14px;
            margin-bottom: 18px;
          }
          .pdf-sheet .keep-one-page {
            break-inside: avoid;
            page-break-inside: avoid;
          }
          .pdf-sheet .prj-head {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 10px;
          }
          .pdf-sheet .prj-head h2 { margin: 0; font-size: 16px; font-weight: 800; color: #18181B; }
          .pdf-sheet .prj-dt { font-size: 11.5px; color: #5B6270; margin-top: 1px; }
          .pdf-sheet .prj-code {
            font-size: 11px;
            font-weight: 800;
            color: #881337;
            background: #FDF2F4;
            border: 1px solid #FBCFE8;
            padding: 3px 10px;
            border-radius: 999px;
          }
          .pdf-sheet .sum-strip {
            display: grid;
            grid-template-columns: repeat(6, 1fr);
            gap: 7px;
            margin-bottom: 12px;
          }
          .pdf-sheet .sum-cell {
            background: #FAF8F5;
            border: 1px solid #E4DFD7;
            border-radius: 8px;
            padding: 7px 8px;
          }
          .pdf-sheet .sum-cell span { display: block; font-size: 10.5px; color: #5B6270; font-weight: 700; }
          .pdf-sheet .sum-cell b { display: block; font-size: 13px; color: #18181B; margin-top: 2px; }
          .pdf-sheet .sum-cell b.ok { color: #15803D; }
          .pdf-sheet .sum-cell b.due { color: #DC2626; }
          .pdf-sheet .sub-hd {
            font-size: 12.5px;
            font-weight: 800;
            color: #881337;
            margin: 12px 0 6px;
          }
          .pdf-sheet table { width: 100%; border-collapse: collapse; font-size: 12px; }
          .pdf-sheet tr { break-inside: avoid; page-break-inside: avoid; }
          .pdf-sheet th {
            background: #F6F4F0;
            color: #5B6270;
            font-weight: 800;
            text-align: left;
            padding: 6px 7px;
            border-bottom: 1.5px solid #D6D1C9;
          }
          .pdf-sheet td {
            padding: 6px 7px;
            border-bottom: 1px solid #EFEAE2;
            vertical-align: top;
          }
          .pdf-sheet tr:last-child td { border-bottom: none; }
          .pdf-sheet .c-num { color: #71717A; text-align: center; }
          .pdf-sheet .num { text-align: right; font-variant-numeric: tabular-nums; font-weight: 700; }
          .pdf-sheet .nowrap { white-space: nowrap; }
          .pdf-sheet .t-main { font-weight: 700; color: #18181B; }
          .pdf-sheet .t-note { font-size: 10.8px; color: #71717A; font-style: italic; margin-top: 2px; }
          .pdf-sheet .att-ic { font-size: 10.5px; color: #881337; font-weight: 700; }
          .pdf-sheet .st-pill {
            display: inline-block;
            font-size: 10px;
            font-weight: 800;
            padding: 2px 7px;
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
            margin-top: 6px;
            break-inside: avoid;
          }
          .pdf-sheet .thumb-item {
            border: 1px solid #E4DFD7;
            border-radius: 8px;
            padding: 5px;
            background: #FAF8F5;
            text-align: center;
          }
          .pdf-sheet .thumb-item img {
            width: 100%;
            height: 82px;
            object-fit: cover;
            border-radius: 6px;
            display: block;
          }
          .pdf-sheet .thumb-cap {
            font-size: 10px;
            font-weight: 700;
            color: #3F3F46;
            margin-top: 4px;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }
          .pdf-sheet .empty-line { font-size: 11.5px; color: #71717A; padding: 4px 0; }
        </style>

        <div class="doc-top">
          <div>
            <h1>${esc(reportTitle)}</h1>
            <div class="doc-wed">विवाह तिथि: ${esc(formatDateIN(APP.weddingDate) || '05-05-2027')}</div>
          </div>
          <div class="doc-meta">
            <div><b>डाउनलोडेड बाय:</b> ${esc(downloadedBy)}</div>
            <div><b>डाउनलोडेड ऐट:</b> ${esc(downloadedAt)}</div>
          </div>
        </div>
        ${bodyHtml}
      </div>
    `;
    document.body.appendChild(host);

    const rootEl = host.querySelector('#pdfRenderRoot');
    const imgs = Array.from(rootEl.querySelectorAll('img'));
    await Promise.all(imgs.map(im => new Promise(res => {
      if (im.complete) return res();
      im.onload = res;
      im.onerror = res;
      setTimeout(res, 2000);
    })));

    const opt = {
      margin: [8, 6, 8, 6],
      filename: `${fileSlug}.pdf`,
      image: { type: 'jpeg', quality: 0.94 },
      html2canvas: { scale: 2, useCORS: true, logging: false, backgroundColor: '#FFFFFF' },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
      pagebreak: { mode: ['css', 'legacy'], avoid: ['.keep-one-page', 'tr', '.thumb-item'] }
    };

    await html2pdf().set(opt).from(rootEl).save();
    host.remove();
    setBtnBusy(btn, false);
    closeModal();
    showToast('A4 PDF डाउनलोड हो गया');
  } catch (e) {
    setBtnBusy(btn, false);
    showToast('PDF डाउनलोड नहीं हो पाया');
  }
}
