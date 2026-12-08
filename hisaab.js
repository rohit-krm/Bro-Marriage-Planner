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

function toggleInlinePayForm() {
  const box = document.getElementById('inlinePayBox');
  if (!box) return;
  const hidden = box.classList.toggle('hidden');
  if (!hidden) document.getElementById('mPayAmt')?.focus();
}

function openTaskMoneyModal(taskId, expandAdd) {
  const t = APP.tasks.find(x => x.task_id === taskId);
  if (!t) return;
  const paidSum = taskPaidSum(t.task_id);
  const payList = (APP.payments || []).filter(p => p.task_id === t.task_id);

  PICK.paidOpen = false;
  PICK.paidById = myUid();
  PICK.paidByName = '';

  const payRows = payList.map(p => `
    <tr onclick="openPaymentDetailModal('${p.pay_id}')">
      <td class="ht-date">${esc(formatDayMon(p.paid_on) || formatDateIN(p.paid_on))}</td>
      <td>${esc(resolvePersonName(p.paid_by, p.paid_by_name) || '—')}${p.paid_to ? ' → ' + esc(p.paid_to) : ''}</td>
      <td class="pay-tbl-amt">${formatINR(p.amount)}</td>
    </tr>`).join('');

  openModal(`
    <h3 class="modal-title">${esc(t.kaam)} — पैसे</h3>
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
    <button type="button" class="paise-toggle" style="margin-top:0;" onclick="toggleInlinePayForm()">
      <span>+ भुगतान जोड़ें</span>
      <span>+</span>
    </button>
    <div id="inlinePayBox" class="inline-pay-box ${expandAdd ? '' : 'hidden'}">
      <div class="paise-grid">
        <div>
          <label class="modal-lbl">रकम (₹)</label>
          <input id="mPayAmt" type="number" min="1" class="modal-inp" placeholder="0" />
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
      <input id="mPayTo" class="modal-inp" placeholder="नाम लिखें" />
      <textarea id="mPayNote" class="modal-inp grow-inp" rows="1" oninput="autoGrowInput(this)" placeholder="नोट"></textarea>
      <div class="modal-actions" style="margin-top:6px;">
        <button type="button" class="btn-primary" onclick="saveNewPayment('${esc(t.project_id)}', '${esc(t.task_id)}')">भुगतान सेव</button>
      </div>
    </div>
    <div class="modal-actions">
      <button class="btn-ghost" onclick="closeModal()">Band</button>
      <button class="btn-primary" onclick="saveTaskBudget('${t.task_id}')">Save</button>
    </div>
  `);
}

async function saveTaskBudget(taskId) {
  const t = APP.tasks.find(x => x.task_id === taskId);
  if (!t) return;
  const raw = document.getElementById('mTaskBudget')?.value ?? '';
  const budget = raw === '' ? null : Number(raw);
  t.budget = budget;
  saveCache();
  closeModal();
  renderProjectView();
  const { error } = await sb.from('tasks').update({ budget }).eq('task_id', taskId);
  if (error) showToast('Update fail: ' + (error.message || 'error'));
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
    const desc = p.task_id
      ? (taskMap[p.task_id] || p.task_id)
      : (p.paid_to || (p.project_id ? (prjMap[p.project_id] || p.project_id) : 'खर्च'));
    const dt = formatDayMon(p.paid_on) || formatDateIN(p.paid_on);

    return `
      <tr onclick="openPaymentDetailModal('${p.pay_id}')">
        <td class="ht-date">${esc(dt)}</td>
        <td class="ht-desc">${esc(desc)}</td>
        <td class="ht-by">${esc(by)}</td>
        <td class="ht-amt">${formatINR(p.amount)}</td>
      </tr>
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
    <div class="recycler">${rows ? `<table class="hisaab-tbl"><tbody>${rows}</tbody></table>` : '<div class="empty-state">अभी कोई लेन-देन दर्ज नहीं है।</div>'}</div>
  `;
}

