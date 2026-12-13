let HISAAB_STEP = 0;
let PENDING_NEW_PAY_FILES = [];

function taskPaidSum(taskId) {
  return (APP.payments || [])
    .filter(p => p.task_id === taskId)
    .reduce((s, p) => s + (Number(p.amount) || 0), 0);
}

function projectMoneyTotals(pid) {
  const prjTasks = APP.tasks.filter(t => t.project_id === pid);
  const taskIds = new Set(prjTasks.map(t => t.task_id));
  let budget = 0;
  prjTasks.forEach(t => {
    if (taskStage(t) === 'Archive') return;
    if (t.budget != null && t.budget !== '') budget += Number(t.budget) || 0;
  });

  let paid = 0;
  (APP.payments || []).forEach(p => {
    if (p.project_id === pid || (p.task_id && taskIds.has(p.task_id))) {
      paid += Number(p.amount) || 0;
    }
  });

  const baaki = Math.max(0, budget - paid);
  const pct = budget > 0 ? Math.min(100, Math.round((paid / budget) * 100)) : (paid > 0 ? 100 : 0);
  return { budget, paid, baaki, pct, hasMoney: budget > 0 || paid > 0 };
}

function projectHeaderMoneyLine(pid) {
  const m = projectMoneyTotals(pid);
  if (!m.hasMoney) return '';
  if (m.budget > 0) return `${formatINR(m.paid)} / ${formatINR(m.budget)} • ${formatINR(m.baaki)} baaki`;
  return `${formatINR(m.paid)} diya`;
}

function overallMoneyTotals() {
  const tskList = typeof visibleTasksList === 'function' ? visibleTasksList() : APP.tasks;
  const visibleTskIds = new Set(tskList.map(t => t.task_id));
  const visiblePrjIds = new Set((typeof visibleProjectsList === 'function' ? visibleProjectsList() : APP.projects).map(p => p.project_id));
  const limited = typeof isLimitedUser === 'function' && isLimitedUser();

  let budget = 0;
  tskList.forEach(t => {
    if (taskStage(t) === 'Archive') return;
    if (t.budget != null && t.budget !== '') budget += Number(t.budget) || 0;
  });

  const payList = limited
    ? (APP.payments || []).filter(p => (p.project_id && visiblePrjIds.has(p.project_id)) || (p.task_id && visibleTskIds.has(p.task_id)))
    : (APP.payments || []);

  const paid = payList.reduce((s, p) => s + (Number(p.amount) || 0), 0);
  return { budget, paid, baaki: Math.max(0, budget - paid) };
}

function updateMoneyModalBaaki(paidSum) {
  const bVal = Number(document.getElementById('mTaskBudget')?.value || 0);
  const el = document.getElementById('mTaskBaaki');
  if (el) el.innerText = formatINR(Math.max(0, bVal - paidSum));
}

