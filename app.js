const FS_KEY = 'vivah27_font_px';
const CACHE_PREFIX = 'vivah27_sb_cache_v3_';
const IST = 'Asia/Kolkata';

let sb = null;

const APP = {
  session: null,
  profile: null,
  authState: 'checking',
  appName: 'Vivah 2027',
  weddingDate: '2027-05-05T00:00:00+05:30',
  members: [],
  allUsers: [],
  projects: [],
  tasks: [],
  chatByProject: {},
  notesByProject: {},
  payments: [],
  files: [],
  guests: [],
  kaamViewMode: 'tasks',
  homeTab: 'home',
  taskScope: 'mine',
  projectId: null,
  focusTaskId: null,
  subTab: 'task',
  fontPx: Math.min(18, Math.max(14, Number(localStorage.getItem(FS_KEY) || 16))),
  onlineNames: [],
  typingByUser: {},
  presenceCh: null,
  dbCh: null,
  typingCh: null,
  typingChannelPid: null,
  lastTypingSent: 0,
  bootingUid: null,
  timer: null
};

function firstName(full) {
  return String(full || 'Member').trim().split(/\s+/)[0] || 'Member';
}

function isApproved(st) {
  const s = String(st || '').trim().toLowerCase();
  return s === 'member' || s === 'admin' || s === 'viewer' || s === 'limited';
}

function myUid() {
  return APP.session && APP.session.user ? APP.session.user.id : '';
}

function cacheKey() {
  return myUid() ? CACHE_PREFIX + myUid() : '';
}

function saveCache() {
  const ck = cacheKey();
  if (!ck || APP.authState !== 'ready') return;
  localStorage.setItem(ck, JSON.stringify({
    profile: APP.profile,
    appName: APP.appName,
    weddingDate: APP.weddingDate,
    members: APP.members,
    allUsers: APP.allUsers,
    projects: APP.projects,
    tasks: APP.tasks,
    chatByProject: APP.chatByProject,
    notesByProject: APP.notesByProject,
    payments: APP.payments,
    files: APP.files,
    guests: APP.guests
  }));
}

function loadCache() {
  const ck = cacheKey();
  if (!ck) return false;
  try {
    const raw = JSON.parse(localStorage.getItem(ck) || 'null');
    if (!raw) return false;
    if (raw.profile) APP.profile = raw.profile;
    APP.appName = raw.appName || APP.appName;
    APP.weddingDate = raw.weddingDate || APP.weddingDate;
    APP.members = raw.members || [];
    APP.allUsers = raw.allUsers || raw.members || [];
    APP.projects = raw.projects || [];
    APP.tasks = raw.tasks || [];
    APP.chatByProject = raw.chatByProject || {};
    APP.notesByProject = raw.notesByProject || {};
    APP.payments = raw.payments || [];
    APP.files = raw.files || [];
    APP.guests = raw.guests || [];
    return true;
  } catch (e) { return false; }
}

function formatDateIN(val) {
  if (!val) return '';
  const s = String(val).trim();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  const dt = new Date(s);
  if (isNaN(dt.getTime())) return s;
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: IST }).formatToParts(dt);
  const get = t => (parts.find(p => p.type === t) || {}).value || '';
  return `${get('day')}-${get('month')}-${get('year')}`;
}

function dateKeyFromIso(iso) {
  if (!iso) return '';
  const dt = new Date(iso);
  if (isNaN(dt.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: IST }).formatToParts(dt);
  const get = t => (parts.find(p => p.type === t) || {}).value || '';
  return `${get('day')}-${get('month')}-${get('year')}`;
}

function timeLabelFromIso(iso) {
  if (!iso) return '';
  const dt = new Date(iso);
  if (isNaN(dt.getTime())) return '';
  return new Intl.DateTimeFormat('en-US', {
    timeZone: IST, hour: 'numeric', minute: '2-digit', hour12: true
  }).format(dt).toLowerCase();
}

