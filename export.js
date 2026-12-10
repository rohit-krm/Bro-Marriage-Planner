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
      <button id="runPdfExportBtn" type="button" class="btn-primary" onclick="generatePdfReport()">PDF डाउनलोड / प्रिंट</button>
    </div>
  `);
}

function expShortText(str, max) {
  const clean = String(str || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  return clean.length > max ? clean.slice(0, max - 1) + '…' : clean;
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
    const noteClip = expShortText(t.note, 42);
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
          <img src="${esc(f.file_url)}" alt="" />
          <div class="thumb-cap">${esc(expShortText(f.title || 'फ़ाइल', 22))}</div>
        </div>
      `).join('')}
    </div>
  ` : '';

  return `
    <section class="prj-sec">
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
              <th style="width:26px;">#</th>
              <th>काम</th>
              <th style="width:68px;">स्थिति</th>
              <th style="width:64px;">तारीख़</th>
              <th style="width:86px;">ज़िम्मेदार</th>
              <th class="num" style="width:105px;">राशि</th>
            </tr>
          </thead>
          <tbody>${taskRows}</tbody>
        </table>` : '<div class="empty-line">कोई काम दर्ज नहीं है।</div>'}

      <div class="sub-hd">हिसाब / लेन-देन (${payments.length})</div>
      ${payRows ? `
        <table>
          <thead>
            <tr>
              <th style="width:26px;">#</th>
              <th style="width:64px;">तारीख़</th>
              <th>विवरण</th>
              <th style="width:86px;">किसने</th>
              <th class="num" style="width:88px;">रकम</th>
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
              <th style="width:26px;">#</th>
              <th style="width:64px;">तारीख़</th>
              <th>काम व प्रोजेक्ट</th>
              <th style="width:68px;">स्थिति</th>
              <th style="width:86px;">ज़िम्मेदार</th>
              <th class="num" style="width:105px;">राशि</th>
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
              <th style="width:26px;">#</th>
              <th style="width:64px;">तारीख़</th>
              <th>विवरण</th>
              <th style="width:90px;">किसने</th>
              <th class="num" style="width:92px;">रकम</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>` : '<div class="empty-line">कोई लेन-देन दर्ज नहीं है।</div>'}
    </section>
  `;
}