function openTaskMoneyModal(taskId) {
  const t = APP.tasks.find(x => x.task_id === taskId);
  if (!t) return;
  const prj = APP.projects.find(p => p.project_id === t.project_id);
  const canEdit = typeof canEditProject === 'function' ? canEditProject(t.project_id) : true;
  const paidSum = taskPaidSum(t.task_id);
  const payList = (APP.payments || []).filter(p => p.task_id === t.task_id);

  const payRows = payList.map(p => `
    <tr onclick="openPaymentDetailModal('${p.pay_id}')">
      <td class="ht-date">${esc(formatDayMon(p.paid_on) || formatDateIN(p.paid_on))}</td>
      <td>${esc(resolvePersonName(p.paid_by, p.paid_by_name) || '—')}${p.paid_to ? ' → ' + esc(p.paid_to) : ''}</td>
      <td class="pay-tbl-amt">${formatINR(p.amount)}</td>
    </tr>`).join('');

  openModal(`
    <div class="task-sub" style="margin-bottom:2px;">${esc(prj ? prj.naam : t.project_id)}</div>
    <h3 class="modal-title">${esc(t.kaam)}</h3>
    <label class="modal-lbl">Tay rakam (₹)</label>
    <input id="mTaskBudget" type="number" min="0" class="modal-inp" value="${t.budget ?? ''}"
      ${canEdit ? '' : 'disabled'}
      oninput="updateMoneyModalBaaki(${paidSum})"
      onblur="updateMoneyModalBaaki(${paidSum})"
      onkeydown="if(event.key==='Enter'){event.preventDefault();updateMoneyModalBaaki(${paidSum});this.blur();}"
      placeholder="0" />
    <div class="money-ro-grid">
      <div class="money-ro">
        <div class="money-ro-lbl">Diya</div>
        <div class="money-ro-val">${formatINR(paidSum)}</div>
      </div>
      <div class="money-ro">
        <div class="money-ro-lbl">Baaki</div>
        <div id="mTaskBaaki" class="money-ro-val">${formatINR(Math.max(0, (Number(t.budget) || 0) - paidSum))}</div>
      </div>
    </div>
    ${payRows ? `<table class="pay-tbl"><tbody>${payRows}</tbody></table>` : ''}
    ${canEdit ? `
      <button type="button" class="paise-toggle" style="margin-top:0;" onclick="openAddPaymentModal('${esc(t.project_id)}', '${esc(t.task_id)}')">
        <span>+ Bhugtan jodein</span>
        <span>+</span>
      </button>
    ` : ''}
    <div class="modal-actions">
      <button class="btn-ghost" onclick="closeModal()">Band karein</button>
      ${canEdit ? `<button id="saveTaskBudgetBtn" class="btn-primary" onclick="saveTaskBudget('${t.task_id}')">Save</button>` : ''}
    </div>
  `);
}

async function saveTaskBudget(taskId) {
  const t = APP.tasks.find(x => x.task_id === taskId);
  if (!t) return;
  if (typeof canEditProject === 'function' && !canEditProject(t.project_id)) {
    return showToast('Aapko sirf dekhne ki anumati hai');
  }
  const raw = document.getElementById('mTaskBudget')?.value ?? '';
  const budget = raw === '' ? null : Number(raw);
  const btn = document.getElementById('saveTaskBudgetBtn');
  setBtnBusy(btn, true, 'Save...');
  const { error } = await sb.from('tasks').update({ budget }).eq('task_id', taskId);
  setBtnBusy(btn, false);
  if (error) return showToast('Update fail: ' + (error.message || 'error'));
  t.budget = budget;
  saveCache();
  closeModal();
  showToast('Saved');
  renderProjectView();
}

function renderPaymentsTableHtml(list) {
  const prjMap = {};
  APP.projects.forEach(p => { prjMap[p.project_id] = p.naam; });
  const taskMap = {};
  APP.tasks.forEach(t => { taskMap[t.task_id] = t.kaam; });

  const sorted = list.slice().sort((a, b) => {
    const d = String(b.paid_on || '').localeCompare(String(a.paid_on || ''));
    return d !== 0 ? d : String(b.created_at || '').localeCompare(String(a.created_at || ''));
  });

  const rows = sorted.map(p => {
    const by = resolvePersonName(p.paid_by, p.paid_by_name) || '—';
    const desc = p.task_id
      ? (taskMap[p.task_id] || p.task_id)
      : (p.paid_to || (p.project_id ? (prjMap[p.project_id] || p.project_id) : 'Kharch'));
    const dt = formatDayMon(p.paid_on) || formatDateIN(p.paid_on);
    const hasReceipt = typeof projectFilesFor === 'function' && projectFilesFor(p.project_id, null, p.pay_id).length > 0;

    return `
      <tr onclick="openPaymentDetailModal('${p.pay_id}')">
        <td class="ht-date">${esc(dt)}</td>
        <td class="ht-desc">${esc(desc)}${hasReceipt ? ' 📎' : ''}</td>
        <td class="ht-by">${esc(by)}</td>
        <td class="ht-amt">${formatINR(p.amount)}</td>
      </tr>
    `;
  }).join('');

  return `
    <div class="hisaab-tbl-wrap">
      <div class="recycler">${rows ? `
        <table class="hisaab-tbl">
          <thead>
            <tr>
              <th>Tarikh</th>
              <th>Kaam</th>
              <th>Kisne</th>
              <th class="ht-amt">Rakam</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>` : '<div class="empty-state">Abhi koi len-den darj nahi hai.</div>'}</div>
    </div>
  `;
}

let HISAAB_LIMIT = 15;
let HISAAB_QUERY = '';

