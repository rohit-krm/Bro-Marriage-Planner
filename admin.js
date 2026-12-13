
function toggleGuestEditorCheck(uid, checked) {
  if (checked) ADMIN_STATE.guestEditors.add(uid);
  else ADMIN_STATE.guestEditors.delete(uid);
  ADMIN_STATE.guestEditorsDirty = true;
  const btn = document.getElementById('saveGuestEditorsBtn');
  if (btn) btn.disabled = false;
}

async function saveGuestEditorsList() {
  const btn = document.getElementById('saveGuestEditorsBtn');
  setBtnBusy(btn, true, 'Save...');

  const pool = (APP.allUsers && APP.allUsers.length) ? APP.allUsers : APP.members;
  const selectedIds = Array.from(ADMIN_STATE.guestEditors);
  const updates = pool.map(u => {
    const r = normalizeUserRole(u.status);
    const nextVal = r === 'Admin' ? true : (r === 'Member' ? selectedIds.includes(u.id) : false);
    if (Boolean(u.can_access_guests) === nextVal) return Promise.resolve({ error: null });
    return sb.from('users').update({ can_access_guests: nextVal }).eq('id', u.id).select('id');
  });

  const results = await Promise.all(updates);
  setBtnBusy(btn, false);
  const failed = results.find(r => r && r.error);
  if (failed) return showToast('Save fail: ' + (failed.error.message || 'error'));

  pool.forEach(u => {
    const r = normalizeUserRole(u.status);
    u.can_access_guests = r === 'Admin' ? true : (r === 'Member' ? selectedIds.includes(u.id) : false);
    if (APP.profile && APP.profile.id === u.id) {
      APP.profile.can_access_guests = u.can_access_guests;
    }
  });
  ADMIN_STATE.guestEditorsDirty = false;
  if (btn) btn.disabled = true;
  saveCache();
  showToast('Nimantran List access save ho gaya');
}

async function toggleMasterWaInvite(enabled) {
  const val = enabled ? 'true' : 'false';
  const { error } = await sb
    .from('app_config')
    .upsert({ key: 'wa_invite_enabled', value: val }, { onConflict: 'key' });
  if (error) {
    showToast('Setting save nahi hui');
    return;
  }
  APP.waInviteEnabled = Boolean(enabled);
  saveCache();
  showToast(enabled ? 'WhatsApp Nimantran Send ON ho gaya' : 'WhatsApp Nimantran Send OFF (Lock) ho gaya');
}


function formatBytesReadable(bytes) {
  const b = Math.max(0, Number(bytes) || 0);
  if (b >= 1048576) return (b / 1048576).toFixed(2) + ' MB';
  if (b >= 1024) return (b / 1024).toFixed(1) + ' KB';
  return b + ' B';
}


async function saveAdminAnnouncement() {
  const enabled = Boolean(document.getElementById('admAnnEnabledChk')?.checked);
  const text = (document.getElementById('admAnnTextInp')?.value || '').trim();
  const btn = document.getElementById('admAnnSaveBtn');
  setBtnBusy(btn, true, 'Save...');
  const [r1, r2] = await Promise.all([
    sb.from('app_config').upsert({ key: 'announcement_enabled', value: enabled ? 'true' : 'false' }, { onConflict: 'key' }),
    sb.from('app_config').upsert({ key: 'announcement_text', value: text }, { onConflict: 'key' })
  ]);
  setBtnBusy(btn, false);
  if ((r1 && r1.error) || (r2 && r2.error)) return showToast('Save failed');

  APP.announcementEnabled = enabled;
  APP.announcementText = text;
  saveCache();
  showToast(enabled ? 'Home Notice ON ho gaya' : 'Home Notice OFF ho gaya');
}

function buildAdminAnnouncementCard() {
  return `
    <div class="task-page-card" style="margin-bottom:12px;">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:6px;">
        <div>
          <b style="font-size:0.92rem; color:var(--accent);">Home Announcement Banner</b>
          <div class="task-sub" style="margin-top:1px;">ON karne par sabhi members ke Home page par sabse upar dikhega.</div>
        </div>
        <label style="display:inline-flex; align-items:center; gap:6px; font-size:0.82rem; font-weight:700; cursor:pointer;">
          <input id="admAnnEnabledChk" type="checkbox" ${APP.announcementEnabled ? 'checked' : ''}
            style="width:17px; height:17px; accent-color:var(--accent);" />
          <span>ON</span>
        </label>
      </div>
      <div style="display:flex; gap:6px; align-items:center;">
        <input id="admAnnTextInp" class="modal-inp" style="margin-bottom:0; flex:1;"
          value="${esc(APP.announcementText || '')}" placeholder="Notice message likhein..." />
        <button id="admAnnSaveBtn" type="button" class="adm-save-btn" style="height:38px; padding:0 14px;"
          onclick="saveAdminAnnouncement()">Save</button>
      </div>
    </div>
  `;
}

function buildAdminSystemOverviewCard() {
  const prjCnt = (APP.projects || []).length;
  const tskCnt = (APP.tasks || []).length;
  const payCnt = (APP.payments || []).length;
  const usrCnt = ((APP.allUsers && APP.allUsers.length) ? APP.allUsers : (APP.members || [])).length;
  const gstCnt = (APP.guests || []).length;
  const filCnt = (APP.files || []).length;

  let chatCnt = 0;
  let chatBytes = 0;
  Object.values(APP.chatByProject || {}).forEach(arr => {
    if (Array.isArray(arr)) {
      chatCnt += arr.length;
      chatBytes += JSON.stringify(arr).length;
    }
  });

  const dbPayloadBytes =
    JSON.stringify(APP.projects || []).length +
    JSON.stringify(APP.tasks || []).length +
    JSON.stringify(APP.payments || []).length +
    JSON.stringify(APP.notesByProject || {}).length +
    JSON.stringify(APP.guests || []).length +
    JSON.stringify(APP.files || []).length +
    chatBytes;

  return `
    <div class="task-page-card" style="margin-bottom:12px; padding:12px;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
        <b style="font-size:0.88rem; color:var(--accent);">Backend System Summary</b>
        <span class="prj-task-stat">DB Data: <b>${esc(formatBytesReadable(dbPayloadBytes))}</b></span>
      </div>
      <div class="adm-sys-grid">
        <div class="adm-sys-cell"><span>Projects</span><b>${prjCnt}</b></div>
        <div class="adm-sys-cell"><span>Total Kaam</span><b>${tskCnt}</b></div>
        <div class="adm-sys-cell"><span>Total Hisaab</span><b>${payCnt}</b></div>
        <div class="adm-sys-cell"><span>Total Users</span><b>${usrCnt}</b></div>
        <div class="adm-sys-cell"><span>Guests / Files</span><b>${gstCnt} · ${filCnt}</b></div>
        <div class="adm-sys-cell"><span>Chats (${esc(formatBytesReadable(chatBytes))})</span><b>${chatCnt}</b></div>
      </div>
    </div>
  `;
}


function confirmClearProjectChat(pid) {
  const p = APP.projects.find(x => x.project_id === pid);
  const title = (p && p.naam) || pid;
  openModal(`
    <h3 class="modal-title">प्रोजेक्ट चैट साफ़ करें?</h3>
    <div class="task-sub" style="margin-bottom:12px;"><b>${esc(title)}</b> की सभी पुरानी चैट्स स्थायी रूप से डिलीट हो जाएंगी।</div>
    <div class="modal-actions">
      <button type="button" class="btn-ghost" onclick="openAdminItemMenu('project', '${esc(pid)}')">नहीं</button>
      <button id="admClearChatBtn" type="button" class="btn-primary adm-del-btn" onclick="execClearProjectChat('${esc(pid)}')">हाँ, साफ़ करें</button>
    </div>
  `);
}

async function execClearProjectChat(pid) {
  const btn = document.getElementById('admClearChatBtn');
  setBtnBusy(btn, true, 'साफ़...');
  const { error } = await sb.from('chat').delete().eq('project_id', pid);
  setBtnBusy(btn, false);
  if (error) return showToast('Clear chat fail: ' + (error.message || 'error'));

  APP.chatByProject[pid] = [];
  saveCache();
  closeModal();
  showToast('प्रोजेक्ट चैट साफ़ हो गई');
}


async function moveAdminProjectOrder(pid, dir) {
  const sorted = typeof sortProjectsList === 'function' ? sortProjectsList(APP.projects) : APP.projects.slice();
  const idx = sorted.findIndex(p => p.project_id === pid);
  const targetIdx = idx + dir;
  if (idx < 0 || targetIdx < 0 || targetIdx >= sorted.length) return;

  const tmp = sorted[idx];
  sorted[idx] = sorted[targetIdx];
  sorted[targetIdx] = tmp;

  sorted.forEach((p, i) => { p.sort_order = i + 1; });
  APP.projects = sorted;
  saveCache();
  const mount = document.getElementById('admListMount');
  if (mount) mount.innerHTML = renderAdminTabBody();

  await Promise.all(sorted.map((p, i) =>
    sb.from('projects').update({ sort_order: i + 1 }).eq('project_id', p.project_id)
  ));
  showToast('Project order save ho gaya');
}

const ADMIN_STATE = {
  open: false,
  tab: 'projects',
  query: '',
  listLimit: 10,
  usersLoaded: false,
  inviteEditors: new Set(),
  inviteEditorsDirty: false,
  guestEditors: new Set(),
  guestEditorsDirty: false,
  aiEditors: new Set(),
  aiEditorsDirty: false,
  shaadiContextObj: {
    groom_name: '', groom_parents: '',
    bride_name: '', bride_parents: '',
    paksh: 'Var Paksh (Ladke Wale)',
    dates_schedule: '',
    venue_place: '',
    theme: '',
    extra_notes: ''
  },
  shaadiContextLoaded: false,
  limitedDrafts: {},
  promptText: '',
  promptLoaded: false,
  inviteData: null,
  inviteLoaded: false,
  analyticsData: null,
  analyticsLoaded: false,
  analyticsRange: '7d',
  analyticsChartMode: 'stacked_6h',
  analyticsFrom: '',
  analyticsTo: '',
  liveCount: 0,
  liveTrend: 'flat' // 'up' | 'down' | 'flat'
};

let _admLiveChannel = null;
let _admLiveTick = null;

function stopAdminLiveMonitor() {
  if (_admLiveTick) {
    clearInterval(_admLiveTick);
    _admLiveTick = null;
  }
  if (_admLiveChannel) {
    try { sb.removeChannel(_admLiveChannel); } catch (e) {}
    _admLiveChannel = null;
  }
}