function openAddPaymentModal(projectId, taskId) {
  if (taskId) return openTaskMoneyModal(taskId, true);
  PICK.paidOpen = false;
  PICK.paidById = myUid();
  PICK.paidByName = '';

  openModal(`
    <h3 class="modal-title">नया खर्च</h3>
    <div class="paise-grid">
      <div>
        <label class="modal-lbl">रकम (₹)</label>
        <input id="mPayAmt" type="number" min="1" class="modal-inp" placeholder="0" />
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
    <input id="mPayTo" class="modal-inp" placeholder="नाम लिखें" />
    <textarea id="mPayNote" class="modal-inp grow-inp" rows="1" oninput="autoGrowInput(this)" placeholder="नोट"></textarea>
    <div class="modal-actions">
      <button class="btn-ghost" onclick="closeModal()">Cancel</button>
      <button class="btn-primary" onclick="saveNewPayment('${esc(projectId || '')}', '')">Save</button>
    </div>
  `);
}

async function saveNewPayment(projectId, taskId) {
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

  let budgetPatch = null;
  if (taskId) {
    const bInput = document.getElementById('mTaskBudget');
    const t = APP.tasks.find(x => x.task_id === taskId);
    if (bInput && t) {
      budgetPatch = bInput.value === '' ? null : Number(bInput.value);
      t.budget = budgetPatch;
    }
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
    await sb.from('tasks').update({ paid: sum, budget: budgetPatch }).eq('task_id', taskId);
    openTaskMoneyModal(taskId, false);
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
    <div class="task-sub">तारीख़: <b>${esc(formatDayMon(p.paid_on) || formatDateIN(p.paid_on))}</b></div>
    <div class="task-sub">किसने दिया: <b>${esc(by)}</b></div>
    ${p.paid_to ? `<div class="task-sub">किसको दिया: <b>${esc(p.paid_to)}</b></div>` : ''}
    ${prj ? `<div class="task-sub">प्रोजेक्ट: <b>${esc(prj.naam)}</b></div>` : ''}
    ${tsk ? `<div class="task-sub">काम: <b>${esc(tsk.kaam)}</b></div>` : ''}
    ${p.note ? `<div class="task-sub" style="margin-top:6px;">${esc(p.note)}</div>` : ''}
    <div class="modal-actions" style="justify-content:space-between;">
      <button class="btn-ghost" onclick="openEditPaymentModal('${p.pay_id}')">बदलें</button>
      <div style="display:flex; gap:8px;">
        ${tsk ? `<button class="btn-ghost" onclick="closeModal(); openProject('${tsk.project_id}', 'task', '${tsk.task_id}')">काम खोलें</button>` : ''}
        <button class="btn-primary" onclick="closeModal()">Band</button>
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

  openModal(`
    <h3 class="modal-title">हिसाब बदलें</h3>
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
    <div class="modal-actions">
      <button class="btn-ghost" onclick="openPaymentDetailModal('${p.pay_id}')">Cancel</button>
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
      <button class="btn-primary" onclick="applyUpdatePayment()">हाँ, बदलें</button>
    </div>
  `);
}

async function applyUpdatePayment() {
  const draft = window._pendingPayEdit;
  window._pendingPayEdit = null;
  if (!draft) return;
  const p = (APP.payments || []).find(x => x.pay_id === draft.payId);
  if (!p) return;

  const patch = {
    amount: draft.amount,
    paid_on: draft.paid_on,
    paid_by: draft.paid_by,
    paid_by_name: draft.paid_by_name,
    paid_to: draft.paid_to,
    note: draft.note
  };
  Object.assign(p, patch);
  let nextSum = 0;
  if (p.task_id) {
    nextSum = taskPaidSum(p.task_id);
    const t = APP.tasks.find(x => x.task_id === p.task_id);
    if (t) t.paid = nextSum;
  }
  saveCache();
  closeModal();
  if (APP.projectId) renderProjectView();
  else renderHomeView();

  const { error } = await sb.from('payments').update(patch).eq('pay_id', p.pay_id);
  if (error) return showToast('Update fail: ' + (error.message || 'error'));
  if (p.task_id) {
    await sb.from('tasks').update({ paid: nextSum }).eq('task_id', p.task_id);
  }
}
