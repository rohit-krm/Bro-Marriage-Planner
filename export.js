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

function revokeLastExportUrl() {
  if (EXPORT_STATE.lastBlobUrl) {
    try { URL.revokeObjectURL(EXPORT_STATE.lastBlobUrl); } catch (e) {}
    EXPORT_STATE.lastBlobUrl = '';
  }
}

function openExportModal() {
  if (APP.authState !== 'ready') return;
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
  revokeLastExportUrl();
  EXPORT_STATE.scope = scope;
  EXPORT_STATE.progress = 0;
  EXPORT_STATE.statusText = '';
  renderExportModal();
}

function setExportProject(pid) {
  EXPORT_STATE.projectId = pid;
}

function updateExportProgress(pct, label) {
  EXPORT_STATE.progress = Math.min(100, Math.max(0, Math.round(pct)));
  if (label !== undefined) EXPORT_STATE.statusText = label;
  const fill = document.getElementById('expProgFill');
  const txt = document.getElementById('expProgTxt');
  const box = document.getElementById('expProgBox');
  if (box) box.classList.remove('hidden');
  if (fill) fill.style.width = EXPORT_STATE.progress + '%';
  if (txt) txt.innerText = EXPORT_STATE.statusText;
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

  // Attempt auto-open in new tab; fallback button always stays available in modal
  try {
    window.open(url, '_blank', 'noopener');
  } catch (e) {}
}

function renderExportModal() {
  const sc = EXPORT_STATE.scope;
  const canImage = sc === 'single_project' || sc === 'hisaab_only';
  const prjOpts = (APP.projects || []).map(p =>
    `<option value="${esc(p.project_id)}" ${p.project_id === EXPORT_STATE.projectId ? 'selected' : ''}>${esc(p.naam)}</option>`
  ).join('');

  const showProg = EXPORT_STATE.busy || EXPORT_STATE.progress > 0 || Boolean(EXPORT_STATE.lastBlobUrl);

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
        <div class="exp-opt-sub">हर प्रोजेक्ट की समरी, काम, हिसाब और पर्चियों का प्रीव्यू (PDF)</div>
      </button>

      <button type="button" class="exp-opt ${sc === 'single_project' ? 'active' : ''}" onclick="setExportScope('single_project')">
        <div class="exp-opt-top">
          <b>एक प्रोजेक्ट की रिपोर्ट</b>
          <span>${sc === 'single_project' ? '●' : '○'}</span>
        </div>
        <div class="exp-opt-sub">चुने हुए प्रोजेक्ट का विवरण — PDF या WhatsApp के लिए इमेज</div>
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
        <div class="exp-opt-sub">कुल तय · दिया · बाकी और लेन-देन — PDF या इमेज</div>
      </button>
    </div>

    <div id="expProgBox" class="${showProg ? '' : 'hidden'}" style="margin-top:12px; padding:10px 12px; border-radius:12px; background:#FAF8F5; border:1px solid var(--line);">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:6px;">
        <span id="expProgTxt" style="font-size:0.8rem; font-weight:700; color:var(--ink);">${esc(EXPORT_STATE.statusText)}</span>
        ${EXPORT_STATE.lastBlobUrl
          ? `<button type="button" class="adm-save-btn" onclick="openGeneratedExportFile()">${EXPORT_STATE.lastKind === 'png' ? '🖼️ इमेज खोलें' : '📄 PDF खोलें'}</button>`
          : ''}
      </div>
      <div class="geo-track" style="height:8px;">
        <div id="expProgFill" class="geo-fill" style="width:${EXPORT_STATE.progress}%;"></div>
      </div>
    </div>

    <div class="modal-actions" style="justify-content:space-between; margin-top:14px; flex-wrap:wrap;">
      <button type="button" class="btn-ghost" ${EXPORT_STATE.busy ? 'disabled' : ''}
        onclick="closeModal(); exportTasksCsv();">CSV</button>
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        ${canImage ? `
          <button id="runImgExportBtn" type="button" class="btn-ghost" ${EXPORT_STATE.busy ? 'disabled' : ''}
            onclick="generateImageReport()">🖼️ इमेज डाउनलोड</button>
        ` : ''}
        <button id="runPdfExportBtn" type="button" class="btn-primary" ${EXPORT_STATE.busy ? 'disabled' : ''}
          onclick="generatePdfReport()">PDF डाउनलोड करें</button>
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
    s.onerror = () => reject(new Error('PDF इंजन लोड नहीं हो पाया'));
    document.head.appendChild(s);
  });
}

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

  // For Image export keep it super crisp (no external receipt thumbnails); for PDF show max 4 in one row
  const shownFiles = forImage ? [] : files.slice(0, 4);
  const extraFilesCount = Math.max(0, files.length - shownFiles.length);
  const filesGrid = !forImage && files.length ? `
    <div class="sub-hd">संलग्न पर्चियाँ / रसीदें (${files.length})</div>
    <div class="thumb-grid">
      ${shownFiles.map(f => `
        <div class="thumb-item">
          <div class="thumb-img-box">
            <img src="${esc(f.file_url)}" crossorigin="anonymous" alt="" />
          </div>
          <div class="thumb-cap">${esc(expShortText(f.title || 'फ़ाइल', 20))}</div>
        </div>
      `).join('')}
    </div>
    ${extraFilesCount > 0 ? `<div class="more-files-note">+${extraFilesCount} और पर्चियाँ ऐप के Files टैब में उपलब्ध हैं।</div>` : ''}
  ` : '';

  const isCompactProject = (tasks.length + payments.length) <= 13;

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
              <th style="width:24px;">#</th>
              <th>काम</th>
              <th style="width:66px;">स्थिति</th>
              <th style="width:60px;">तारीख़</th>
              <th style="width:76px;">ज़िम्मेदार</th>
              <th class="num" style="width:104px;">राशि</th>
            </tr>
          </thead>
          <tbody>${taskRows}</tbody>
        </table>` : '<div class="empty-line">कोई काम दर्ज नहीं है।</div>'}

      <div class="sub-hd">हिसाब / लेन-देन (${payments.length})</div>
      ${payRows ? `
        <table>
          <thead>
            <tr>
              <th style="width:24px;">#</th>
              <th style="width:60px;">तारीख़</th>
              <th>विवरण</th>
              <th style="width:78px;">किसने</th>
              <th class="num" style="width:86px;">रकम</th>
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
              <th style="width:24px;">#</th>
              <th style="width:60px;">तारीख़</th>
              <th>काम व प्रोजेक्ट</th>
              <th style="width:66px;">स्थिति</th>
              <th style="width:78px;">ज़िम्मेदार</th>
              <th class="num" style="width:104px;">राशि</th>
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
              <th style="width:24px;">#</th>
              <th style="width:60px;">तारीख़</th>
              <th>विवरण</th>
              <th style="width:82px;">किसने</th>
              <th class="num" style="width:90px;">रकम</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>` : '<div class="empty-line">कोई लेन-देन दर्ज नहीं है।</div>'}
    </section>
  `;
}