function paintLiveDialogCounter(nextCount) {
  const prev = ADMIN_STATE.liveCount;
  if (nextCount > prev) ADMIN_STATE.liveTrend = 'up';
  else if (nextCount < prev) ADMIN_STATE.liveTrend = 'down';
  ADMIN_STATE.liveCount = nextCount;

  const numEl = document.getElementById('liveModalNum');
  const badgeEl = document.getElementById('liveModalTrend');
  const timeEl = document.getElementById('liveModalTime');
  if (!numEl) {
    stopAdminLiveMonitor();
    return;
  }
  numEl.innerText = String(nextCount);
  numEl.classList.remove('bump-up', 'bump-down');
  void numEl.offsetWidth;
  if (nextCount > prev) numEl.classList.add('bump-up');
  if (nextCount < prev) numEl.classList.add('bump-down');

  if (badgeEl) {
    if (nextCount > prev) {
      badgeEl.innerText = `▲ +${nextCount - prev} नया विज़िटर जुड़ा`;
      badgeEl.style.color = '#15803D';
    } else if (nextCount < prev) {
      badgeEl.innerText = `▼ -${prev - nextCount} विज़िटर बाहर गया`;
      badgeEl.style.color = '#DC2626';
    } else {
      badgeEl.innerText = '● रियल-टाइम कनेक्टेड (Live)';
      badgeEl.style.color = '#166534';
    }
  }
  if (timeEl) {
    timeEl.innerText = new Intl.DateTimeFormat('en-IN', {
      timeZone: IST,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    }).format(new Date());
  }
}

function openLiveViewersModal() {
  stopAdminLiveMonitor();
  ADMIN_STATE.liveCount = 0;
  ADMIN_STATE.liveTrend = 'flat';

  openModal(`
    <div class="inv-modal-head">
      <div style="display:flex; align-items:center; gap:8px;">
        <span class="live-dot"></span>
        <h3 class="modal-title" style="margin:0;">लाइव इनवाइट व्यूअर्स</h3>
      </div>
      <button type="button" class="inv-modal-close" onclick="closeLiveViewersModal()" aria-label="बंद करें">✕</button>
    </div>

    <div style="text-align:center; padding:22px 12px; background:#FAF8F5; border:1px solid var(--line); border-radius:16px; margin-bottom:10px;">
      <div id="liveModalNum" style="font-size:3.2rem; font-weight:800; line-height:1.1; color:var(--accent); font-variant-numeric:tabular-nums; transition:transform 0.25s, color 0.25s;">0</div>
      <div id="liveModalTrend" style="font-size:0.84rem; font-weight:700; color:#166534; margin-top:8px;">● कनेक्ट हो रहा है...</div>
      <div style="font-size:0.74rem; color:var(--muted); margin-top:4px;">अंतिम अपडेट: <span id="liveModalTime">--:--:--</span></div>
    </div>

    <div class="task-sub" style="text-align:center; font-size:0.78rem;">
      जितनी देर यह बॉक्स खुला रहेगा, संख्या हर सेकंड लाइव अपडेट होगी।
    </div>
  `);

  const ch = sb.channel('invite-live-room');
  _admLiveChannel = ch;

  const syncFromPresence = () => {
    const state = ch.presenceState() || {};
    const uniqueVisitors = new Set();
    Object.values(state).forEach(metas => {
      if (Array.isArray(metas)) {
        metas.forEach(m => uniqueVisitors.add((m && m.vid) || Math.random()));
      }
    });
    paintLiveDialogCounter(uniqueVisitors.size);
  };

  ch.on('presence', { event: 'sync' }, syncFromPresence)
    .on('presence', { event: 'join' }, syncFromPresence)
    .on('presence', { event: 'leave' }, syncFromPresence)
    .subscribe(status => {
      if (status === 'SUBSCRIBED') syncFromPresence();
    });

  _admLiveTick = setInterval(() => {
    const numEl = document.getElementById('liveModalNum');
    const bg = document.getElementById('modalBackdrop');
    if (!numEl || !bg || bg.classList.contains('hidden')) {
      stopAdminLiveMonitor();
      return;
    }
    syncFromPresence();
  }, 1000);
}

function closeLiveViewersModal() {
  stopAdminLiveMonitor();
  closeModal();
}

function isAdminUser() {
  const p = APP.profile || {};
  const tag = String(p.status || p.role || '').trim().toLowerCase();
  return tag === 'admin';
}

function ensureAdminMenuItem() {
  const syncBtn = document.getElementById('pmSyncBtn');
  if (!syncBtn) return null;
  let btn = document.getElementById('pmAdminBtn');
  if (!btn) {
    btn = document.createElement('button');
    btn.id = 'pmAdminBtn';
    btn.className = 'pm-item hidden';
    btn.innerText = 'एडमिन पोर्टल';
    btn.onclick = ev => {
      ev.stopPropagation();
      closeProfileMenu();
      openAdminPortal(true);
    };
    syncBtn.insertAdjacentElement('beforebegin', btn);
  }
  return btn;
}

function stopAdminPreviewAudio() {
  if (window._admPreviewAudio) {
    window._admPreviewAudio.pause();
    window._admPreviewAudio.currentTime = 0;
  }
  const btn = document.getElementById('admInvPlayBtn');
  if (btn) btn.innerText = '▶ सुनें';
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopAdminPreviewAudio();
});
window.addEventListener('pagehide', () => {
  stopAdminPreviewAudio();
  stopAdminLiveMonitor();
});

async function openAdminPortal(pushUrl = true) {
  if (APP.authState !== 'ready' || !isAdminUser()) return;
  try { localStorage.setItem('vivah27_is_admin', '1'); } catch (e) {}
  if (typeof ACTIVITY_STATE !== 'undefined') ACTIVITY_STATE.open = false;
  if (typeof AI_STATE !== 'undefined') AI_STATE.open = false;
  ADMIN_STATE.open = true;
  if (pushUrl && location.pathname !== '/admin') {
    history.pushState({ admin: true }, '', '/admin');
  }
  renderAll();
  await Promise.all([loadAdminUsers(), loadAdminPrompt(), loadAdminInvite(), loadAdminAnalytics(), loadAdminShaadiContext()]);
  if (ADMIN_STATE.open) renderAll();
}

function closeAdminPortal(pushUrl = true) {
  stopAdminPreviewAudio();
  stopAdminLiveMonitor();
  ADMIN_STATE.open = false;
  if (pushUrl && location.pathname === '/admin') {
    history.pushState({ vivahGuard: true }, '', '/' + (APP.homeTab || 'home'));
  }
  renderAll();
}

function switchAdminTab(tab) {
  stopAdminPreviewAudio();
  stopAdminLiveMonitor();
  ADMIN_STATE.tab = ['projects', 'tasks', 'hisaab', 'users', 'invite', 'analytics', 'prompt'].includes(tab) ? tab : 'projects';
  ADMIN_STATE.query = '';
  ADMIN_STATE.listLimit = 10;
  renderAll();
  if (ADMIN_STATE.tab === 'users') loadAdminUsers().then(() => { if (ADMIN_STATE.open) renderAll(); });
  if (ADMIN_STATE.tab === 'prompt') {
    Promise.all([loadAdminPrompt(), loadAdminShaadiContext()]).then(() => { if (ADMIN_STATE.open) renderAll(); });
  }
  if (ADMIN_STATE.tab === 'invite' && !ADMIN_STATE.inviteLoaded) {
    loadAdminInvite().then(() => { if (ADMIN_STATE.open) renderAll(); });
  }
  if (ADMIN_STATE.tab === 'analytics') {
    loadAdminAnalytics().then(() => { if (ADMIN_STATE.open) renderAll(); });
  }
}

function setAdminQuery(val) {
  ADMIN_STATE.query = val;
  ADMIN_STATE.listLimit = 10;
  const mount = document.getElementById('admListMount');
  if (mount) mount.innerHTML = renderAdminTabBody();
}

function seeMoreAdminList() {
  ADMIN_STATE.listLimit += 10;
  const mount = document.getElementById('admListMount');
  if (mount) mount.innerHTML = renderAdminTabBody();
}

function adminSearchPlaceholder() {
  if (ADMIN_STATE.tab === 'tasks') return 'काम या प्रोजेक्ट खोजें...';
  if (ADMIN_STATE.tab === 'hisaab') return 'प्रोजेक्ट, काम या नाम खोजें...';
  if (ADMIN_STATE.tab === 'users') return 'नाम या ईमेल खोजें...';
  return 'खोजें...';
}

async function loadAdminUsers() {
  const { data } = await sb
    .from('users')
    .select('id, name, email, phone, status, ai_credits, bonus_credits, ai_credits_date, can_edit_invite, can_use_ai, can_access_guests, allowed_projects')
    .order('name', { ascending: true });
  if (Array.isArray(data)) {
    APP.allUsers = data;
    ADMIN_STATE.usersLoaded = true;
    ADMIN_STATE.inviteEditors = new Set(
      data.filter(u => Boolean(u.can_edit_invite)).map(u => u.id)
    );
    ADMIN_STATE.inviteEditorsDirty = false;
    ADMIN_STATE.guestEditors = new Set(
      data.filter(u => Boolean(u.can_access_guests)).map(u => u.id)
    );
    ADMIN_STATE.guestEditorsDirty = false;
    ADMIN_STATE.aiEditors = new Set(
      data.filter(u => {
        const r = normalizeUserRole(u.status);
        if (r === 'Admin' || r === 'Member') return true;
        return Boolean(u.can_use_ai);
      }).map(u => u.id)
    );
    ADMIN_STATE.aiEditorsDirty = false;
    ADMIN_STATE.limitedDrafts = {};
    data.forEach(u => {
      const arr = Array.isArray(u.allowed_projects) ? u.allowed_projects : [];
      const map = {};
      arr.forEach(item => {
        if (item && item.project_id) {
          map[item.project_id] = String(item.mode || 'view').toLowerCase() === 'edit' ? 'edit' : 'view';
        }
      });
      ADMIN_STATE.limitedDrafts[u.id] = map;
    });
  }
}

async function loadAdminPrompt() {
  const { data } = await sb
    .from('app_config')
    .select('value')
    .eq('key', 'ai_prompt')
    .maybeSingle();
  ADMIN_STATE.promptText = (data && data.value) || '';
  ADMIN_STATE.promptLoaded = true;
}

async function loadAdminInvite() {
  const { data } = await sb
    .from('invite_card')
    .select('*')
    .eq('id', 'main')
    .maybeSingle();
  ADMIN_STATE.inviteData = data || {
    id: 'main',
    tag_text: 'सस्नेह निमंत्रण',
    title: 'रोशन भैया का शुभ विवाह',
    subtitle: '',
    date_text: 'बुधवार, 05 मई 2027',
    schedule_rows: [
      { label: 'बारात प्रस्थान', value: 'बुधवार, 05 मई 2027 · शाम 7:00 बजे' },
      { label: 'विदाई', value: 'गुरुवार, 06 मई 2027 · सुबह 5:00 बजे' }
    ],
    venue_name: 'जौनपुर, उत्तर प्रदेश',
    venue_address: '',
    map_url: 'https://maps.app.goo.gl/H4YGTB6bXomSAVdh6',
    music_url: '',
    note_text: 'सपरिवार पधारकर वर-वधू को आशीर्वाद दें।',
    contact_name: '',
    contact_phone: ''
  };
  ADMIN_STATE.inviteLoaded = true;
}

