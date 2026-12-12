const GUEST_STATE = {
  eventMode: 'baaraat', // 'baaraat' | 'bahubhoj'
  filter: 'all',        // 'all' | 'card_sent' | 'wa_sent' | 'baaki'
  groupBy: 'route',     // 'none' | 'route' | 'side' | 'city'
  sortBy: 'default',    // 'default' | 'az' | 'za' | 'approx_desc' | 'baaki_first'
  query: '',
  limit: 60
};

const GUEST_SIDE_PRESETS = ['घर', 'पड़ोसी', 'गाँव', 'रिश्तेदार', 'मित्र'];
const GUEST_ROUTE_PRESETS = [
  'घर',
  'पड़ोसी',
  'गाँव (Banpurwa)',
  'डमरुआ बैच',
  'सराय–रसिकापुर बैच',
  'मछलीशहर बैच',
  'सरैया–मड़ियाहूँ बैच',
  'जौनपुर बैच',
  'सिंगरामऊ–बदलापुर बैच',
  'भरसवाँ–बेलवाई बैच',
  'बाहर (Outstation)'
];

function canEditGuests() {
  if (typeof canAccessGuestsTab === 'function') return canAccessGuestsTab();
  if (typeof isLimitedUser === 'function' && isLimitedUser()) return false;
  if (typeof isViewerUser === 'function' && isViewerUser()) return false;
  return true;
}

async function loadInviteGuests() {
  if (!canEditGuests()) {
    APP.guests = [];
    return;
  }
  const { data } = await sb
    .from('invite_guests')
    .select('*')
    .order('created_at', { ascending: true })
    .limit(1500);
  if (Array.isArray(data)) APP.guests = data;
  else if (!Array.isArray(APP.guests)) APP.guests = [];
}

function setGuestEventMode(mode) {
  GUEST_STATE.eventMode = mode === 'bahubhoj' ? 'bahubhoj' : 'baaraat';
  GUEST_STATE.filter = 'all';
  GUEST_STATE.limit = 60;
  renderHomeView();
}

function setGuestFilter(f) {
  GUEST_STATE.filter = ['all', 'card_sent', 'wa_sent', 'baaki'].includes(f) ? f : 'all';
  GUEST_STATE.limit = 60;
  renderHomeView();
}

function setGuestGroupBy(val) {
  GUEST_STATE.groupBy = ['none', 'route', 'side', 'city'].includes(val) ? val : 'route';
  renderHomeView();
}

function setGuestSortBy(val) {
  GUEST_STATE.sortBy = ['default', 'az', 'za', 'approx_desc', 'baaki_first'].includes(val) ? val : 'default';
  renderHomeView();
}

function setGuestQuery(val) {
  GUEST_STATE.query = val || '';
  const mount = document.getElementById('guestListMount');
  if (mount) mount.innerHTML = renderGuestRowsHtml();
}

