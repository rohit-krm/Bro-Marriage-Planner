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
  if (m.budget > 0) return `${formatINR(m.paid)} / ${formatINR(m.budget)} • ${formatINR(m.baaki)} बाकी`;
  return `${formatINR(m.paid)} दिया`;
}

function overallMoneyTotals() {
  let budget = 0;
  APP.tasks.forEach(t => {
    if (taskStage(t) === 'Archive') return;
    if (t.budget != null && t.budget !== '') budget += Number(t.budget) || 0;
  });
  const paid = (APP.payments || []).reduce((s, p) => s + (Number(p.amount) || 0), 0);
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
    <label class="modal-lbl">तय रकम (₹)</label>
    <input id="mTaskBudget" type="number" min="0" class="modal-inp" value="${t.budget ?? ''}"
      oninput="updateMoneyModalBaaki(${paidSum})"
      onblur="updateMoneyModalBaaki(${paidSum})"
      onkeydown="if(event.key==='Enter'){event.preventDefault();updateMoneyModalBaaki(${paidSum});this.blur();}"
      placeholder="0" />
    <div class="money-ro-grid">
      <div class="money-ro">
        <div class="money-ro-lbl">दिया</div>
        <div class="money-ro-val">${formatINR(paidSum)}</div>
      </div>
      <div class="money-ro">
        <div class="money-ro-lbl">बाकी</div>
        <div id="mTaskBaaki" class="money-ro-val">${formatINR(Math.max(0, (Number(t.budget) || 0) - paidSum))}</div>
      </div>
    </div>
    ${payRows ? `<table class="pay-tbl"><tbody>${payRows}</tbody></table>` : ''}
    <button type="button" class="paise-toggle" style="margin-top:0;" onclick="openAddPaymentModal('${esc(t.project_id)}', '${esc(t.task_id)}')">
      <span>+ भुगतान जोड़ें</span>
      <span>+</span>
    </button>
    <div class="modal-actions">
      <button class="btn-ghost" onclick="closeModal()">बंद करें</button>
      <button id="saveTaskBudgetBtn" class="btn-primary" onclick="saveTaskBudget('${t.task_id}')">Save</button>
    </div>
  `);
}

async function saveTaskBudget(taskId) {
  const t = APP.tasks.find(x => x.task_id === taskId);
  if (!t) return;
  const raw = document.getElementById('mTaskBudget')?.value ?? '';
  const budget = raw === '' ? null : Number(raw);
  const btn = document.getElementById('saveTaskBudgetBtn');
  setBtnBusy(btn, true, 'सेव...');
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
      : (p.paid_to || (p.project_id ? (prjMap[p.project_id] || p.project_id) : 'खर्च'));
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
              <th>तारीख़</th>
              <th>काम</th>
              <th>किसने</th>
              <th class="ht-amt">रकम</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>` : '<div class="empty-state">अभी कोई लेन-देन दर्ज नहीं है।</div>'}</div>
    </div>
  `;
}

function advanceHisaabStep() {
  HISAAB_STEP = HISAAB_STEP === 0 ? 1 : 2;
  renderHomeView();
}

function renderHomeHisaabHtml() {
  const tot = overallMoneyTotals();
  const all = (APP.payments || []).slice().sort((a, b) => {
    const d = String(b.paid_on || '').localeCompare(String(a.paid_on || ''));
    return d !== 0 ? d : String(b.created_at || '').localeCompare(String(a.created_at || ''));
  });
  const limit = HISAAB_STEP === 0 ? 20 : (HISAAB_STEP === 1 ? 30 : all.length);
  const shown = all.slice(0, limit);
  const moreLabel = HISAAB_STEP === 0 ? 'See more' : 'See all';
  const moreHtml = all.length > limit
    ? `<div class="more-wrap"><button type="button" class="more-btn" onclick="advanceHisaabStep()">${moreLabel}</button></div>`
    : '';

  return `
    <div class="hisaab-summary">
      <div class="hisaab-box">
        <div class="hisaab-lbl">तय</div>
        <div class="hisaab-val">${formatINR(tot.budget)}</div>
      </div>
      <div class="hisaab-box">
        <div class="hisaab-lbl">दिया</div>
        <div class="hisaab-val">${formatINR(tot.paid)}</div>
      </div>
      <div class="hisaab-box">
        <div class="hisaab-lbl">बाकी</div>
        <div class="hisaab-val">${formatINR(tot.baaki)}</div>
      </div>
    </div>
    ${renderPaymentsTableHtml(shown)}
    ${moreHtml}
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
            <div class="hisaab-lbl">तय</div>
            <div class="hisaab-val">${formatINR(tot.budget)}</div>
          </div>
          <div class="hisaab-box">
            <div class="hisaab-lbl">दिया</div>
            <div class="hisaab-val">${formatINR(tot.paid)}</div>
          </div>
          <div class="hisaab-box">
            <div class="hisaab-lbl">बाकी</div>
            <div class="hisaab-val">${formatINR(tot.baaki)}</div>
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
  return `<option value="">सीधा खर्च</option>${opts}`;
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

  const targetPid = project_id || (task_id ? (APP.tasks.find(x => x.task_id === task_id) || {}).project_id : '') || (APP.projects[0] && APP.projects[0].project_id) || '';
  if (!targetPid) return showToast('पहले प्रोजेक्ट चुनें');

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
    : (amount ? `रसीद ${formatINR(amount)}` : 'पेमेंट रसीद');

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
      <span>${esc(f.title || 'रसीद')}</span>
    </button>
  `).join('');

  return `
    <div class="att-strip">
      <div class="att-head">
        <span class="modal-lbl" style="margin:0;">📎 रसीद / फोटो (${PENDING_NEW_PAY_FILES.length})</span>
        <button type="button" class="adm-save-btn"
          onclick="startNewPaymentReceiptPick('${esc(presetPid)}', '${esc(presetTaskId)}')">+ फोटो जोड़ें</button>
      </div>
      ${thumbs ? `<div class="att-row">${thumbs}</div>` : ''}
    </div>
  `;
}

function openAddPaymentModal(projectId, taskId) {
  PENDING_NEW_PAY_FILES = [];
  const t = taskId ? APP.tasks.find(x => x.task_id === taskId) : null;
  const pid = projectId || (t ? t.project_id : '') || '';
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

  const prjOpts = APP.projects.map(p =>
    `<option value="${esc(p.project_id)}" ${p.project_id === pid ? 'selected' : ''}>${esc(p.naam)}</option>`
  ).join('');

  const linkBlock = locked
    ? `<div class="task-sub" style="margin-bottom:6px;">${esc(prj ? prj.naam : pid)} · ${esc(t.kaam)}</div>`
    : `
      <div class="paise-grid">
        <div>
          <label class="modal-lbl">प्रोजेक्ट</label>
          <select id="mPayPrj" class="modal-sel" onchange="syncPayTaskOptions('')">
            <option value="">कोई नहीं</option>
            ${prjOpts}
          </select>
        </div>
        <div>
          <label class="modal-lbl">काम</label>
          <select id="mPayTask" class="modal-sel">${payTaskOptionsHtml(pid, draft.task_id || '')}</select>
        </div>
      </div>`;

  openModal(`
    <h3 class="modal-title">${locked ? 'नया भुगतान' : 'नया खर्च'}</h3>
    ${linkBlock}
    <div class="paise-grid">
      <div>
        <label class="modal-lbl">रकम (₹)</label>
        <input id="mPayAmt" type="number" min="1" class="modal-inp" value="${esc(draft.amount)}" placeholder="0" />
      </div>
      <div>
        <label class="modal-lbl">कब दिया</label>
        <input id="mPayDate" type="date" class="modal-inp" value="${esc(draft.paid_on || todayIsoIN())}" />
      </div>
    </div>
    <label class="modal-lbl">किसने दिया</label>
    <div id="paidPickerMount">${renderCollapsiblePicker('paid')}</div>
    <div id="paidByErr" class="field-err hidden">किसने दिया, नाम चुनें या लिखें।</div>
    <label class="modal-lbl">किसको दिया</label>
    <input id="mPayTo" class="modal-inp" value="${esc(draft.paid_to || '')}" placeholder="नाम लिखें" />
    <textarea id="mPayNote" class="modal-inp grow-inp" rows="1" oninput="autoGrowInput(this)" placeholder="नोट">${esc(draft.note || '')}</textarea>
    ${renderNewPaymentReceiptStrip(presetPid, presetTaskId)}
    <div class="modal-actions">
      <button class="btn-ghost" onclick="PENDING_NEW_PAY_FILES=[]; closeModal()">बंद करें</button>
      <button id="saveNewPayBtn" class="btn-primary" onclick="saveNewPayment('${esc(presetPid)}', '${esc(presetTaskId)}')">Save</button>
    </div>
  `);
  autoGrowInput(document.getElementById('mPayNote'));
}

async function saveNewPayment(presetPid, presetTaskId) {
  const project_id = (document.getElementById('mPayPrj')?.value ?? presetPid) || null;
  const task_id = (document.getElementById('mPayTask')?.value ?? presetTaskId) || null;
  const amount = Number(document.getElementById('mPayAmt')?.value || 0);
  const paid_on = document.getElementById('mPayDate')?.value || todayIsoIN();
  const paid_by = PICK.paidById || null;
  const paid_by_name = paid_by ? '' : PICK.paidByName.trim();
  const paid_to = (document.getElementById('mPayTo')?.value || '').trim();
  const note = (document.getElementById('mPayNote')?.value || '').trim();

  if (!(amount > 0)) return showToast('रकम लिखें');
  if (!paid_by && !paid_by_name) {
    PICK.paidOpen = true;
    refreshPickerMount('paid');
    const err = document.getElementById('paidByErr');
    if (err) err.classList.remove('hidden');
    return;
  }

  const btn = document.getElementById('saveNewPayBtn');
  setBtnBusy(btn, true, 'सेव...');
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
    note
  };

  const { error } = await sb.from('payments').insert(row);
  if (error) {
    setBtnBusy(btn, false);
    return showToast('Save fail: ' + (error.message || 'error'));
  }

  // Link any receipts uploaded inside this form to the newly created payment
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
      summary: `नया खर्च जोड़ा: ${formatINR(amount)}${paid_to ? ' → ' + paid_to : ''}`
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

  const receiptStrip = (typeof renderAttachedFilesStrip === 'function' && linkedPid)
    ? renderAttachedFilesStrip({
        projectId: linkedPid,
        taskId: p.task_id || null,
        paymentId: p.pay_id,
        defaultTitle: p.paid_to ? `${p.paid_to} (${formatINR(p.amount)})` : `रसीद ${formatINR(p.amount)}`,
        label: 'पेमेंट रसीद'
      })
    : '';

  openModal(`
    <h3 class="modal-title">${formatINR(p.amount)}</h3>
    <div class="task-sub">तारीख़: <b>${esc(formatDayMon(p.paid_on) || formatDateIN(p.paid_on))}</b></div>
    <div class="task-sub">किसने दिया: <b>${esc(by)}</b></div>
    ${p.paid_to ? `<div class="task-sub">किसको दिया: <b>${esc(p.paid_to)}</b></div>` : ''}
    ${prj ? `<div class="task-sub">प्रोजेक्ट: <b>${esc(prj.naam)}</b></div>` : ''}
    ${tsk ? `<div class="task-sub">काम: <b>${esc(tsk.kaam)}</b></div>` : ''}
    ${p.note ? `<div class="task-sub" style="margin-top:6px;">${esc(p.note)}</div>` : ''}
    ${receiptStrip}
    <div class="modal-actions" style="justify-content:space-between;">
      <button class="btn-ghost btn-ic" onclick="openEditPaymentModal('${p.pay_id}')">${editBtnHtml('लिखें')}</button>
      <div style="display:flex; gap:8px;">
        ${tsk ? `<button class="btn-ghost" onclick="closeModal(); openTaskPage('${tsk.project_id}', '${tsk.task_id}', false)">काम खोलें</button>` : ''}
        <button class="btn-primary" onclick="closeModal()">बंद करें</button>
      </div>
    </div>
  `);
}

function openEditPaymentModal(payId) {
  const p = (APP.payments || []).find(x => x.pay_id === payId);
  if (!p) return;
  PICK.paidOpen = false;
  PICK.paidById = p.paid_by || '';
  PICK.paidByName = PICK.paidById ? '' : (p.paid_by_name || '');
  const tsk = p.task_id ? APP.tasks.find(x => x.task_id === p.task_id) : null;
  const linkedPid = p.project_id || (tsk && tsk.project_id) || '';

  const receiptStrip = (typeof renderAttachedFilesStrip === 'function' && linkedPid)
    ? renderAttachedFilesStrip({
        projectId: linkedPid,
        taskId: p.task_id || null,
        paymentId: p.pay_id,
        defaultTitle: p.paid_to ? `${p.paid_to} (${formatINR(p.amount)})` : `रसीद ${formatINR(p.amount)}`,
        label: 'पेमेंट रसीद'
      })
    : '';

  openModal(`
    <h3 class="modal-title">हिसाब में लिखें</h3>
    <div class="paise-grid">
      <div>
        <label class="modal-lbl">रकम (₹)</label>
        <input id="ePayAmt" type="number" min="1" class="modal-inp" value="${p.amount}" placeholder="0" />
      </div>
      <div>
        <label class="modal-lbl">कब दिया</label>
        <input id="ePayDate" type="date" class="modal-inp" value="${esc(p.paid_on || todayIsoIN())}" />
      </div>
    </div>
    <label class="modal-lbl">किसने दिया</label>
    <div id="paidPickerMount">${renderCollapsiblePicker('paid')}</div>
    <div id="paidByErr" class="field-err hidden">किसने दिया, नाम चुनें या लिखें।</div>
    <label class="modal-lbl">किसको दिया</label>
    <input id="ePayTo" class="modal-inp" value="${esc(p.paid_to || '')}" placeholder="नाम लिखें" />
    <textarea id="ePayNote" class="modal-inp grow-inp" rows="1" oninput="autoGrowInput(this)" placeholder="नोट">${esc(p.note || '')}</textarea>
    ${receiptStrip}
    <div class="modal-actions">
      <button class="btn-ghost" onclick="openPaymentDetailModal('${p.pay_id}')">बंद करें</button>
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

  if (!(amount > 0)) return showToast('रकम लिखें');
  if (!paid_by && !paid_by_name) {
    PICK.paidOpen = true;
    refreshPickerMount('paid');
    const err = document.getElementById('paidByErr');
    if (err) err.classList.remove('hidden');
    return;
  }

  window._pendingPayEdit = { payId, amount, paid_on, paid_by, paid_by_name, paid_to, note };
  openModal(`
    <h3 class="modal-title">बदलाव पक्का करें</h3>
    <div class="task-sub">${formatINR(amount)} · ${esc(formatDayMon(paid_on))} · ${esc(resolvePersonName(paid_by, paid_by_name))}</div>
    <div class="modal-actions">
      <button class="btn-ghost" onclick="openEditPaymentModal('${payId}')">नहीं</button>
      <button id="confirmPayEditBtn" class="btn-primary" onclick="applyUpdatePayment()">हाँ, लिखें</button>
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
  setBtnBusy(btn, true, 'सेव...');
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
      summary: `खर्च अपडेट किया: ${formatINR(patch.amount)}${patch.paid_to ? ' → ' + patch.paid_to : ''}`
    });
  }
  saveCache();
  closeModal();
  showToast('Saved');
  if (APP.projectId) renderProjectView();
  else renderHomeView();
}