async function loadAdminAnalytics() {
  const { data } = await sb
    .from('invite_views')
    .select('viewed_at, device_type, visitor_id, city, region, country')
    .order('viewed_at', { ascending: false })
    .limit(5000);
  ADMIN_STATE.analyticsData = Array.isArray(data) ? data : [];
  ADMIN_STATE.analyticsLoaded = true;
}

function setAnalyticsRange(range) {
  ADMIN_STATE.analyticsRange = range;
  if (range === 'today') ADMIN_STATE.analyticsChartMode = 'stacked_6h';
  const mount = document.getElementById('admListMount');
  if (mount) mount.innerHTML = renderAdminAnalyticsView();
}

function setAnalyticsChartMode(mode) {
  ADMIN_STATE.analyticsChartMode = mode === 'daily' ? 'daily' : 'stacked_6h';
  const mount = document.getElementById('admListMount');
  if (mount) mount.innerHTML = renderAdminAnalyticsView();
}

function setAnalyticsCustomDate(which, val) {
  if (which === 'from') ADMIN_STATE.analyticsFrom = val || '';
  if (which === 'to') ADMIN_STATE.analyticsTo = val || '';
  ADMIN_STATE.analyticsRange = 'custom';
  const mount = document.getElementById('admListMount');
  if (mount) mount.innerHTML = renderAdminAnalyticsView();
}

function renderGeoCompactTableHtml(geoMap, colTitle, emptyMsg) {
  const entries = Object.entries(geoMap)
    .filter(([k]) => k)
    .map(([name, info]) => {
      const unique = info.vids.size + info.anon;
      const total = info.total;
      const repeat = Math.max(0, total - unique);
      return { name, unique, repeat, today: info.today, week: info.week, total };
    })
    .sort((a, b) => b.total - a.total)
    .slice(0, 8);

  if (!entries.length) {
    return `<div class="empty-state" style="padding:12px;">${esc(emptyMsg)}</div>`;
  }

  const rowsHtml = entries.map(e => `
    <tr>
      <td class="an-td-name">${esc(e.name)}</td>
      <td class="num" style="color:#15803D;">${e.unique}</td>
      <td class="num" style="color:#B45309;">${e.repeat}</td>
      <td class="num">${e.today}</td>
      <td class="num"><b>${e.week}</b></td>
    </tr>
  `).join('');

  return `
    <div style="overflow-x:auto;">
      <table class="an-geo-tbl">
        <thead>
          <tr>
            <th>${esc(colTitle)}</th>
            <th class="num">Unique</th>
            <th class="num">Repeat</th>
            <th class="num">Today</th>
            <th class="num">Week</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
  `;
}

function renderAdminAnalyticsView() {
  if (!ADMIN_STATE.analyticsLoaded) {
    return '<div class="empty-state">Loading analytics...</div>';
  }
  const allList = ADMIN_STATE.analyticsData || [];
  const fmtDay = d => new Intl.DateTimeFormat('en-CA', { timeZone: IST }).format(d);
  const now = new Date();
  const todayStr = fmtDay(now);
  const weekStartStr = fmtDay(new Date(now.getTime() - 6 * 86400000));

  let startStr = '';
  let endStr = todayStr;
  const rng = ADMIN_STATE.analyticsRange || '7d';
  if (rng === 'today') {
    startStr = todayStr;
  } else if (rng === '7d') {
    startStr = weekStartStr;
  } else if (rng === '30d') {
    startStr = fmtDay(new Date(now.getTime() - 29 * 86400000));
  } else if (rng === 'custom') {
    startStr = ADMIN_STATE.analyticsFrom || '';
    endStr = ADMIN_STATE.analyticsTo || todayStr;
  }

  const filtered = allList.filter(v => {
    const k = fmtDay(new Date(v.viewed_at));
    if (startStr && k < startStr) return false;
    if (endStr && k > endStr) return false;
    return true;
  });

  let mobileCount = 0;
  const dayCounts = {};
  const stateMap = {};
  const cityMap = {};
  const uniqueSet = new Set();
  let anonFallback = 0;

  const addGeo = (mapObj, key, vid, dayKey) => {
    if (!key) return;
    if (!mapObj[key]) mapObj[key] = { total: 0, today: 0, week: 0, vids: new Set(), anon: 0 };
    mapObj[key].total++;
    if (dayKey === todayStr) mapObj[key].today++;
    if (dayKey >= weekStartStr && dayKey <= todayStr) mapObj[key].week++;
    if (vid) mapObj[key].vids.add(vid);
    else mapObj[key].anon++;
  };

  // Compute Today & Week metrics across all views so table Today/Week columns stay accurate
  allList.forEach(v => {
    const k = fmtDay(new Date(v.viewed_at));
    const vid = String(v.visitor_id || '').trim();
    const st = String(v.region || '').trim();
    const ct = String(v.city || '').trim();
    const inRange = (!startStr || k >= startStr) && (!endStr || k <= endStr);
    if (inRange) {
      addGeo(stateMap, st, vid, k);
      if (ct) addGeo(cityMap, ct, vid, k);
    }
  });

  filtered.forEach(v => {
    const k = fmtDay(new Date(v.viewed_at));
    dayCounts[k] = (dayCounts[k] || 0) + 1;
    if (String(v.device_type || '').toLowerCase() === 'mobile') mobileCount++;

    const vid = String(v.visitor_id || '').trim();
    if (vid) uniqueSet.add(vid);
    else anonFallback++;
  });

  const totalViews = filtered.length;
  const uniqueViews = uniqueSet.size + anonFallback;
  const repeatViews = Math.max(0, totalViews - uniqueViews);

  // Build 4 sequential 6-hour slot buckets per day:
  // Slot 0: 12am-6am (00-05) | Slot 1: 6am-12pm (06-11) | Slot 2: 12pm-6pm (12-17) | Slot 3: 6pm-12am (18-23)
  const slotCountsByDay = {};
  const hourFmt = new Intl.DateTimeFormat('en-GB', { timeZone: IST, hour: '2-digit', hour12: false });
  filtered.forEach(v => {
    const dt = new Date(v.viewed_at);
    const dk = fmtDay(dt);
    const hr = Number(hourFmt.format(dt)) || 0;
    const slotIdx = hr < 6 ? 0 : (hr < 12 ? 1 : (hr < 18 ? 2 : 3));
    if (!slotCountsByDay[dk]) slotCountsByDay[dk] = [0, 0, 0, 0];
    slotCountsByDay[dk][slotIdx]++;
  });

  const chartDays = rng === 'today' ? 1 : (rng === '30d' ? 10 : 7);
  const bars = [];
  let maxVal = 0;
  const anchorEnd = endStr ? new Date(`${endStr}T12:00:00+05:30`) : now;
  for (let i = chartDays - 1; i >= 0; i--) {
    const d = new Date(anchorEnd.getTime() - i * 86400000);
    const key = fmtDay(d);
    if (startStr && key < startStr) continue;
    const label = new Intl.DateTimeFormat('en-IN', { timeZone: IST, day: '2-digit', month: 'short' }).format(d);
    const slots = slotCountsByDay[key] || [0, 0, 0, 0];
    const cnt = slots[0] + slots[1] + slots[2] + slots[3];
    if (cnt > maxVal) maxVal = cnt;
    bars.push({ label, cnt, slots });
  }

  const cMode = ADMIN_STATE.analyticsChartMode || 'stacked_6h';
  const slotColors = ['#6366F1', '#10B981', '#F59E0B', '#881337'];
  const slotNames = ['12am–6am', '6am–12pm', '12pm–6pm', '6pm–12am'];

  const barsHtml = bars.map(b => {
    const totalPct = b.cnt <= 0 || maxVal <= 0 ? 0 : Math.round((b.cnt / maxVal) * 100);
    if (cMode === 'stacked_6h' && b.cnt > 0 && maxVal > 0) {
      const segs = b.slots.map((sc, idx) => {
        if (sc <= 0) return '';
        const segPct = Math.max(6, Math.round((sc / maxVal) * 100));
        return `<div title="${slotNames[idx]}: ${sc}" style="width:100%; height:${segPct}%; background:${slotColors[idx]};"></div>`;
      }).join('');
      return `
        <div class="an-col">
          <span class="an-val">${b.cnt}</span>
          <div class="an-bar-wrap" style="justify-content:flex-end;">
            <div style="width:74%; max-width:24px; height:100%; display:flex; flex-direction:column-reverse; border-radius:5px 5px 0 0; overflow:hidden;">${segs}</div>
          </div>
          <span class="an-lbl">${esc(b.label)}</span>
        </div>
      `;
    }
    return `
      <div class="an-col">
        <span class="an-val">${b.cnt}</span>
        <div class="an-bar-wrap">
          ${totalPct > 0 ? `<div class="an-bar" style="height:${totalPct}%"></div>` : ''}
        </div>
        <span class="an-lbl">${esc(b.label)}</span>
      </div>
    `;
  }).join('');

  return `
    <div class="an-live-bar">
      <div class="an-live-left">
        <span class="live-dot"></span>
        <span>Live Visitors</span>
      </div>
      <div style="display:flex; align-items:center; gap:6px;">
        <button type="button" class="adm-save-btn" onclick="openLiveViewersModal()">● Watch Live</button>
        <button type="button" class="adm-act-btn" title="Refresh"
          onclick="loadAdminAnalytics().then(() => renderAll())">↻</button>
      </div>
    </div>

    <div class="an-filter-bar">
      <button type="button" class="tab-pill ${rng === 'today' ? 'active' : ''}" onclick="setAnalyticsRange('today')">Today</button>
      <button type="button" class="tab-pill ${rng === '7d' ? 'active' : ''}" onclick="setAnalyticsRange('7d')">7D</button>
      <button type="button" class="tab-pill ${rng === '30d' ? 'active' : ''}" onclick="setAnalyticsRange('30d')">30D</button>
      <button type="button" class="tab-pill ${rng === 'all' ? 'active' : ''}" onclick="setAnalyticsRange('all')">All</button>
      <div class="an-date-pair">
        <input type="date" class="adm-sel" value="${esc(ADMIN_STATE.analyticsFrom)}"
          aria-label="From" onchange="setAnalyticsCustomDate('from', this.value)" />
        <span class="adm-meta">-</span>
        <input type="date" class="adm-sel" value="${esc(ADMIN_STATE.analyticsTo)}"
          aria-label="To" onchange="setAnalyticsCustomDate('to', this.value)" />
      </div>
    </div>

    <div class="home-stats" style="margin-bottom:10px;">
      <div class="stat-card">
        <span class="stat-lbl">Total Views</span>
        <span class="stat-num">${totalViews}</span>
      </div>
      <div class="stat-card">
        <span class="stat-lbl">Unique / Repeat</span>
        <span class="stat-num" style="font-size:1rem;">
          <span style="color:#15803D;">${uniqueViews}</span> · <span style="color:#B45309;">${repeatViews}</span>
        </span>
      </div>
      <div class="stat-card">
        <span class="stat-lbl">Devices</span>
        <span class="stat-num" style="font-size:0.95rem;">📱 ${mobileCount} · 💻 ${Math.max(0, totalViews - mobileCount)}</span>
      </div>
    </div>

    ${totalViews > 0 ? `
      <div class="task-page-card" style="margin-bottom:10px; padding:12px;">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:6px; flex-wrap:wrap;">
          <b style="font-size:0.86rem;">Views Breakdown</b>
          <div style="display:flex; gap:4px;">
            <button type="button" class="wt-sub-chip ${cMode === 'stacked_6h' ? 'active' : ''}" style="padding:3px 8px; font-size:0.72rem;"
              onclick="setAnalyticsChartMode('stacked_6h')">6h Time Slots</button>
            <button type="button" class="wt-sub-chip ${cMode === 'daily' ? 'active' : ''}" style="padding:3px 8px; font-size:0.72rem;"
              onclick="setAnalyticsChartMode('daily')">Simple Daily</button>
          </div>
        </div>
        ${cMode === 'stacked_6h' ? `
          <div style="display:flex; flex-wrap:wrap; gap:8px; margin-bottom:8px; font-size:0.7rem; color:var(--muted);">
            ${slotNames.map((nm, idx) => `<span style="display:inline-flex; align-items:center; gap:4px;"><span style="width:9px; height:9px; border-radius:2px; background:${slotColors[idx]}; display:inline-block;"></span>${nm}</span>`).join('')}
          </div>
        ` : ''}
        <div class="an-xy-wrap">
          <div class="an-y-axis">
            <span>${maxVal}</span>
            <span>${Math.round(maxVal / 2)}</span>
            <span>0</span>
          </div>
          <div class="an-chart compact" style="flex:1; height:104px; grid-template-columns:repeat(${Math.max(1, bars.length)}, 1fr);">${barsHtml}</div>
        </div>
      </div>
    ` : ''}

    <div class="geo-grid">
      <div class="task-page-card" style="padding:12px;">
        <div class="modal-title" style="margin-bottom:6px; font-size:0.94rem;">States</div>
        ${renderGeoCompactTableHtml(stateMap, 'State', 'No state data')}
      </div>
      <div class="task-page-card" style="padding:12px;">
        <div class="modal-title" style="margin-bottom:6px; font-size:0.94rem;">Cities</div>
        ${renderGeoCompactTableHtml(cityMap, 'City', 'No city data')}
      </div>
    </div>
  `;
}