function seeMoreGuests() {
  GUEST_STATE.limit += 60;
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

function guestApproxNum(g) {
  const n = Number(g && g.approx_count);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 1;
}

function eventScopedGuestsList() {
  const list = Array.isArray(APP.guests) ? APP.guests : [];
  if (GUEST_STATE.eventMode === 'bahubhoj') {
    return list;
  }
  return list.filter(g => String(g.event_type || 'both').toLowerCase() !== 'bahubhoj');
}

function filteredGuestsList() {
  const base = eventScopedGuestsList();
  const q = GUEST_STATE.query.trim().toLowerCase();
  const tokens = q ? q.split(/\s+/).filter(Boolean) : [];

  const filtered = base.filter(g => {
    const cardSent = isGuestCardSent(g);
    const waSent = isGuestWaSent(g);
    if (GUEST_STATE.filter === 'card_sent' && !cardSent) return false;
    if (GUEST_STATE.filter === 'wa_sent' && !waSent) return false;
    if (GUEST_STATE.filter === 'baaki' && cardSent) return false;
    if (!tokens.length) return true;
    const byName = resolvePersonName(g.given_by, g.given_by_name);
    const hay = [g.guest_name, g.city, g.side, g.route_batch, byName, g.note]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return tokens.every(w => hay.includes(w));
  });

  const sMode = GUEST_STATE.sortBy;
  return filtered.slice().sort((a, b) => {
    if (sMode === 'az') return String(a.guest_name || '').localeCompare(String(b.guest_name || ''));
    if (sMode === 'za') return String(b.guest_name || '').localeCompare(String(a.guest_name || ''));
    if (sMode === 'approx_desc') return guestApproxNum(b) - guestApproxNum(a);
    if (sMode === 'baaki_first') {
      const sa = isGuestCardSent(a) ? 1 : 0;
      const sbVal = isGuestCardSent(b) ? 1 : 0;
      if (sa !== sbVal) return sa - sbVal;
    }
    return 0;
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
  if (!APP.waInviteEnabled) {
    return showToast('Admin ne abhi WhatsApp Nimantran Send OFF rakha hai');
  }
  const g = (APP.guests || []).find(x => x.guest_id === guestId);
  if (!g) return;
  if (String(g.event_type || 'both').toLowerCase() === 'bahubhoj') {
    return showToast('Bahubhoj atithiyon ke liye abhi WhatsApp nimantran band hai');
  }

  if (!hasGuestPhone(g)) {
    if (!canEditGuests()) return showToast('Mobile number add nahi hai');
    if (!requireOnlineAction()) return;
    openModal(`
      <div class="inv-modal-head">
        <h3 class="modal-title" style="margin:0;">Mobile Number Jodein</h3>
        <button type="button" class="inv-modal-close" onclick="closeModal()">✕</button>
      </div>
      <div class="task-sub" style="margin-bottom:8px;"><b>${esc(g.guest_name)}</b> ko Personalized Card & WhatsApp bhejne ke liye number daalein:</div>
      <input id="quickWaPhoneInp" type="tel" class="modal-inp" placeholder="10 ank ka mobile number" />
      <div class="modal-actions">
        <button type="button" class="btn-ghost" onclick="closeModal()">Band karein</button>
        <button id="saveAndSendWaBtn" type="button" class="btn-primary" onclick="savePhoneAndOpenCardSend('${esc(g.guest_id)}')">Save & Card Banayein</button>
      </div>
    `);
    setTimeout(() => {
      const inp = document.getElementById('quickWaPhoneInp');
      if (inp) inp.focus();
    }, 40);
    return;
  }

  openPersonalizedGuestCardModal(g);
}

async function savePhoneAndOpenCardSend(guestId) {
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
  renderHomeView();
  openPersonalizedGuestCardModal(g);
}

function buildRoyalCardHtml(guestName, guestCity) {
  const c = APP.inviteCard || {};
  const theme = c.card_theme || 'royal_maroon';
  const palette = theme === 'sacred_saffron'
    ? { bg: 'linear-gradient(145deg,#FFF7ED 0%,#FFEDD5 55%,#FDE68A 100%)', border: '#D97706', hdr: '#9A3412', ink: '#431407', pillBg: '#FEF3C7', pillBorder: '#F59E0B' }
    : (theme === 'emerald_gold'
      ? { bg: 'linear-gradient(145deg,#ECFDF5 0%,#D1FAE5 55%,#FEF3C7 100%)', border: '#047857', hdr: '#065F46', ink: '#022C22', pillBg: '#FFFFFF', pillBorder: '#10B981' }
      : { bg: 'linear-gradient(145deg,#FFF8F1 0%,#FDF2F4 55%,#FEF3C7 100%)', border: '#881337', hdr: '#881337', ink: '#271018', pillBg: '#FFFFFF', pillBorder: '#F59E0B' });

  const sched = Array.isArray(c.schedule_rows) && c.schedule_rows.length
    ? c.schedule_rows
    : [
        { label: 'बारात प्रस्थान', value: 'बुधवार, 05 मई 2027 · सायं 6:00 बजे' },
        { label: 'जयमाल व प्रीतिभोज', value: 'रात्रि 8:00 बजे से' }
      ];

  const schedRowsHtml = sched.map(r => `
    <div style="display:flex; justify-content:space-between; padding:6px 10px; border-bottom:1px dashed ${palette.border}33; font-size:12.5px;">
      <span style="font-weight:700; color:${palette.hdr};">${esc(r.label)}</span>
      <span style="font-weight:800; color:${palette.ink};">${esc(r.value)}</span>
    </div>
  `).join('');

  return `
    <div id="hdCardCanvasRoot" style="width:520px; padding:22px; background:${palette.bg}; border:4px double ${palette.border}; border-radius:20px; font-family:'Plus Jakarta Sans',sans-serif; color:${palette.ink}; text-align:center; box-sizing:border-box;">
      <div style="font-size:12px; font-weight:800; color:${palette.hdr}; letter-spacing:0.04em;">${esc(c.tag_text || '॥ श्री गणेशाय नमः ॥')}</div>
      <div style="display:inline-block; margin:6px 0 8px; padding:3px 14px; border-radius:999px; background:${palette.hdr}; color:#FFF; font-size:11px; font-weight:800;">${esc(c.subtitle || 'सस्नेह निमंत्रण')}</div>
      <h1 style="margin:4px 0 6px; font-size:24px; font-weight:800; color:${palette.hdr}; line-height:1.25;">${esc(c.title || 'रोशन भैया का शुभ विवाह')}</h1>

      ${(c.groom_name || c.bride_name) ? `
        <div style="font-size:14px; font-weight:800; color:${palette.ink}; margin:4px 0 10px;">
          ${esc(c.groom_name || 'रोशन मौर्य')} ${c.bride_name ? `संग ${esc(c.bride_name)}` : ''}
        </div>
      ` : ''}

      <div style="margin:10px auto; padding:12px 14px; border-radius:14px; background:${palette.pillBg}; border:1.5px solid ${palette.pillBorder}; box-shadow:0 4px 12px rgba(0,0,0,0.05);">
        <div style="font-size:11px; font-weight:700; color:#6B7280;">सादर आमंत्रित</div>
        <div style="font-size:18px; font-weight:800; color:${palette.hdr}; margin-top:2px;">आदरणीय ${esc(guestName)} जी</div>
        ${guestCity ? `<div style="font-size:11.5px; font-weight:700; color:#5B6270; margin-top:2px;">(${esc(guestCity)})</div>` : ''}
      </div>

      <div style="font-size:14px; font-weight:800; color:${palette.hdr}; margin:10px 0 8px;">📅 ${esc(c.date_text || 'बुधवार, 05 मई 2027')}</div>

      <div style="background:rgba(255,255,255,0.78); border:1px solid ${palette.border}44; border-radius:12px; overflow:hidden; text-align:left; margin-bottom:10px;">
        ${schedRowsHtml}
      </div>

      <div style="font-size:12px; font-weight:700; color:${palette.ink}; margin-bottom:6px;">
        📍 ${esc(c.venue_name || 'ग्राम चकशिवरामगिरी (बनपुरवा), जौनपुर')}
      </div>
      ${c.note_text ? `<div style="font-size:11px; font-style:italic; color:#4B5563; line-height:1.45; margin-top:6px;">"${esc(c.note_text)}"</div>` : ''}
    </div>
  `;
}

function previewPersonalizedGuestCard(sampleName, sampleCity) {
  openModal(`
    <div class="inv-modal-head">
      <h3 class="modal-title" style="margin:0;">HD Card Preview</h3>
      <button type="button" class="inv-modal-close" onclick="closeModal()">✕</button>
    </div>
    <div style="overflow-x:auto; padding:4px 0;">
      <div style="transform:scale(0.68); transform-origin:top left; width:520px; height:340px;">
        ${buildRoyalCardHtml(sampleName, sampleCity)}
      </div>
    </div>
    <div class="modal-actions">
      <button type="button" class="btn-primary" onclick="closeModal()">Band karein</button>
    </div>
  `);
}

function openPersonalizedGuestCardModal(g) {
  openModal(`
    <div class="inv-modal-head">
      <h3 class="modal-title" style="margin:0;">HD Card & WhatsApp</h3>
      <button type="button" class="inv-modal-close" onclick="closeModal()">✕</button>
    </div>
    <div class="task-sub" style="margin-bottom:8px;"><b>${esc(g.guest_name)}</b> ke naam ka HD Card taiyar hai:</div>
    <div style="overflow-x:auto; margin-bottom:10px;">
      <div style="transform:scale(0.66); transform-origin:top left; width:520px; height:330px;">
        ${buildRoyalCardHtml(g.guest_name, g.city)}
      </div>
    </div>
    <div class="paise-grid">
      <button id="dlHdCardBtn" type="button" class="btn-ghost" onclick="generateAndSendGuestCard('${esc(g.guest_id)}', 'download')">🖼️ HD Card PNG</button>
      <button id="sendHdWaBtn" type="button" class="btn-primary" onclick="generateAndSendGuestCard('${esc(g.guest_id)}', 'whatsapp')">📲 Send WhatsApp</button>
    </div>
  `);
}

async function generateAndSendGuestCard(guestId, actionMode) {
  const g = (APP.guests || []).find(x => x.guest_id === guestId);
  if (!g) return;
  const btn = document.getElementById(actionMode === 'download' ? 'dlHdCardBtn' : 'sendHdWaBtn');
  setBtnBusy(btn, true, 'HD Card...');

  let host = null;
  try {
    const html2pdf = await loadHtml2PdfLib();
    host = document.createElement('div');
    host.style.cssText = 'position:fixed; left:0; top:0; width:520px; z-index:-1; pointer-events:none; background:#FFF;';
    host.innerHTML = buildRoyalCardHtml(g.guest_name, g.city);
    document.body.appendChild(host);
    const rootEl = host.querySelector('#hdCardCanvasRoot');

    const canvas = await html2pdf().set({
      html2canvas: { scale: 2, x: 0, y: 0, scrollX: 0, scrollY: 0, width: 520, windowWidth: 520, useCORS: true, logging: false }
    }).from(rootEl).toCanvas().get('canvas');
    const pngBlob = await new Promise(res => canvas.toBlob(b => res(b), 'image/png'));
    host.remove();
    host = null;

    if (pngBlob) {
      const cleanFile = `Nimantran_${String(g.guest_name || 'Guest').replace(/[^a-zA-Z0-9]/g, '_')}.png`;
      if (actionMode === 'download') {
        triggerBlobDownload(pngBlob, cleanFile);
        showToast('HD Card PNG download ho gaya');
        setBtnBusy(btn, false);
        return;
      }

      if (canEditGuests() && !g.wa_sent && !isAppOffline()) {
        g.wa_sent = true;
        saveCache();
        sb.from('invite_guests').update({ wa_sent: true }).eq('guest_id', guestId).then(() => {});
      }

      const msg = buildGuestWhatsAppMessage(g);
      if (navigator.share && navigator.canShare) {
        const fileObj = new File([pngBlob], cleanFile, { type: 'image/png' });
        if (navigator.canShare({ files: [fileObj] })) {
          closeModal();
          renderHomeView();
          await navigator.share({ files: [fileObj], text: msg, title: 'Vivah Nimantran' });
          return;
        }
      }

      triggerBlobDownload(pngBlob, cleanFile);
      const digits = String(g.phone || '').replace(/\D/g, '');
      const waNum = digits.length === 10 ? '91' + digits : digits;
      closeModal();
      renderHomeView();
      const waUrl = waNum
        ? `https://wa.me/${waNum}?text=${encodeURIComponent(msg)}`
        : `https://wa.me/?text=${encodeURIComponent(msg)}`;
      window.open(waUrl, '_blank', 'noopener');
      showToast('HD Card download hua — WhatsApp mein attach karke bhejein');
    }
  } catch (e) {
    if (host) host.remove();
    showToast('Card generate nahi ho paya');
  } finally {
    setBtnBusy(btn, false);
  }
}

function renderGuestTableBlock(items) {
  const canEdit = canEditGuests();
  const isBahubhoj = GUEST_STATE.eventMode === 'bahubhoj';
  const waMasterOn = Boolean(APP.waInviteEnabled);

  const trs = items.map(g => {
    const sent = isGuestCardSent(g);
    const waDone = isGuestWaSent(g);
    const hasNum = hasGuestPhone(g);
    const cityTxt = String(g.city || g.side || '—').trim();
    const approxN = guestApproxNum(g);
    const isBahubhojOnly = String(g.event_type || 'both').toLowerCase() === 'bahubhoj';

    const chkHtml = `<button type="button" class="task-chk gst-chk-sm ${sent ? 'checked' : ''}"
      ${canEdit ? `onclick="event.stopPropagation(); promptGuestCardToggle('${esc(g.guest_id)}')"` : 'disabled'}
      title="${sent ? 'कार्ड दिया गया' : 'कार्ड भेजा गया मार्क करें'}">${sent ? '✓' : ''}</button>`;

    let waCellHtml = '';
    if (!isBahubhoj && !isBahubhojOnly) {
      const waBtnCls = !waMasterOn
        ? 'wa-ic-locked'
        : (waDone ? 'wa-ic-sent' : (hasNum ? 'wa-ic-ready' : 'wa-ic-empty'));
      const waTitle = !waMasterOn
        ? 'Admin ne WhatsApp send OFF rakha hai'
        : (waDone ? 'WhatsApp भेजा जा चुका' : (hasNum ? 'HD Card & WhatsApp भेजें' : 'Mobile number जोड़ें'));
      waCellHtml = `
        <button type="button" class="gst-wa-ic-btn ${waBtnCls}" title="${waTitle}"
          onclick="handleGuestWaIconClick('${esc(g.guest_id)}')">
          ${waIconSvg()}${waDone ? '<span class="wa-tick-dot">✓✓</span>' : ''}
        </button>`;
    }

    return `
      <tr class="${sent ? 'gst-tr-done' : ''}" onclick="openGuestDetailModal('${esc(g.guest_id)}')">
        <td style="width:28px; padding-right:2px;" onclick="event.stopPropagation()">${chkHtml}</td>
        <td class="gst-td-name">
          <span>${esc(g.guest_name)}</span>
          ${approxN > 1 ? `<span class="gst-approx-tag">×${approxN}</span>` : ''}
        </td>
        <td class="gst-td-loc">${esc(cityTxt)}</td>
        ${!isBahubhoj ? `<td style="text-align:right; width:1%;" onclick="event.stopPropagation()">${waCellHtml}</td>` : ''}
      </tr>
    `;
  }).join('');

  return `
    <div class="hisaab-tbl-wrap">
      <div class="recycler" style="border-radius:14px;">
        <table class="gst-compact-tbl">
          <thead>
            <tr>
              <th style="width:28px;"></th>
              <th>अतिथि</th>
              <th>स्थान</th>
              ${!isBahubhoj ? '<th style="text-align:right;">WA</th>' : ''}
            </tr>
          </thead>
          <tbody>${trs}</tbody>
        </table>
      </div>
    </div>
  `;
}

function renderGuestRowsHtml() {
  const filtered = filteredGuestsList();
  if (!filtered.length) {
    return '<div class="empty-state">कोई नाम नहीं मिला — ऊपर "+ नाम जोड़ें" दबाएं।</div>';
  }

  const shown = filtered.slice(0, GUEST_STATE.limit);
  const grpMode = GUEST_STATE.groupBy;
  let bodyHtml = '';

  if (grpMode === 'none') {
    bodyHtml = renderGuestTableBlock(shown);
  } else {
    const groups = {};
    shown.forEach(g => {
      const key = grpMode === 'route'
        ? (String(g.route_batch || g.side || 'अन्य').trim())
        : (grpMode === 'side'
          ? (String(g.side || 'अन्य').trim())
          : (String(g.city || 'अन्य').trim()));
      if (!groups[key]) groups[key] = [];
      groups[key].push(g);
    });

    const routeOrder = GUEST_ROUTE_PRESETS;
    const sideOrder = GUEST_SIDE_PRESETS;
    const keys = Object.keys(groups).sort((a, b) => {
      const ref = grpMode === 'route' ? routeOrder : (grpMode === 'side' ? sideOrder : []);
      const ia = ref.indexOf(a);
      const ib = ref.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b);
    });

    bodyHtml = keys.map(k => {
      const items = groups[k];
      const grpApprox = items.reduce((s, x) => s + guestApproxNum(x), 0);
      return `
        <div class="gst-grp-sec">
          <div class="gst-grp-hd">
            <span>${esc(k)}</span>
            <span class="gst-grp-cnt">${items.length} परिवार · ~${grpApprox} लोग</span>
          </div>
          ${renderGuestTableBlock(items)}
        </div>
      `;
    }).join('');
  }

  const rem = Math.max(0, filtered.length - GUEST_STATE.limit);
  const moreHtml = rem > 0
    ? `<div class="more-wrap"><button type="button" class="more-btn" onclick="seeMoreGuests()">See more (${rem} और)</button></div>`
    : '';

  return `${bodyHtml}${moreHtml}`;
}

function renderHomeGuestsHtml() {
  const scoped = eventScopedGuestsList();
  const totalFamilies = scoped.length;
  const totalApproxPeople = scoped.reduce((s, g) => s + guestApproxNum(g), 0);
  const cardSentN = scoped.filter(g => isGuestCardSent(g)).length;
  const waSentN = scoped.filter(g => isGuestWaSent(g)).length;
  const baakiN = Math.max(0, totalFamilies - cardSentN);
  const f = GUEST_STATE.filter;
  const isBahubhoj = GUEST_STATE.eventMode === 'bahubhoj';
  const canExport = !(typeof isRestrictedReadOnlyRole === 'function' && isRestrictedReadOnlyRole());

  return `
    <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:10px; flex-wrap:wrap;">
      <div class="tab-pills">
        <button type="button" class="tab-pill ${!isBahubhoj ? 'active' : ''}" onclick="setGuestEventMode('baaraat')">🐎 बारात लिस्ट</button>
        <button type="button" class="tab-pill ${isBahubhoj ? 'active' : ''}" onclick="setGuestEventMode('bahubhoj')">🍽️ बहुभोज लिस्ट</button>
      </div>
      <div class="prj-money-chip-sm" style="padding:4px 10px; font-size:0.78rem; background:#FFF8F1; border-color:#F3DFC1;">
        <span>कुल अनुमानित लोग: <b style="color:var(--accent);">~${totalApproxPeople}</b></span>
      </div>
    </div>

    <div class="four-stat-grid" style="margin-bottom:10px;">
      <button type="button" class="stat-box-btn ${f === 'all' ? 'active' : ''}" onclick="setGuestFilter('all')">
        <span class="stat-lbl">कुल परिवार</span>
        <span class="stat-num">${totalFamilies}</span>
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

    <div style="display:flex; gap:6px; align-items:center; margin-bottom:8px;">
      <select class="adm-sel" style="flex:1; height:34px;" onchange="setGuestGroupBy(this.value)">
        <option value="route" ${GUEST_STATE.groupBy === 'route' ? 'selected' : ''}>Group: वितरण बैच (Route)</option>
        <option value="side" ${GUEST_STATE.groupBy === 'side' ? 'selected' : ''}>Group: समूह (घर/पड़ोसी/गाँव)</option>
        <option value="city" ${GUEST_STATE.groupBy === 'city' ? 'selected' : ''}>Group: स्थान (Location)</option>
        <option value="none" ${GUEST_STATE.groupBy === 'none' ? 'selected' : ''}>Group: सभी एक साथ (Flat)</option>
      </select>
      <select class="adm-sel" style="flex:1; height:34px;" onchange="setGuestSortBy(this.value)">
        <option value="default" ${GUEST_STATE.sortBy === 'default' ? 'selected' : ''}>Sort: Default</option>
        <option value="az" ${GUEST_STATE.sortBy === 'az' ? 'selected' : ''}>Sort: A → Z</option>
        <option value="za" ${GUEST_STATE.sortBy === 'za' ? 'selected' : ''}>Sort: Z → A</option>
        <option value="approx_desc" ${GUEST_STATE.sortBy === 'approx_desc' ? 'selected' : ''}>Sort: ज़्यादा लोग पहले</option>
        <option value="baaki_first" ${GUEST_STATE.sortBy === 'baaki_first' ? 'selected' : ''}>Sort: बाकी पहले</option>
      </select>
    </div>

    <div style="display:flex; gap:6px; align-items:center; margin-bottom:10px;">
      <input class="modal-inp adm-search" style="margin-bottom:0; flex:1;" value="${esc(GUEST_STATE.query)}"
        oninput="setGuestQuery(this.value)" placeholder="नाम, स्थान या बैच खोजें..." />
      ${canExport ? `<button type="button" class="hdr-act-btn" style="height:40px; border-radius:10px;"
        onclick="openExportModal(true, 'guests')" title="Nimantran List Export">⬇ Export</button>` : ''}
    </div>

    <div id="guestListMount">${renderGuestRowsHtml()}</div>
  `;
}

function buildGuestWhatsAppMessage(g) {
  const inviteUrl = `${location.origin}/invite`;
  const c = APP.inviteCard || {};
  const customTpl = c.whatsapp_template || '';

  if (customTpl.trim()) {
    return customTpl
      .replace(/\{name\}/gi, g.guest_name || '')
      .replace(/\{link\}/gi, inviteUrl)
      .replace(/\{date\}/gi, c.date_text || '05 मई 2027')
      .replace(/\{venue\}/gi, c.venue_name || 'जौनपुर');
  }
  return `॥ श्री गणेशाय नमः ॥\n\nसस्नेह निमंत्रण 🙏\n\nआदरणीय ${g.guest_name} जी,\nरोशन भैया के शुभ विवाह (05 मई 2027) में आप सपरिवार सादर आमंत्रित हैं।\n\nडिजिटल निमंत्रण देखें:\n${inviteUrl}`;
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
  const approxN = guestApproxNum(g);
  const evLabel = String(g.event_type || 'both') === 'bahubhoj' ? 'केवल बहुभोज' : 'बारात + बहुभोज';
  const isBahubhojOnly = String(g.event_type || 'both').toLowerCase() === 'bahubhoj';

  const icRow = (svg, val) => val ? `
    <div class="gst-ic-row">
      <span class="gst-ic-box">${svg}</span>
      <span class="gst-ic-val">${esc(val)}</span>
    </div>` : '';

  const pinSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>`;
  const tagSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"></path><line x1="7" y1="7" x2="7.01" y2="7"></line></svg>`;
  const usersSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>`;
  const userSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>`;
  const noteSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="8" y1="6" x2="21" y2="6"></line><line x1="8" y1="12" x2="21" y2="12"></line><line x1="8" y1="18" x2="21" y2="18"></line><line x1="3" y1="6" x2="3.01" y2="6"></line><line x1="3" y1="12" x2="3.01" y2="12"></line><line x1="3" y1="18" x2="3.01" y2="18"></line></svg>`;

  openModal(`
    <div class="inv-modal-head">
      <h3 class="modal-title" style="margin:0;">${esc(g.guest_name)}</h3>
      <span class="gst-pill ${sent ? 'gst-ok' : 'gst-due'}">${sent ? '✓ कार्ड भेजा' : 'बाकी'}</span>
    </div>

    <div class="gst-ic-list">
      ${icRow(pinSvg, [g.city, g.route_batch].filter(Boolean).join(' · '))}
      ${icRow(tagSvg, [g.side, evLabel].filter(Boolean).join(' · '))}
      ${icRow(usersSvg, `अनुमानित अतिथि: ~${approxN} लोग`)}
      ${icRow(userSvg, `${by} · ${dt}`)}
      ${icRow(noteSvg, g.note)}
    </div>

    ${!isBahubhojOnly ? `
      <div style="margin-top:12px;">
        ${waDone ? `<div style="font-size:0.8rem; font-weight:800; color:#1D4ED8; text-align:center; margin-bottom:6px;">✓✓ WhatsApp पर निमंत्रण भेज दिया गया</div>` : ''}
        <button type="button" class="paise-toggle" style="margin:0; justify-content:center; gap:8px; color:${APP.waInviteEnabled ? '#15803D' : 'var(--muted)'}; border-color:${APP.waInviteEnabled ? '#BBF7D0' : 'var(--line)'}; background:${APP.waInviteEnabled ? '#F0FDF4' : '#F4F4F5'};"
          onclick="handleGuestWaIconClick('${esc(g.guest_id)}')">
          <span>📲 ${APP.waInviteEnabled ? 'HD Card & WhatsApp भेजें' : 'WhatsApp Send अभी Admin से OFF है'}</span>
        </button>
      </div>
    ` : ''}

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
  const evType = g ? (g.event_type || 'both') : (GUEST_STATE.eventMode === 'bahubhoj' ? 'bahubhoj' : 'both');
  const approxVal = g ? guestApproxNum(g) : 1;
  const routeVal = g ? (g.route_batch || '') : '';

  const sideChips = GUEST_SIDE_PRESETS.map(s =>
    `<button type="button" class="ai-chip" style="padding:4px 10px; font-size:0.75rem;" onclick="pickGuestSideChip('${esc(s)}')">${esc(s)}</button>`
  ).join('');

  const routeOpts = GUEST_ROUTE_PRESETS.map(r =>
    `<option value="${esc(r)}" ${r === routeVal ? 'selected' : ''}>${esc(r)}</option>`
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
        <label class="modal-lbl">निमंत्रण श्रेणी</label>
        <select id="mGstEventType" class="modal-sel">
          <option value="both" ${evType === 'both' || evType === 'baaraat' ? 'selected' : ''}>बारात + बहुभोज</option>
          <option value="bahubhoj" ${evType === 'bahubhoj' ? 'selected' : ''}>केवल बहुभोज</option>
        </select>
      </div>
      <div>
        <label class="modal-lbl">अनुमानित लोग (Approx)</label>
        <input id="mGstApprox" type="number" min="1" max="50" class="modal-inp" value="${approxVal}" />
      </div>
    </div>

    <div class="paise-grid">
      <div>
        <label class="modal-lbl">स्थान (Village / City)</label>
        <input id="mGstCity" class="modal-inp" value="${esc(g ? g.city : '')}" placeholder="Chakshivramgiri / Jaunpur" />
      </div>
      <div>
        <label class="modal-lbl">समूह (Side)</label>
        <input id="mGstSide" class="modal-inp" value="${esc(g ? g.side : '')}" placeholder="पड़ोसी / रिश्तेदार..." />
      </div>
    </div>
    <div style="display:flex; flex-wrap:wrap; gap:5px; margin:-4px 0 9px;">${sideChips}</div>

    <label class="modal-lbl">वितरण बैच / दिशा (Route Batch)</label>
    <select id="mGstRoute" class="modal-sel">
      <option value="">-- बैच चुनें --</option>
      ${routeOpts}
    </select>

    <div class="paise-grid">
      <div>
        <label class="modal-lbl">मोबाइल नंबर (Hidden in List)</label>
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

  const event_type = document.getElementById('mGstEventType')?.value || 'both';
  const approx_count = Math.max(1, Number(document.getElementById('mGstApprox')?.value || 1));
  const city = (document.getElementById('mGstCity')?.value || '').trim();
  const side = (document.getElementById('mGstSide')?.value || '').trim();
  const route_batch = (document.getElementById('mGstRoute')?.value || '').trim();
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
    const patch = { guest_name, event_type, approx_count, city, side, route_batch, phone, status, given_by, given_by_name, given_on, note };
    const { error } = await sb.from('invite_guests').update(patch).eq('guest_id', editId);
    setBtnBusy(btn, false);
    if (error) return showToast('Update fail: ' + (error.message || 'error'));

    const existing = (APP.guests || []).find(x => x.guest_id === editId);
    if (existing) Object.assign(existing, patch);
  } else {
    const guest_id = 'GST-' + Date.now().toString(36).toUpperCase();
    const row = { guest_id, guest_name, event_type, approx_count, city, side, route_batch, phone, status, given_by, given_by_name, given_on, note, wa_sent: false };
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