function setHisaabQuery(val) {
  HISAAB_QUERY = val || '';
  const mount = document.getElementById('hisaabTableMount');
  if (mount) mount.innerHTML = renderFilteredHomeHisaabTable();
}

function advanceHisaabStep() {
  HISAAB_LIMIT += 15;
  renderHomeView();
}

function renderFilteredHomeHisaabTable() {
  const limited = typeof isLimitedUser === 'function' && isLimitedUser();
  const visPrjIds = new Set((typeof visibleProjectsList === 'function' ? visibleProjectsList() : APP.projects).map(p => p.project_id));
  const visTskIds = new Set((typeof visibleTasksList === 'function' ? visibleTasksList() : APP.tasks).map(t => t.task_id));

  const prjMap = {};
  APP.projects.forEach(p => { prjMap[p.project_id] = p.naam; });
  const taskMap = {};
  APP.tasks.forEach(t => { taskMap[t.task_id] = t.kaam; });

  const q = HISAAB_QUERY.trim().toLowerCase();
  const tokens = q ? q.split(/\s+/).filter(Boolean) : [];

  const baseList = limited
    ? (APP.payments || []).filter(p => (p.project_id && visPrjIds.has(p.project_id)) || (p.task_id && visTskIds.has(p.task_id)))
    : (APP.payments || []);

  const filtered = baseList.filter(p => {
    if (!tokens.length) return true;
    const by = resolvePersonName(p.paid_by, p.paid_by_name);
    const hay = [
      p.paid_to,
      by,
      p.project_id ? prjMap[p.project_id] : '',
      p.task_id ? taskMap[p.task_id] : '',
      p.note,
      p.amount
    ].filter(Boolean).join(' ').toLowerCase();
    return tokens.every(w => hay.includes(w));
  });

  const all = filtered.slice().sort((a, b) => {
    const d = String(b.paid_on || '').localeCompare(String(a.paid_on || ''));
    return d !== 0 ? d : String(b.created_at || '').localeCompare(String(a.created_at || ''));
  });
  const shown = all.slice(0, HISAAB_LIMIT);
  const rem = Math.max(0, all.length - HISAAB_LIMIT);
  const moreHtml = rem > 0
    ? `<div class="more-wrap"><button type="button" class="more-btn" onclick="advanceHisaabStep()">See more (${rem} aur)</button></div>`
    : '';

  return `${renderPaymentsTableHtml(shown)}${moreHtml}`;
}

function renderHomeHisaabHtml() {
  const tot = overallMoneyTotals();
  return `
    <div class="home-stats" style="margin-bottom:12px;">
      <div class="stat-card stat-bud">
        <span class="stat-lbl">Tay</span>
        <span class="stat-num">${formatINR(tot.budget)}</span>
      </div>
      <div class="stat-card stat-paid">
        <span class="stat-lbl">Diya</span>
        <span class="stat-num">${formatINR(tot.paid)}</span>
      </div>
      <div class="stat-card stat-due">
        <span class="stat-lbl">Baaki</span>
        <span class="stat-num">${formatINR(tot.baaki)}</span>
      </div>
    </div>
    <div style="display:flex; gap:6px; align-items:center; margin-bottom:10px;">
      <input class="modal-inp adm-search" style="margin-bottom:0; flex:1;" value="${esc(HISAAB_QUERY)}"
        oninput="setHisaabQuery(this.value)" placeholder="Kaam, project, kisko ya kisne diya khojein..." />
      ${!(typeof isRestrictedReadOnlyRole === 'function' && isRestrictedReadOnlyRole()) ? `<button type="button" class="hdr-act-btn" style="height:40px; border-radius:10px;"
        onclick="openHisaabTabExportDialog()" title="Hisaab Export">⬇ Export</button>` : ''}
    </div>
    <div id="hisaabTableMount">${renderFilteredHomeHisaabTable()}</div>
  `;
}