function admRowHtml(kind, id, title, rightMeta) {
  return `
    <div class="adm-row" onclick="openAdminItemMenu('${kind}', '${esc(id)}')">
      <span class="adm-title">${esc(title)}</span>
      <span class="adm-right">
        ${rightMeta ? `<span class="adm-meta">${esc(rightMeta)}</span>` : ''}
        <button type="button" class="adm-act-btn" aria-label="विकल्प"
          onclick="event.stopPropagation(); openAdminItemMenu('${kind}', '${esc(id)}')">⋮</button>
      </span>
    </div>
  `;
}

// ==========================================
// USERS, ROLES (5 TIERS), LIMITED PROJECTS & INVITE STUDIO MULTI-SELECT
// ==========================================
function normalizeUserRole(raw) {
  const v = String(raw || '').trim().toLowerCase();
  if (v === 'pending') return 'Pending';
  if (v === 'limited') return 'Limited';
  if (v === 'viewer') return 'Viewer';
  if (v === 'admin') return 'Admin';
  return 'Member';
}

function adminUserStatusOptions(current) {
  const cur = normalizeUserRole(current);
  return ['Pending', 'Limited', 'Viewer', 'Member', 'Admin'].map(opt =>
    `<option value="${opt}" ${opt === cur ? 'selected' : ''}>${opt}</option>`
  ).join('');
}

function toggleInviteEditorCheck(uid, checked) {
  if (checked) ADMIN_STATE.inviteEditors.add(uid);
  else ADMIN_STATE.inviteEditors.delete(uid);
  ADMIN_STATE.inviteEditorsDirty = true;
  const btn = document.getElementById('saveInviteEditorsBtn');
  if (btn) btn.disabled = false;
}

async function saveInviteEditorsList() {
  const btn = document.getElementById('saveInviteEditorsBtn');
  setBtnBusy(btn, true, 'सेव...');

  const pool = (APP.allUsers && APP.allUsers.length) ? APP.allUsers : APP.members;
  const selectedIds = Array.from(ADMIN_STATE.inviteEditors);
  const updates = pool.map(u => {
    const nextVal = selectedIds.includes(u.id);
    if (Boolean(u.can_edit_invite) === nextVal) return Promise.resolve({ error: null });
    return sb.from('users').update({ can_edit_invite: nextVal }).eq('id', u.id).select('id');
  });

  const results = await Promise.all(updates);
  setBtnBusy(btn, false);
  const failed = results.find(r => r && r.error);
  if (failed) return showToast('Save fail: ' + (failed.error.message || 'error'));

  pool.forEach(u => {
    u.can_edit_invite = selectedIds.includes(u.id);
    if (APP.profile && APP.profile.id === u.id) {
      APP.profile.can_edit_invite = u.can_edit_invite;
    }
  });
  ADMIN_STATE.inviteEditorsDirty = false;
  if (btn) btn.disabled = true;
  saveCache();
  updateProfileUi();
  showToast('Invite Studio एक्सेस सेव हो गया');
}


function toggleAiEditorCheck(uid, checked) {
  if (checked) ADMIN_STATE.aiEditors.add(uid);
  else ADMIN_STATE.aiEditors.delete(uid);
  ADMIN_STATE.aiEditorsDirty = true;
  const btn = document.getElementById('saveAiEditorsBtn');
  if (btn) btn.disabled = false;
}

async function saveAiEditorsList() {
  const btn = document.getElementById('saveAiEditorsBtn');
  setBtnBusy(btn, true, 'Save...');

  const pool = (APP.allUsers && APP.allUsers.length) ? APP.allUsers : APP.members;
  const selectedIds = Array.from(ADMIN_STATE.aiEditors);
  const updates = pool.map(u => {
    const r = normalizeUserRole(u.status);
    const nextVal = (r === 'Admin' || r === 'Member') ? true : selectedIds.includes(u.id);
    if (Boolean(u.can_use_ai) === nextVal) return Promise.resolve({ error: null });
    return sb.from('users').update({ can_use_ai: nextVal }).eq('id', u.id).select('id');
  });

  const results = await Promise.all(updates);
  setBtnBusy(btn, false);
  const failed = results.find(r => r && r.error);
  if (failed) return showToast('Save fail: ' + (failed.error.message || 'error'));

  pool.forEach(u => {
    const r = normalizeUserRole(u.status);
    u.can_use_ai = (r === 'Admin' || r === 'Member') ? true : selectedIds.includes(u.id);
    if (APP.profile && APP.profile.id === u.id) {
      APP.profile.can_use_ai = u.can_use_ai;
    }
  });
  ADMIN_STATE.aiEditorsDirty = false;
  if (btn) btn.disabled = true;
  saveCache();
  updateProfileUi();
  showToast('AI Saathi access save ho gaya');
}

async function loadAdminShaadiContext() {
  const { data } = await sb
    .from('app_config')
    .select('value')
    .eq('key', 'shaadi_context')
    .maybeSingle();
  const raw = (data && data.value) || '';
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      ADMIN_STATE.shaadiContextObj = Object.assign({
        groom_name: '', groom_parents: '',
        bride_name: '', bride_parents: '',
        paksh: 'Var Paksh (Ladke Wale)',
        dates_schedule: '',
        venue_place: '',
        theme: '',
        extra_notes: ''
      }, parsed);
    }
  } catch (e) {
    if (raw) ADMIN_STATE.shaadiContextObj.extra_notes = raw;
  }
  ADMIN_STATE.shaadiContextLoaded = true;
}

async function saveAdminShaadiContext() {
  const obj = {
    groom_name: (document.getElementById('ctxGroomName')?.value || '').trim(),
    groom_parents: (document.getElementById('ctxGroomParents')?.value || '').trim(),
    bride_name: (document.getElementById('ctxBrideName')?.value || '').trim(),
    bride_parents: (document.getElementById('ctxBrideParents')?.value || '').trim(),
    paksh: (document.getElementById('ctxPaksh')?.value || 'Var Paksh (Ladke Wale)').trim(),
    dates_schedule: (document.getElementById('ctxDates')?.value || '').trim(),
    venue_place: (document.getElementById('ctxVenue')?.value || '').trim(),
    theme: (document.getElementById('ctxTheme')?.value || '').trim(),
    extra_notes: (document.getElementById('ctxExtra')?.value || '').trim()
  };
  const value = JSON.stringify(obj);
  const btn = document.getElementById('admShaadiCtxSaveBtn');
  setBtnBusy(btn, true, 'Save...');
  const { error } = await sb
    .from('app_config')
    .upsert({ key: 'shaadi_context', value }, { onConflict: 'key' });
  setBtnBusy(btn, false);
  if (error) return showToast('Save fail: ' + (error.message || 'error'));

  ADMIN_STATE.shaadiContextObj = obj;
  ADMIN_STATE.shaadiContextLoaded = true;
  APP.shaadiContext = value;
  saveCache();
  showToast('Core Shaadi Context save ho gaya');
}

function checkAdminUserDirty(uid) {
  const btn = document.getElementById('admBtn_' + uid);
  if (btn) btn.disabled = false;
}

function onAdminRoleChange(uid, roleVal) {
  const box = document.getElementById('admLimBox_' + uid);
  if (box) box.classList.toggle('hidden', String(roleVal).toLowerCase() !== 'limited');
  checkAdminUserDirty(uid);
}

function toggleLimitedProjectCheck(uid, pid, checked) {
  if (!ADMIN_STATE.limitedDrafts[uid]) ADMIN_STATE.limitedDrafts[uid] = {};
  if (checked) {
    ADMIN_STATE.limitedDrafts[uid][pid] = ADMIN_STATE.limitedDrafts[uid][pid] || 'view';
  } else {
    delete ADMIN_STATE.limitedDrafts[uid][pid];
  }
  const modeSel = document.getElementById(`admLimMode_${uid}_${pid}`);
  if (modeSel) modeSel.disabled = !checked;
  checkAdminUserDirty(uid);
}

