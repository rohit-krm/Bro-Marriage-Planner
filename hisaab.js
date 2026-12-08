function taskPaidSum(taskId) {
  const rows = (APP.payments || []).filter(p => p.task_id === taskId);
  if (rows.length) return rows.reduce((s, p) => s + (Number(p.amount) || 0), 0);
  const t = APP.tasks.find(x => x.task_id === taskId);
  return t && t.paid != null && t.paid !== '' ? (Number(t.paid) || 0) : 0;
}

function projectMoneyLabel(pid) {
  let budgetSum = 0;
  let paidSum = 0;
  const prjTasks = APP.tasks.filter(t => t.project_id === pid);
  const taskIds = new Set(prjTasks.map(t => t.task_id));

  prjTasks.forEach(t => {
    if (t.budget != null && t.budget !== '') budgetSum += Number(t.budget) || 0;
    paidSum += taskPaidSum(t.task_id);
  });
  (APP.payments || []).forEach(p => {
    if (p.project_id === pid && (!p.task_id || !taskIds.has(p.task_id))) {
      paidSum += Number(p.amount) || 0;
    }
  });
  if (!budgetSum && !paidSum) return '';
  return `${formatINR(paidSum)} / ${formatINR(budgetSum)}`;
}

function overallMoneyTotals() {
  let budget = 0;
  let paid = 0;
  APP.tasks.forEach(t => {
    if (t.budget != null && t.budget !== '') budget += Number(t.budget) || 0;
  });
  const payRows = APP.payments || [];
  if (payRows.length) {
    paid = payRows.reduce((s, p) => s + (Number(p.amount) || 0), 0);
    const coveredTasks = new Set(payRows.map(p => p.task_id).filter(Boolean));
    APP.tasks.forEach(t => {
      if (!coveredTasks.has(t.task_id) && t.paid != null && t.paid !== '') {
        paid += Number(t.paid) || 0;
      }
    });
  } else {
    APP.tasks.forEach(t => {
      if (t.paid != null && t.paid !== '') paid += Number(t.paid) || 0;
    });
  }
  return { budget, paid, baaki: Math.max(0, budget - paid) };
}