function dayPillLabel(dateKey) {
  if (!dateKey) return '';
  if (dateKey === dateKeyFromIso(new Date().toISOString())) return 'Aaj';
  if (dateKey === dateKeyFromIso(new Date(Date.now() - 86400000).toISOString())) return 'Kal';
  return dateKey;
}

const ROOT_TABS = ['home', 'projects', 'kaam', 'hisaab', 'files'];

function parseRoute(path) {
  const parts = String(path || location.pathname).replace(/^\/+|\/+$/g, '').split('/').filter(Boolean);
  const first = (parts[0] || '').toLowerCase();
  if (!first) return { rootTab: 'home', pid: '', tab: 'task', taskId: null };
  if (ROOT_TABS.includes(first)) return { rootTab: first, pid: '', tab: 'task', taskId: null };
  const pid = first.toUpperCase();
  const rawTab = (parts[1] || '').toLowerCase();
  const tab = ['chat', 'notes', 'hisaab', 'files'].includes(rawTab) ? rawTab : 'task';
  const taskId = tab === 'task' && parts[2] ? parts[2].toUpperCase() : null;
  return { rootTab: null, pid, tab, taskId };
}

function applyRoute(path) {
  const { rootTab, pid, tab, taskId } = parseRoute(path);
  const limited = typeof isLimitedUser === 'function' && isLimitedUser();

  if (!pid) {
    let nextRoot = rootTab || 'home';
    if (limited && nextRoot === 'hisaab') nextRoot = 'projects';
    APP.homeTab = nextRoot;
    APP.projectId = null;
    APP.focusTaskId = null;
    APP.subTab = 'task';
    return;
  }

  const match = APP.projects.find(p => String(p.project_id).toUpperCase() === pid);
  const allowed = match && (typeof canViewProject !== 'function' || canViewProject(match.project_id));
  APP.projectId = allowed ? match.project_id : null;
  APP.subTab = allowed ? tab : 'task';
  APP.focusTaskId = allowed ? taskId : null;
  if (!allowed && limited) APP.homeTab = 'projects';
}

function currentRoutePath() {
  if (!APP.projectId) return '/' + (APP.homeTab || 'home');
  if (APP.subTab === 'task' && APP.focusTaskId) return `/${APP.projectId}/task/${APP.focusTaskId}`;
  return `/${APP.projectId}/${APP.subTab}`;
}

function isSpecialDeepRouteOpen() {
  if (typeof ADMIN_STATE !== 'undefined' && ADMIN_STATE.open) return true;
  if (typeof ACTIVITY_STATE !== 'undefined' && ACTIVITY_STATE.open) return true;
  if (typeof INVITE_STUDIO_STATE !== 'undefined' && INVITE_STUDIO_STATE.open) return true;
  if (typeof EXPORT_STATE !== 'undefined' && EXPORT_STATE.open) return true;
  return false;
}

function syncUrl(push) {
  if (isSpecialDeepRouteOpen()) return;
  const next = currentRoutePath();
  if (location.pathname !== next || location.hash) {
    if (push) history.pushState(null, '', next);
    else history.replaceState(null, '', next);
  }
}

async function loginWithGoogle() {
  if (!sb) return;
  closeProfileMenu();
  await sb.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: location.origin + location.pathname,
      queryParams: { prompt: 'select_account' }
    }
  });
}

async function logoutAccount() {
  closeProfileMenu();
  teardownRealtime();
  const ck = cacheKey();
  if (ck) localStorage.removeItem(ck);
  if (sb) await sb.auth.signOut();
  APP.session = null;
  APP.profile = null;
  APP.authState = 'logged_out';
  APP.projectId = null;
  APP.focusTaskId = null;
  APP.onlineNames = [];
  updateProfileUi();
  renderAll();
}

