const GUEST_STATE = {
  filter: 'all', // 'all' | 'Baaki' | 'Bheja gaya' | 'Confirm'
  query: '',
  limit: 25
};

const GUEST_SIDE_PRESETS = ['Rishtedar', 'Gaon', 'Shahar', 'Mitra', 'Office'];

function canEditGuests() {
  if (typeof isLimitedUser === 'function' && isLimitedUser()) return false;
  if (typeof isViewerUser === 'function' && isViewerUser()) return false;
  return true;
}

async function loadInviteGuests() {
  if (typeof isLimitedUser === 'function' && isLimitedUser()) {
    APP.guests = [];
    return;
  }
  const { data } = await sb
    .from('invite_guests')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(1000);
  if (Array.isArray(data)) APP.guests = data;
  else if (!Array.isArray(APP.guests)) APP.guests = [];
}

function setGuestFilter(f) {
  GUEST_STATE.filter = ['all', 'Baaki', 'Bheja gaya', 'Confirm'].includes(f) ? f : 'all';
  GUEST_STATE.limit = 25;
  renderHomeView();
}

function setGuestQuery(val) {
  GUEST_STATE.query = val || '';
  const mount = document.getElementById('guestListMount');
  if (mount) mount.innerHTML = renderGuestRowsHtml();
}

function seeMoreGuests() {
  GUEST_STATE.limit += 25;
  renderHomeView();
}

function guestStatusLabel(st) {
  if (st === 'Bheja gaya') return 'Bheja gaya';
  if (st === 'Confirm') return 'Confirm';
  return 'Baaki';
}

function guestStatusClass(st) {
  if (st === 'Bheja gaya') return 'gst-sent';
  if (st === 'Confirm') return 'gst-ok';
  return 'gst-due';
}

function filteredGuestsList() {
  const list = Array.isArray(APP.guests) ? APP.guests : [];
  const q = GUEST_STATE.query.trim().toLowerCase();
  const tokens = q ? q.split(/\s+/).filter(Boolean) : [];

  return list.filter(g => {
    if (GUEST_STATE.filter !== 'all' && (g.status || 'Baaki') !== GUEST_STATE.filter) return false;
    if (!tokens.length) return true;
    const byName = resolvePersonName(g.given_by, g.given_by_name);
    const hay = [g.guest_name, g.city, g.address, g.side, g.phone, byName, g.note]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return tokens.every(w => hay.includes(w));
  });
}

function renderGuestRowsHtml() {
  const filtered = filteredGuestsList();
  if (!filtered.length) {
    return '<div class="empty-state">Koi naam nahi mila.</div>';
  }

  const canEdit = canEditGuests();
  const shown = filtered.slice(0, GUEST_STATE.limit);
  const rows = shown.map(g => {
    const st = g.status || 'Baaki';
    const byName = resolvePersonName(g.given_by, g.given_by_name);
    const dt = formatDayMon(g.given_on);

    const locParts = [g.city, g.side].filter(Boolean);
    const metaParts = [];
    if (locParts.length) metaParts.push(esc(locParts.join(' · ')));
    if (st !== 'Baaki' && (byName || dt)) {
      metaParts.push(esc([byName, dt].filter(Boolean).join(' (') + (byName && dt ? ')' : '')));
    }

    return `
      <div class="task-row ${st === 'Confirm' ? 'stage-done' : 'pakka'}" onclick="openGuestDetailModal('${esc(g.guest_id)}')">
        <div class="task-grid-row">
          <div class="task-main-col" style="cursor:pointer;">
            <div class="task-title task-clamp-2">${esc(g.guest_name)}</div>
            ${metaParts.length ? `<div class="task-meta-line">${metaParts.join('<span>·</span>')}</div>` : ''}
          </div>
          <div class="gst-right" onclick="event.stopPropagation()">
            <button type="button" class="gst-pill ${guestStatusClass(st)}"
              ${canEdit ? `onclick="cycleGuestStatus('${esc(g.guest_id)}')"` : 'disabled'} title="${canEdit ? 'Status badlein' : 'View Only'}">
              ${esc(guestStatusLabel(st))}
            </button>
          </div>
        </div>
      </div>
    `;
  }).join('');

  const moreHtml = filtered.length > GUEST_STATE.limit
    ? `<div class="more-wrap"><button type="button" class="more-btn" onclick="seeMoreGuests()">See more (${filtered.length - GUEST_STATE.limit} aur)</button></div>`
    : '';

  return `<div class="task-list flat-list">${rows}</div>${moreHtml}`;
}