function renderProjectHisaabHtml(pid) {
  const tot = projectMoneyTotals(pid);
  const taskIds = new Set(APP.tasks.filter(t => t.project_id === pid).map(t => t.task_id));
  const list = (APP.payments || []).filter(p =>
    p.project_id === pid || (p.task_id && taskIds.has(p.task_id))
  );

  return `
    <div class="ws-body">
      <div style="max-width:820px; margin:0 auto;">
        <div class="hisaab-summary">
          <div class="hisaab-box">
            <div class="hisaab-lbl">Tay</div>
            <div class="hisaab-val">${formatINR(tot.budget)}</div>
          </div>
          <div class="hisaab-box">
            <div class="hisaab-lbl">Diya</div>
            <div class="hisaab-val" style="color:var(--ok);">${formatINR(tot.paid)}</div>
          </div>
          <div class="hisaab-box">
            <div class="hisaab-lbl">Baaki</div>
            <div class="hisaab-val" style="color:${tot.baaki > 0 ? 'var(--no)' : 'var(--ink)'};">${formatINR(tot.baaki)}</div>
          </div>
        </div>
        ${renderPaymentsTableHtml(list)}
      </div>
    </div>
  `;
}

function payTaskOptionsHtml(pid, selectedTaskId) {
  const list = pid ? APP.tasks.filter(t => t.project_id === pid) : [];
  const opts = list.map(t =>
    `<option value="${esc(t.task_id)}" ${t.task_id === selectedTaskId ? 'selected' : ''}>${esc(t.kaam)}</option>`
  ).join('');
  return `<option value="">Seedha kharch</option>${opts}`;
}

function syncPayTaskOptions(selectedTaskId) {
  const pid = document.getElementById('mPayPrj')?.value || '';
  const sel = document.getElementById('mPayTask');
  if (sel) sel.innerHTML = payTaskOptionsHtml(pid, selectedTaskId || '');
}

function startNewPaymentReceiptPick(presetPid, presetTaskId) {
  if (typeof openFileUploadPicker !== 'function') return;
  const project_id = (document.getElementById('mPayPrj')?.value ?? presetPid) || '';
  const task_id = (document.getElementById('mPayTask')?.value ?? presetTaskId) || '';
  const amount = Number(document.getElementById('mPayAmt')?.value || 0);
  const paid_on = document.getElementById('mPayDate')?.value || todayIsoIN();
  const paid_to = (document.getElementById('mPayTo')?.value || '').trim();
  const note = (document.getElementById('mPayNote')?.value || '').trim();
  const selectedSubLabels = Array.from(document.querySelectorAll('.pay-sub-chk:checked'))
    .map(el => el.value.trim())
    .filter(Boolean);
  const sub_task_label = selectedSubLabels.join(', ');

  const targetPid = project_id || (task_id ? (APP.tasks.find(x => x.task_id === task_id) || {}).project_id : '') || (APP.projects[0] && APP.projects[0].project_id) || '';
  if (!targetPid) return showToast('Pehle project chunein');

  const draft = {
    presetPid,
    presetTaskId,
    project_id,
    task_id,
    amount: amount || '',
    paid_on,
    paid_to,
    note,
    paidOpen: PICK.paidOpen,
    paidById: PICK.paidById,
    paidByName: PICK.paidByName
  };

  const defTitle = paid_to
    ? `${paid_to}${amount ? ' (' + formatINR(amount) + ')' : ''}`
    : (amount ? `Receipt ${formatINR(amount)}` : 'Payment receipt');

  openFileUploadPicker({
    projectId: targetPid,
    taskId: task_id || null,
    paymentId: null,
    defaultTitle: defTitle,
    onDone: savedFile => {
      if (savedFile && savedFile.file_id) {
        PENDING_NEW_PAY_FILES.push(savedFile);
      }
      renderAddPaymentModal(draft);
    }
  });
}

function renderNewPaymentReceiptStrip(presetPid, presetTaskId) {
  const thumbs = PENDING_NEW_PAY_FILES.map(f => `
    <button type="button" class="mini-file-chip" onclick="openFileLightbox('${esc(f.file_id)}')">
      <img src="${esc(f.file_url)}" alt="" />
      <span>${esc(f.title || 'Receipt')}</span>
    </button>
  `).join('');

  return `
    <div class="att-strip">
      <div class="att-head">
        <span class="modal-lbl" style="margin:0;">📎 Receipt / Photo (${PENDING_NEW_PAY_FILES.length})</span>
        <button type="button" class="adm-save-btn"
          onclick="startNewPaymentReceiptPick('${esc(presetPid)}', '${esc(presetTaskId)}')">+ Photo jodein</button>
      </div>
      ${thumbs ? `<div class="att-row">${thumbs}</div>` : ''}
    </div>
  `;
}

