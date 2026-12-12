const GUEST_STATE = {
  filter: 'all', // 'all' | 'card_sent' | 'wa_sent' | 'baaki'
  query: '',
  limit: 40
};

const GUEST_SIDE_PRESETS = ['गाँव', 'रिश्तेदार', 'शहर', 'मित्र', 'ऑफिस'];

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
  GUEST_STATE.filter = ['all', 'card_sent', 'wa_sent', 'baaki'].includes(f) ? f : 'all';
  GUEST_STATE.limit = 40;
  renderHomeView();
}

function setGuestQuery(val) {
  GUEST_STATE.query = val || '';
  const mount = document.getElementById('guestListMount');
  if (mount) mount.innerHTML = renderGuestRowsHtml();
}

function seeMoreGuests() {
  GUEST_STATE.limit += 40;
  renderHomeView();
}

function isGuestCardSent(g) {
  const st = (g && g.status) || 'Baaki';
  return st === 'Bheja gaya' || st === 'Confirm';
}

function isGuestWaSent(g) {
  return Boolean(g && g.wa_sent);
}

function hasGuestPhone(g) {
  const digits = String((g && g.phone) || '').replace(/\D/g, '');
  return digits.length >= 10;
}

function filteredGuestsList() {
  const list = Array.isArray(APP.guests) ? APP.guests : [];
  const q = GUEST_STATE.query.trim().toLowerCase();
  const tokens = q ? q.split(/\s+/).filter(Boolean) : [];

  return list.filter(g => {
    const cardSent = isGuestCardSent(g);
    const waSent = isGuestWaSent(g);
    if (GUEST_STATE.filter === 'card_sent' && !cardSent) return false;
    if (GUEST_STATE.filter === 'wa_sent' && !waSent) return false;
    if (GUEST_STATE.filter === 'baaki' && cardSent) return false;
    if (!tokens.length) return true;
    const byName = resolvePersonName(g.given_by, g.given_by_name);
    const hay = [g.guest_name, g.city, g.side, g.phone, byName, g.note]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return tokens.every(w => hay.includes(w));
  });
}

function promptGuestCardToggle(guestId) {
  if (!requireOnlineAction()) return;
  if (!canEditGuests()) return showToast('Aapko sirf dekhne ki anumati hai');
  const g = (APP.guests || []).find(x => x.guest_id === guestId);
  if (!g) return;
  const goingSent = !isGuestCardSent(g);
  const title = goingSent
    ? 'क्या आपने निमंत्रण कार्ड दे दिया / भेज दिया है?'
    : 'क्या इसे वापस बाकी करना है?';

  openModal(`
    <h3 class="modal-title">${title}</h3>
    <div class="task-sub" style="margin-bottom:12px;"><b>${esc(g.guest_name)}</b></div>
    <div class="modal-actions">
      <button type="button" class="btn-ghost" onclick="closeModal()">नहीं</button>
      <button id="gstConfirmBtn" type="button" class="btn-primary" onclick="confirmGuestCardToggle('${esc(g.guest_id)}')">हाँ</button>
    </div>
  `);
}

async function confirmGuestCardToggle(guestId) {
  if (!requireOnlineAction()) return closeModal();
  const g = (APP.guests || []).find(x => x.guest_id === guestId);
  if (!g || !canEditGuests()) return closeModal();

  const nextStatus = isGuestCardSent(g) ? 'Baaki' : 'Bheja gaya';
  const patch = { status: nextStatus };
  if (nextStatus !== 'Baaki') {
    if (!g.given_by && !g.given_by_name) patch.given_by = myUid() || null;
    if (!g.given_on) patch.given_on = todayIsoIN();
  }

  const btn = document.getElementById('gstConfirmBtn');
  setBtnBusy(btn, true, 'सेव...');
  const { error } = await sb.from('invite_guests').update(patch).eq('guest_id', guestId);
  setBtnBusy(btn, false);
  if (error) return showToast('Update fail: ' + (error.message || 'error'));

  Object.assign(g, patch);
  saveCache();
  closeModal();
  showToast(nextStatus === 'Bheja gaya' ? 'कार्ड भेजा गया मार्क हुआ' : 'बाकी मार्क हुआ');
  renderHomeView();
}