async function ensureUserRow(user) {
  const meta = user.user_metadata || {};
  const name = meta.full_name || meta.name || 'Member';
  const email = (user.email || '').toLowerCase();
  const dp = meta.avatar_url || meta.picture || '';

  const { data: existing } = await sb.from('users').select('*').eq('id', user.id).maybeSingle();
  if (existing) {
    const { data: updated } = await sb.from('users')
      .update({ name, dp, last_login: new Date().toISOString() })
      .eq('id', user.id).select().single();
    return updated || existing;
  }

  const code = 'USR-' + user.id.replace(/-/g, '').slice(0, 6).toUpperCase();
  const { data: created } = await sb.from('users')
    .insert({ id: user.id, user_id: code, name, email, dp, status: 'Pending' })
    .select().single();
  return created || { id: user.id, name, email, dp, status: 'Pending', can_edit_invite: false, allowed_projects: [] };
}

function mergeChatRows(freshRows) {
  const grouped = {};
  (freshRows || []).forEach(m => {
    if (!grouped[m.project_id]) grouped[m.project_id] = [];
    grouped[m.project_id].push(m);
  });
  Object.keys(APP.chatByProject).forEach(pid => {
    const pending = (APP.chatByProject[pid] || []).filter(m => String(m.msg_id).startsWith('TMP_'));
    if (!pending.length) return;
    const base = grouped[pid] || [];
    pending.forEach(p => {
      const exists = base.some(b => b.message === p.message && b.user_id === p.user_id);
      if (!exists) base.push(p);
    });
    grouped[pid] = base;
  });
  APP.chatByProject = grouped;
}

function groupNotes(rows) {
  const grouped = {};
  (rows || []).forEach(n => {
    if (!grouped[n.project_id]) grouped[n.project_id] = [];
    grouped[n.project_id].push(n);
  });
  APP.notesByProject = grouped;
}

function upsertNoteLocal(note) {
  if (!note || !note.project_id) return;
  const clean = {
    note_id: note.note_id,
    project_id: note.project_id,
    title: note.title,
    body: note.body || '',
    pinned: Boolean(note.pinned),
    updated_by: note.updated_by || null,
    updated_by_name: note.updated_by_name || '',
    updated_at: note.updated_at || new Date().toISOString()
  };
  const list = (APP.notesByProject[clean.project_id] || []).slice();
  if (clean.pinned) list.forEach(x => { if (x.note_id !== clean.note_id) x.pinned = false; });
  const idx = list.findIndex(x => x.note_id === clean.note_id);
  if (idx > -1) list[idx] = clean;
  else list.unshift(clean);
  list.sort((a, b) => {
    if (Boolean(b.pinned) !== Boolean(a.pinned)) return b.pinned ? 1 : -1;
    return String(b.updated_at || '').localeCompare(String(a.updated_at || ''));
  });
  APP.notesByProject[clean.project_id] = list;
}

const LAZY_LOADED = {
  chatByPrj: {},
  notesByPrj: {},
  filesByPrj: {},
  guestsLoaded: false
};

async function ensureProjectSubDataLoaded(pid, tab) {
  if (!pid || !sb) return;
  if (typeof canViewProject === 'function' && !canViewProject(pid)) return;

  if (tab === 'chat' && !LAZY_LOADED.chatByPrj[pid]) {
    if (typeof isRestrictedReadOnlyRole === 'function' && isRestrictedReadOnlyRole()) return;
    LAZY_LOADED.chatByPrj[pid] = true;
    const { data } = await sb.from('chat').select('*').eq('project_id', pid).order('created_at', { ascending: false }).limit(15);
    if (Array.isArray(data)) data.reverse();
    if (Array.isArray(data)) {
      APP.chatByProject[pid] = data;
      saveCache();
      if (APP.projectId === pid && APP.subTab === 'chat') patchChatMessages(pid);
    }
  } else if (tab === 'notes' && !LAZY_LOADED.notesByPrj[pid]) {
    LAZY_LOADED.notesByPrj[pid] = true;
    const { data } = await sb.from('notes')
      .select('note_id, project_id, title, body, pinned, updated_by, updated_by_name, updated_at')
      .eq('project_id', pid)
      .order('pinned', { ascending: false })
      .order('updated_at', { ascending: false });
    if (Array.isArray(data)) {
      APP.notesByProject[pid] = data;
      saveCache();
      if (APP.projectId === pid && APP.subTab === 'notes') renderProjectView();
    }
  } else if (tab === 'files' && !LAZY_LOADED.filesByPrj[pid]) {
    LAZY_LOADED.filesByPrj[pid] = true;
    const { data } = await sb.from('project_files')
      .select('*')
      .eq('project_id', pid)
      .order('created_at', { ascending: false })
      .limit(200);
    if (Array.isArray(data)) {
      const others = (APP.files || []).filter(f => f.project_id !== pid);
      APP.files = data.concat(others);
      saveCache();
      if (APP.projectId === pid && APP.subTab === 'files') renderProjectView();
    }
  }
}