function setLimitedProjectMode(uid, pid, mode) {
  if (!ADMIN_STATE.limitedDrafts[uid]) ADMIN_STATE.limitedDrafts[uid] = {};
  ADMIN_STATE.limitedDrafts[uid][pid] = mode === 'edit' ? 'edit' : 'view';
  checkAdminUserDirty(uid);
}

function renderAdminUsersList(matchAll) {
  const pool = (APP.allUsers && APP.allUsers.length) ? APP.allUsers : APP.members;

  // Card 1: Multi-select Invite Studio Editors
  const eligible = pool.filter(u => {
    const r = normalizeUserRole(u.status);
    return r !== 'Pending' && r !== 'Admin';
  });

  const inviteChecksHtml = eligible.map(u => {
    const uid = String(u.id || '');
    const checked = ADMIN_STATE.inviteEditors.has(uid);
    return `
      <label style="display:inline-flex; align-items:center; gap:6px; padding:6px 11px; border-radius:999px; border:1px solid ${checked ? 'var(--accent)' : 'var(--line)'}; background:${checked ? 'var(--accent-soft)' : '#FAF8F5'}; color:${checked ? 'var(--accent)' : 'var(--ink)'}; font-size:0.82rem; font-weight:700; cursor:pointer;">
        <input type="checkbox" ${checked ? 'checked' : ''}
          onchange="toggleInviteEditorCheck('${esc(uid)}', this.checked)"
          style="accent-color:var(--accent);" />
        <span>${esc(firstName(u.name || u.email || uid))}</span>
      </label>
    `;
  }).join('');

  const inviteMultiCard = `
    <div class="task-page-card" style="margin-bottom:12px;">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:4px;">
        <div>
          <b style="font-size:0.94rem;">Invite Studio Access</b>
          <div class="task-sub" style="margin-top:1px;">जिन सदस्यों को टिक करेंगे, उनके DP मेन्यू में Invite Studio दिखेगा।</div>
        </div>
        <button id="saveInviteEditorsBtn" type="button" class="adm-save-btn"
          ${ADMIN_STATE.inviteEditorsDirty ? '' : 'disabled'}
          onclick="saveInviteEditorsList()">Save</button>
      </div>
      <div style="display:flex; flex-wrap:wrap; gap:7px; margin-top:8px;">
        ${inviteChecksHtml || '<span class="task-sub">पहले किसी सदस्य को Member / Viewer बनाएं।</span>'}
      </div>
    </div>
  `;

  // Card 2: User Role + Credits + Limited Project Selector
  const rows = pool
    .filter(u => matchAll([u.name, u.email, u.status]))
    .map(u => {
      const uid = String(u.id || '');
      const st = normalizeUserRole(u.status);
      const isLim = st === 'Limited';
      const isSelf = uid === myUid();
      const todayStr = todayIstKey();
      const stale = u.ai_credits_date && String(u.ai_credits_date).slice(0, 10) < todayStr;
      const baseCr = stale ? 10 : (u.ai_credits != null ? Number(u.ai_credits) : 10);
      const bonusCr = stale ? 0 : (u.bonus_credits != null ? Number(u.bonus_credits) : 0);
      const draftMap = ADMIN_STATE.limitedDrafts[uid] || {};

      const prjCheckRows = (APP.projects || []).map(p => {
        const checked = Boolean(draftMap[p.project_id]);
        const mode = draftMap[p.project_id] || 'view';
        return `
          <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; padding:4px 0;">
            <label style="display:inline-flex; align-items:center; gap:7px; font-size:0.82rem; font-weight:700; cursor:pointer; min-width:0;">
              <input type="checkbox" ${checked ? 'checked' : ''}
                onchange="toggleLimitedProjectCheck('${esc(uid)}', '${esc(p.project_id)}', this.checked)"
                style="accent-color:var(--accent);" />
              <span style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${esc(p.naam)}</span>
            </label>
            <select id="admLimMode_${esc(uid)}_${esc(p.project_id)}" class="adm-sel" style="height:28px; font-size:0.75rem;"
              ${checked ? '' : 'disabled'}
              onchange="setLimitedProjectMode('${esc(uid)}', '${esc(p.project_id)}', this.value)">
              <option value="view" ${mode === 'view' ? 'selected' : ''}>View Only</option>
              <option value="edit" ${mode === 'edit' ? 'selected' : ''}>Can Edit</option>
            </select>
          </div>
        `;
      }).join('');

      return `
        <div class="adm-user-row" style="flex-direction:column; align-items:stretch;">
          <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
            <div class="adm-user-info">
              <div class="adm-title">${esc(u.name || u.email || uid)}${isSelf ? ' (आप)' : ''}</div>
              ${u.email ? `<div class="adm-user-email">${esc(u.email)}</div>` : ''}
            </div>
            <div class="adm-user-ctrls">
              <select id="admSt_${esc(uid)}" data-orig="${esc(st)}" class="adm-sel" aria-label="एक्सेस"
                ${isSelf ? 'disabled' : ''}
                onchange="onAdminRoleChange('${esc(uid)}', this.value)">
                ${adminUserStatusOptions(st)}
              </select>
              <input id="admPh_${esc(uid)}" type="tel" class="adm-sel" style="width:105px; font-weight:600;"
                value="${esc(u.phone || '')}" placeholder="WA Mobile" aria-label="Mobile"
                oninput="checkAdminUserDirty('${esc(uid)}')" />
              <div class="adm-cr-grp" title="Base (Daily 10) + Bonus (Resets at 12 AM IST)">
                <span class="adm-cr-tag">${baseCr}/10</span>
                <span style="font-size:0.74rem; font-weight:800; color:var(--ok);">+</span>
                <input id="admBonus_${esc(uid)}" data-orig="${bonusCr}" type="number" min="0" max="200" class="adm-cr-inp"
                  style="width:44px;" value="${bonusCr}" aria-label="Bonus Credits"
                  oninput="checkAdminUserDirty('${esc(uid)}')" />
              </div>
              <button id="admBtn_${esc(uid)}" type="button" class="adm-save-btn" disabled
                onclick="saveAdminUserInline('${esc(uid)}', this)">Save</button>
            </div>
          </div>

          <div id="admLimBox_${esc(uid)}" class="${isLim ? '' : 'hidden'}"
            style="margin-top:8px; padding:8px 10px; border-radius:10px; background:#FAF8F5; border:1px solid var(--line);">
            <div style="font-size:0.74rem; font-weight:800; color:var(--accent); margin-bottom:4px;">अनुमत प्रोजेक्ट्स (Limited Access):</div>
            ${prjCheckRows || '<div class="task-sub">कोई प्रोजेक्ट नहीं है।</div>'}
          </div>
        </div>
      `;
    })
    .join('');

  const aiEligible = pool.filter(u => {
    const r = normalizeUserRole(u.status);
    return r === 'Viewer' || r === 'Limited';
  });

  const aiChecksHtml = aiEligible.map(u => {
    const uid = String(u.id || '');
    const checked = ADMIN_STATE.aiEditors.has(uid);
    return `
      <label style="display:inline-flex; align-items:center; gap:6px; padding:6px 11px; border-radius:999px; border:1px solid ${checked ? 'var(--accent)' : 'var(--line)'}; background:${checked ? 'var(--accent-soft)' : '#FAF8F5'}; color:${checked ? 'var(--accent)' : 'var(--ink)'}; font-size:0.82rem; font-weight:700; cursor:pointer;">
        <input type="checkbox" ${checked ? 'checked' : ''}
          onchange="toggleAiEditorCheck('${esc(uid)}', this.checked)"
          style="accent-color:var(--accent);" />
        <span>${esc(firstName(u.name || u.email || uid))} (${esc(normalizeUserRole(u.status))})</span>
      </label>
    `;
  }).join('');

  const aiMultiCard = `
    <div class="task-page-card" style="margin-bottom:12px;">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:4px;">
        <div>
          <b style="font-size:0.94rem;">AI Saathi Access</b>
          <div class="task-sub" style="margin-top:1px;">Members ko automatic access hai. Viewer / Limited ko yahan se tick karke AI chat access dein.</div>
        </div>
        <button id="saveAiEditorsBtn" type="button" class="adm-save-btn"
          ${ADMIN_STATE.aiEditorsDirty ? '' : 'disabled'}
          onclick="saveAiEditorsList()">Save</button>
      </div>
      <div style="display:flex; flex-wrap:wrap; gap:7px; margin-top:8px;">
        ${aiChecksHtml || '<span class="task-sub">Abhi koi Viewer ya Limited user nahi hai.</span>'}
      </div>
    </div>
  `;

  const guestEligible = pool.filter(u => normalizeUserRole(u.status) === 'Member');
  const guestChecksHtml = guestEligible.map(u => {
    const uid = String(u.id || '');
    const checked = ADMIN_STATE.guestEditors.has(uid);
    return `
      <label style="display:inline-flex; align-items:center; gap:6px; padding:6px 11px; border-radius:999px; border:1px solid ${checked ? 'var(--accent)' : 'var(--line)'}; background:${checked ? 'var(--accent-soft)' : '#FAF8F5'}; color:${checked ? 'var(--accent)' : 'var(--ink)'}; font-size:0.82rem; font-weight:700; cursor:pointer;">
        <input type="checkbox" ${checked ? 'checked' : ''}
          onchange="toggleGuestEditorCheck('${esc(uid)}', this.checked)"
          style="accent-color:var(--accent);" />
        <span>${esc(firstName(u.name || u.email || uid))}</span>
      </label>
    `;
  }).join('');

  const guestAccessCard = `
    <div class="task-page-card" style="margin-bottom:12px;">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:4px;">
        <div>
          <b style="font-size:0.94rem;">Nimantran List Access (Papa, Bhaiya)</b>
          <div class="task-sub" style="margin-top:1px;">Sirf chune gaye Members ko Nimantran List tab dikhega. Viewers ke liye hamesha band rahega.</div>
        </div>
        <button id="saveGuestEditorsBtn" type="button" class="adm-save-btn"
          ${ADMIN_STATE.guestEditorsDirty ? '' : 'disabled'}
          onclick="saveGuestEditorsList()">Save</button>
      </div>
      <div style="display:flex; flex-wrap:wrap; gap:7px; margin-top:8px; margin-bottom:10px;">
        ${guestChecksHtml || '<span class="task-sub">Koi Member user nahi hai.</span>'}
      </div>
      <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; padding:9px 11px; border-radius:11px; background:#FFF8F1; border:1px solid #F3DFC1;">
        <div>
          <b style="font-size:0.85rem; color:var(--accent);">📲 WhatsApp Invite Send Button</b>
          <div class="task-sub" style="margin:0;">ON karne par hi Nimantran list se WhatsApp card bheja ja sakega.</div>
        </div>
        <label style="display:inline-flex; align-items:center; gap:6px; font-size:0.82rem; font-weight:800; cursor:pointer;">
          <input type="checkbox" ${APP.waInviteEnabled ? 'checked' : ''}
            onchange="toggleMasterWaInvite(this.checked)"
            style="width:18px; height:18px; accent-color:var(--accent);" />
          <span>${APP.waInviteEnabled ? 'ON' : 'OFF'}</span>
        </label>
      </div>
    </div>
  `;

  return `
    ${buildAdminAnnouncementCard()}
    ${guestAccessCard}
    ${inviteMultiCard}
    ${aiMultiCard}
    <div class="adm-list">${rows || '<div class="empty-state">कोई यूज़र नहीं।</div>'}</div>
  `;
}

