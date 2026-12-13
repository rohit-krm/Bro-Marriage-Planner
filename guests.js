const GUEST_STATE = {
  filter: 'all',        // 'all' | 'card_sent' | 'wa_sent' | 'baaki'
  groupBy: 'route',     // 'route' | 'side' | 'city' | 'none'
  sortBy: 'default',    // 'default' | 'az' | 'za' | 'approx_desc' | 'baaki_first'
  selectedBatches: [],
  batchPickerOpen: false,
  query: '',
  limit: 120
};

const GUEST_SIDE_PRESETS = ['Ghar', 'Padosi', 'Gaon', 'Rishtedar', 'Mitra'];
const GUEST_ROUTE_PRESETS = [
  'Ghar',
  'Padosi',
  'Gaon',
  'Damarua',
  'Rasikapur',
  'Badlapur',
  'Machhlishahr',
  'Mariyahu',
  'Jaunpur',
  'Outside'
];

const BATCH_TINT_PALETTE = [
  { rowBg: '#FFFDF9', pillBg: '#FEF3C7', pillInk: '#92400E' }, // Ghar
  { rowBg: '#F8FAFC', pillBg: '#E0F2FE', pillInk: '#075985' }, // Padosi
  { rowBg: '#F7FEE7', pillBg: '#DCFCE7', pillInk: '#166534' }, // Gaon
  { rowBg: '#FDF4FF', pillBg: '#FAE8FF', pillInk: '#86198F' }, // Damarua
  { rowBg: '#FFF7ED', pillBg: '#FFEDD5', pillInk: '#9A3412' }, // Rasikapur
  { rowBg: '#F0FDF4', pillBg: '#D1FAE5', pillInk: '#065F46' }, // Badlapur
  { rowBg: '#EFF6FF', pillBg: '#DBEAFE', pillInk: '#1E40AF' }, // Machhlishahr
  { rowBg: '#FDF2F4', pillBg: '#FCE7F3', pillInk: '#9D174D' }, // Mariyahu
  { rowBg: '#F5F3FF', pillBg: '#EDE9FE', pillInk: '#5B21B6' }, // Jaunpur
  { rowBg: '#F8FAFC', pillBg: '#F1F5F9', pillInk: '#334155' }  // Outside
];

function getBatchTintStyle(label) {
  const clean = normBatchLabel(label);
  if (!clean) return { rowBg: '#FFFFFF', pillBg: '#F4F4F5', pillInk: '#52525B' };
  const idx = GUEST_ROUTE_PRESETS.indexOf(clean);
  if (idx >= 0) return BATCH_TINT_PALETTE[idx % BATCH_TINT_PALETTE.length];
  let hash = 0;
  for (let i = 0; i < clean.length; i++) hash = ((hash << 5) - hash) + clean.charCodeAt(i);
  return BATCH_TINT_PALETTE[Math.abs(hash) % BATCH_TINT_PALETTE.length];
}

function normBatchLabel(val) {
  const s = String(val || '').trim();
  const map = {
    'घर': 'Ghar',
    'पड़ोसी': 'Padosi',
    'गाँव': 'Gaon',
    'डमरुआ': 'Damarua',
    'रसिकापुर': 'Rasikapur',
    'सराय-रसिकापुर': 'Rasikapur',
    'बदलापुर': 'Badlapur',
    'मछलीशहर': 'Machhlishahr',
    'मड़ियाहूँ': 'Mariyahu',
    'जौनपुर': 'Jaunpur',
    'रिश्तेदार': 'Rishtedar',
    'मित्र': 'Mitra'
  };
  return map[s] || s;
}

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