function renderHomeGuestsHtml() {
  const all = Array.isArray(APP.guests) ? APP.guests : [];
  const total = all.length;
  const baaki = all.filter(g => (g.status || 'Baaki') === 'Baaki').length;
  const sent = all.filter(g => g.status === 'Bheja gaya').length;
  const conf = all.filter(g => g.status === 'Confirm').length;
  const f = GUEST_STATE.filter;

  return `
    <div class="home-stats" style="margin-bottom:10px;">
      <div class="stat-card" onclick="setGuestFilter('all')" style="cursor:pointer;">
        <span class="stat-lbl">Kul Atithi</span>
        <span class="stat-num">${total}</span>
      </div>
      <div class="stat-card stat-due" onclick="setGuestFilter('Baaki')" style="cursor:pointer;">
        <span class="stat-lbl">Baaki</span>
        <span class="stat-num">${baaki}</span>
      </div>
      <div class="stat-card stat-paid" onclick="setGuestFilter('Confirm')" style="cursor:pointer;">
        <span class="stat-lbl">Bheja / Confirm</span>
        <span class="stat-num">${sent + conf}</span>
      </div>
    </div>

    <div class="an-filter-bar" style="margin-bottom:10px;">
      <button type="button" class="tab-pill ${f === 'all' ? 'active' : ''}" onclick="setGuestFilter('all')">Sabhi (${total})</button>
      <button type="button" class="tab-pill ${f === 'Baaki' ? 'active' : ''}" onclick="setGuestFilter('Baaki')">Baaki (${baaki})</button>
      <button type="button" class="tab-pill ${f === 'Bheja gaya' ? 'active' : ''}" onclick="setGuestFilter('Bheja gaya')">Bheja gaya (${sent})</button>
      <button type="button" class="tab-pill ${f === 'Confirm' ? 'active' : ''}" onclick="setGuestFilter('Confirm')">Confirm (${conf})</button>
    </div>

    <input class="modal-inp adm-search" value="${esc(GUEST_STATE.query)}"
      oninput="setGuestQuery(this.value)" placeholder="Naam, shahar, disha ya kisne diya khojein..." />

    <div id="guestListMount">${renderGuestRowsHtml()}</div>
  `;
}

async function cycleGuestStatus(guestId) {
  if (!canEditGuests()) return showToast('Aapko sirf dekhne ki anumati hai');
  const g = (APP.guests || []).find(x => x.guest_id === guestId);
  if (!g) return;
  const order = ['Baaki', 'Bheja gaya', 'Confirm'];
  const curIdx = order.indexOf(g.status || 'Baaki');
  const nextStatus = order[(curIdx + 1) % order.length];

  const patch = { status: nextStatus };
  if (nextStatus !== 'Baaki') {
    if (!g.given_by && !g.given_by_name) patch.given_by = myUid() || null;
    if (!g.given_on) patch.given_on = todayIsoIN();
  }

  Object.assign(g, patch);
  saveCache();
  renderHomeView();

  const { error } = await sb.from('invite_guests').update(patch).eq('guest_id', guestId);
  if (error) showToast('Status save nahi ho paya');
  else showToast(`${g.guest_name} → ${guestStatusLabel(nextStatus)}`);
}

function sendWhatsAppInviteToGuest(guestId) {
  const g = (APP.guests || []).find(x => x.guest_id === guestId);
  if (!g) return;
  const digits = String(g.phone || '').replace(/\D/g, '');
  const waNum = digits.length === 10 ? '91' + digits : digits;
  const inviteUrl = `${location.origin}/invite`;
  const msg = `Sasneh Nimantran 🙏\n\nAadarniya ${g.guest_name} ji,\nRoshan Bhaiya ke shubh vivah (05 May 2027) mein aap saparivar sadar aamantrit hain.\n\nDigital nimantran dekhein:\n${inviteUrl}`;

  if (canEditGuests() && (g.status || 'Baaki') === 'Baaki') {
    const patch = {
      status: 'Bheja gaya',
      given_by: g.given_by || myUid() || null,
      given_on: g.given_on || todayIsoIN()
    };
    Object.assign(g, patch);
    saveCache();
    sb.from('invite_guests').update(patch).eq('guest_id', guestId).then(() => {});
  }

  closeModal();
  renderHomeView();
  const url = waNum
    ? `https://wa.me/${waNum}?text=${encodeURIComponent(msg)}`
    : `https://wa.me/?text=${encodeURIComponent(msg)}`;
  window.open(url, '_blank', 'noopener');
}