function waIconSvg() {
  return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path>
  </svg>`;
}

function handleGuestWaIconClick(guestId) {
  const g = (APP.guests || []).find(x => x.guest_id === guestId);
  if (!g) return;
  if (!hasGuestPhone(g)) {
    if (!canEditGuests()) return showToast('Mobile number add nahi hai');
    if (!requireOnlineAction()) return;
    openModal(`
      <div class="inv-modal-head">
        <h3 class="modal-title" style="margin:0;">Mobile Number Jodein</h3>
        <button type="button" class="inv-modal-close" onclick="closeModal()">✕</button>
      </div>
      <div class="task-sub" style="margin-bottom:8px;"><b>${esc(g.guest_name)}</b> ko WhatsApp par nimantran bhejne ke liye number daalein:</div>
      <input id="quickWaPhoneInp" type="tel" class="modal-inp" placeholder="10 ank ka mobile number" />
      <div class="modal-actions">
        <button type="button" class="btn-ghost" onclick="closeModal()">Band karein</button>
        <button id="saveAndSendWaBtn" type="button" class="btn-primary" onclick="savePhoneAndSendWa('${esc(g.guest_id)}')">Save & Send WA</button>
      </div>
    `);
    setTimeout(() => {
      const inp = document.getElementById('quickWaPhoneInp');
      if (inp) inp.focus();
    }, 40);
    return;
  }

  openModal(`
    <h3 class="modal-title">WhatsApp Nimantran</h3>
    <div class="task-sub" style="margin-bottom:12px;"><b>${esc(g.guest_name)}</b> (${esc(g.phone)}) ko WhatsApp par nimantran bhejein?</div>
    <div class="modal-actions">
      <button type="button" class="btn-ghost" onclick="closeModal()">Nahi</button>
      <button type="button" class="btn-primary" onclick="sendWhatsAppInviteToGuest('${esc(g.guest_id)}')">Haan, Bhejein</button>
    </div>
  `);
}

async function savePhoneAndSendWa(guestId) {
  if (!requireOnlineAction()) return;
  const g = (APP.guests || []).find(x => x.guest_id === guestId);
  if (!g) return;
  const raw = (document.getElementById('quickWaPhoneInp')?.value || '').trim();
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 10) return showToast('Sahi 10 ank ka mobile number daalein');

  const btn = document.getElementById('saveAndSendWaBtn');
  setBtnBusy(btn, true, 'Save...');
  const { error } = await sb.from('invite_guests').update({ phone: raw }).eq('guest_id', guestId);
  setBtnBusy(btn, false);
  if (error) return showToast('Save fail: ' + (error.message || 'error'));

  g.phone = raw;
  saveCache();
  sendWhatsAppInviteToGuest(guestId);
}

function renderGuestRowsHtml() {
  const filtered = filteredGuestsList();
  if (!filtered.length) {
    return '<div class="empty-state">कोई नाम नहीं मिला — ऊपर "+ नाम जोड़ें" दबाएं।</div>';
  }

  const canEdit = canEditGuests();
  const shown = filtered.slice(0, GUEST_STATE.limit);

  const trs = shown.map(g => {
    const sent = isGuestCardSent(g);
    const waDone = isGuestWaSent(g);
    const hasNum = hasGuestPhone(g);
    const cityTxt = String(g.city || g.side || '—').trim();

    const chkHtml = `<button type="button" class="task-chk gst-chk-sm ${sent ? 'checked' : ''}"
      ${canEdit ? `onclick="event.stopPropagation(); promptGuestCardToggle('${esc(g.guest_id)}')"` : 'disabled'}
      title="${sent ? 'कार्ड दिया गया' : 'कार्ड भेजा गया मार्क करें'}">${sent ? '✓' : ''}</button>`;

    const waBtnCls = waDone ? 'wa-ic-sent' : (hasNum ? 'wa-ic-ready' : 'wa-ic-empty');
    const waTitle = waDone ? 'WhatsApp भेजा जा चुका' : (hasNum ? 'WhatsApp भेजें' : 'Mobile number जोड़ें');

    return `
      <tr class="${sent ? 'gst-tr-done' : ''}" onclick="openGuestDetailModal('${esc(g.guest_id)}')">
        <td style="width:28px; padding-right:2px;" onclick="event.stopPropagation()">${chkHtml}</td>
        <td class="gst-td-name">${esc(g.guest_name)}</td>
        <td class="gst-td-loc">${esc(cityTxt)}</td>
        <td style="text-align:right; width:1%;" onclick="event.stopPropagation()">
          <button type="button" class="gst-wa-ic-btn ${waBtnCls}" title="${waTitle}"
            onclick="handleGuestWaIconClick('${esc(g.guest_id)}')">
            ${waIconSvg()}${waDone ? '<span class="wa-tick-dot">✓✓</span>' : ''}
          </button>
        </td>
      </tr>
    `;
  }).join('');

  const rem = Math.max(0, filtered.length - GUEST_STATE.limit);
  const moreHtml = rem > 0
    ? `<div class="more-wrap"><button type="button" class="more-btn" onclick="seeMoreGuests()">See more (${rem} और)</button></div>`
    : '';

  return `
    <div class="hisaab-tbl-wrap">
      <div class="recycler" style="border-radius:14px;">
        <table class="gst-compact-tbl">
          <thead>
            <tr>
              <th style="width:28px;"></th>
              <th>अतिथि</th>
              <th>शहर</th>
              <th style="text-align:right;">WA</th>
            </tr>
          </thead>
          <tbody>${trs}</tbody>
        </table>
      </div>
    </div>
    ${moreHtml}
  `;
}

function renderHomeGuestsHtml() {
  const all = Array.isArray(APP.guests) ? APP.guests : [];
  const total = all.length;
  const cardSentN = all.filter(g => isGuestCardSent(g)).length;
  const waSentN = all.filter(g => isGuestWaSent(g)).length;
  const baakiN = Math.max(0, total - cardSentN);
  const f = GUEST_STATE.filter;
  const canExport = !(typeof isRestrictedReadOnlyRole === 'function' && isRestrictedReadOnlyRole());

  return `
    <div class="four-stat-grid" style="margin-bottom:10px;">
      <button type="button" class="stat-box-btn ${f === 'all' ? 'active' : ''}" onclick="setGuestFilter('all')">
        <span class="stat-lbl">कुल अतिथि</span>
        <span class="stat-num">${total}</span>
      </button>
      <button type="button" class="stat-box-btn ${f === 'card_sent' ? 'active' : ''}" onclick="setGuestFilter('card_sent')">
        <span class="stat-lbl">भेजा गया</span>
        <span class="stat-num" style="color:var(--ok);">${cardSentN}</span>
      </button>
      <button type="button" class="stat-box-btn ${f === 'wa_sent' ? 'active' : ''}" onclick="setGuestFilter('wa_sent')">
        <span class="stat-lbl">WA भेजा</span>
        <span class="stat-num" style="color:#1D4ED8;">${waSentN}</span>
      </button>
      <button type="button" class="stat-box-btn ${f === 'baaki' ? 'active' : ''}" onclick="setGuestFilter('baaki')">
        <span class="stat-lbl">बाकी</span>
        <span class="stat-num" style="color:var(--no);">${baakiN}</span>
      </button>
    </div>

    <div style="display:flex; gap:6px; align-items:center; margin-bottom:10px;">
      <input class="modal-inp adm-search" style="margin-bottom:0; flex:1;" value="${esc(GUEST_STATE.query)}"
        oninput="setGuestQuery(this.value)" placeholder="नाम या शहर खोजें..." />
      ${canExport ? `<button type="button" class="hdr-act-btn" style="height:40px; border-radius:10px;"
        onclick="openExportModal(true, 'guests')" title="Nimantran List Export">⬇ Export</button>` : ''}
    </div>

    <div id="guestListMount">${renderGuestRowsHtml()}</div>
  `;
}

function buildGuestWhatsAppMessage(g) {
  const inviteUrl = `${location.origin}/invite`;
  const customTpl = (typeof ADMIN_STATE !== 'undefined' && ADMIN_STATE.inviteData && ADMIN_STATE.inviteData.whatsapp_template)
    || (APP.inviteCard && APP.inviteCard.whatsapp_template)
    || '';

  if (customTpl.trim()) {
    return customTpl
      .replace(/\{name\}/gi, g.guest_name || '')
      .replace(/\{link\}/gi, inviteUrl);
  }
  return `सस्नेह निमंत्रण 🙏\n\nआदरणीय ${g.guest_name} जी,\nरोशन भैया के शुभ विवाह (05 मई 2027) में आप सपरिवार सादर आमंत्रित हैं।\n\nडिजिटल निमंत्रण देखें:\n${inviteUrl}`;
}

async function sendWhatsAppInviteToGuest(guestId) {
  const g = (APP.guests || []).find(x => x.guest_id === guestId);
  if (!g) return;
  const digits = String(g.phone || '').replace(/\D/g, '');
  const waNum = digits.length === 10 ? '91' + digits : digits;
  const msg = buildGuestWhatsAppMessage(g);

  if (canEditGuests() && !g.wa_sent && !isAppOffline()) {
    const patch = { wa_sent: true };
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
  const sent = isGuestCardSent(g);
  const waDone = isGuestWaSent(g);
  const by = resolvePersonName(g.given_by, g.given_by_name) || '—';
  const dt = formatDayMon(g.given_on) || formatDateIN(g.given_on) || '—';
  const canDel = typeof isAdminUser === 'function' && isAdminUser();
  const canEdit = canEditGuests();

  const icRow = (svg, val) => val ? `
    <div class="gst-ic-row">
      <span class="gst-ic-box">${svg}</span>
      <span class="gst-ic-val">${esc(val)}</span>
    </div>` : '';

  const pinSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>`;
  const tagSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"></path><line x1="7" y1="7" x2="7.01" y2="7"></line></svg>`;
  const homeSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M3 10.5 12 3l9 7.5"></path><path d="M5 9.5V20h14V9.5"></path></svg>`;
  const phoneSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"></path></svg>`;
  const userSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>`;
  const noteSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="8" y1="6" x2="21" y2="6"></line><line x1="8" y1="12" x2="21" y2="12"></line><line x1="8" y1="18" x2="21" y2="18"></line><line x1="3" y1="6" x2="3.01" y2="6"></line><line x1="3" y1="12" x2="3.01" y2="12"></line><line x1="3" y1="18" x2="3.01" y2="18"></line></svg>`;

  openModal(`
    <div class="inv-modal-head">
      <h3 class="modal-title" style="margin:0;">${esc(g.guest_name)}</h3>
      <span class="gst-pill ${sent ? 'gst-ok' : 'gst-due'}">${sent ? '✓ कार्ड भेजा' : 'बाकी'}</span>
    </div>

    <div class="gst-ic-list">
      ${icRow(pinSvg, g.city)}
      ${icRow(tagSvg, g.side)}
      ${icRow(homeSvg, g.address)}
      ${icRow(phoneSvg, g.phone)}
      ${icRow(userSvg, `${by} · ${dt}`)}
      ${icRow(noteSvg, g.note)}
    </div>

    <div style="margin-top:12px;">
      ${waDone ? `<div style="font-size:0.8rem; font-weight:800; color:#1D4ED8; text-align:center; margin-bottom:6px;">✓✓ WhatsApp पर निमंत्रण भेज दिया गया</div>` : ''}
      <button type="button" class="paise-toggle" style="margin:0; justify-content:center; gap:8px; color:#15803D; border-color:#BBF7D0; background:#F0FDF4;"
        onclick="handleGuestWaIconClick('${esc(g.guest_id)}')">
        <span>📲 ${waDone ? 'WhatsApp पर दोबारा भेजें' : 'WhatsApp पर निमंत्रण भेजें'}</span>
      </button>
    </div>

    <div class="modal-actions" style="justify-content:space-between;">
      ${canDel
        ? `<button id="delGuestBtn" type="button" class="btn-ghost" style="color:var(--no);"
            onclick="deleteInviteGuest('${esc(g.guest_id)}')">🗑️</button>`
        : '<span></span>'}
      <div style="display:flex; gap:8px;">
        ${canEdit ? `<button type="button" class="btn-ghost btn-ic" onclick="openGuestFormModal('${esc(g.guest_id)}')">${editBtnHtml('Edit')}</button>` : ''}
        <button type="button" class="btn-primary" onclick="closeModal()">✕</button>
      </div>
    </div>
  `);
}