async function ensureGuestsLoaded() {
  if (LAZY_LOADED.guestsLoaded || !sb) return;
  if (typeof canAccessGuestsTab === 'function' && !canAccessGuestsTab()) return;
  LAZY_LOADED.guestsLoaded = true;
  const { data } = await sb.from('invite_guests').select('*').order('created_at', { ascending: false }).limit(500);
  if (Array.isArray(data)) {
    APP.guests = data;
    saveCache();
    if (!APP.projectId && APP.homeTab === 'kaam' && APP.kaamViewMode === 'guests') renderHomeView();
  }
}

async function loadAllData() {
  const [cfgRes, memRes, prjRes, tskRes, payRes, filRes] = await Promise.all([
    sb.from('app_config').select('key, value').in('key', ['APP_NAME', 'WEDDING_DATE', 'wa_invite_enabled', 'announcement_enabled', 'announcement_text']),
    sb.from('users').select('id, user_id, name, email, dp, phone, status, can_edit_invite, can_use_ai, can_access_guests, allowed_projects'),
    sb.from('projects').select('*').neq('status', 'Archived').order('project_id'),
    sb.from('tasks').select('*').order('tarikh', { ascending: true, nullsFirst: false }),
    sb.from('payments').select('*').order('paid_on', { ascending: false }).order('created_at', { ascending: false }),
    sb.from('project_files').select('*').order('created_at', { ascending: false }).limit(500)
  ]);

  const cfg = {};
  (cfgRes.data || []).forEach(r => { cfg[r.key] = r.value; });
  APP.appName = cfg.APP_NAME || 'Vivah 2027';
  APP.weddingDate = cfg.WEDDING_DATE || '2027-05-05T00:00:00+05:30';
  APP.waInviteEnabled = String(cfg.wa_invite_enabled || 'false').toLowerCase() === 'true';
  APP.announcementEnabled = String(cfg.announcement_enabled || 'false').toLowerCase() === 'true';
  APP.announcementText = String(cfg.announcement_text || '').trim();

  const allUsers = memRes.data || [];
  const approved = allUsers.filter(u => isApproved(u.status));
  APP.allUsers = allUsers;
  APP.members = approved.length ? approved : allUsers;

  const isLim = typeof isLimitedUser === 'function' && isLimitedUser();
  const allowMap = typeof allowedProjectMap === 'function' ? allowedProjectMap() : {};

  const rawProjects = prjRes.data || [];
  APP.projects = isLim ? rawProjects.filter(p => Boolean(allowMap[p.project_id])) : rawProjects;

  const allowedPids = new Set(APP.projects.map(p => p.project_id));
  const rawTasks = tskRes.data || [];
  APP.tasks = isLim ? rawTasks.filter(t => allowedPids.has(t.project_id)) : rawTasks;

  const allowedTaskIds = new Set(APP.tasks.map(t => t.task_id));
  const rawPayments = payRes.data || [];
  APP.payments = isLim
    ? rawPayments.filter(p => (p.project_id && allowedPids.has(p.project_id)) || (p.task_id && allowedTaskIds.has(p.task_id)))
    : rawPayments;

  const rawFiles = (filRes && Array.isArray(filRes.data)) ? filRes.data : (APP.files || []);
  APP.files = isLim
    ? rawFiles.filter(f => f.project_id && allowedPids.has(f.project_id))
    : rawFiles;

  if (isLim) APP.guests = [];

  document.getElementById('appTitle').innerText = APP.appName;
  saveCache();
}