function openAddPaymentModal(projectId, taskId) {
  const t = taskId ? APP.tasks.find(x => x.task_id === taskId) : null;
  const pid = projectId || (t ? t.project_id : '') || '';
  if (pid && typeof canEditProject === 'function' && !canEditProject(pid)) {
    return showToast('Aapko is project mein kharch jodne ki anumati nahi hai');
  }
  if (!pid && typeof canEditAnyProject === 'function' && !canEditAnyProject()) {
    return showToast('Aapko kharch jodne ki anumati nahi hai');
  }
  PENDING_NEW_PAY_FILES = [];
  renderAddPaymentModal({
    presetPid: pid,
    presetTaskId: taskId || '',
    project_id: pid,
    task_id: taskId || '',
    amount: '',
    paid_on: todayIsoIN(),
    paid_to: '',
    note: '',
    paidOpen: false,
    paidById: myUid(),
    paidByName: ''
  });
}

function renderAddPaymentModal(draft) {
  const presetPid = draft.presetPid || '';
  const presetTaskId = draft.presetTaskId || '';
  const t = presetTaskId ? APP.tasks.find(x => x.task_id === presetTaskId) : null;
  const pid = draft.project_id || (t ? t.project_id : '') || '';
  const locked = Boolean(t);
  const prj = pid ? APP.projects.find(p => p.project_id === pid) : null;

  PICK.paidOpen = Boolean(draft.paidOpen);
  PICK.paidById = draft.paidById !== undefined ? draft.paidById : myUid();
  PICK.paidByName = draft.paidByName || '';

  const editablePrjs = (typeof visibleProjectsList === 'function' ? visibleProjectsList() : APP.projects)
    .filter(p => typeof canEditProject !== 'function' || canEditProject(p.project_id));
  const limited = typeof isLimitedUser === 'function' && isLimitedUser();

  const prjOpts = editablePrjs.map(p =>
    `<option value="${esc(p.project_id)}" ${p.project_id === pid ? 'selected' : ''}>${esc(p.naam)}</option>`
  ).join('');

  const subTasksList = (t && Array.isArray(t.checklist)) ? t.checklist : [];
  const subPickerHtml = locked && subTasksList.length
    ? `
      <div style="margin-bottom:9px;">
        <label class="modal-lbl">Kis Sub-task ke liye? (Optional — 1 ya zyada chunein)</label>
        <div style="display:flex; flex-wrap:wrap; gap:6px;">
          ${subTasksList.map((s, idx) => `
            <label class="exp-pill-chk" style="padding:4px 9px; font-size:0.75rem;">
              <input type="checkbox" class="pay-sub-chk" value="${esc(s.text)}" />
              <span>${esc(s.text)}${s.budget ? ` (${formatINR(s.budget)})` : ''}</span>
            </label>
          `).join('')}
        </div>
      </div>`
    : '';

  const linkBlock = locked
    ? `<div class="task-sub" style="margin-bottom:6px;">${esc(prj ? prj.naam : pid)} · ${esc(t.kaam)}</div>${subPickerHtml}`
    : `
      <div class="paise-grid">
        <div>
          <label class="modal-lbl">Project</label>
          <select id="mPayPrj" class="modal-sel" onchange="syncPayTaskOptions('')">
            ${!limited ? '<option value="">Koi nahi</option>' : ''}
            ${prjOpts}
          </select>
        </div>
        <div>
          <label class="modal-lbl">Kaam</label>
          <select id="mPayTask" class="modal-sel">${payTaskOptionsHtml(pid, draft.task_id || '')}</select>
        </div>
      </div>`;

  openModal(`
    <h3 class="modal-title">${locked ? 'Naya Bhugtan' : 'Naya Kharch'}</h3>
    ${linkBlock}
    <div class="paise-grid">
      <div>
        <label class="modal-lbl">Rakam (₹)</label>
        <input id="mPayAmt" type="number" min="1" class="modal-inp" value="${esc(draft.amount)}" placeholder="0" />
      </div>
      <div>
        <label class="modal-lbl">Kab diya</label>
        <input id="mPayDate" type="date" class="modal-inp" value="${esc(draft.paid_on || todayIsoIN())}" />
      </div>
    </div>
    <label class="modal-lbl">Kisne diya</label>
    <div id="paidPickerMount">${renderCollapsiblePicker('paid')}</div>
    <div id="paidByErr" class="field-err hidden">Kisne diya, naam chunein ya likhein.</div>
    <label class="modal-lbl">Kisko diya</label>
    <input id="mPayTo" class="modal-inp" value="${esc(draft.paid_to || '')}" placeholder="Naam likhein" />
    <textarea id="mPayNote" class="modal-inp grow-inp" rows="1" oninput="autoGrowInput(this)" placeholder="Note">${esc(draft.note || '')}</textarea>
    ${renderNewPaymentReceiptStrip(presetPid, presetTaskId)}
    <div class="modal-actions">
      <button class="btn-ghost" onclick="PENDING_NEW_PAY_FILES=[]; closeModal()">Band karein</button>
      <button id="saveNewPayBtn" class="btn-primary" onclick="saveNewPayment('${esc(presetPid)}', '${esc(presetTaskId)}')">Save</button>
    </div>
  `);
  autoGrowInput(document.getElementById('mPayNote'));
}