function renderHomeHisaabHtml() {
  const tot = overallMoneyTotals();
  const prjMap = {};
  APP.projects.forEach(p => { prjMap[p.project_id] = p.naam; });
  const taskMap = {};
  APP.tasks.forEach(t => { taskMap[t.task_id] = t.kaam; });

  const list = (APP.payments || []).slice().sort((a, b) => {
    const d = String(b.paid_on || '').localeCompare(String(a.paid_on || ''));
    return d !== 0 ? d : String(b.created_at || '').localeCompare(String(a.created_at || ''));
  });

  const rows = list.map(p => {
    const by = resolvePersonName(p.paid_by, p.paid_by_name) || '—';
    const who = p.paid_to ? `${by} → ${p.paid_to}` : by;
    const tag = p.task_id
      ? (taskMap[p.task_id] || p.task_id)
      : (p.project_id ? (prjMap[p.project_id] || p.project_id) : 'सीधा खर्च');
    const dt = formatDayMon(p.paid_on) || formatDateIN(p.paid_on);

    return `
      <button class="hisaab-row" onclick="openPaymentDetailModal('${p.pay_id}')">
        <div style="min-width:0; flex:1;">
          <div class="hisaab-main">${esc(who)}</div>
          <div class="hisaab-sub">${esc(dt)} · ${esc(tag)}</div>
        </div>
        <div class="hisaab-amt">${formatINR(p.amount)}</div>
      </button>
    `;
  }).join('');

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
    <div class="list-head">
      <h2 class="list-title">हिसाब</h2>
      <button class="btn-primary" onclick="openAddPaymentModal('', '')">+ खर्च</button>
    </div>
    <div class="recycler">${rows || '<div class="empty-state">अभी कोई लेन-देन दर्ज नहीं है।</div>'}</div>
  `;
}

function openAddPaymentModal(projectId, taskId) {
  const t = taskId ? APP.tasks.find(x => x.task_id === taskId) : null;
  const pid = projectId || (t ? t.project_id : '') || '';
  PICK.paidOpen = false;
  PICK.paidById = myUid();
  PICK.paidByName = '';

  openModal(`
    <h3 class="modal-title">${t ? esc(t.kaam) + ' — भुगतान' : 'नया खर्च'}</h3>
    <div class="paise-grid">
      <div>
        <label class="modal-lbl">रकम (₹)</label>
        <input id="mPayAmt" type="number" min="1" class="modal-inp" placeholder="5000" />
      </div>
      <div>
        <label class="modal-lbl">कब दिया</label>
        <input id="mPayDate" type="date" class="modal-inp" value="${todayIsoIN()}" />
      </div>
    </div>
    <label class="modal-lbl">किसने दिया</label>
    <div id="paidPickerMount">${renderCollapsiblePicker('paid')}</div>
    <div id="paidByErr" class="field-err hidden">किसने दिया, नाम चुनें या लिखें।</div>
    <label class="modal-lbl">किसको दिया</label>
    <input id="mPayTo" class="modal-inp" placeholder="हलवाई, टेंट, ड्राइवर..." />
    <textarea id="mPayNote" class="modal-inp grow-inp" rows="1" oninput="autoGrowInput(this)" placeholder="नोट (UPI, नकद...)"></textarea>
    <div class="modal-actions">
      <button class="btn-ghost" onclick="${taskId ? `openEditTaskModal('${taskId}')` : 'closeModal()'}">Cancel</button>
      <button class="btn-primary" onclick="saveNewPayment('${esc(pid)}', '${esc(taskId || '')}')">Save</button>
    </div>
  `);
}

async function saveNewPayment(projectId, taskId) {
  const amount = Number(document.getElementById('mPayAmt').value || 0);
  const paid_on = document.getElementById('mPayDate').value || todayIsoIN();
  const paid_by = PICK.paidById || null;
  const paid_by_name = paid_by ? '' : PICK.paidByName.trim();
  const paid_to = document.getElementById('mPayTo').value.trim();
  const note = document.getElementById('mPayNote').value.trim();

  if (!(amount > 0)) return showToast('रकम लिखें');
  if (!paid_by && !paid_by_name) {
    PICK.paidOpen = true;
    refreshPickerMount('paid');
    const err = document.getElementById('paidByErr');
    if (err) err.classList.remove('hidden');
    return;
  }

  const pay_id = nextCode(APP.payments || [], 'pay_id', 'PAY-', 3);
  const row = {
    pay_id,
    project_id: projectId || null,
    task_id: taskId || null,
    amount,
    paid_on,
    paid_by,
    paid_by_name,
    paid_to,
    note
  };

  APP.payments = [row].concat(APP.payments || []);
  if (taskId) {
    const t = APP.tasks.find(x => x.task_id === taskId);
    if (t) t.paid = taskPaidSum(taskId);
  }
  saveCache();

  const { error } = await sb.from('payments').insert(row);
  if (error) {
    APP.payments = (APP.payments || []).filter(p => p.pay_id !== pay_id);
    saveCache();
    return showToast('Save fail: ' + (error.message || 'error'));
  }

  if (taskId) {
    const sum = taskPaidSum(taskId);
    await sb.from('tasks').update({ paid: sum }).eq('task_id', taskId);
    openEditTaskModal(taskId);
    renderProjectView();
  } else {
    closeModal();
    renderHomeView();
  }
}

function openPaymentDetailModal(payId) {
  const p = (APP.payments || []).find(x => x.pay_id === payId);
  if (!p) return;
  const by = resolvePersonName(p.paid_by, p.paid_by_name) || '—';
  const prj = p.project_id ? APP.projects.find(x => x.project_id === p.project_id) : null;
  const tsk = p.task_id ? APP.tasks.find(x => x.task_id === p.task_id) : null;

  openModal(`
    <h3 class="modal-title">${formatINR(p.amount)}</h3>
    <div class="task-sub">तारीख़: <b>${esc(formatDateIN(p.paid_on))}</b></div>
    <div class="task-sub">किसने दिया: <b>${esc(by)}</b></div>
    ${p.paid_to ? `<div class="task-sub">किसको दिया: <b>${esc(p.paid_to)}</b></div>` : ''}
    ${prj ? `<div class="task-sub">प्रोजेक्ट: <b>${esc(prj.naam)}</b></div>` : ''}
    ${tsk ? `<div class="task-sub">काम: <b>${esc(tsk.kaam)}</b></div>` : ''}
    ${p.note ? `<div class="task-sub" style="margin-top:6px;">${esc(p.note)}</div>` : ''}
    <div class="modal-actions" style="justify-content:space-between;">
      <button class="btn-ghost" style="color:var(--no);" onclick="deletePaymentNow('${p.pay_id}')">हटाएं</button>
      <div style="display:flex; gap:8px;">
        ${tsk ? `<button class="btn-ghost" onclick="closeModal(); openProject('${tsk.project_id}', 'task', '${tsk.task_id}')">काम खोलें</button>` : ''}
        <button class="btn-primary" onclick="closeModal()">Band</button>
      </div>
    </div>
  `);
}

async function deletePaymentNow(payId) {
  const target = (APP.payments || []).find(x => x.pay_id === payId);
  closeModal();
  APP.payments = (APP.payments || []).filter(x => x.pay_id !== payId);
  let nextSum = 0;
  if (target && target.task_id) {
    nextSum = taskPaidSum(target.task_id);
    const t = APP.tasks.find(x => x.task_id === target.task_id);
    if (t) t.paid = nextSum;
  }
  saveCache();
  if (APP.projectId) renderProjectView();
  else renderHomeView();

  const { error } = await sb.from('payments').delete().eq('pay_id', payId);
  if (error) return showToast('Delete nahi hua');
  if (target && target.task_id) {
    await sb.from('tasks').update({ paid: nextSum }).eq('task_id', target.task_id);
  }
}