function pickGuestSideChip(val) {
  const inp = document.getElementById('mGstSide');
  if (inp) inp.value = val;
}

function openGuestFormModal(guestId = '') {
  if (!requireOnlineAction()) return;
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
      <h3 class="modal-title" style="margin:0;">${isEdit ? 'अतिथि विवरण एडिट' : 'नया निमंत्रण नाम'}</h3>
      <button type="button" class="inv-modal-close" onclick="closeModal()" aria-label="बंद करें">✕</button>
    </div>

    <label class="modal-lbl">नाम *</label>
    <input id="mGstName" class="modal-inp" value="${esc(g ? g.guest_name : '')}" placeholder="श्री राजेश मौर्य (सपरिवार)" />

    <div class="paise-grid">
      <div>
        <label class="modal-lbl">शहर / लोकेशन</label>
        <input id="mGstCity" class="modal-inp" value="${esc(g ? g.city : '')}" placeholder="जौनपुर, लखनऊ" />
      </div>
      <div>
        <label class="modal-lbl">दिशा / समूह</label>
        <input id="mGstSide" class="modal-inp" value="${esc(g ? g.side : '')}" placeholder="गाँव / रिश्तेदार..." />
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
        <label class="modal-lbl">कार्ड स्टेटस</label>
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
      <button type="button" class="btn-ghost" onclick="closeModal()">रद्द करें</button>
      <button id="saveGuestBtn" type="button" class="btn-primary" onclick="saveInviteGuest('${esc(guestId)}')">Save</button>
    </div>
  `);
}

async function saveInviteGuest(editId = '') {
  if (!requireOnlineAction()) return;
  if (!canEditGuests()) return;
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
    const row = { guest_id, guest_name, city, side, address, phone, status, given_by, given_by_name, given_on, note, wa_sent: false };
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
  if (!requireOnlineAction()) return;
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