function createExportHostDom(reportTitle, bodyHtml) {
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

  const host = document.createElement('div');
  host.style.cssText = 'position:fixed; left:-10000px; top:0; width:700px; background:#FFF; z-index:-1;';
  host.innerHTML = `
    <div id="pdfRenderRoot" class="pdf-sheet">
      <style>
        .pdf-sheet {
          width: 700px;
          margin: 0 auto;
          padding: 12px 10px;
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
        .pdf-sheet .doc-meta { font-size: 10.5px; color: #3F3F46; text-align: right; line-height: 1.4; flex-shrink: 0; }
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
        .pdf-sheet .att-ic { font-size: 10px; color: #881337; font-weight: 700; }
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
          height: 110px;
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
  return host;
}

async function generatePdfReport() {
  const sc = EXPORT_STATE.scope;
  let reportTitle = 'संपूर्ण विवाह योजना रिपोर्ट';
  let fileSlug = 'Vivah-2027-Sampoorna-Report';
  let bodyHtml = '';

  if (sc === 'all_projects') {
    reportTitle = `${APP.appName} — संपूर्ण रिपोर्ट`;
    fileSlug = 'Vivah-2027-Sampoorna-Report';
    bodyHtml = (APP.projects || []).map(p => buildProjectSectionHtml(p, false)).join('') || '<div class="empty-line">कोई प्रोजेक्ट नहीं है।</div>';
  } else if (sc === 'single_project') {
    const pid = document.getElementById('expPrjSel')?.value || EXPORT_STATE.projectId;
    const prj = (APP.projects || []).find(p => p.project_id === pid);
    if (!prj) return showToast('प्रोजेक्ट चुनें');
    reportTitle = `${prj.naam} — प्रोजेक्ट रिपोर्ट`;
    fileSlug = `${prj.naam.replace(/[^\w\u0900-\u097F-]+/g, '-')}-Report`;
    bodyHtml = buildProjectSectionHtml(prj, false);
  } else if (sc === 'kaam_only') {
    reportTitle = `${APP.appName} — काम रिपोर्ट`;
    fileSlug = 'Vivah-2027-Kaam-Report';
    bodyHtml = buildKaamOnlyHtml();
  } else {
    reportTitle = `${APP.appName} — हिसाब रिपोर्ट`;
    fileSlug = 'Vivah-2027-Hisaab-Report';
    bodyHtml = buildHisaabOnlyHtml();
  }

  EXPORT_STATE.busy = true;
  EXPORT_STATE.lastKind = 'pdf';
  renderExportModal();
  updateExportProgress(18, 'PDF इंजन तैयार हो रहा है...');

  let host = null;
  try {
    const html2pdf = await loadHtml2PdfLib();
    updateExportProgress(42, 'फ़ोटो व विवरण लोड हो रहे हैं...');

    host = createExportHostDom(reportTitle, bodyHtml);
    const rootEl = host.querySelector('#pdfRenderRoot');
    const imgs = Array.from(rootEl.querySelectorAll('img'));
    await Promise.all(imgs.map(im => new Promise(res => {
      if (im.complete) return res();
      im.onload = res;
      im.onerror = res;
      setTimeout(res, 2000);
    })));

    updateExportProgress(75, 'A4 पेज तैयार हो रहा है...');

    const opt = {
      margin: [10, 12, 10, 12],
      filename: `${fileSlug}.pdf`,
      image: { type: 'jpeg', quality: 0.94 },
      html2canvas: {
        scale: 2,
        width: 700,
        windowWidth: 700,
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

    triggerBlobDownload(pdfBlob, `${fileSlug}.pdf`);
    EXPORT_STATE.busy = false;
    updateExportProgress(100, `डाउनलोड पूरा: ${fileSlug}.pdf`);
    renderExportModal();
    showToast('A4 PDF डाउनलोड हो गया');
  } catch (e) {
    if (host) host.remove();
    EXPORT_STATE.busy = false;
    updateExportProgress(0, 'PDF डाउनलोड नहीं हो पाया');
    renderExportModal();
    showToast('PDF डाउनलोड नहीं हो पाया');
  }
}

async function generateImageReport() {
  const sc = EXPORT_STATE.scope;
  if (sc !== 'single_project' && sc !== 'hisaab_only') return;

  let reportTitle = '';
  let fileSlug = '';
  let bodyHtml = '';

  if (sc === 'single_project') {
    const pid = document.getElementById('expPrjSel')?.value || EXPORT_STATE.projectId;
    const prj = (APP.projects || []).find(p => p.project_id === pid);
    if (!prj) return showToast('प्रोजेक्ट चुनें');
    reportTitle = `${prj.naam} — प्रोजेक्ट रिपोर्ट`;
    fileSlug = `${prj.naam.replace(/[^\w\u0900-\u097F-]+/g, '-')}-Overview`;
    bodyHtml = buildProjectSectionHtml(prj, true);
  } else {
    reportTitle = `${APP.appName} — हिसाब रिपोर्ट`;
    fileSlug = 'Vivah-2027-Hisaab-Overview';
    bodyHtml = buildHisaabOnlyHtml();
  }

  EXPORT_STATE.busy = true;
  EXPORT_STATE.lastKind = 'png';
  renderExportModal();
  updateExportProgress(25, 'इमेज कार्ड बन रहा है...');

  let host = null;
  try {
    const html2pdf = await loadHtml2PdfLib();
    updateExportProgress(60, 'हाई-क्वालिटी इमेज रेंडर हो रही है...');

    host = createExportHostDom(reportTitle, bodyHtml);
    const rootEl = host.querySelector('#pdfRenderRoot');

    const canvas = await html2pdf().set({
      html2canvas: {
        scale: 2,
        width: 700,
        windowWidth: 700,
        useCORS: true,
        logging: false,
        backgroundColor: '#FFFFFF'
      }
    }).from(rootEl).toCanvas().get('canvas');

    const pngBlob = await new Promise(res => canvas.toBlob(b => res(b), 'image/png'));
    host.remove();
    host = null;

    if (!pngBlob) throw new Error('Image blob failed');
    triggerBlobDownload(pngBlob, `${fileSlug}.png`);
    EXPORT_STATE.busy = false;
    updateExportProgress(100, `इमेज डाउनलोड पूरी: ${fileSlug}.png`);
    renderExportModal();
    showToast('इमेज डाउनलोड हो गई');
  } catch (e) {
    if (host) host.remove();
    EXPORT_STATE.busy = false;
    updateExportProgress(0, 'इमेज डाउनलोड नहीं हो पाई');
    renderExportModal();
    showToast('इमेज डाउनलोड नहीं हो पाई');
  }
}