async function bootSession(session, showSpin) {
  APP.session = session;
  if (!session || !session.user) {
    APP.profile = null;
    APP.authState = 'logged_out';
    teardownRealtime();
    updateProfileUi();
    renderAll();
    return;
  }

  const uid = session.user.id;
  if (APP.bootingUid === uid) return;
  APP.bootingUid = uid;

  try {
    const hadCache = loadCache();
    if (hadCache && APP.profile && isApproved(APP.profile.status)) {
      APP.authState = 'ready';
      applyRoute(location.pathname);
      updateProfileUi();
      renderAll();
    } else if (showSpin && APP.authState !== 'ready') {
      APP.authState = 'checking';
      renderAll();
    }

    if (!navigator.onLine && hadCache && APP.profile && isApproved(APP.profile.status)) {
      APP.authState = 'ready';
      applyRoute(location.pathname);
      syncUrl();
      updateProfileUi();
      renderAll();
      return;
    }

    const profile = await ensureUserRow(session.user);
    APP.profile = profile;
    updateProfileUi();

    if (!isApproved(profile.status)) {
      APP.authState = 'pending';
      teardownRealtime();
      renderAll();
      return;
    }

    await loadAllData();
    APP.authState = 'ready';
    applyRoute(location.pathname);
    syncUrl();
    updateProfileUi();
    renderAll();
    setupRealtime();
    syncTypingChannel();
  } finally {
    APP.bootingUid = null;
  }
}

function teardownRealtime() {
  if (!sb) return;
  if (APP.presenceCh) { sb.removeChannel(APP.presenceCh); APP.presenceCh = null; }
  if (APP.dbCh) { sb.removeChannel(APP.dbCh); APP.dbCh = null; }
  if (APP.typingCh) { sb.removeChannel(APP.typingCh); APP.typingCh = null; APP.typingChannelPid = null; }
}

