const EXPORT_STATE = {
  open: location.pathname.replace(/^\/+|\/+$/g, '') === 'export',
  selectedType: 'full'
};

const EXPORT_TYPES = [
  {
    id: 'full',
    title: 'Sampoorna Vivah Report',
    sub: 'Project-Wise + Kaam-Wise Hisaab ek hi report mein'
  },
  {
    id: 'prj_hisaab',
    title: 'Project-Wise Hisaab Report',
    sub: 'Har project ka Tay, Diya, Baaki aur total sum'
  },
  {
    id: 'task_hisaab',
    title: 'Kaam-Wise Hisaab Report',
    sub: 'Har kaam ka Tay, Diya, Baaki aur total sum'
  },
  {
    id: 'guests',
    title: 'Nimantran (Guest) List Report',
    sub: 'Samuh-wise (Gaon / Rishtedar / Shahar) poori atithi soochi'
  },
  {
    id: 'projects',
    title: 'Projects Summary Report',
    sub: 'Har project ki tarikh, progress aur kaam ki ginti'
  },
  {
    id: 'tasks',
    title: 'Sabhi Kaam (Tasks) Report',
    sub: 'To Do, Pending aur Done kaam ki poori list'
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
  document.querySelectorAll('.exp-opt').forEach(el => {
    const active = el.dataset.expId === id;
    el.classList.toggle('active', active);
    const chk = el.querySelector('.exp-chk');
    if (chk) chk.innerText = active ? '✓' : '';
  });
}

function renderExportPageView() {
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
        <div class="task-page-card">
          <div class="task-sub" style="margin-bottom:10px;">Report ka prakar chunein aur PDF ya Image (PNG) download karein:</div>
          <div class="exp-opt-list">${optsHtml}</div>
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

function buildReportSectionsHtml(type) {
  const prjMap = {};
  (APP.projects || []).forEach(p => { prjMap[p.project_id] = p.naam; });
  const taskMap = {};
  (APP.tasks || []).forEach(t => { taskMap[t.task_id] = t.kaam; });
  const tot = overallMoneyTotals();
  const sortedProjects = (typeof sortProjectsList === 'function' ? sortProjectsList(APP.projects || []) : (APP.projects || []));

  if (type === 'prj_hisaab') {
    let sumTay = 0, sumDiya = 0, sumBaaki = 0;
    const rows = sortedProjects.map((p, i) => {
      const m = projectMoneyTotals(p.project_id);
      sumTay += m.budget;
      sumDiya += m.paid;
      sumBaaki += m.baaki;
      return `
        <tr>
          <td class="c-num">${i + 1}</td>
          <td><b>${esc(p.naam)}</b><div class="sub-note">${esc(formatDayMon(p.tarikh) || '—')}</div></td>
          <td class="num nowrap">${formatINR(m.budget)}</td>
          <td class="num nowrap ok">${formatINR(m.paid)}</td>
          <td class="num nowrap ${m.baaki > 0 ? 'due' : ''}">${formatINR(m.baaki)}</td>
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
            <td colspan="2"><b>TOTAL (${sortedProjects.length} Projects)</b></td>
            <td class="num nowrap"><b>${formatINR(sumTay)}</b></td>
            <td class="num nowrap ok"><b>${formatINR(sumDiya)}</b></td>
            <td class="num nowrap due"><b>${formatINR(sumBaaki)}</b></td>
          </tr>
        </tfoot>
      </table>
    `;
  }

  if (type === 'task_hisaab') {
    const activeTasks = (APP.tasks || []).filter(t => taskStage(t) !== 'Archive').slice().sort(compareByDateAsc);
    let sumTay = 0, sumDiya = 0, sumBaaki = 0;
    const rows = activeTasks.map((t, i) => {
      const tay = t.budget != null && t.budget !== '' ? (Number(t.budget) || 0) : 0;
      const diya = taskPaidSum(t.task_id);
      const baaki = Math.max(0, tay - diya);
      sumTay += tay;
      sumDiya += diya;
      sumBaaki += baaki;
      const stLbl = typeof stageDisplayLabel === 'function' ? stageDisplayLabel(taskStage(t)) : taskStage(t);
      return `
        <tr>
          <td class="c-num">${i + 1}</td>
          <td><b>${esc(t.kaam)}</b><div class="sub-note">${esc(prjMap[t.project_id] || t.project_id)} · ${esc(stLbl)}</div></td>
          <td class="num nowrap">${formatINR(tay)}</td>
          <td class="num nowrap ok">${formatINR(diya)}</td>
          <td class="num nowrap ${baaki > 0 ? 'due' : ''}">${formatINR(baaki)}</td>
        </tr>
      `;
    }).join('');

    return `
      <div class="sum-strip">
        <div class="sum-cell"><span>Kaam Tay</span><b>${formatINR(sumTay)}</b></div>
        <div class="sum-cell"><span>Kaam Diya</span><b class="ok">${formatINR(sumDiya)}</b></div>
        <div class="sum-cell"><span>Kaam Baaki</span><b class="due">${formatINR(sumBaaki)}</b></div>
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
        <tbody>${rows || '<tr><td colspan="5" class="empty-line">Koi kaam nahi hai.</td></tr>'}</tbody>
        <tfoot>
          <tr class="tot-row">
            <td colspan="2"><b>TOTAL (${activeTasks.length} Kaam)</b></td>
            <td class="num nowrap"><b>${formatINR(sumTay)}</b></td>
            <td class="num nowrap ok"><b>${formatINR(sumDiya)}</b></td>
            <td class="num nowrap due"><b>${formatINR(sumBaaki)}</b></td>
          </tr>
        </tfoot>
      </table>
    `;
  }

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

  if (type === 'projects') {
    const rows = sortedProjects.map((p, i) => {
      const m = projectMoneyTotals(p.project_id);
      const pTasks = (APP.tasks || []).filter(t => t.project_id === p.project_id && taskStage(t) !== 'Archive');
      const doneN = pTasks.filter(t => taskStage(t) === 'Ho gaya').length;
      const todoN = pTasks.filter(t => taskStage(t) === 'Pakka').length;
      const undN = pTasks.filter(t => taskStage(t) === 'Raay').length;
      return `
        <tr>
          <td class="c-num">${i + 1}</td>
          <td><b>${esc(p.naam)}</b></td>
          <td class="nowrap">${esc(formatDayMon(p.tarikh) || '—')}</td>
          <td>${doneN} Done · ${todoN} To Do · ${undN} Undecided</td>
          <td class="num nowrap"><span class="ok">${formatINR(m.paid)}</span> / ${formatINR(m.budget)}</td>
        </tr>
      `;
    }).join('');

    return `
      <table>
        <thead>
          <tr>
            <th style="width:28px;">#</th>
            <th>Project</th>
            <th>Tarikh</th>
            <th>Kaam Status</th>
            <th class="num">Diya / Tay</th>
          </tr>
        </thead>
        <tbody>${rows || '<tr><td colspan="5" class="empty-line">Koi project nahi.</td></tr>'}</tbody>
      </table>
    `;
  }

  if (type === 'tasks') {
    const activeTasks = (APP.tasks || []).filter(t => taskStage(t) !== 'Archive').slice().sort(compareByDateAsc);
    const rows = activeTasks.map((t, i) => {
      const stLbl = typeof stageDisplayLabel === 'function' ? stageDisplayLabel(taskStage(t)) : taskStage(t);
      const who = resolvePersonName(t.owner_id, t.owner_name) || 'Undecided';
      return `
        <tr>
          <td class="c-num">${i + 1}</td>
          <td><b>${esc(t.kaam)}</b><div class="sub-note">${esc(prjMap[t.project_id] || t.project_id)}</div></td>
          <td class="nowrap">${esc(formatDayMon(t.tarikh) || '—')}</td>
          <td>${esc(who)}</td>
          <td class="nowrap"><b>${esc(stLbl)}</b></td>
        </tr>
      `;
    }).join('');

    return `
      <table>
        <thead>
          <tr>
            <th style="width:28px;">#</th>
            <th>Kaam</th>
            <th>Tarikh</th>
            <th>Zimmedar</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>${rows || '<tr><td colspan="5" class="empty-line">Koi kaam nahi.</td></tr>'}</tbody>
      </table>
    `;
  }

  if (type === 'hisaab') {
    const pays = (APP.payments || []).slice().sort((a, b) => String(b.paid_on || '').localeCompare(String(a.paid_on || '')));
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
      <div class="sum-strip">
        <div class="sum-cell"><span>Tay</span><b>${formatINR(tot.budget)}</b></div>
        <div class="sum-cell"><span>Diya</span><b class="ok">${formatINR(tot.paid)}</b></div>
        <div class="sum-cell"><span>Baaki</span><b class="due">${formatINR(tot.baaki)}</b></div>
      </div>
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
      </table>
    `;
  }

  return `
    ${buildReportSectionsHtml('prj_hisaab')}
    <div class="sub-hd" style="margin-top:16px;">Kaam-Wise Hisaab Vivaran</div>
    ${buildReportSectionsHtml('task_hisaab')}
  `;
}

function createExportHostDom(titleText, innerHtml) {
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed; left:0; top:0; width:680px; margin:0; padding:0; z-index:-1; pointer-events:none; background:#FFFFFF;';
  host.innerHTML = `
    <div id="pdfRenderRoot" style="width:680px; background:#FFFFFF; color:#18181B; font-family:'Plus Jakarta Sans',sans-serif; padding:22px; box-sizing:border-box;">
      <style>
        #pdfRenderRoot .rep-banner { background:linear-gradient(135deg,#680D28 0%,#9E1F3B 60%,#C97A16 100%); color:#FFF; border-radius:12px; padding:14px 18px; margin-bottom:14px; display:flex; justify-content:space-between; align-items:center; }
        #pdfRenderRoot .rep-banner h1 { margin:0; font-size:18px; font-weight:800; }
        #pdfRenderRoot .rep-banner span { font-size:11px; opacity:0.9; font-weight:700; }
        #pdfRenderRoot .sum-strip { display:grid; grid-template-columns:repeat(3,1fr); gap:8px; margin-bottom:12px; }
        #pdfRenderRoot .sum-cell { background:#FFF8F1; border:1px solid #EBD9C5; border-radius:9px; padding:8px 11px; }
        #pdfRenderRoot .sum-cell span { display:block; font-size:10.5px; color:#5B6270; font-weight:700; }
        #pdfRenderRoot .sum-cell b { font-size:14px; font-weight:800; color:#18181B; }
        #pdfRenderRoot .sum-cell b.ok, #pdfRenderRoot .ok { color:#15803D; }
        #pdfRenderRoot .sum-cell b.due, #pdfRenderRoot .due { color:#DC2626; }
        #pdfRenderRoot .sub-hd { font-size:13px; font-weight:800; color:#881337; margin:10px 0 6px; }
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
          <span>${esc(APP.appName || 'Vivah 2027')} · 05 May 2027</span>
        </div>
        <span>${esc(formatDateIN(todayIsoIN()))}</span>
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