function setGuestFilter(f) {
  GUEST_STATE.filter = ['all', 'card_sent', 'wa_sent', 'baaki'].includes(f) ? f : 'all';
  GUEST_STATE.limit = 120;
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

function toggleGuestBatchPicker() {
  GUEST_STATE.batchPickerOpen = !GUEST_STATE.batchPickerOpen;
  renderHomeView();
}

function toggleGuestBatchMulti(batchName) {
  const idx = GUEST_STATE.selectedBatches.indexOf(batchName);
  if (idx >= 0) GUEST_STATE.selectedBatches.splice(idx, 1);
  else GUEST_STATE.selectedBatches.push(batchName);
  GUEST_STATE.limit = 120;
  renderHomeView();
}

function clearGuestBatches() {
  GUEST_STATE.selectedBatches = [];
  GUEST_STATE.limit = 120;
  renderHomeView();
}

function setGuestQuery(val) {
  GUEST_STATE.query = val || '';
  const mount = document.getElementById('guestListMount');
  if (mount) mount.innerHTML = renderGuestRowsHtml();
}

function seeMoreGuests() {
  GUEST_STATE.limit += 120;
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

function filteredGuestsList() {
  const base = Array.isArray(APP.guests) ? APP.guests : [];
  const q = GUEST_STATE.query.trim().toLowerCase();
  const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
  const selBatches = GUEST_STATE.selectedBatches;

  const filtered = base.filter(g => {
    const cardSent = isGuestCardSent(g);
    const waSent = isGuestWaSent(g);
    if (GUEST_STATE.filter === 'card_sent' && !cardSent) return false;
    if (GUEST_STATE.filter === 'wa_sent' && !waSent) return false;
    if (GUEST_STATE.filter === 'baaki' && cardSent) return false;

    const batchNorm = normBatchLabel(g.route_batch || '');
    if (selBatches.length > 0 && !selBatches.includes(batchNorm)) return false;

    if (!tokens.length) return true;
    const byName = resolvePersonName(g.given_by, g.given_by_name);
    const sideNorm = normBatchLabel(g.side || '');
    const hay = [g.guest_name, g.city, sideNorm, batchNorm, byName, g.note]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return tokens.every(w => hay.includes(w));
  });

  const grpMode = GUEST_STATE.groupBy;
  const sMode = GUEST_STATE.sortBy;

  return filtered.slice().sort((a, b) => {
    if (grpMode !== 'none') {
      const ka = grpMode === 'route'
        ? normBatchLabel(a.route_batch || a.side || 'Other')
        : (grpMode === 'side' ? normBatchLabel(a.side || 'Other') : String(a.city || 'Other').trim());
      const kb = grpMode === 'route'
        ? normBatchLabel(b.route_batch || b.side || 'Other')
        : (grpMode === 'side' ? normBatchLabel(b.side || 'Other') : String(b.city || 'Other').trim());
      if (ka !== kb) {
        const ref = grpMode === 'route' ? GUEST_ROUTE_PRESETS : (grpMode === 'side' ? GUEST_SIDE_PRESETS : []);
        const ia = ref.indexOf(ka);
        const ib = ref.indexOf(kb);
        if (ia !== -1 && ib !== -1) return ia - ib;
        if (ia !== -1) return -1;
        if (ib !== -1) return 1;
        return ka.localeCompare(kb);
      }
    }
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

function promptGuestPeopleCountModal(guestId) {
  if (!requireOnlineAction()) return;
  if (!canEditGuests()) return showToast('Aapko sirf dekhne ki anumati hai');
  const g = (APP.guests || []).find(x => x.guest_id === guestId);
  if (!g) return;
  const cur = g.approx_count != null && Number(g.approx_count) > 0 ? Math.round(Number(g.approx_count)) : 1;

  openModal(`
    <div class="inv-modal-head" style="margin-bottom:8px;">
      <h3 class="modal-title" style="margin:0; font-size:0.95rem;">People Count: ${esc(g.guest_name)}</h3>
      <button type="button" class="inv-modal-close" onclick="closeModal()">✕</button>
    </div>
    <input id="quickPeopleCntInp" type="number" min="0" max="100" class="modal-inp" value="${cur}" placeholder="1" />
    <div class="modal-actions">
      <button type="button" class="btn-ghost" onclick="closeModal()">Cancel</button>
      <button id="savePeopleCntBtn" type="button" class="btn-primary" onclick="saveGuestPeopleCount('${esc(g.guest_id)}')">Save</button>
    </div>
  `);
  setTimeout(() => {
    const inp = document.getElementById('quickPeopleCntInp');
    if (inp) { inp.focus(); inp.select(); }
  }, 40);
}

async function saveGuestPeopleCount(guestId) {
  const g = (APP.guests || []).find(x => x.guest_id === guestId);
  if (!g || !canEditGuests()) return closeModal();
  const raw = document.getElementById('quickPeopleCntInp')?.value ?? '';
  const val = raw === '' ? null : Math.max(0, Math.round(Number(raw)));

  const btn = document.getElementById('savePeopleCntBtn');
  setBtnBusy(btn, true, 'Save...');
  const { error } = await sb.from('invite_guests').update({ approx_count: val }).eq('guest_id', guestId);
  setBtnBusy(btn, false);
  if (error) return showToast('Save failed');

  g.approx_count = val;
  saveCache();
  closeModal();
  showToast('Saved');
  renderHomeView();
}

function promptGuestCardToggle(guestId) {
  if (!requireOnlineAction()) return;
  if (!canEditGuests()) return showToast('Aapko sirf dekhne ki anumati hai');
  const g = (APP.guests || []).find(x => x.guest_id === guestId);
  if (!g) return;
  const goingSent = !isGuestCardSent(g);
  const title = goingSent
    ? 'Kya aapne nimantran card de diya / bhej diya hai?'
    : 'Kya ise wapas Baaki karna hai?';

  openModal(`
    <h3 class="modal-title">${title}</h3>
    <div class="task-sub" style="margin-bottom:12px;"><b>${esc(g.guest_name)}</b></div>
    <div class="modal-actions">
      <button type="button" class="btn-ghost" onclick="closeModal()">Nahi</button>
      <button id="gstConfirmBtn" type="button" class="btn-primary" onclick="confirmGuestCardToggle('${esc(g.guest_id)}')">Haan</button>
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
  setBtnBusy(btn, true, 'Save...');
  const { error } = await sb.from('invite_guests').update(patch).eq('guest_id', guestId);
  setBtnBusy(btn, false);
  if (error) return showToast('Update fail: ' + (error.message || 'error'));

  Object.assign(g, patch);
  saveCache();
  closeModal();
  showToast(nextStatus === 'Bheja gaya' ? 'Bheja gaya mark hua' : 'Baaki mark hua');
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
    ? { bg: 'linear-gradient(155deg,#FFF7ED 0%,#FFEDD5 55%,#FDE68A 100%)', border: '#C2410C', gold: '#D97706', hdr: '#9A3412', ink: '#431407', pillBg: '#FFFBEB', pillBorder: '#F59E0B' }
    : (theme === 'emerald_gold'
      ? { bg: 'linear-gradient(155deg,#ECFDF5 0%,#D1FAE5 55%,#FEF3C7 100%)', border: '#047857', gold: '#D97706', hdr: '#065F46', ink: '#022C22', pillBg: '#FFFFFF', pillBorder: '#10B981' }
      : { bg: 'linear-gradient(155deg,#FFF8F1 0%,#FDF2F4 55%,#FEF3C7 100%)', border: '#881337', gold: '#D97706', hdr: '#881337', ink: '#271018', pillBg: '#FFFFFF', pillBorder: '#D97706' });

  const sched = Array.isArray(c.schedule_rows) && c.schedule_rows.length
    ? c.schedule_rows
    : [
        { label: 'बारात प्रस्थान', value: 'बुधवार, 05 मई 2027 · सायं 6:00 बजे' },
        { label: 'जयमाल एवं प्रीतिभोज', value: 'रात्रि 8:00 बजे से' }
      ];

  const schedRowsHtml = sched.map(r => `
    <div style="display:flex; justify-content:space-between; gap:10px; padding:7px 12px; border-bottom:1px dashed ${palette.border}33; font-size:12.5px;">
      <span style="font-weight:700; color:${palette.hdr};">${esc(r.label)}</span>
      <span style="font-weight:700; color:${palette.ink}; text-align:right;">${esc(r.value)}</span>
    </div>
  `).join('');

  // Traditional Shubh Kalash / Diya SVG header ornament + floral garland top & bottom
  const kalashDiyaSvg = `
    <svg width="42" height="36" viewBox="0 0 64 56" fill="none" style="margin:0 auto 4px; display:block;">
      <path d="M32 6 C35 12, 37 16, 32 21 C27 16, 29 12, 32 6 Z" fill="#F59E0B"/>
      <path d="M32 10 C33.5 13.5, 34 16, 32 18.5 C30 16, 30.5 13.5, 32 10 Z" fill="#FEF3C7"/>
      <ellipse cx="32" cy="24" rx="14" ry="4" fill="${palette.gold}"/>
      <path d="M18 24 C18 38, 22 48, 32 48 C42 48, 46 38, 46 24 Z" fill="${palette.hdr}"/>
      <path d="M22 33 Q32 38 42 33" stroke="#FDE68A" stroke-width="2" fill="none"/>
      <rect x="24" y="48" width="16" height="4" rx="2" fill="${palette.gold}"/>
    </svg>
  `;

  const garlandDots = Array.from({ length: 17 }).map((_, i) => {
    const col = i % 2 === 0 ? '#F59E0B' : palette.hdr;
    const r = i % 2 === 0 ? 4.5 : 3.5;
    return `<circle cx="${16 + i * 28}" cy="10" r="${r}" fill="${col}" opacity="0.85"/>`;
  }).join('');

  return `
    <div id="hdCardCanvasRoot" style="width:520px; padding:16px; background:${palette.bg}; border:3px solid ${palette.border}; border-radius:20px; font-family:'Noto Sans Devanagari','Plus Jakarta Sans',sans-serif; color:${palette.ink}; text-align:center; box-sizing:border-box; position:relative;">
      <div style="border:1.5px solid ${palette.gold}; border-radius:14px; padding:16px 18px; position:relative;">
        <svg width="100%" height="18" viewBox="0 0 480 20" style="display:block; margin-bottom:4px;">${garlandDots}</svg>
        ${kalashDiyaSvg}
        <div style="font-size:12.5px; font-weight:700; color:${palette.hdr}; letter-spacing:0.03em;">${esc(c.tag_text || '॥ श्री गणेशाय नमः ॥')}</div>
        <div style="display:inline-block; margin:6px 0 8px; padding:3px 16px; border-radius:999px; background:${palette.hdr}; color:#FFF; font-size:11.5px; font-weight:700;">${esc(c.subtitle || 'सस्नेह निमंत्रण')}</div>
        <h1 style="margin:4px 0 6px; font-size:23px; font-weight:800; color:${palette.hdr}; line-height:1.3;">${esc(c.title || 'रोशन भैया का शुभ विवाह')}</h1>

        ${(c.groom_name || c.bride_name) ? `
          <div style="font-size:14.5px; font-weight:700; color:${palette.ink}; margin:4px 0 10px;">
            ${esc(c.groom_name || 'रोशन मौर्य')} ${c.bride_name ? `संग ${esc(c.bride_name)}` : ''}
          </div>
        ` : ''}

        <div style="margin:10px auto; padding:11px 14px; border-radius:14px; background:${palette.pillBg}; border:1.5px solid ${palette.pillBorder}; box-shadow:0 4px 12px rgba(0,0,0,0.04);">
          <div style="font-size:11px; font-weight:700; color:#6B7280;">सादर आमंत्रित</div>
          <div style="font-size:18px; font-weight:800; color:${palette.hdr}; margin-top:2px;">आदरणीय ${esc(guestName)} जी (सपरिवार)</div>
          ${guestCity ? `<div style="font-size:11.5px; font-weight:600; color:#5B6270; margin-top:2px;">(${esc(guestCity)})</div>` : ''}
        </div>

        <div style="font-size:14px; font-weight:700; color:${palette.hdr}; margin:10px 0 8px;">विवाह तिथि: ${esc(c.date_text || 'बुधवार, 05 मई 2027')}</div>

        <div style="background:rgba(255,255,255,0.85); border:1px solid ${palette.gold}66; border-radius:12px; overflow:hidden; text-align:left; margin-bottom:10px;">
          <div style="background:${palette.hdr}12; padding:5px 12px; font-size:11px; font-weight:700; color:${palette.hdr}; border-bottom:1px solid ${palette.gold}44;">मांगलिक कार्यक्रम</div>
          ${schedRowsHtml}
        </div>

        <div style="font-size:12.5px; font-weight:700; color:${palette.ink}; margin-bottom:6px;">
          विवाह स्थल: ${esc(c.venue_name || 'ग्राम चकशिवरामगिरी (बनपुरवा), जौनपुर')}
        </div>
        ${c.note_text ? `<div style="font-size:11.5px; color:#4B5563; line-height:1.5; margin-top:6px;">"${esc(c.note_text)}"</div>` : ''}
        <svg width="100%" height="18" viewBox="0 0 480 20" style="display:block; margin-top:8px;">${garlandDots}</svg>
      </div>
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

// ==========================================================
// UNIFIED CLEAN GUEST TABLE (Single Table — Color-Tinted by Group, No Cluttered Section Headers)
// Columns: `[✓ Checkbox] | Atithi | Location | People Count | Group/Batch | WA`
// ==========================================================
function renderGuestTableBlock(items) {
  const canEdit = canEditGuests();
  const waMasterOn = Boolean(APP.waInviteEnabled);
  const useTint = GUEST_STATE.groupBy !== 'none';

  const trs = items.map(g => {
    const sent = isGuestCardSent(g);
    const waDone = isGuestWaSent(g);
    const hasNum = hasGuestPhone(g);
    const cityTxt = String(g.city || '—').trim();
    const batchLbl = normBatchLabel(g.route_batch || g.side || '');
    const tint = getBatchTintStyle(batchLbl);
    const rowBgStyle = useTint ? `background:${tint.rowBg};` : '';

    const rawCnt = g.approx_count;
    const cntDisplay = rawCnt != null && Number(rawCnt) > 0 ? String(Math.round(Number(rawCnt))) : '—';

    const chkHtml = `<button type="button" class="task-chk gst-chk-sm ${sent ? 'checked' : ''}"
      ${canEdit ? `onclick="event.stopPropagation(); promptGuestCardToggle('${esc(g.guest_id)}')"` : 'disabled'}
      title="${sent ? 'Card Bheja Gaya' : 'Bheja Gaya Mark Karein'}">${sent ? '✓' : ''}</button>`;

    const waBtnCls = !waMasterOn
      ? 'wa-ic-locked'
      : (waDone ? 'wa-ic-sent' : (hasNum ? 'wa-ic-ready' : 'wa-ic-empty'));
    const waTitle = !waMasterOn
      ? 'Admin ne WhatsApp send OFF rakha hai'
      : (waDone ? 'WhatsApp Bheja Ja Chuka' : (hasNum ? 'HD Card & WhatsApp Bhejein' : 'Mobile number jodein'));

    const waCellHtml = `
      <button type="button" class="gst-wa-ic-btn ${waBtnCls}" title="${waTitle}"
        onclick="handleGuestWaIconClick('${esc(g.guest_id)}')">
        ${waIconSvg()}${waDone ? '<span class="wa-tick-dot">✓✓</span>' : ''}
      </button>`;

    return `
      <tr class="${sent ? 'gst-tr-done' : ''}" style="${rowBgStyle}" onclick="openGuestDetailModal('${esc(g.guest_id)}')">
        <td style="width:28px; padding-right:2px;" onclick="event.stopPropagation()">${chkHtml}</td>
        <td class="gst-td-name">
          <div>${esc(g.guest_name)}</div>
          ${batchLbl ? `<span style="display:inline-block; margin-top:2px; padding:1px 6px; border-radius:999px; font-size:0.66rem; font-weight:500; background:${tint.pillBg}; color:${tint.pillInk};">${esc(batchLbl)}</span>` : ''}
        </td>
        <td class="gst-td-loc">${esc(cityTxt)}</td>
        <td style="text-align:center; width:56px;" onclick="event.stopPropagation(); ${canEdit ? `promptGuestPeopleCountModal('${esc(g.guest_id)}')` : ''}">
          <span style="display:inline-block; min-width:26px; padding:2px 6px; border-radius:6px; border:1px solid var(--line); background:#FFF; font-size:0.76rem; color:var(--ink); cursor:${canEdit ? 'pointer' : 'default'};">${esc(cntDisplay)}</span>
        </td>
        <td style="text-align:right; width:1%;" onclick="event.stopPropagation()">${waCellHtml}</td>
      </tr>
    `;
  }).join('');

  return `
    <div class="hisaab-tbl-wrap" style="width:100%;">
      <div class="recycler" style="border-radius:14px; width:100%;">
        <table class="gst-compact-tbl" style="width:100%;">
          <thead>
            <tr>
              <th style="width:28px;"></th>
              <th>Atithi</th>
              <th>Location</th>
              <th style="text-align:center; white-space:nowrap;">People Count</th>
              <th style="text-align:right;">WA</th>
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
    return '<div class="empty-state">Koi naam nahi mila — upar "+ Naam jodein" dabayein.</div>';
  }

  const shown = filtered.slice(0, GUEST_STATE.limit);
  const bodyHtml = renderGuestTableBlock(shown);

  const rem = Math.max(0, filtered.length - GUEST_STATE.limit);
  const moreHtml = rem > 0
    ? `<div class="more-wrap"><button type="button" class="more-btn" onclick="seeMoreGuests()">See more (${rem} aur)</button></div>`
    : '';

  return `${bodyHtml}${moreHtml}`;
}

function renderHomeGuestsHtml() {
  const all = Array.isArray(APP.guests) ? APP.guests : [];
  const totalFamilies = all.length;
  const totalApproxPeople = all.reduce((s, g) => s + (g.approx_count != null && Number(g.approx_count) > 0 ? Math.round(Number(g.approx_count)) : 0), 0);
  const cardSentN = all.filter(g => isGuestCardSent(g)).length;
  const waSentN = all.filter(g => isGuestWaSent(g)).length;
  const baakiN = Math.max(0, totalFamilies - cardSentN);
  const f = GUEST_STATE.filter;
  const canExport = !(typeof isRestrictedReadOnlyRole === 'function' && isRestrictedReadOnlyRole());

  const selCnt = GUEST_STATE.selectedBatches.length;
  const batchBtnLabel = selCnt === 0
    ? 'All Batches'
    : (selCnt === 1 ? GUEST_STATE.selectedBatches[0] : `${selCnt} Batches`);

  const batchMultiChips = GUEST_ROUTE_PRESETS.map(b => {
    const active = GUEST_STATE.selectedBatches.includes(b);
    return `
      <button type="button" class="ai-chip ${active ? 'active-chip' : ''}"
        style="padding:5px 10px; font-size:0.76rem; ${active ? 'background:var(--accent); color:#FFF; border-color:var(--accent);' : ''}"
        onclick="toggleGuestBatchMulti('${esc(b)}')">${active ? '✓ ' : ''}${esc(b)}</button>
    `;
  }).join('');

  return `
    <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:10px; flex-wrap:wrap;">
      <div class="prj-money-chip-sm" style="padding:5px 11px; font-size:0.78rem; background:#FFF8F1; border-color:#F3DFC1; font-weight:500;">
        <span>People Count: <span style="color:var(--accent); font-weight:700;">${totalApproxPeople}</span></span>
      </div>
      <button type="button" class="hdr-act-btn" style="height:32px; font-size:0.78rem;" onclick="toggleGuestBatchPicker()">
        <span>Batch: ${esc(batchBtnLabel)}</span>
        <span>${GUEST_STATE.batchPickerOpen ? '▴' : '▾'}</span>
      </button>
    </div>

    ${GUEST_STATE.batchPickerOpen ? `
      <div class="task-page-card" style="padding:10px; margin-bottom:10px; background:#FFFDF9;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
          <span style="font-size:0.75rem; font-weight:600; color:var(--muted);">Multi-Select Batches:</span>
          ${selCnt > 0 ? `<button type="button" style="border:none; background:transparent; color:var(--no); font-size:0.75rem; font-weight:700; cursor:pointer;" onclick="clearGuestBatches()">All Reset</button>` : ''}
        </div>
        <div style="display:flex; flex-wrap:wrap; gap:6px;">${batchMultiChips}</div>
      </div>
    ` : ''}

    <div class="four-stat-grid" style="margin-bottom:10px;">
      <button type="button" class="stat-box-btn ${f === 'all' ? 'active' : ''}" onclick="setGuestFilter('all')">
        <span class="stat-lbl">Kul Parivar</span>
        <span class="stat-num">${totalFamilies}</span>
      </button>
      <button type="button" class="stat-box-btn ${f === 'card_sent' ? 'active' : ''}" onclick="setGuestFilter('card_sent')">
        <span class="stat-lbl">Bheja Gaya</span>
        <span class="stat-num" style="color:var(--ok);">${cardSentN}</span>
      </button>
      <button type="button" class="stat-box-btn ${f === 'wa_sent' ? 'active' : ''}" onclick="setGuestFilter('wa_sent')">
        <span class="stat-lbl">WA Bheja</span>
        <span class="stat-num" style="color:#1D4ED8;">${waSentN}</span>
      </button>
      <button type="button" class="stat-box-btn ${f === 'baaki' ? 'active' : ''}" onclick="setGuestFilter('baaki')">
        <span class="stat-lbl">Baaki</span>
        <span class="stat-num" style="color:var(--no);">${baakiN}</span>
      </button>
    </div>

    <div style="display:flex; gap:6px; align-items:center; margin-bottom:8px;">
      <select class="adm-sel" style="flex:1; height:34px;" onchange="setGuestGroupBy(this.value)">
        <option value="route" ${GUEST_STATE.groupBy === 'route' ? 'selected' : ''}>Color Group: Batch</option>
        <option value="side" ${GUEST_STATE.groupBy === 'side' ? 'selected' : ''}>Color Group: Samooh</option>
        <option value="city" ${GUEST_STATE.groupBy === 'city' ? 'selected' : ''}>Color Group: Location</option>
        <option value="none" ${GUEST_STATE.groupBy === 'none' ? 'selected' : ''}>Color Group: Off</option>
      </select>
      <select class="adm-sel" style="flex:1; height:34px;" onchange="setGuestSortBy(this.value)">
        <option value="default" ${GUEST_STATE.sortBy === 'default' ? 'selected' : ''}>Sort: Default</option>
        <option value="az" ${GUEST_STATE.sortBy === 'az' ? 'selected' : ''}>Sort: A → Z</option>
        <option value="za" ${GUEST_STATE.sortBy === 'za' ? 'selected' : ''}>Sort: Z → A</option>
        <option value="approx_desc" ${GUEST_STATE.sortBy === 'approx_desc' ? 'selected' : ''}>Sort: Zyada Log</option>
        <option value="baaki_first" ${GUEST_STATE.sortBy === 'baaki_first' ? 'selected' : ''}>Sort: Baaki Pehle</option>
      </select>
    </div>

    <div style="display:flex; gap:6px; align-items:center; margin-bottom:10px;">
      <input class="modal-inp adm-search" style="margin-bottom:0; flex:1;" value="${esc(GUEST_STATE.query)}"
        oninput="setGuestQuery(this.value)" placeholder="Naam, location ya batch khojein..." />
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
      .replace(/\{date\}/gi, c.date_text || '05 May 2027')
      .replace(/\{venue\}/gi, c.venue_name || 'Jaunpur');
  }
  return `॥ श्री गणेशाय नमः ॥\n\nSasneh Nimantran 🙏\n\nAadarniya ${g.guest_name} Ji,\nRoshan Bhaiya ke shubh vivah (05 May 2027) mein aap saparivar sadar aamantrit hain.\n\nDigital card dekhein:\n${inviteUrl}`;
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
  const cntDisplay = g.approx_count != null && Number(g.approx_count) > 0 ? Math.round(Number(g.approx_count)) : '—';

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
      <span class="gst-pill ${sent ? 'gst-ok' : 'gst-due'}">${sent ? '✓ Bheja Gaya' : 'Baaki'}</span>
    </div>

    <div class="gst-ic-list">
      ${icRow(pinSvg, [g.city, normBatchLabel(g.route_batch)].filter(Boolean).join(' · '))}
      ${icRow(tagSvg, normBatchLabel(g.side))}
      ${icRow(usersSvg, `People Count: ${cntDisplay}`)}
      ${icRow(userSvg, `${by} · ${dt}`)}
      ${icRow(noteSvg, g.note)}
    </div>

    <div style="margin-top:12px;">
      ${waDone ? `<div style="font-size:0.8rem; font-weight:700; color:#1D4ED8; text-align:center; margin-bottom:6px;">✓✓ WhatsApp par nimantran bhej diya gaya</div>` : ''}
      <button type="button" class="paise-toggle" style="margin:0; justify-content:center; gap:8px; color:${APP.waInviteEnabled ? '#15803D' : 'var(--muted)'}; border-color:${APP.waInviteEnabled ? '#BBF7D0' : 'var(--line)'}; background:${APP.waInviteEnabled ? '#F0FDF4' : '#F4F4F5'};"
        onclick="handleGuestWaIconClick('${esc(g.guest_id)}')">
        <span>📲 ${APP.waInviteEnabled ? 'HD Card & WhatsApp Bhejein' : 'WhatsApp Send Abhi Admin se OFF hai'}</span>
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
  const approxVal = g ? (g.approx_count != null && Number(g.approx_count) > 0 ? Math.round(Number(g.approx_count)) : '') : 1;
  const routeVal = g ? normBatchLabel(g.route_batch || '') : '';
  const sideVal = g ? normBatchLabel(g.side || '') : '';

  const sideChips = GUEST_SIDE_PRESETS.map(s =>
    `<button type="button" class="ai-chip" style="padding:4px 10px; font-size:0.75rem;" onclick="pickGuestSideChip('${esc(s)}')">${esc(s)}</button>`
  ).join('');

  const routeOpts = GUEST_ROUTE_PRESETS.map(r =>
    `<option value="${esc(r)}" ${r === routeVal ? 'selected' : ''}>${esc(r)}</option>`
  ).join('');

  openModal(`
    <div class="inv-modal-head">
      <h3 class="modal-title" style="margin:0;">${isEdit ? 'Atithi Vivaran Edit' : 'Naya Nimantran Naam'}</h3>
      <button type="button" class="inv-modal-close" onclick="closeModal()" aria-label="Close">✕</button>
    </div>

    <label class="modal-lbl">Naam *</label>
    <input id="mGstName" class="modal-inp" value="${esc(g ? g.guest_name : '')}" placeholder="Shri Rajesh Maurya" />

    <div class="paise-grid">
      <div>
        <label class="modal-lbl">Location (Village / City)</label>
        <input id="mGstCity" class="modal-inp" value="${esc(g ? g.city : '')}" placeholder="Chakshivramgiri / Jaunpur" />
      </div>
      <div>
        <label class="modal-lbl">People Count</label>
        <input id="mGstApprox" type="number" min="0" max="100" class="modal-inp" value="${approxVal}" placeholder="1" />
      </div>
    </div>

    <div class="paise-grid">
      <div>
        <label class="modal-lbl">Batch</label>
        <select id="mGstRoute" class="modal-sel">
          <option value="">-- Batch Chunein --</option>
          ${routeOpts}
        </select>
      </div>
      <div>
        <label class="modal-lbl">Samooh (Side)</label>
        <input id="mGstSide" class="modal-inp" value="${esc(sideVal)}" placeholder="Padosi / Rishtedar..." />
      </div>
    </div>
    <div style="display:flex; flex-wrap:wrap; gap:5px; margin:-4px 0 9px;">${sideChips}</div>

    <div class="paise-grid">
      <div>
        <label class="modal-lbl">Mobile Number</label>
        <input id="mGstPhone" type="tel" class="modal-inp" value="${esc(g ? g.phone : '')}" placeholder="10 ank" />
      </div>
      <div>
        <label class="modal-lbl">Card Status</label>
        <select id="mGstStatus" class="modal-sel">
          <option value="Baaki" ${st === 'Baaki' ? 'selected' : ''}>Baaki</option>
          <option value="Bheja gaya" ${st === 'Bheja gaya' ? 'selected' : ''}>Bheja Gaya</option>
          <option value="Confirm" ${st === 'Confirm' ? 'selected' : ''}>Confirm</option>
        </select>
      </div>
    </div>

    <div class="paise-grid">
      <div>
        <label class="modal-lbl">Kisne Diya</label>
        <div id="paidPickerMount">${renderCollapsiblePicker('paid')}</div>
      </div>
      <div>
        <label class="modal-lbl">Kab Diya</label>
        <input id="mGstDate" type="date" class="modal-inp" value="${esc(g && g.given_on ? g.given_on : '')}" />
      </div>
    </div>

    <textarea id="mGstNote" class="modal-inp grow-inp" rows="1" oninput="autoGrowInput(this)" placeholder="Note (optional)">${esc(g ? g.note : '')}</textarea>

    <div class="modal-actions">
      <button type="button" class="btn-ghost" onclick="closeModal()">Cancel</button>
      <button id="saveGuestBtn" type="button" class="btn-primary" onclick="saveInviteGuest('${esc(guestId)}')">Save</button>
    </div>
  `);
}

async function saveInviteGuest(editId = '') {
  if (!requireOnlineAction()) return;
  if (!canEditGuests()) return;
  const guest_name = (document.getElementById('mGstName')?.value || '').trim();
  if (!guest_name) return showToast('Atithi ka naam likhein');

  const rawApprox = document.getElementById('mGstApprox')?.value ?? '';
  const approx_count = rawApprox === '' ? null : Math.max(0, Math.round(Number(rawApprox)));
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
  setBtnBusy(btn, true, 'Save...');

  if (editId) {
    const patch = { guest_name, event_type: 'both', approx_count, city, side, route_batch, phone, status, given_by, given_by_name, given_on, note };
    const { error } = await sb.from('invite_guests').update(patch).eq('guest_id', editId);
    setBtnBusy(btn, false);
    if (error) return showToast('Update fail: ' + (error.message || 'error'));

    const existing = (APP.guests || []).find(x => x.guest_id === editId);
    if (existing) Object.assign(existing, patch);
  } else {
    const guest_id = 'GST-' + Date.now().toString(36).toUpperCase();
    const row = { guest_id, guest_name, event_type: 'both', approx_count, city, side, route_batch, phone, status, given_by, given_by_name, given_on, note, wa_sent: false };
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
  if (!requireOnlineAction()) return;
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
