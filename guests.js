const GUEST_STATE = {
  filter: 'all', // 'all' | 'Baaki' | 'Bheja gaya' | 'Confirm'
  query: '',
  limit: 25
};

const GUEST_SIDE_PRESETS = ['रिश्तेदार', 'गाँव', 'शहर', 'मित्र', 'ऑफिस'];

async function loadInviteGuests() {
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
  if (st === 'Bheja gaya') return 'भेजा गया';
  if (st === 'Confirm') return 'कन्फ़र्म';
  return 'बाकी';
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
    return '<div class="empty-state">कोई नाम नहीं मिला — ऊपर "+ नाम जोड़ें" दबाएं।</div>';
  }

  const shown = filtered.slice(0, GUEST_STATE.limit);
  const rows = shown.map(g => {
    const st = g.status || 'Baaki';
    const byName = resolvePersonName(g.given_by, g.given_by_name);
    const dt = formatDayMon(g.given_on);

    const locParts = [g.city, g.side].filter(Boolean);
    const metaParts = [];
    if (locParts.length) metaParts.push(esc(locParts.join(' · ')));
    if (st !== 'Baaki' && (byName || dt)) {
      metaParts.push(esc([byName, dt].filter(Boolean).join(' (' ) + (byName && dt ? ')' : '')));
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
              onclick="cycleGuestStatus('${esc(g.guest_id)}')" title="स्टेटस बदलें">
              ${esc(guestStatusLabel(st))}
            </button>
          </div>
        </div>
      </div>
    `;
  }).join('');

  const moreHtml = filtered.length > GUEST_STATE.limit
    ? `<div class="more-wrap"><button type="button" class="more-btn" onclick="seeMoreGuests()">See more (${filtered.length - GUEST_STATE.limit} और)</button></div>`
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
        <span class="stat-lbl">कुल अतिथि</span>
        <span class="stat-num">${total}</span>
      </div>
      <div class="stat-card stat-due" onclick="setGuestFilter('Baaki')" style="cursor:pointer;">
        <span class="stat-lbl">बाकी</span>
        <span class="stat-num">${baaki}</span>
      </div>
      <div class="stat-card stat-paid" onclick="setGuestFilter('Confirm')" style="cursor:pointer;">
        <span class="stat-lbl">भेजा / कन्फ़र्म</span>
        <span class="stat-num">${sent + conf}</span>
      </div>
    </div>

    <div class="an-filter-bar" style="margin-bottom:10px;">
      <button type="button" class="tab-pill ${f === 'all' ? 'active' : ''}" onclick="setGuestFilter('all')">सभी (${total})</button>
      <button type="button" class="tab-pill ${f === 'Baaki' ? 'active' : ''}" onclick="setGuestFilter('Baaki')">बाकी (${baaki})</button>
      <button type="button" class="tab-pill ${f === 'Bheja gaya' ? 'active' : ''}" onclick="setGuestFilter('Bheja gaya')">भेजा गया (${sent})</button>
      <button type="button" class="tab-pill ${f === 'Confirm' ? 'active' : ''}" onclick="setGuestFilter('Confirm')">कन्फ़र्म (${conf})</button>
    </div>

    <input class="modal-inp adm-search" value="${esc(GUEST_STATE.query)}"
      oninput="setGuestQuery(this.value)" placeholder="नाम, शहर, दिशा या किसने दिया खोजें..." />

    <div id="guestListMount">${renderGuestRowsHtml()}</div>
  `;
}

async function cycleGuestStatus(guestId) {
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
  if (error) showToast('स्टेटस सेव नहीं हो पाया');
  else showToast(`${g.guest_name} → ${guestStatusLabel(nextStatus)}`);
}

function sendWhatsAppInviteToGuest(guestId) {
  const g = (APP.guests || []).find(x => x.guest_id === guestId);
  if (!g) return;
  const digits = String(g.phone || '').replace(/\D/g, '');
  const waNum = digits.length === 10 ? '91' + digits : digits;
  const inviteUrl = `${location.origin}/invite`;
  const msg = `सस्नेह निमंत्रण 🙏\n\nआदरणीय ${g.guest_name} जी,\nरोशन भैया के शुभ विवाह (05 मई 2027) में आप सपरिवार सादर आमंत्रित हैं।\n\nडिजिटल निमंत्रण देखें:\n${inviteUrl}`;

  if ((g.status || 'Baaki') === 'Baaki') {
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

  openModal(`
    <div class="inv-modal-head">
      <h3 class="modal-title" style="margin:0;">${esc(g.guest_name)}</h3>
      <span class="gst-pill ${guestStatusClass(st)}">${esc(guestStatusLabel(st))}</span>
    </div>
    ${g.city ? `<div class="task-sub">शहर / लोकेशन: <b>${esc(g.city)}</b></div>` : ''}
    ${g.side ? `<div class="task-sub">दिशा / समूह: <b>${esc(g.side)}</b></div>` : ''}
    ${g.address ? `<div class="task-sub">पता: <b>${esc(g.address)}</b></div>` : ''}
    ${g.phone ? `<div class="task-sub">फ़ोन: <b>${esc(g.phone)}</b></div>` : ''}
    <div class="task-sub">किसने दिया: <b>${esc(by)}</b> · कब: <b>${esc(dt)}</b></div>
    ${g.note ? `<div class="task-sub" style="margin-top:6px;">नोट: ${esc(g.note)}</div>` : ''}

    <div style="margin-top:12px;">
      <button type="button" class="paise-toggle" style="margin:0; justify-content:center; gap:8px; color:#15803D; border-color:#BBF7D0; background:#F0FDF4;"
        onclick="sendWhatsAppInviteToGuest('${esc(g.guest_id)}')">
        <span>📲 WhatsApp पर निमंत्रण भेजें</span>
      </button>
    </div>

    <div class="modal-actions" style="justify-content:space-between;">
      ${canDel
        ? `<button id="delGuestBtn" type="button" class="btn-ghost" style="color:var(--no);"
            onclick="deleteInviteGuest('${esc(g.guest_id)}')">डिलीट</button>`
        : '<span></span>'}
      <div style="display:flex; gap:8px;">
        <button type="button" class="btn-ghost btn-ic" onclick="openGuestFormModal('${esc(g.guest_id)}')">${editBtnHtml('एडिट')}</button>
        <button type="button" class="btn-primary" onclick="closeModal()">बंद करें</button>
      </div>
    </div>
  `);
}

function pickGuestSideChip(val) {
  const inp = document.getElementById('mGstSide');
  if (inp) inp.value = val;
}

function openGuestFormModal(guestId = '') {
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
      <h3 class="modal-title" style="margin:0;">${isEdit ? 'अतिथि विवरण एडिट' : 'नया निमंत्रण नाम'}</h3>
      <button type="button" class="inv-modal-close" onclick="closeModal()" aria-label="बंद करें">✕</button>
    </div>

    <label class="modal-lbl">नाम *</label>
    <input id="mGstName" class="modal-inp" value="${esc(g ? g.guest_name : '')}" placeholder="जैसे: श्री राजेश मौर्य (सपरिवार)" />

    <div class="paise-grid">
      <div>
        <label class="modal-lbl">शहर / मुख्य लोकेशन</label>
        <input id="mGstCity" class="modal-inp" value="${esc(g ? g.city : '')}" placeholder="जैसे: जौनपुर, लखनऊ" />
      </div>
      <div>
        <label class="modal-lbl">दिशा / समूह</label>
        <input id="mGstSide" class="modal-inp" value="${esc(g ? g.side : '')}" placeholder="रिश्तेदार / गाँव..." />
      </div>
    </div>
    <div style="display:flex; flex-wrap:wrap; gap:5px; margin:-4px 0 9px;">${sideChips}</div>

    <label class="modal-lbl">पूरा पता (वैकल्पिक)</label>
    <input id="mGstAddr" class="modal-inp" value="${esc(g ? g.address : '')}" placeholder="ग्राम / मोहल्ला / लैंडमार्क" />

    <div class="paise-grid">
      <div>
        <label class="modal-lbl">मोबाइल नंबर</label>
        <input id="mGstPhone" type="tel" class="modal-inp" value="${esc(g ? g.phone : '')}" placeholder="10 अंक" />
      </div>
      <div>
        <label class="modal-lbl">स्टेटस</label>
        <select id="mGstStatus" class="modal-sel">
          <option value="Baaki" ${st === 'Baaki' ? 'selected' : ''}>बाकी</option>
          <option value="Bheja gaya" ${st === 'Bheja gaya' ? 'selected' : ''}>भेजा गया</option>
          <option value="Confirm" ${st === 'Confirm' ? 'selected' : ''}>कन्फ़र्म</option>
        </select>
      </div>
    </div>

    <div class="paise-grid">
      <div>
        <label class="modal-lbl">किसने दिया</label>
        <div id="paidPickerMount">${renderCollapsiblePicker('paid')}</div>
      </div>
      <div>
        <label class="modal-lbl">कब दिया</label>
        <input id="mGstDate" type="date" class="modal-inp" value="${esc(g && g.given_on ? g.given_on : '')}" />
      </div>
    </div>

    <textarea id="mGstNote" class="modal-inp grow-inp" rows="1" oninput="autoGrowInput(this)" placeholder="नोट (वैकल्पिक)">${esc(g ? g.note : '')}</textarea>

    <div class="modal-actions">
      <button type="button" class="btn-ghost" onclick="closeModal()">बंद करें</button>
      <button id="saveGuestBtn" type="button" class="btn-primary" onclick="saveInviteGuest('${esc(guestId)}')">Save</button>
    </div>
  `);
}

async function saveInviteGuest(editId = '') {
  const guest_name = (document.getElementById('mGstName')?.value || '').trim();
  if (!guest_name) return showToast('अतिथि का नाम लिखें');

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
  setBtnBusy(btn, true, 'सेव...');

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
        summary: `निमंत्रण सूची में जोड़ा: ${guest_name}${city ? ' (' + city + ')' : ''}`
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
  setBtnBusy(btn, true, 'डिलीट...');
  const { error } = await sb.from('invite_guests').delete().eq('guest_id', guestId);
  setBtnBusy(btn, false);
  if (error) return showToast('Delete fail: ' + (error.message || 'error'));

  APP.guests = (APP.guests || []).filter(x => x.guest_id !== guestId);
  saveCache();
  closeModal();
  showToast('डिलीट हो गया');
  renderHomeView();
}