function setupRealtime() {
  if (!APP.presenceCh && APP.session && APP.profile) {
    const ch = sb.channel('vivah-online', { config: { presence: { key: myUid() } } });
    ch.on('presence', { event: 'sync' }, () => {
      const state = ch.presenceState();
      const people = [];
      Object.keys(state).forEach(uid => {
        const entries = state[uid];
        const first = entries && entries[0];
        if (!first || !first.name) return;
        people.push({ uid, name: firstName(first.name), dp: first.dp || '' });
      });
      APP.onlineNames = people;
      updateOnlineUi();
    });
    ch.subscribe(async status => {
      if (status === 'SUBSCRIBED') {
        await ch.track({
          name: firstName(APP.profile.name),
          dp: APP.profile.dp || '',
          at: Date.now()
        });
      }
    });
    APP.presenceCh = ch;
  }

  if (!APP.dbCh) {
    APP.dbCh = sb.channel('vivah-db')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat' }, payload => {
        const msg = payload.new;
        if (!msg) return;
        if (typeof canViewProject === 'function' && !canViewProject(msg.project_id)) return;
        const list = APP.chatByProject[msg.project_id] || [];
        if (!list.some(x => String(x.msg_id) === String(msg.msg_id))) {
          APP.chatByProject[msg.project_id] = list.filter(x =>
            !(String(x.msg_id).startsWith('TMP_') && x.message === msg.message && x.user_id === msg.user_id)
          ).concat(msg);
          saveCache();
          if (APP.projectId === msg.project_id && APP.subTab === 'chat') patchChatMessages(msg.project_id);
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' }, payload => {
        if (payload.eventType === 'DELETE') {
          APP.tasks = APP.tasks.filter(t => t.task_id !== payload.old.task_id);
        } else if (payload.new) {
          if (typeof canViewProject === 'function' && !canViewProject(payload.new.project_id)) return;
          const idx = APP.tasks.findIndex(t => t.task_id === payload.new.task_id);
          if (idx > -1) APP.tasks[idx] = payload.new;
          else APP.tasks.push(payload.new);
        }
        saveCache();
        if (APP.projectId && APP.subTab === 'task') renderProjectView();
        else if (!APP.projectId) renderHomeView();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'projects' }, payload => {
        if (payload.new && payload.new.status !== 'Archived') {
          if (typeof canViewProject === 'function' && !canViewProject(payload.new.project_id)) return;
          const idx = APP.projects.findIndex(p => p.project_id === payload.new.project_id);
          if (idx > -1) APP.projects[idx] = payload.new;
          else APP.projects.push(payload.new);
          saveCache();
          if (!APP.projectId) renderHomeView();
          else if (APP.projectId === payload.new.project_id) renderProjectView();
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notes' }, payload => {
        if (payload.eventType === 'DELETE' && payload.old) {
          Object.keys(APP.notesByProject).forEach(pid => {
            APP.notesByProject[pid] = (APP.notesByProject[pid] || []).filter(n => n.note_id !== payload.old.note_id);
          });
        } else if (payload.new) {
          if (typeof canViewProject === 'function' && !canViewProject(payload.new.project_id)) return;
          upsertNoteLocal(payload.new);
        }
        saveCache();
        if (APP.projectId && APP.subTab === 'notes') renderProjectView();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'payments' }, payload => {
        if (payload.eventType === 'DELETE' && payload.old) {
          APP.payments = APP.payments.filter(p => p.pay_id !== payload.old.pay_id);
        } else if (payload.new) {
          if (typeof isLimitedUser === 'function' && isLimitedUser()) {
            const okPrj = payload.new.project_id && canViewProject(payload.new.project_id);
            const okTsk = payload.new.task_id && APP.tasks.some(t => t.task_id === payload.new.task_id);
            if (!okPrj && !okTsk) return;
          }
          const idx = APP.payments.findIndex(p => p.pay_id === payload.new.pay_id);
          if (idx > -1) APP.payments[idx] = payload.new;
          else APP.payments.unshift(payload.new);
        }
        saveCache();
        if (APP.projectId) renderProjectView();
        else renderHomeView();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'project_files' }, payload => {
        if (payload.eventType === 'DELETE' && payload.old) {
          APP.files = (APP.files || []).filter(f => f.file_id !== payload.old.file_id);
        } else if (payload.new) {
          if (typeof canViewProject === 'function' && !canViewProject(payload.new.project_id)) return;
          const list = Array.isArray(APP.files) ? APP.files : [];
          const idx = list.findIndex(f => f.file_id === payload.new.file_id);
          if (idx > -1) list[idx] = payload.new;
          else list.unshift(payload.new);
          APP.files = list;
        }
        saveCache();
        if (APP.projectId) renderProjectView();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'invite_guests' }, payload => {
        if (typeof isLimitedUser === 'function' && isLimitedUser()) return;
        if (payload.eventType === 'DELETE' && payload.old) {
          APP.guests = (APP.guests || []).filter(g => g.guest_id !== payload.old.guest_id);
        } else if (payload.new) {
          const list = Array.isArray(APP.guests) ? APP.guests : [];
          const idx = list.findIndex(g => g.guest_id === payload.new.guest_id);
          if (idx > -1) list[idx] = payload.new;
          else list.unshift(payload.new);
          APP.guests = list;
        }
        saveCache();
        if (!APP.projectId && APP.homeTab === 'kaam') renderHomeView();
      })
      .subscribe();
  }
}

function syncTypingChannel() {
  const needPid = (APP.authState === 'ready' && APP.projectId && APP.subTab === 'chat') ? APP.projectId : null;
  if (APP.typingChannelPid === needPid) return;
  if (APP.typingCh && sb) {
    sb.removeChannel(APP.typingCh);
    APP.typingCh = null;
    APP.typingChannelPid = null;
  }
  APP.typingByUser = {};
  if (!needPid || !sb) return;

  const ch = sb.channel('vivah-typing-' + needPid);
  ch.on('broadcast', { event: 'typing' }, ({ payload }) => {
    if (!payload || !payload.uid || payload.uid === myUid()) return;
    if (payload.active) {
      APP.typingByUser[payload.uid] = { name: firstName(payload.name), exp: Date.now() + 3500 };
    } else {
      delete APP.typingByUser[payload.uid];
    }
    renderTypingLine();
  });
  ch.subscribe();
  APP.typingCh = ch;
  APP.typingChannelPid = needPid;
}