function renderInviteScheduleEditor(rows) {
  const list = Array.isArray(rows) && rows.length ? rows : [{ label: '', value: '' }];
  return list.map((r, idx) => `
    <div class="adm-sched-row" data-idx="${idx}">
      <input class="modal-inp adm-sch-lbl" value="${esc(r.label || '')}" placeholder="कार्यक्रम (जैसे बारात)" />
      <input class="modal-inp adm-sch-val" value="${esc(r.value || '')}" placeholder="समय / विवरण" />
      <button type="button" class="adm-act-btn" title="हटाएं" onclick="this.parentElement.remove()">✕</button>
    </div>
  `).join('');
}

function addInviteScheduleRow() {
  const box = document.getElementById('admInvSchedBox');
  if (!box) return;
  const div = document.createElement('div');
  div.className = 'adm-sched-row';
  div.innerHTML = `
    <input class="modal-inp adm-sch-lbl" placeholder="कार्यक्रम (जैसे हल्दी)" />
    <input class="modal-inp adm-sch-val" placeholder="समय / विवरण" />
    <button type="button" class="adm-act-btn" title="हटाएं" onclick="this.parentElement.remove()">✕</button>
  `;
  box.appendChild(div);
}

function previewAdminMusic(btn) {
  const url = (document.getElementById('admInvMusic')?.value || '').trim();
  if (!url) return showToast('पहले ऑडियो URL डालें');
  if (!window._admPreviewAudio) {
    window._admPreviewAudio = new Audio();
    window._admPreviewAudio.addEventListener('ended', () => {
      const b = document.getElementById('admInvPlayBtn');
      if (b) b.innerText = '▶ सुनें';
    });
  }
  const a = window._admPreviewAudio;
  if (!a.paused && a.src === url) {
    a.pause();
    a.currentTime = 0;
    btn.innerText = '▶ सुनें';
    return;
  }
  a.src = url;
  a.loop = false;
  a.volume = 0.45;
  a.play().then(() => {
    btn.innerText = '⏸ रोकें';
  }).catch(() => {
    showToast('ऑडियो प्ले नहीं हो पाया');
  });
}

async function uploadAdminInviteMusic(inputEl) {
  const file = inputEl && inputEl.files && inputEl.files[0];
  if (!file) return;
  if (file.size > 8 * 1024 * 1024) {
    inputEl.value = '';
    return showToast('8 MB से छोटी ऑडियो फ़ाइल चुनें');
  }

  stopAdminPreviewAudio();
  const ext = (file.name.split('.').pop() || 'mp3').toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp3';
  const path = `wedding-bg-${Date.now()}.${ext}`;
  const upBtn = document.getElementById('admInvUploadBtn');
  setBtnBusy(upBtn, true, 'अपलोड...');

  try {
    const { error: upErr } = await sb.storage
      .from('invite-media')
      .upload(path, file, { contentType: file.type || 'audio/mpeg', upsert: true });

    if (upErr) {
      showToast('Upload fail: ' + (upErr.message || 'bucket check'));
      return;
    }

    const { data: pub } = sb.storage.from('invite-media').getPublicUrl(path);
    const publicUrl = (pub && pub.publicUrl) || '';
    const urlInp = document.getElementById('admInvMusic');
    if (urlInp) urlInp.value = publicUrl;

    await saveAdminInvite('म्यूजिक अपलोड हो गया');
  } finally {
    setBtnBusy(upBtn, false);
    inputEl.value = '';
  }
}

function clearAdminMusic() {
  stopAdminPreviewAudio();
  const urlInp = document.getElementById('admInvMusic');
  if (urlInp) urlInp.value = '';
  saveAdminInvite('म्यूजिक हट गया');
}

function renderAdminInviteEditor() {
  const d = ADMIN_STATE.inviteData || {};
  return `
    <div class="task-page-card">
      <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:10px;">
        <div class="modal-title" style="margin:0;">निमंत्रण पेज कंटेंट</div>
        <a class="btn-ghost" style="text-decoration:none; padding:6px 12px; font-size:0.8rem;"
          href="/invite" target="_blank" rel="noopener">प्रीव्यू देखें ↗</a>
      </div>

      <label class="modal-lbl">ऊपर का टैग</label>
      <input id="admInvTag" class="modal-inp" value="${esc(d.tag_text || '')}" placeholder="सस्नेह निमंत्रण" />

      <label class="modal-lbl">मुख्य शीर्षक</label>
      <input id="admInvTitle" class="modal-inp" value="${esc(d.title || '')}" placeholder="रोशन भैया का शुभ विवाह" />

      <label class="modal-lbl">उप-शीर्षक / परिवार नाम (वैकल्पिक)</label>
      <input id="admInvSub" class="modal-inp" value="${esc(d.subtitle || '')}" placeholder="जैसे: सुपुत्र श्री ... मौर्य" />

      <label class="modal-lbl">विवाह तिथि</label>
      <input id="admInvDate" class="modal-inp" value="${esc(d.date_text || '')}" placeholder="बुधवार, 05 मई 2027" />

      <div style="display:flex; align-items:center; justify-content:space-between; margin:6px 0 4px;">
        <label class="modal-lbl" style="margin:0;">कार्यक्रम सूची</label>
        <button type="button" class="adm-save-btn" onclick="addInviteScheduleRow()">+ लाइन जोड़ें</button>
      </div>
      <div id="admInvSchedBox">${renderInviteScheduleEditor(d.schedule_rows)}</div>

      <label class="modal-lbl">स्थान (Venue / शहर)</label>
      <input id="admInvVenue" class="modal-inp" value="${esc(d.venue_name || '')}" placeholder="जौनपुर, उत्तर प्रदेश" />

      <label class="modal-lbl">पूरा पता / लैंडमार्क</label>
      <input id="admInvAddr" class="modal-inp" value="${esc(d.venue_address || '')}" placeholder="ग्राम / मैरिज हॉल का पता" />

      <label class="modal-lbl">Google Maps लोकेशन URL</label>
      <input id="admInvMap" class="modal-inp" value="${esc(d.map_url || '')}" placeholder="https://maps.app.goo.gl/..." />

      <label class="modal-lbl">बैकग्राउंड म्यूजिक (MP3 / ऑडियो अपलोड या लिंक)</label>
      <input id="admInvMusicFile" type="file" accept="audio/*" class="hidden"
        onchange="uploadAdminInviteMusic(this)" />
      <div style="display:flex; gap:6px; align-items:center; margin-bottom:9px; flex-wrap:wrap;">
        <input id="admInvMusic" class="modal-inp" style="margin-bottom:0; flex:1; min-width:140px;"
          value="${esc(d.music_url || '')}" placeholder="अपलोड करें या MP3 URL पेस्ट करें..." />
        <button id="admInvUploadBtn" type="button" class="adm-save-btn"
          onclick="document.getElementById('admInvMusicFile').click()">📤 अपलोड</button>
        <button id="admInvPlayBtn" type="button" class="adm-save-btn" style="background:#374151;"
          onclick="previewAdminMusic(this)">▶ सुनें</button>
        <button type="button" class="adm-act-btn" title="म्यूजिक हटाएं"
          onclick="clearAdminMusic()">✕</button>
      </div>

      <label class="modal-lbl">विशेष संदेश / नोट</label>
      <textarea id="admInvNote" class="modal-inp" rows="3" placeholder="सपरिवार पधारकर...">${esc(d.note_text || '')}</textarea>

      <label class="modal-lbl">WhatsApp निमंत्रण संदेश टेम्पलेट ({name} और {link} यूज़ करें)</label>
      <textarea id="admInvWaTpl" class="modal-inp" rows="4" placeholder="सस्नेह निमंत्रण 🙏&#10;आदरणीय {name} जी...&#10;{link}">${esc(d.whatsapp_template || '')}</textarea>

      <div class="paise-grid">
        <div>
          <label class="modal-lbl">संपर्क व्यक्ति</label>
          <input id="admInvCName" class="modal-inp" value="${esc(d.contact_name || '')}" placeholder="नाम" />
        </div>
        <div>
          <label class="modal-lbl">संपर्क फ़ोन</label>
          <input id="admInvCPhone" class="modal-inp" value="${esc(d.contact_phone || '')}" placeholder="+91..." />
        </div>
      </div>

      <div class="modal-actions">
        <button id="admInvSaveBtn" type="button" class="btn-primary" onclick="saveAdminInvite()">Save</button>
      </div>
    </div>
  `;
}