async function saveNewPayment(presetPid, presetTaskId) {
  const project_id = (document.getElementById('mPayPrj')?.value ?? presetPid) || null;
  const task_id = (document.getElementById('mPayTask')?.value ?? presetTaskId) || null;
  const checkPid = project_id || (task_id ? (APP.tasks.find(x => x.task_id === task_id) || {}).project_id : null);
  if (checkPid && typeof canEditProject === 'function' && !canEditProject(checkPid)) {
    return showToast('Aapko is project mein kharch jodne ki anumati nahi hai');
  }
  if (!checkPid && typeof isLimitedUser === 'function' && isLimitedUser()) {
    return showToast('Project chunein');
  }

  const amount = Number(document.getElementById('mPayAmt')?.value || 0);
  const paid_on = document.getElementById('mPayDate')?.value || todayIsoIN();
  const paid_by = PICK.paidById || null;
  const paid_by_name = paid_by ? '' : PICK.paidByName.trim();
  const paid_to = (document.getElementById('mPayTo')?.value || '').trim();
  const note = (document.getElementById('mPayNote')?.value || '').trim();
  const selectedSubLabels = Array.from(document.querySelectorAll('.pay-sub-chk:checked'))
    .map(el => el.value.trim())
    .filter(Boolean);
  const sub_task_label = selectedSubLabels.join(', ');

  if (!(amount > 0)) return showToast('Rakam likhein');
  if (!paid_by && !paid_by_name) {
    PICK.paidOpen = true;
    refreshPickerMount('paid');
    const err = document.getElementById('paidByErr');
    if (err) err.classList.remove('hidden');
    return;
  }

  const btn = document.getElementById('saveNewPayBtn');
  setBtnBusy(btn, true, 'Save...');
  const pay_id = nextCode(APP.payments || [], 'pay_id', 'PAY-', 3);
  const row = {
    pay_id,
    project_id,
    task_id,
    amount,
    paid_on,
    paid_by,
    paid_by_name,
    paid_to,
    note,
    sub_task_label
  };

  const { error } = await sb.from('payments').insert(row);
  if (error) {
    setBtnBusy(btn, false);
    return showToast('Save fail: ' + (error.message || 'error'));
  }

  if (PENDING_NEW_PAY_FILES.length) {
    const fileIds = PENDING_NEW_PAY_FILES.map(f => f.file_id);
    await sb.from('project_files')
      .update({ payment_id: pay_id, task_id: task_id || null })
      .in('file_id', fileIds);
    (APP.files || []).forEach(f => {
      if (fileIds.includes(f.file_id)) {
        f.payment_id = pay_id;
        if (task_id) f.task_id = task_id;
      }
    });
    PENDING_NEW_PAY_FILES = [];
  }

  setBtnBusy(btn, false);
  APP.payments = [row].concat(APP.payments || []);
  if (task_id) {
    const sum = taskPaidSum(task_id);
    const t = APP.tasks.find(x => x.task_id === task_id);
    if (t) t.paid = sum;
    await sb.from('tasks').update({ paid: sum }).eq('task_id', task_id);
  }
  if (typeof logActivity === 'function') {
    logActivity({
      projectId: project_id,
      actionType: 'payment_add',
      summary: `Naya kharch joda: ${formatINR(amount)}${paid_to ? ' → ' + paid_to : ''}`
    });
  }
  saveCache();
  closeModal();
  showToast('Saved');
  if (APP.projectId) renderProjectView();
  else renderHomeView();
}