function generatePdfReport() {
  const sc = EXPORT_STATE.scope;
  let reportTitle = 'संपूर्ण विवाह योजना रिपोर्ट';
  let bodyHtml = '';

  if (sc === 'all_projects') {
    reportTitle = `${APP.appName} — संपूर्ण रिपोर्ट`;
    bodyHtml = (APP.projects || []).map(p => buildProjectSectionHtml(p)).join('') || '<div class="empty-line">कोई प्रोजेक्ट नहीं है।</div>';
  } else if (sc === 'single_project') {
    const pid = document.getElementById('expPrjSel')?.value || EXPORT_STATE.projectId;
    const prj = (APP.projects || []).find(p => p.project_id === pid);
    if (!prj) return showToast('प्रोजेक्ट चुनें');
    reportTitle = `${prj.naam} — प्रोजेक्ट रिपोर्ट`;
    bodyHtml = buildProjectSectionHtml(prj);
  } else if (sc === 'kaam_only') {
    reportTitle = `${APP.appName} — काम रिपोर्ट`;
    bodyHtml = buildKaamOnlyHtml();
  } else {
    reportTitle = `${APP.appName} — हिसाब रिपोर्ट`;
    bodyHtml = buildHisaabOnlyHtml();
  }

  const genTime = new Intl.DateTimeFormat('en-IN', {
    timeZone: IST,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  }).format(new Date());

  const win = window.open('', '_blank');
  if (!win) return showToast('पॉप-अप ब्लॉक है, कृपया अनुमति दें');

  const docHtml = `<!doctype html>
<html lang="hi">
<head>
  <meta charset="utf-8" />
  <title>${esc(reportTitle)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Devanagari:wght@400;600;700;800&display=swap" rel="stylesheet" />
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 16px;
      color: #18181B;
      background: #FFF;
      font-family: 'Noto Sans Devanagari', system-ui, -apple-system, sans-serif;
      font-size: 11.5px;
      line-height: 1.4;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .doc-top {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      border-bottom: 2px solid #881337;
      padding-bottom: 8px;
      margin-bottom: 14px;
    }
    .doc-top h1 { margin: 0; font-size: 17px; color: #881337; font-weight: 800; }
    .doc-meta { font-size: 10px; color: #5B6270; text-align: right; }
    .prj-sec {
      border: 1px solid #E4DFD7;
      border-radius: 10px;
      padding: 12px;
      margin-bottom: 16px;
      page-break-inside: avoid;
    }
    .prj-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 8px;
    }
    .prj-head h2 { margin: 0; font-size: 14.5px; font-weight: 800; color: #18181B; }
    .prj-dt { font-size: 10px; color: #5B6270; }
    .prj-code {
      font-size: 10px;
      font-weight: 800;
      color: #881337;
      background: #FDF2F4;
      border: 1px solid #FBCFE8;
      padding: 2px 8px;
      border-radius: 999px;
    }
    .sum-strip {
      display: grid;
      grid-template-columns: repeat(6, 1fr);
      gap: 6px;
      margin-bottom: 10px;
    }
    .sum-cell {
      background: #FAF8F5;
      border: 1px solid #E4DFD7;
      border-radius: 7px;
      padding: 6px 7px;
    }
    .sum-cell span { display: block; font-size: 9.5px; color: #5B6270; font-weight: 600; }
    .sum-cell b { display: block; font-size: 11.5px; color: #18181B; margin-top: 1px; }
    .sum-cell b.ok { color: #15803D; }
    .sum-cell b.due { color: #DC2626; }
    .sub-hd {
      font-size: 11px;
      font-weight: 800;
      color: #881337;
      margin: 10px 0 5px;
    }
    table { width: 100%; border-collapse: collapse; font-size: 10.8px; }
    th {
      background: #F6F4F0;
      color: #5B6270;
      font-weight: 800;
      text-align: left;
      padding: 5px 6px;
      border-bottom: 1px solid #D6D1C9;
    }
    td {
      padding: 5px 6px;
      border-bottom: 1px solid #EFEAE2;
      vertical-align: top;
    }
    tr:last-child td { border-bottom: none; }
    .c-num { color: #71717A; text-align: center; }
    .num { text-align: right; font-variant-numeric: tabular-nums; font-weight: 700; }
    .nowrap { white-space: nowrap; }
    .t-main { font-weight: 700; color: #18181B; }
    .t-note { font-size: 9.5px; color: #71717A; font-style: italic; margin-top: 1px; }
    .att-ic { font-size: 9.5px; color: #881337; font-weight: 700; }
    .st-pill {
      display: inline-block;
      font-size: 9px;
      font-weight: 800;
      padding: 1px 6px;
      border-radius: 999px;
      background: #F4F4F5;
      color: #3F3F46;
    }
    .st-pakka { background: #FDF2F4; color: #881337; }
    .st-hogaya { background: #DCFCE7; color: #15803D; }
    .st-raay { background: #FEF3C7; color: #92400E; }
    .thumb-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 8px;
      margin-top: 4px;
    }
    .thumb-item {
      border: 1px solid #E4DFD7;
      border-radius: 8px;
      padding: 4px;
      background: #FAF8F5;
      text-align: center;
    }
    .thumb-item img {
      width: 100%;
      height: 76px;
      object-fit: cover;
      border-radius: 6px;
      display: block;
    }
    .thumb-cap {
      font-size: 9px;
      font-weight: 700;
      color: #3F3F46;
      margin-top: 3px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .empty-line { font-size: 10px; color: #71717A; padding: 4px 0; }
    @media print {
      body { padding: 0; }
      .no-print { display: none !important; }
    }
  </style>
</head>
<body>
  <div class="no-print" style="background:#FDF2F4; border:1px solid #FBCFE8; padding:8px 12px; border-radius:8px; margin-bottom:12px; display:flex; justify-content:space-between; align-items:center;">
    <span style="font-size:12px; font-weight:700; color:#881337;">A4 PDF तैयार है — "Save as PDF" चुनें</span>
    <button onclick="window.print()" style="background:#881337; color:#FFF; border:none; border-radius:999px; padding:6px 14px; font-weight:700; cursor:pointer;">PDF सेव / प्रिंट</button>
  </div>
  <div class="doc-top">
    <div>
      <h1>${esc(reportTitle)}</h1>
      <div style="font-size:10.5px; color:#5B6270;">विवाह तिथि: ${esc(formatDateIN(APP.weddingDate) || '05-05-2027')}</div>
    </div>
    <div class="doc-meta">तैयार: ${esc(genTime)}</div>
  </div>
  ${bodyHtml}
  <script>
    window.addEventListener('load', function () {
      var imgs = Array.prototype.slice.call(document.images || []);
      if (!imgs.length) { setTimeout(function () { window.print(); }, 250); return; }
      var done = 0;
      function check() {
        done++;
        if (done >= imgs.length) setTimeout(function () { window.print(); }, 300);
      }
      imgs.forEach(function (im) {
        if (im.complete) check();
        else { im.onload = check; im.onerror = check; }
      });
      setTimeout(function () { window.print(); }, 2500);
    });
  </script>
</body>
</html>`;

  win.document.open();
  win.document.write(docHtml);
  win.document.close();
  closeModal();
}