function renderAdminTabBody() {
  const q = ADMIN_STATE.query.trim().toLowerCase();
  const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
  const matchAll = parts => {
    if (!tokens.length) return true;
    const hay = parts.filter(Boolean).join(' ').toLowerCase();
    return tokens.every(w => hay.includes(w));
  };

  const prjMap = {};
  APP.projects.forEach(p => { prjMap[p.project_id] = p.naam || ''; });

  const taskMap = {};
  APP.tasks.forEach(t => { taskMap[t.task_id] = t; });

  if (ADMIN_STATE.tab === 'projects') {
    const sorted = typeof sortProjectsList === 'function' ? sortProjectsList(APP.projects) : APP.projects;
    const list = sorted.filter(p => matchAll([p.naam, p.project_id]));
    const rows = list.map((p, i) => `
      <div class="adm-row" onclick="openAdminItemMenu('project', '${esc(p.project_id)}')">
        <span class="adm-title">${esc(p.naam)}</span>
        <span class="adm-right">
          ${p.tarikh ? `<span class="adm-meta">${esc(formatDayMon(p.tarikh))}</span>` : ''}
          <button type="button" class="adm-act-btn" title="Upar karein" ${i === 0 ? 'disabled style="opacity:0.3;"' : ''}
            onclick="event.stopPropagation(); moveAdminProjectOrder('${esc(p.project_id)}', -1)">↑</button>
          <button type="button" class="adm-act-btn" title="Neeche karein" ${i === list.length - 1 ? 'disabled style="opacity:0.3;"' : ''}
            onclick="event.stopPropagation(); moveAdminProjectOrder('${esc(p.project_id)}', 1)">↓</button>
          <button type="button" class="adm-act-btn" aria-label="Vikalp"
            onclick="event.stopPropagation(); openAdminItemMenu('project', '${esc(p.project_id)}')">⋮</button>
        </span>
      </div>
    `).join('');
    return `<div class="adm-list">${rows || '<div class="empty-state">Kuch nahi mila.</div>'}</div>`;
  }

  if (ADMIN_STATE.tab === 'tasks') {
    const allMatched = APP.tasks.filter(t => matchAll([t.kaam, t.task_id, t.project_id, prjMap[t.project_id]]));
    const shown = allMatched.slice(0, ADMIN_STATE.listLimit);
    const rem = Math.max(0, allMatched.length - ADMIN_STATE.listLimit);
    const rows = shown.map(t => {
      const pName = prjMap[t.project_id];
      const meta = tokens.length && pName ? `${pName} · ${taskStage(t)}` : taskStage(t);
      return admRowHtml('task', t.task_id, t.kaam, meta);
    }).join('');
    const moreBtn = rem > 0 ? `<div class="more-wrap"><button type="button" class="more-btn" onclick="seeMoreAdminList()">+ See more (${rem} aur)</button></div>` : '';
    return `<div class="adm-list">${rows || '<div class="empty-state">कुछ नहीं मिला।</div>'}</div>${moreBtn}`;
  }

  if (ADMIN_STATE.tab === 'hisaab') {
    const allMatched = (APP.payments || []).filter(p => {
      const tsk = p.task_id ? taskMap[p.task_id] : null;
      const pid = p.project_id || (tsk && tsk.project_id) || '';
      return matchAll([tsk && tsk.kaam, prjMap[pid], pid, p.paid_to, p.pay_id, p.amount]);
    });
    const shown = allMatched.slice(0, ADMIN_STATE.listLimit);
    const rem = Math.max(0, allMatched.length - ADMIN_STATE.listLimit);
    const rows = shown.map(p => {
      const tsk = p.task_id ? taskMap[p.task_id] : null;
      const pid = p.project_id || (tsk && tsk.project_id) || '';
      const lbl = (tsk && tsk.kaam) || p.paid_to || prjMap[pid] || 'खर्च';
      const pName = prjMap[pid];
      const meta = tokens.length && pName ? `${pName} · ${formatINR(p.amount)}` : formatINR(p.amount);
      return admRowHtml('payment', p.pay_id, lbl, meta);
    }).join('');
    const moreBtn = rem > 0 ? `<div class="more-wrap"><button type="button" class="more-btn" onclick="seeMoreAdminList()">+ See more (${rem} aur)</button></div>` : '';
    return `<div class="adm-list">${rows || '<div class="empty-state">कुछ नहीं मिला।</div>'}</div>${moreBtn}`;
  }

  if (ADMIN_STATE.tab === 'users') {
    return renderAdminUsersList(matchAll);
  }

  if (ADMIN_STATE.tab === 'invite') {
    return renderAdminInviteEditor();
  }

  if (ADMIN_STATE.tab === 'analytics') {
    return renderAdminAnalyticsView();
  }

  const c = ADMIN_STATE.shaadiContextObj || {};
  return `
    <div class="task-page-card" style="margin-bottom:12px;">
      <h3 class="modal-title" style="margin-bottom:4px;">Core Shaadi Context (AI Saathi Memory)</h3>
      <div class="task-sub" style="margin-bottom:10px;">Yahan bhari gayi jankari har AI Saathi jawab ka aadhar banegi.</div>

      <div class="paise-grid">
        <div>
          <label class="modal-lbl">Var (Dulha) ka Naam</label>
          <input id="ctxGroomName" class="modal-inp" value="${esc(c.groom_name || '')}" placeholder="Jaise: Roshan Maurya" />
        </div>
        <div>
          <label class="modal-lbl">Var ke Mata-Pita</label>
          <input id="ctxGroomParents" class="modal-inp" value="${esc(c.groom_parents || '')}" placeholder="Pita & Mata ka naam" />
        </div>
      </div>

      <div class="paise-grid">
        <div>
          <label class="modal-lbl">Vadhu (Dulhan) ka Naam</label>
          <input id="ctxBrideName" class="modal-inp" value="${esc(c.bride_name || '')}" placeholder="Dulhan ka naam" />
        </div>
        <div>
          <label class="modal-lbl">Vadhu ke Mata-Pita</label>
          <input id="ctxBrideParents" class="modal-inp" value="${esc(c.bride_parents || '')}" placeholder="Pita & Mata ka naam" />
        </div>
      </div>

      <div class="paise-grid">
        <div>
          <label class="modal-lbl">Hamara Paksh</label>
          <select id="ctxPaksh" class="modal-sel">
            <option value="Var Paksh (Ladke Wale)" ${(c.paksh || '').includes('Var') ? 'selected' : ''}>Var Paksh (Ladke Wale)</option>
            <option value="Vadhu Paksh (Ladki Wale)" ${(c.paksh || '').includes('Vadhu') ? 'selected' : ''}>Vadhu Paksh (Ladki Wale)</option>
          </select>
        </div>
        <div>
          <label class="modal-lbl">Focus Theme / Venue Type</label>
          <input id="ctxTheme" class="modal-inp" value="${esc(c.theme || '')}" placeholder="Jaise: Paramparik Gaon ki Shaadi" />
        </div>
      </div>

      <label class="modal-lbl">Shaadi ki Exact Dates & Baarat Timing</label>
      <input id="ctxDates" class="modal-inp" value="${esc(c.dates_schedule || '')}"
        placeholder="Jaise: 02-03 May Ramayan, 05 May sham Baarat prasthan, 06 May subah wapsi" />

      <label class="modal-lbl">Ghar / Gaon / Vivah Sthal (Places)</label>
      <input id="ctxVenue" class="modal-inp" value="${esc(c.venue_place || '')}"
        placeholder="Jaise: Gaon Chak Sheoramgiri, Jaunpur UP" />

      <label class="modal-lbl">Extra Notes & Paramparik Niyam</label>
      <textarea id="ctxExtra" class="notion-note" style="min-height:110px;"
        placeholder="Jaise: Gaon ki shaadi hai, sabhi aamantrit log aate hain, RSVP confirmation link nahi bheja jata...">${esc(c.extra_notes || '')}</textarea>

      <div class="modal-actions">
        <button id="admShaadiCtxSaveBtn" type="button" class="btn-primary" onclick="saveAdminShaadiContext()">Save Context</button>
      </div>
    </div>

    <div class="task-page-card">
      <label class="modal-lbl">AI Saathi System Prompt</label>
      <textarea id="admPromptInp" class="notion-note" style="min-height:160px;"
        placeholder="System prompt likhein...">${esc(ADMIN_STATE.promptText)}</textarea>
      <div class="modal-actions">
        <button id="admPromptSaveBtn" type="button" class="btn-primary" onclick="saveAdminPrompt()">Save Prompt</button>
      </div>
    </div>
  `;
}

function renderAdminPortalView() {
  const showSearch = !['prompt', 'invite', 'analytics'].includes(ADMIN_STATE.tab);
  return `
    <div class="sub-bar">
      <div class="sub-inner" style="overflow-x:auto;">
        <div class="tab-pills">
          <button class="tab-pill ${ADMIN_STATE.tab === 'projects' ? 'active' : ''}" onclick="switchAdminTab('projects')">Projects</button>
          <button class="tab-pill ${ADMIN_STATE.tab === 'tasks' ? 'active' : ''}" onclick="switchAdminTab('tasks')">Kaam</button>
          <button class="tab-pill ${ADMIN_STATE.tab === 'hisaab' ? 'active' : ''}" onclick="switchAdminTab('hisaab')">Hisaab</button>
          <button class="tab-pill ${ADMIN_STATE.tab === 'users' ? 'active' : ''}" onclick="switchAdminTab('users')">Users</button>
          <button class="tab-pill ${ADMIN_STATE.tab === 'invite' ? 'active' : ''}" onclick="switchAdminTab('invite')">Invite</button>
          <button class="tab-pill ${ADMIN_STATE.tab === 'analytics' ? 'active' : ''}" onclick="switchAdminTab('analytics')">Analytics</button>
          <button class="tab-pill ${ADMIN_STATE.tab === 'prompt' ? 'active' : ''}" onclick="switchAdminTab('prompt')">Prompt</button>
        </div>
      </div>
    </div>
    <div class="ws-body">
      <div class="adm-wrap">
        ${buildAdminSystemOverviewCard()}
        ${showSearch ? `
          <input class="modal-inp adm-search" value="${esc(ADMIN_STATE.query)}"
            oninput="setAdminQuery(this.value)" placeholder="${esc(adminSearchPlaceholder())}" />` : ''}
        <div id="admListMount">${renderAdminTabBody()}</div>
      </div>
    </div>
  `;
}

function openAdminItemMenu(kind, id) {
  let title = id;
  if (kind === 'project') title = (APP.projects.find(p => p.project_id === id) || {}).naam || id;
  if (kind === 'task') title = (APP.tasks.find(t => t.task_id === id) || {}).kaam || id;
  if (kind === 'payment') {
    const p = (APP.payments || []).find(x => x.pay_id === id);
    title = p ? `${formatINR(p.amount)} · ${p.paid_to || 'खर्च'}` : id;
  }

  const clearChatBtn = kind === 'project'
    ? `<button type="button" class="btn-ghost" style="color:#B45309; border-color:#FDE68A; background:#FFFBEB;"
        onclick="confirmClearProjectChat('${esc(id)}')">🧹 Clear Chat</button>`
    : '';

  openModal(`
    <h3 class="modal-title">${esc(title)}</h3>
    ${clearChatBtn ? `<div style="margin:8px 0 4px;">${clearChatBtn}</div>` : ''}
    <div class="modal-actions" style="justify-content:space-between;">
      <button type="button" class="btn-ghost" style="color:var(--no);"
        onclick="confirmAdminDelete('${kind}', '${esc(id)}')">डिलीट करें</button>
      <div style="display:flex; gap:8px;">
        <button type="button" class="btn-ghost" onclick="closeModal()">बंद करें</button>
        <button type="button" class="btn-primary btn-ic"
          onclick="openAdminEdit('${kind}', '${esc(id)}')">${editBtnHtml('एडिट')}</button>
      </div>
    </div>
  `);
}