function openPaymentDetailModal(payId) {
  const p = (APP.payments || []).find(x => x.pay_id === payId);
  if (!p) return;
  const by = resolvePersonName(p.paid_by, p.paid_by_name) || '—';
  const prj = p.project_id ? APP.projects.find(x => x.project_id === p.project_id) : null;
  const tsk = p.task_id ? APP.tasks.find(x => x.task_id === p.task_id) : null;
  const linkedPid = p.project_id || (tsk && tsk.project_id) || '';
  const canEdit = typeof canEditProject === 'function' ? canEditProject(linkedPid) : true;

  const receiptStrip = (typeof renderAttachedFilesStrip === 'function' && linkedPid)
    ? renderAttachedFilesStrip({
        projectId: linkedPid,
        taskId: p.task_id || null,
        paymentId: p.pay_id,
        defaultTitle: p.paid_to ? `${p.paid_to} (${formatINR(p.amount)})` : `Receipt ${formatINR(p.amount)}`,
        label: 'Payment receipt',
        readOnly: !canEdit
      })
    : '';

  openModal(`
    <h3 class="modal-title">${formatINR(p.amount)}</h3>
    <div class="task-sub">Tarikh: <b>${esc(formatDayMon(p.paid_on) || formatDateIN(p.paid_on))}</b></div>
    <div class="task-sub">Kisne diya: <b>${esc(by)}</b></div>
    ${p.paid_to ? `<div class="task-sub">Kisko diya: <b>${esc(p.paid_to)}</b></div>` : ''}
    ${prj ? `<div class="task-sub">Project: <b>${esc(prj.naam)}</b></div>` : ''}
    ${tsk ? `<div class="task-sub">Kaam: <b>${esc(tsk.kaam)}</b></div>` : ''}
    ${p.note ? `<div class="task-sub" style="margin-top:6px;">${esc(p.note)}</div>` : ''}
    ${receiptStrip}
    <div class="modal-actions" style="justify-content:space-between;">
      ${canEdit
        ? `<button class="btn-ghost btn-ic" onclick="openEditPaymentModal('${p.pay_id}')">${editBtnHtml('Edit')}</button>`
        : '<span></span>'}
      <div style="display:flex; gap:8px;">
        ${tsk ? `<button class="btn-ghost" onclick="closeModal(); openTaskPage('${tsk.project_id}', '${tsk.task_id}', false)">Kaam kholein</button>` : ''}
        <button class="btn-primary" onclick="closeModal()">Band karein</button>
      </div>
    </div>
  `);
}

function openEditPaymentModal(payId) {
  const p = (APP.payments || []).find(x => x.pay_id === payId);
  if (!p) return;
  const tsk = p.task_id ? APP.tasks.find(x => x.task_id === p.task_id) : null;
  const linkedPid = p.project_id || (tsk && tsk.project_id) || '';
  if (typeof canEditProject === 'function' && !canEditProject(linkedPid)) {
    return showToast('Aapko edit ki anumati nahi hai');
  }
  PICK.paidOpen = false;
  PICK.paidById = p.paid_by || '';
  PICK.paidByName = PICK.paidById ? '' : (p.paid_by_name || '');

  const receiptStrip = (typeof renderAttachedFilesStrip === 'function' && linkedPid)
    ? renderAttachedFilesStrip({
        projectId: linkedPid,
        taskId: p.task_id || null,
        paymentId: p.pay_id,
        defaultTitle: p.paid_to ? `${p.paid_to} (${formatINR(p.amount)})` : `Receipt ${formatINR(p.amount)}`,
        label: 'Payment receipt',
        readOnly: false
      })
    : '';

  openModal(`
    <h3 class="modal-title">Hisaab mein likhein</h3>
    <div class="paise-grid">
      <div>
        <label class="modal-lbl">Rakam (₹)</label>
        <input id="ePayAmt" type="number" min="1" class="modal-inp" value="${p.amount}" placeholder="0" />
      </div>
      <div>
        <label class="modal-lbl">Kab diya</label>
        <input id="ePayDate" type="date" class="modal-inp" value="${esc(p.paid_on || todayIsoIN())}" />
      </div>
    </div>
    <label class="modal-lbl">Kisne diya</label>
    <div id="paidPickerMount">${renderCollapsiblePicker('paid')}</div>
    <div id="paidByErr" class="field-err hidden">Kisne diya, naam chunein ya likhein.</div>
    <label class="modal-lbl">Kisko diya</label>
    <input id="ePayTo" class="modal-inp" value="${esc(p.paid_to || '')}" placeholder="Naam likhein" />
    <textarea id="ePayNote" class="modal-inp grow-inp" rows="1" oninput="autoGrowInput(this)" placeholder="Note">${esc(p.note || '')}</textarea>
    ${receiptStrip}
    <div class="modal-actions">
      <button class="btn-ghost" onclick="openPaymentDetailModal('${p.pay_id}')">Band karein</button>
      <button class="btn-primary" onclick="confirmUpdatePayment('${p.pay_id}')">Save</button>
    </div>
  `);
  autoGrowInput(document.getElementById('ePayNote'));
}