function notifyTyping(active) {
  if (!APP.typingCh || !APP.session || !APP.profile) return;
  const now = Date.now();
  if (active && now - APP.lastTypingSent < 2200) return;
  APP.lastTypingSent = active ? now : 0;
  APP.typingCh.send({
    type: 'broadcast',
    event: 'typing',
    payload: { uid: myUid(), name: firstName(APP.profile.name), active }
  });
}

function allNotesFlat() {
  return Object.keys(APP.notesByProject).reduce((acc, pid) => acc.concat(APP.notesByProject[pid] || []), []);
}

function nextCode(list, field, prefix, padLen) {
  let maxNum = 0;
  list.forEach(item => {
    const m = String(item[field] || '').match(/(\d+)$/);
    if (m) maxNum = Math.max(maxNum, Number(m[1]));
  });
  return prefix + String(maxNum + 1).padStart(padLen, '0');
}

function csvCell(v) {
  const s = String(v == null ? '' : v).replace(/\r?\n/g, ' ');
  return /[",]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

function exportTasksCsv() {
  const prjList = typeof visibleProjectsList === 'function' ? visibleProjectsList() : APP.projects;
  const tskList = typeof visibleTasksList === 'function' ? visibleTasksList() : APP.tasks;
  const prjMap = {};
  prjList.forEach(p => { prjMap[p.project_id] = p.naam; });
  const memMap = {};
  const pool = (APP.allUsers && APP.allUsers.length) ? APP.allUsers : APP.members;
  pool.forEach(m => { memMap[m.id] = firstName(m.name); });

  const header = ['Project', 'Task_ID', 'Kaam', 'Stage', 'Tarikh', 'Zimmedar', 'Likes', 'Budget', 'Paid', 'Paid_By', 'Note'];
  const rows = tskList.map(t => [
    prjMap[t.project_id] || t.project_id,
    t.task_id,
    t.kaam,
    typeof stageDisplayLabel === 'function' ? stageDisplayLabel(taskStage(t)) : (t.stage || 'Pending'),
    formatDateIN(t.tarikh),
    memMap[t.owner_id] || t.owner_name || '',
    Array.isArray(t.tick_by) ? t.tick_by.length : 0,
    t.budget ?? '',
    typeof taskPaidSum === 'function' ? taskPaidSum(t.task_id) : (t.paid ?? ''),
    memMap[t.paid_by] || '',
    t.note || ''
  ]);

  const csv = '\uFEFF' + [header].concat(rows).map(r => r.map(csvCell).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `vivah-2027-${dateKeyFromIso(new Date().toISOString())}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function initApp() {
  applyFontSize(APP.fontPx);
  updateProfileUi();
  startCountdownLoop();
  renderAll();

  let cfg = null;
  try {
    const res = await fetch('/api/config');
    cfg = await res.json();
    if (cfg && cfg.supabaseUrl && cfg.supabaseKey) {
      localStorage.setItem('vivah27_sb_cfg', JSON.stringify(cfg));
    }
  } catch (e) {
    try { cfg = JSON.parse(localStorage.getItem('vivah27_sb_cfg') || 'null'); } catch (err) {}
  }

  if (!cfg || !cfg.supabaseUrl || !cfg.supabaseKey) {
    APP.authState = 'logged_out';
    renderAll();
    showToast('Internet se connect karein');
    return;
  }

  sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey);
  const { data } = await sb.auth.getSession();
  await bootSession(data.session, true);

  sb.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_IN') {
      if (APP.authState === 'ready' && session && session.user && session.user.id === myUid()) return;
      bootSession(session, true);
    }
    if (event === 'SIGNED_OUT') bootSession(null, false);
  });
}