function openAdminEdit(kind, id) {
  if (kind === 'project') {
    const p = APP.projects.find(x => x.project_id === id);
    if (!p) return;
    openModal(`
      <h3 class="modal-title">प्रोजेक्ट एडिट</h3>
      <input id="admPrjName" class="modal-inp" value="${esc(p.naam)}" placeholder="नाम" />
      <input id="admPrjDate" type="date" class="modal-inp" value="${esc(p.tarikh || '')}" />
      <div class="modal-actions">
        <button type="button" class="btn-ghost" onclick="closeModal()">बंद करें</button>
        <button id="admSaveBtn" type="button" class="btn-primary" onclick="saveAdminProject('${esc(p.project_id)}')">Save</button>
      </div>
    `);
    return;
  }
  if (kind === 'task') {
    const t = APP.tasks.find(x => x.task_id === id);
    if (!t) return;
    closeModal();
    ADMIN_STATE.open = false;
    openTaskPage(t.project_id, t.task_id, false);
    return;
  }
  if (kind === 'payment') {
    openEditPaymentModal(id);
  }
}

async function saveAdminProject(pid) {
  const p = APP.projects.find(x => x.project_id === pid);
  if (!p) return;
  const naam = document.getElementById('admPrjName').value.trim();
  const tarikh = document.getElementById('admPrjDate').value || null;
  if (!naam) return;

  const btn = document.getElementById('admSaveBtn');
  setBtnBusy(btn, true, 'सेव...');
  const { error } = await sb.from('projects').update({ naam, tarikh }).eq('project_id', pid);
  setBtnBusy(btn, false);
  if (error) return showToast('Update fail: ' + (error.message || 'error'));

  p.naam = naam;
  p.tarikh = tarikh;
  saveCache();
  closeModal();
  showToast('Saved');
  renderAll();
}

function syncProjectDeleteGuard(expected) {
  const inp = document.getElementById('admPrjDelInp');
  const btn = document.getElementById('admDelBtn');
  if (!inp || !btn) return;
  btn.disabled = inp.value.trim() !== String(expected || '').trim();
}

function confirmAdminDelete(kind, id) {
  if (kind === 'project') {
    const p = APP.projects.find(x => x.project_id === id);
    const title = (p && p.naam) || id;
    window._admDelPrjTitle = title;
    openModal(`
      <h3 class="modal-title">प्रोजेक्ट डिलीट करें</h3>
      <div class="task-sub" style="margin-bottom:8px;">पक्का करने के लिए नीचे ठीक यही नाम लिखें:</div>
      <div class="adm-del-target">${esc(title)}</div>
      <input id="admPrjDelInp" class="modal-inp" placeholder="प्रोजेक्ट का नाम लिखें"
        oninput="syncProjectDeleteGuard(window._admDelPrjTitle)" />
      <div class="modal-actions">
        <button type="button" class="btn-ghost" onclick="closeModal()">बंद करें</button>
        <button id="admDelBtn" type="button" class="btn-primary adm-del-btn" disabled
          onclick="execAdminDelete('project', '${esc(id)}')">डिलीट करें</button>
      </div>
    `);
    setTimeout(() => {
      const inp = document.getElementById('admPrjDelInp');
      if (inp) inp.focus();
    }, 30);
    return;
  }

  openModal(`
    <h3 class="modal-title">पक्का डिलीट करें?</h3>
    <div class="task-sub">यह डेटाबेस से हट जाएगा।</div>
    <div class="modal-actions">
      <button type="button" class="btn-ghost" onclick="closeModal()">बंद करें</button>
      <button id="admDelBtn" type="button" class="btn-primary adm-del-btn"
        onclick="execAdminDelete('${kind}', '${esc(id)}')">डिलीट करें</button>
    </div>
  `);
}

async function execAdminDelete(kind, id) {
  if (kind === 'project') {
    const expected = String(window._admDelPrjTitle || '').trim();
    const typed = String(document.getElementById('admPrjDelInp')?.value || '').trim();
    if (!expected || typed !== expected) return;
  }

  const btn = document.getElementById('admDelBtn');
  setBtnBusy(btn, true, 'डिलीट...');
  let error = null;

  if (kind === 'project') {
    ({ error } = await sb.from('projects').delete().eq('project_id', id));
    if (!error) {
      APP.projects = APP.projects.filter(p => p.project_id !== id);
      APP.tasks = APP.tasks.filter(t => t.project_id !== id);
    }
  } else if (kind === 'task') {
    ({ error } = await sb.from('tasks').delete().eq('task_id', id));
    if (!error) APP.tasks = APP.tasks.filter(t => t.task_id !== id);
  } else if (kind === 'payment') {
    const target = (APP.payments || []).find(p => p.pay_id === id);
    ({ error } = await sb.from('payments').delete().eq('pay_id', id));
    if (!error) {
      APP.payments = (APP.payments || []).filter(p => p.pay_id !== id);
      if (target && target.task_id) {
        const sum = taskPaidSum(target.task_id);
        const t = APP.tasks.find(x => x.task_id === target.task_id);
        if (t) t.paid = sum;
        await sb.from('tasks').update({ paid: sum }).eq('task_id', target.task_id);
      }
    }
  }

  setBtnBusy(btn, false);
  if (error) return showToast('Delete fail: ' + (error.message || 'error'));

  window._admDelPrjTitle = '';
  saveCache();
  closeModal();
  showToast('डिलीट हो गया');
  renderAll();
}

async function saveAdminUserInline(uid, btn) {
  const stEl = document.getElementById('admSt_' + uid);
  const bonusEl = document.getElementById('admBonus_' + uid);
  const phEl = document.getElementById('admPh_' + uid);
  if (!stEl || !bonusEl) return;
  const status = normalizeUserRole(stEl.value);
  const bonus_credits = Math.max(0, Number(bonusEl.value || 0));
  const phone = phEl ? phEl.value.trim() : '';
  const todayStr = todayIstKey();

  const pool = (APP.allUsers && APP.allUsers.length) ? APP.allUsers : APP.members;
  const u = pool.find(x => x.id === uid);
  const stale = u && u.ai_credits_date && String(u.ai_credits_date).slice(0, 10) < todayStr;
  const ai_credits = stale ? 10 : (u && u.ai_credits != null ? Number(u.ai_credits) : 10);

  let allowed_projects = [];
  if (status === 'Limited') {
    const draft = ADMIN_STATE.limitedDrafts[uid] || {};
    allowed_projects = Object.keys(draft).map(pid => ({
      project_id: pid,
      mode: draft[pid] === 'edit' ? 'edit' : 'view'
    }));
    if (!allowed_projects.length) {
      return showToast('Limited user ke liye kam se kam 1 project chunein');
    }
  }

  setBtnBusy(btn, true, '');
  const { data: updatedRows, error } = await sb
    .from('users')
    .update({ status, phone, ai_credits, bonus_credits, ai_credits_date: todayStr, allowed_projects })
    .eq('id', uid)
    .select('id, status');
  setBtnBusy(btn, false);
  if (error) return showToast('Update fail: ' + (error.message || 'error'));
  if (!updatedRows || !updatedRows.length) {
    return showToast('Permission blocked: Supabase Admin RLS SQL run karein');
  }

  stEl.dataset.orig = status;
  bonusEl.dataset.orig = String(bonus_credits);
  btn.disabled = true;

  const prevRole = u ? normalizeUserRole(u.status) : 'Member';
  const isStaff = status === 'Admin' || status === 'Member';
  const wasStaff = prevRole === 'Admin' || prevRole === 'Member';
  const nextCanAi = isStaff ? true : (wasStaff ? false : Boolean(u && u.can_use_ai));

  if (!isStaff && wasStaff) {
    await sb.from('users').update({ can_use_ai: false }).eq('id', uid);
  }
  if (u) Object.assign(u, { status, phone, ai_credits, bonus_credits, ai_credits_date: todayStr, allowed_projects, can_use_ai: nextCanAi });
  if (nextCanAi) ADMIN_STATE.aiEditors.add(uid);
  else ADMIN_STATE.aiEditors.delete(uid);

  if (uid === myUid()) {
    if (APP.profile) Object.assign(APP.profile, { status, allowed_projects, can_use_ai: nextCanAi });
    if (typeof AI_STATE !== 'undefined') AI_STATE.credits = ai_credits + bonus_credits;
  }
  saveCache();
  showToast('Save ho gaya');
  const mount = document.getElementById('admListMount');
  if (mount && ADMIN_STATE.tab === 'users') mount.innerHTML = renderAdminTabBody();
}

async function saveAdminInvite(successMsg) {
  const schedule_rows = Array.from(document.querySelectorAll('#admInvSchedBox .adm-sched-row'))
    .map(row => ({
      label: (row.querySelector('.adm-sch-lbl')?.value || '').trim(),
      value: (row.querySelector('.adm-sch-val')?.value || '').trim()
    }))
    .filter(r => r.label || r.value);

  const payload = {
    id: 'main',
    tag_text: (document.getElementById('admInvTag')?.value || '').trim() || 'सस्नेह निमंत्रण',
    title: (document.getElementById('admInvTitle')?.value || '').trim() || 'विवाह निमंत्रण',
    subtitle: (document.getElementById('admInvSub')?.value || '').trim(),
    date_text: (document.getElementById('admInvDate')?.value || '').trim(),
    schedule_rows,
    venue_name: (document.getElementById('admInvVenue')?.value || '').trim(),
    venue_address: (document.getElementById('admInvAddr')?.value || '').trim(),
    map_url: (document.getElementById('admInvMap')?.value || '').trim(),
    music_url: (document.getElementById('admInvMusic')?.value || '').trim(),
    note_text: (document.getElementById('admInvNote')?.value || '').trim(),
    whatsapp_template: (document.getElementById('admInvWaTpl')?.value || '').trim(),
    contact_name: (document.getElementById('admInvCName')?.value || '').trim(),
    contact_phone: (document.getElementById('admInvCPhone')?.value || '').trim(),
    updated_at: new Date().toISOString()
  };

  const btn = document.getElementById('admInvSaveBtn');
  setBtnBusy(btn, true, 'सेव...');
  const { error } = await sb
    .from('invite_card')
    .upsert(payload, { onConflict: 'id' });
  setBtnBusy(btn, false);
  if (error) return showToast('Save fail: ' + (error.message || 'error'));

  ADMIN_STATE.inviteData = payload;
  ADMIN_STATE.inviteLoaded = true;
  showToast(successMsg || 'Saved');
}

async function saveAdminPrompt() {
  const value = (document.getElementById('admPromptInp')?.value || '').trim();
  if (!value) return showToast('प्रॉम्प्ट खाली है');
  const btn = document.getElementById('admPromptSaveBtn');
  setBtnBusy(btn, true, 'सेव...');
  const { error } = await sb
    .from('app_config')
    .upsert({ key: 'ai_prompt', value }, { onConflict: 'key' });
  setBtnBusy(btn, false);
  if (error) return showToast('Save fail: ' + (error.message || 'error'));

  ADMIN_STATE.promptText = value;
  ADMIN_STATE.promptLoaded = true;
  showToast('Saved');
}