function confirmUpdatePayment(payId) {
  const amount = Number(document.getElementById('ePayAmt').value || 0);
  const paid_on = document.getElementById('ePayDate').value || todayIsoIN();
  const paid_by = PICK.paidById || null;
  const paid_by_name = paid_by ? '' : PICK.paidByName.trim();
  const paid_to = document.getElementById('ePayTo').value.trim();
  const note = document.getElementById('ePayNote').value.trim();

  if (!(amount > 0)) return showToast('Rakam likhein');
  if (!paid_by && !paid_by_name) {
    PICK.paidOpen = true;
    refreshPickerMount('paid');
    const err = document.getElementById('paidByErr');
    if (err) err.classList.remove('hidden');
    return;
  }

  window._pendingPayEdit = { payId, amount, paid_on, paid_by, paid_by_name, paid_to, note };
  openModal(`
    <h3 class="modal-title">Badlav pakka karein</h3>
    <div class="task-sub">${formatINR(amount)} · ${esc(formatDayMon(paid_on))} · ${esc(resolvePersonName(paid_by, paid_by_name))}</div>
    <div class="modal-actions">
      <button class="btn-ghost" onclick="openEditPaymentModal('${payId}')">Nahi</button>
      <button id="confirmPayEditBtn" class="btn-primary" onclick="applyUpdatePayment()">Haan, likhein</button>
    </div>
  `);
}

async function applyUpdatePayment() {
  const draft = window._pendingPayEdit;
  if (!draft) return;
  const p = (APP.payments || []).find(x => x.pay_id === draft.payId);
  if (!p) { window._pendingPayEdit = null; return; }

  const patch = {
    amount: draft.amount,
    paid_on: draft.paid_on,
    paid_by: draft.paid_by,
    paid_by_name: draft.paid_by_name,
    paid_to: draft.paid_to,
    note: draft.note
  };

  const btn = document.getElementById('confirmPayEditBtn');
  setBtnBusy(btn, true, 'Save...');
  const { error } = await sb.from('payments').update(patch).eq('pay_id', p.pay_id);
  setBtnBusy(btn, false);
  if (error) return showToast('Update fail: ' + (error.message || 'error'));

  window._pendingPayEdit = null;
  Object.assign(p, patch);
  if (p.task_id) {
    const nextSum = taskPaidSum(p.task_id);
    const t = APP.tasks.find(x => x.task_id === p.task_id);
    if (t) t.paid = nextSum;
    await sb.from('tasks').update({ paid: nextSum }).eq('task_id', p.task_id);
  }
  if (typeof logActivity === 'function') {
    logActivity({
      projectId: p.project_id,
      actionType: 'payment_edit',
      summary: `Kharch update kiya: ${formatINR(patch.amount)}${patch.paid_to ? ' → ' + patch.paid_to : ''}`
    });
  }
  saveCache();
  closeModal();
  showToast('Saved');
  if (APP.projectId) renderProjectView();
  else renderHomeView();
}