function openGuestDetailModal(guestId) {
  const g = (APP.guests || []).find(x => x.guest_id === guestId);
  if (!g) return;
  const st = g.status || 'Baaki';
  const by = resolvePersonName(g.given_by, g.given_by_name) || '—';
  const dt = formatDayMon(g.given_on) || formatDateIN(g.given_on) || '—';
  const canDel = typeof isAdminUser === 'function' && isAdminUser();
  const canEdit = canEditGuests();

  openModal(`
    <div class="inv-modal-head">
      <h3 class="modal-title" style="margin:0;">${esc(g.guest_name)}</h3>
      <span class="gst-pill ${guestStatusClass(st)}">${esc(guestStatusLabel(st))}</span>
    </div>
    ${g.city ? `<div class="task-sub">Shahar / Location: <b>${esc(g.city)}</b></div>` : ''}
    ${g.side ? `<div class="task-sub">Disha / Samooh: <b>${esc(g.side)}</b></div>` : ''}
    ${g.address ? `<div class="task-sub">Pata: <b>${esc(g.address)}</b></div>` : ''}
    ${g.phone ? `<div class="task-sub">Phone: <b>${esc(g.phone)}</b></div>` : ''}
    <div class="task-sub">Kisne diya: <b>${esc(by)}</b> · Kab: <b>${esc(dt)}</b></div>
    ${g.note ? `<div class="task-sub" style="margin-top:6px;">Note: ${esc(g.note)}</div>` : ''}

    <div style="margin-top:12px;">
      <button type="button" class="paise-toggle" style="margin:0; justify-content:center; gap:8px; color:#15803D; border-color:#BBF7D0; background:#F0FDF4;"
        onclick="sendWhatsAppInviteToGuest('${esc(g.guest_id)}')">
        <span>📲 WhatsApp par nimantran bhejein</span>
      </button>
    </div>

    <div class="modal-actions" style="justify-content:space-between;">
      ${canDel
        ? `<button id="delGuestBtn" type="button" class="btn-ghost" style="color:var(--no);"
            onclick="deleteInviteGuest('${esc(g.guest_id)}')">Delete</button>`
        : '<span></span>'}
      <div style="display:flex; gap:8px;">
        ${canEdit ? `<button type="button" class="btn-ghost btn-ic" onclick="openGuestFormModal('${esc(g.guest_id)}')">${editBtnHtml('Edit')}</button>` : ''}
        <button type="button" class="btn-primary" onclick="closeModal()">Band karein</button>
      </div>
    </div>
  `);
}

function pickGuestSideChip(val) {
  const inp = document.getElementById('mGstSide');
  if (inp) inp.value = val;
}

function openGuestFormModal(guestId = '') {
  if (!canEditGuests()) return showToast('Aapko sirf dekhne ki anumati hai');
  const g = guestId ? (APP.guests || []).find(x => x.guest_id === guestId) : null;
  const isEdit = Boolean(g);

  PICK.paidOpen = false;
  PICK.paidById = g ? (g.given_by || '') : myUid();
  PICK.paidByName = g && !g.given_by ? (g.given_by_name || '') : '';

  const st = g ? (g.status || 'Baaki') : 'Baaki';
  const sideChips = GUEST_SIDE_PRESETS.map(s =>
    `<button type="button" class="ai-chip" style="padding:4px 10px; font-size:0.75rem;" onclick="pickGuestSideChip('${esc(s)}')">${esc(s)}</button>`
  ).join('');

  openModal(`
    <div class="inv-modal-head">
      <h3 class="modal-title" style="margin:0;">${isEdit ? 'Atithi vivaran edit' : 'Naya nimantran naam'}</h3>
      <button type="button" class="inv-modal-close" onclick="closeModal()" aria-label="Band karein">✕</button>
    </div>

    <label class="modal-lbl">Naam *</label>
    <input id="mGstName" class="modal-inp" value="${esc(g ? g.guest_name : '')}" placeholder="Jaise: Shri Rajesh Maurya (Saparivar)" />

    <div class="paise-grid">
      <div>
        <label class="modal-lbl">Shahar / Location</label>
        <input id="mGstCity" class="modal-inp" value="${esc(g ? g.city : '')}" placeholder="Jaise: Jaunpur, Lucknow" />
      </div>
      <div>
        <label class="modal-lbl">Disha / Samooh</label>
        <input id="mGstSide" class="modal-inp" value="${esc(g ? g.side : '')}" placeholder="Rishtedar / Gaon..." />
      </div>
    </div>
    <div style="display:flex; flex-wrap:wrap; gap:5px; margin:-4px 0 9px;">${sideChips}</div>

    <label class="modal-lbl">Poora pata (optional)</label>
    <input id="mGstAddr" class="modal-inp" value="${esc(g ? g.address : '')}" placeholder="Gaon / Mohalla / Landmark" />

    <div class="paise-grid">
      <div>
        <label class="modal-lbl">Mobile number</label>
        <input id="mGstPhone" type="tel" class="modal-inp" value="${esc(g ? g.phone : '')}" placeholder="10 ank" />
      </div>
      <div>
        <label class="modal-lbl">Status</label>
        <select id="mGstStatus" class="modal-sel">
          <option value="Baaki" ${st === 'Baaki' ? 'selected' : ''}>Baaki</option>
          <option value="Bheja gaya" ${st === 'Bheja gaya' ? 'selected' : ''}>Bheja gaya</option>
          <option value="Confirm" ${st === 'Confirm' ? 'selected' : ''}>Confirm</option>
        </select>
      </div>
    </div>

    <div class="paise-grid">
      <div>
        <label class="modal-lbl">Kisne diya</label>
        <div id="paidPickerMount">${renderCollapsiblePicker('paid')}</div>
      </div>
      <div>
        <label class="modal-lbl">Kab diya</label>
        <input id="mGstDate" type="date" class="modal-inp" value="${esc(g && g.given_on ? g.given_on : '')}" />
      </div>
    </div>

    <textarea id="mGstNote" class="modal-inp grow-inp" rows="1" oninput="autoGrowInput(this)" placeholder="Note (optional)">${esc(g ? g.note : '')}</textarea>

    <div class="modal-actions">
      <button type="button" class="btn-ghost" onclick="closeModal()">Band karein</button>
      <button id="saveGuestBtn" type="button" class="btn-primary" onclick="saveInviteGuest('${esc(guestId)}')">Save</button>
    </div>
  `);
}

