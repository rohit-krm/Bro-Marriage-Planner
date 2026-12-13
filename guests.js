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
    ? { bg: 'radial-gradient(circle at 50% 42%, #9A3412 0%, #6C220A 62%, #431407 100%)', archBg: '#2B0C03', border: '#F59E0B', gold: '#FDE047', accent: '#FDBA74', pillBg: 'linear-gradient(90deg,#FDE047,#D97706)', pillInk: '#2B0C03' }
    : (theme === 'emerald_gold'
      ? { bg: 'radial-gradient(circle at 50% 42%, #065F46 0%, #044130 62%, #022C22 100%)', archBg: '#011C15', border: '#EBC058', gold: '#FFE89E', accent: '#A7F3D0', pillBg: 'linear-gradient(90deg,#F7CE68,#C2861B)', pillInk: '#022C22' }
      : { bg: 'radial-gradient(circle at 50% 42%, #8A0E22 0%, #580513 62%, #33020A 100%)', archBg: '#3E030D', border: '#EBC058', gold: '#FFE89E', accent: '#ECCBB3', pillBg: 'linear-gradient(90deg,#F7CE68,#C2861B)', pillInk: '#33020A' });

  const rawSched = Array.isArray(c.schedule_rows) && c.schedule_rows.length
    ? c.schedule_rows.filter(r => !String(r.label || '').includes('प्रीतिभोज') && !String(r.label || '').includes('जयमाल'))
    : [];
  const sched = rawSched.length >= 2
    ? rawSched
    : [
        { label: 'बारात प्रस्थान', value: 'बुधवार, 05 मई 2027 · शाम 7:00 बजे' },
        { label: 'विदाई', value: 'गुरुवार, 06 मई 2027 · सुबह 5:00 बजे' }
      ];

  const schedRowsHtml = sched.map((r, idx) => `
    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:7px 14px; ${idx > 0 ? 'border-top:1px solid rgba(246,206,104,0.28);' : ''} font-size:13px;">
      <span style="color:#F6CE68; font-weight:700; white-space:nowrap;">${esc(r.label)}</span>
      <span style="color:#FFF8EB; font-weight:700; text-align:right; white-space:nowrap;">${esc(r.value)}</span>
    </div>
  `).join('');

  const groomTxt = String(c.groom_name || 'राहुल').trim();
  const brideTxt = String(c.bride_name || 'ज्योति').trim();
  const combinedCoupleLen = groomTxt.length + brideTxt.length;
  const coupleFontSize = combinedCoupleLen > 24 ? '21px' : (combinedCoupleLen > 16 ? '24px' : '32px');

  const rawTag = String(c.tag_text || '').trim();
  const topMantra = rawTag && rawTag !== 'सस्नेह निमंत्रण' ? rawTag : '॥ श्री गणेशाय नमः ॥';
  const pillSubtitle = (c.subtitle && c.subtitle !== topMantra) ? c.subtitle : 'सस्नेह निमंत्रण';

  const venueTxt = String(c.venue_name || 'ग्राम चकशिवरामगिरी (बनपुरवा), जौनपुर').trim();
  const hostTxt = String(c.host_name || c.contact_name || 'समस्त मौर्य परिवार').trim();

  return `
    <div id="hdCardCanvasRoot" style="position:relative; width:540px; height:675px; border-radius:18px; overflow:hidden; background:${palette.bg}; border:4px solid ${palette.border}; color:#FFF8EB; font-family:'Tiro Devanagari Hindi','Noto Sans Devanagari',serif; box-sizing:border-box;">
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cinzel+Decorative:wght@700&family=Rozha+One&family=Tiro+Devanagari+Hindi&display=swap" />

      <!-- Royal Rajasthani Jharokha Palace SVG Architecture (Full 540x675 ViewBox) -->
      <svg width="540" height="675" style="position:absolute; left:0; top:0; width:540px; height:675px; pointer-events:none;" viewBox="0 0 540 675">
        <defs>
          <linearGradient id="jharokhaGold" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#FFF7D6" />
            <stop offset="50%" stop-color="#F2C14E" />
            <stop offset="100%" stop-color="#9A6510" />
          </linearGradient>
          <radialGradient id="jharokhaMarigold" cx="40%" cy="35%" r="65%">
            <stop offset="0%" stop-color="#FFE680" />
            <stop offset="50%" stop-color="#F97316" />
            <stop offset="100%" stop-color="#9A3412" />
          </radialGradient>
        </defs>

        <!-- Outer Gold Foil Frame -->
        <rect x="10" y="10" width="520" height="655" rx="14" fill="none" stroke="${palette.border}" stroke-width="2" />
        <rect x="17" y="17" width="506" height="641" rx="10" fill="none" stroke="${palette.border}" stroke-width="0.9" stroke-dasharray="3 3" />

        <!-- Multi-Cusped Rajasthani Jharokha Arch -->
        <path d="M36 648 V215 C36 165, 62 135, 95 122 C110 92, 145 78, 178 82 C198 54, 236 42, 270 28 C304 42, 342 54, 362 82 C395 78, 430 92, 445 122 C478 135, 504 165, 504 215 V648 Z"
              fill="${palette.archBg}" fill-opacity="0.78" stroke="#F6CE68" stroke-width="2.2" />
        <path d="M44 640 V218 C44 172, 68 144, 100 131 C114 103, 146 90, 178 94 C198 67, 236 55, 270 42 C304 55, 342 67, 362 94 C394 90, 426 103, 440 131 C472 144, 496 172, 496 218 V640 Z"
              fill="none" stroke="#F6CE68" stroke-width="0.9" stroke-dasharray="2 3" />

        <!-- Jharokha Pillar Capitals & Bases -->
        <rect x="26" y="210" width="24" height="10" rx="2" fill="url(#jharokhaGold)" />
        <rect x="490" y="210" width="24" height="10" rx="2" fill="url(#jharokhaGold)" />
        <rect x="24" y="636" width="28" height="14" rx="2" fill="url(#jharokhaGold)" />
        <rect x="488" y="636" width="28" height="14" rx="2" fill="url(#jharokhaGold)" />

        <!-- Perched Royal Peacocks on Arch Shoulders (Placed cleanly above couple line) -->
        <g transform="translate(102, 102) scale(0.86)">
          <path d="M-6 8 C-25 12, -48 25, -66 39 C-47 37, -26 30, -8 20 Z" fill="#0F766E" />
          <ellipse cx="-34" cy="24" rx="4.4" ry="2.7" transform="rotate(-22 -34 24)" fill="#FACC15" />
          <ellipse cx="-49" cy="31" rx="4.8" ry="2.9" transform="rotate(-22 -49 31)" fill="#FACC15" />
          <path d="M-8 6 C-16 6, -22 13, -14 18 C-6 20, 2 14, -2 7 Z" fill="#0D9488" stroke="#99F6E4" stroke-width="0.5" />
          <path d="M-8 14 C-10 6, -2 -2, 4 -12 C6 -16, 11 -16, 12 -12 C12 -9, 8 -7, 7 -3 C6 4, 8 12, 2 17 C-2 20, -7 18, -8 14 Z" fill="#1D4ED8" />
          <path d="M12 -12 L17 -10.5 L12 -9.5 Z" fill="#F59E0B" />
          <circle cx="9.5" cy="-12.2" r="1" fill="#FFFFFF" />
        </g>
        <g transform="translate(438, 102) scale(-0.86, 0.86)">
          <path d="M-6 8 C-25 12, -48 25, -66 39 C-47 37, -26 30, -8 20 Z" fill="#0F766E" />
          <ellipse cx="-34" cy="24" rx="4.4" ry="2.7" transform="rotate(-22 -34 24)" fill="#FACC15" />
          <ellipse cx="-49" cy="31" rx="4.8" ry="2.9" transform="rotate(-22 -49 31)" fill="#FACC15" />
          <path d="M-8 6 C-16 6, -22 13, -14 18 C-6 20, 2 14, -2 7 Z" fill="#0D9488" stroke="#99F6E4" stroke-width="0.5" />
          <path d="M-8 14 C-10 6, -2 -2, 4 -12 C6 -16, 11 -16, 12 -12 C12 -9, 8 -7, 7 -3 C6 4, 8 12, 2 17 C-2 20, -7 18, -8 14 Z" fill="#1D4ED8" />
          <path d="M12 -12 L17 -10.5 L12 -9.5 Z" fill="#F59E0B" />
          <circle cx="9.5" cy="-12.2" r="1" fill="#FFFFFF" />
        </g>

        <!-- Hanging Brass Diya Lamps -->
        <g transform="translate(74, 132) scale(0.82)">
          <line x1="0" y1="0" x2="0" y2="26" stroke="#F2C14E" stroke-width="1.4" stroke-dasharray="2 2" />
          <path d="M-10 26 L0 20 L10 26 Z" fill="url(#jharokhaGold)" />
          <path d="M-12 28 Q0 38 12 28 Z" fill="url(#jharokhaGold)" />
          <path d="M0 14 C3 18, 3 22, 0 24 C-3 22, -3 18, 0 14 Z" fill="#F97316" />
        </g>
        <g transform="translate(466, 132) scale(0.82)">
          <line x1="0" y1="0" x2="0" y2="26" stroke="#F2C14E" stroke-width="1.4" stroke-dasharray="2 2" />
          <path d="M-10 26 L0 20 L10 26 Z" fill="url(#jharokhaGold)" />
          <path d="M-12 28 Q0 38 12 28 Z" fill="url(#jharokhaGold)" />
          <path d="M0 14 C3 18, 3 22, 0 24 C-3 22, -3 18, 0 14 Z" fill="#F97316" />
        </g>

        <!-- Corner Marigold Blooms -->
        <circle cx="28" cy="30" r="12" fill="url(#jharokhaMarigold)" />
        <circle cx="512" cy="30" r="12" fill="url(#jharokhaMarigold)" />
        <circle cx="28" cy="360" r="10" fill="url(#jharokhaMarigold)" />
        <circle cx="512" cy="360" r="10" fill="url(#jharokhaMarigold)" />

        <!-- Bottom Gold Lotus Trio -->
        <g transform="translate(270, 644)">
          <path d="M0 14 C-15 12, -21 4, -19 -3 C-12 1, -5 7, 0 14 Z" fill="url(#jharokhaGold)" opacity="0.86" />
          <path d="M0 14 C15 12, 21 4, 19 -3 C12 1, 5 7, 0 14 Z" fill="url(#jharokhaGold)" opacity="0.86" />
          <path d="M0 14 C-10 7, -14 -2, -9 -10 C-4 -4, -1 4, 0 14 Z" fill="url(#jharokhaGold)" />
          <path d="M0 14 C10 7, 14 -2, 9 -10 C4 -4, 1 4, 0 14 Z" fill="url(#jharokhaGold)" />
          <path d="M0 -14 C4.5 -5, 4.5 5, 0 14 C-4.5 5, -4.5 -5, 0 -14 Z" fill="url(#jharokhaGold)" />
        </g>
      </svg>

      <!-- Center Jharokha Content -->
      <div style="position:relative; z-index:2; width:100%; height:100%; padding:54px 52px 34px; display:flex; flex-direction:column; align-items:center; justify-content:space-between; text-align:center; box-sizing:border-box;">
        <div style="display:flex; flex-direction:column; align-items:center;">
          <!-- Seated Shri Ganesha -->
          <svg width="44" height="40" viewBox="0 0 100 90" style="color:#F6CE68;">
            <circle cx="50" cy="45" r="37" fill="currentColor" fill-opacity="0.14" stroke="currentColor" stroke-width="1.4" stroke-dasharray="2.5 2.5" />
            <path d="M36 26 L50 7 L64 26 Z" fill="currentColor" />
            <path d="M33 27 Q50 22 67 27 L64 31 Q50 27 36 31 Z" fill="currentColor" />
            <path d="M34 32 C19 29, 15 47, 29 53 C33 54, 35 49, 36 45 Z" fill="currentColor" fill-opacity="0.88" />
            <path d="M66 32 C81 29, 85 47, 71 53 C67 54, 65 49, 64 45 Z" fill="currentColor" fill-opacity="0.88" />
            <path d="M36 32 Q50 28 64 32 C66 43, 61 52, 53 55 C51 63, 46 69, 39 68 C35 67, 34 62, 38 60 C41 59, 42 62, 44 60 C46 57, 44 52, 41 49 C36 45, 34 38, 36 32 Z" fill="currentColor" />
            <path d="M30 69 Q50 62 70 69 C74 73, 70 77, 50 77 C30 77, 26 73, 30 69 Z" fill="currentColor" fill-opacity="0.92" />
            <path d="M24 79 Q50 73 76 79 Q62 85 50 85 Q38 85 24 79 Z" fill="currentColor" />
          </svg>
          <div style="font-size:13px; font-weight:700; color:#F6CE68; letter-spacing:0.03em;">${esc(topMantra)}</div>
        </div>

        <div style="padding:3px 20px; border-radius:999px; font-size:13px; font-weight:700; background:${palette.pillBg}; color:${palette.pillInk}; border:1px solid #FFF5D1;">
          ❖ ${esc(pillSubtitle)} ❖
        </div>

        <!-- Single-Line Couple Heading (Never wraps onto 2nd line) -->
        <div style="width:100%; display:flex; flex-direction:column; align-items:center; padding:4px 0;">
          <h2 style="margin:0; font-family:'Rozha One','Tiro Devanagari Hindi',serif; font-size:${coupleFontSize}; line-height:1.35; color:${palette.gold}; font-weight:400; white-space:nowrap;">
            ${esc(groomTxt)} <span style="font-family:'Tiro Devanagari Hindi',serif; font-size:20px; color:#F6CE68;">संग</span> ${esc(brideTxt)}
          </h2>
        </div>

        <div style="width:100%; border-radius:16px; background:rgba(41,2,8,0.88); border:1px solid rgba(246,206,104,0.82); padding:11px 16px; display:flex; flex-direction:column; align-items:center; box-sizing:border-box;">
          <span style="font-size:11.5px; color:${palette.accent};">सादर आमंत्रित अतिथि</span>
          <div style="font-size:19.5px; font-weight:700; color:${palette.gold}; margin-top:2px;">
            आदरणीय ${esc(guestName)} जी (सपरिवार)
          </div>
          ${guestCity ? `<span style="font-size:13.5px; color:${palette.accent}; margin-top:1px;">(${esc(guestCity)})</span>` : ''}
        </div>

        <div style="font-size:15.5px; font-weight:700; color:${palette.gold};">
          विवाह तिथि: ${esc(c.date_text || 'बुधवार, 05 मई 2027')}
        </div>

        <div style="width:100%; border-radius:12px; background:rgba(41,2,8,0.84); border:1px solid rgba(246,206,104,0.68); overflow:hidden; text-align:left;">
          <div style="padding:4px 14px; background:rgba(246,206,104,0.2); border-bottom:1px solid rgba(246,206,104,0.4); display:flex; justify-content:space-between; font-size:12.5px; font-weight:700; color:${palette.gold};">
            <span>मांगलिक कार्यक्रम</span><span>शुभ वेला</span>
          </div>
          ${schedRowsHtml}
        </div>

        <div style="display:flex; flex-direction:column; align-items:center;">
          <div style="font-size:14.5px; font-weight:700; color:#FFF8EB;">विवाह स्थल: ${esc(venueTxt)}</div>
          <div style="font-size:12px; color:#F6CE68; margin-top:2px;">दर्शनाभिलाषी: ${esc(hostTxt)}</div>
        </div>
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
    <div style="overflow:hidden; padding:4px 0; display:flex; justify-content:center;">
      <div style="width:313px; height:392px; overflow:hidden;">
        <div style="transform:scale(0.58); transform-origin:top left; width:540px; height:675px;">
          ${buildRoyalCardHtml(sampleName, sampleCity)}
        </div>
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
    <div style="overflow:hidden; margin-bottom:10px; display:flex; justify-content:center;">
      <div style="width:302px; height:378px; overflow:hidden;">
        <div style="transform:scale(0.56); transform-origin:top left; width:540px; height:675px;">
          ${buildRoyalCardHtml(g.guest_name, g.city)}
        </div>
      </div>
    </div>
    <div class="paise-grid">
      <button id="dlHdCardBtn" type="button" class="btn-ghost" onclick="generateAndSendGuestCard('${esc(g.guest_id)}', 'download')">HD Card PNG</button>
      <button id="sendHdWaBtn" type="button" class="btn-primary" onclick="generateAndSendGuestCard('${esc(g.guest_id)}', 'whatsapp')">Send WhatsApp</button>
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
    // Mount at exact (0, 0) in a zero-scroll fixed wrapper so html2canvas captures 100% of 540x675 with ZERO left/right shift
    host = document.createElement('div');
    host.style.cssText = 'position:fixed; left:0; top:0; width:540px; height:675px; margin:0; padding:0; overflow:hidden; z-index:99998; background:#16080C;';
    host.innerHTML = buildRoyalCardHtml(g.guest_name, g.city);
    document.body.appendChild(host);
    const rootEl = host.querySelector('#hdCardCanvasRoot');
    await new Promise(r => setTimeout(r, 120));

    const canvas = await html2pdf().set({
      html2canvas: {
        scale: 2,
        x: 0,
        y: 0,
        scrollX: 0,
        scrollY: 0,
        width: 540,
        height: 675,
        windowWidth: 540,
        windowHeight: 675,
        useCORS: true,
        logging: false,
        backgroundColor: null
      }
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