async function saveInviteGuest(editId = '') {
  if (!canEditGuests()) return;
  const guest_name = (document.getElementById('mGstName')?.value || '').trim();
  if (!guest_name) return showToast('Atithi ka naam likhein');

  const city = (document.getElementById('mGstCity')?.value || '').trim();
  const side = (document.getElementById('mGstSide')?.value || '').trim();
  const address = (document.getElementById('mGstAddr')?.value || '').trim();
  const phone = (document.getElementById('mGstPhone')?.value || '').trim();
  const status = document.getElementById('mGstStatus')?.value || 'Baaki';
  const given_by = PICK.paidById || null;
  const given_by_name = given_by ? '' : PICK.paidByName.trim();
  let given_on = document.getElementById('mGstDate')?.value || null;
  if (status !== 'Baaki' && !given_on) given_on = todayIsoIN();
  const note = (document.getElementById('mGstNote')?.value || '').trim();

  const btn = document.getElementById('saveGuestBtn');
  setBtnBusy(btn, true, 'Save...');

  if (editId) {
    const patch = { guest_name, city, side, address, phone, status, given_by, given_by_name, given_on, note };
    const { error } = await sb.from('invite_guests').update(patch).eq('guest_id', editId);
    setBtnBusy(btn, false);
    if (error) return showToast('Update fail: ' + (error.message || 'error'));

    const existing = (APP.guests || []).find(x => x.guest_id === editId);
    if (existing) Object.assign(existing, patch);
  } else {
    const guest_id = 'GST-' + Date.now().toString(36).toUpperCase();
    const row = { guest_id, guest_name, city, side, address, phone, status, given_by, given_by_name, given_on, note };
    const { error } = await sb.from('invite_guests').insert(row);
    setBtnBusy(btn, false);
    if (error) return showToast('Save fail: ' + (error.message || 'error'));

    APP.guests = [row].concat(APP.guests || []);
    if (typeof logActivity === 'function') {
      logActivity({
        projectId: null,
        actionType: 'guest_add',
        summary: `Nimantran list mein joda: ${guest_name}${city ? ' (' + city + ')' : ''}`
      });
    }
  }

  saveCache();
  closeModal();
  showToast('Saved');
  renderHomeView();
}

async function deleteInviteGuest(guestId) {
  if (typeof isAdminUser !== 'function' || !isAdminUser()) return;
  const g = (APP.guests || []).find(x => x.guest_id === guestId);
  if (!g) return;

  const btn = document.getElementById('delGuestBtn');
  setBtnBusy(btn, true, 'Delete...');
  const { error } = await sb.from('invite_guests').delete().eq('guest_id', guestId);
  setBtnBusy(btn, false);
  if (error) return showToast('Delete fail: ' + (error.message || 'error'));

  APP.guests = (APP.guests || []).filter(x => x.guest_id !== guestId);
  saveCache();
  closeModal();
  showToast('Delete ho gaya');
  renderHomeView();
}
