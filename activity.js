const ACTIVITY_STATE = {
  open: location.pathname.replace(/^\/+|\/+$/g, '') === 'activity',
  loading: false,
  filterMode: 'all', // 'all' | 'user' | 'project' | 'date'
  filterVal: '',
  logs: []
};

async function logActivity({ projectId = null, projectName = '', actionType = '', summary = '' }) {
  try {
    if (APP.authState !== 'ready' || !summary) return;
    const prj = projectId ? APP.projects.find(p => p.project_id === projectId) : null;
    const pName = projectName || (prj && prj.naam) || '';
    const row = {
      user_id: myUid() || null,
      user_name: (APP.profile && APP.profile.name) || 'Member',
      project_id: projectId || null,
      project_name: pName,
      action_type: actionType,
      summary: String(summary).slice(0, 240)
    };
    const { data } = await sb.from('activity_logs').insert(row).select().maybeSingle();
    if (data) ACTIVITY_STATE.logs.unshift(data);
  } catch (e) {}
}

function ensureActivityMenuItem() {
  const logoutBtn = document.getElementById('pmLogoutBtn');
  if (!logoutBtn) return null;
  let btn = document.getElementById('pmActivityBtn');
  if (!btn) {
    btn = document.createElement('button');
    btn.id = 'pmActivityBtn';
    btn.className = 'pm-item hidden';
    btn.innerText = 'एक्टिविटी लॉग';
    btn.onclick = ev => {
      ev.stopPropagation();
      closeProfileMenu();
      openActivityLog(true);
    };
    logoutBtn.insertAdjacentElement('beforebegin', btn);
  }
  return btn;
}

async function openActivityLog(pushUrl = true) {
  if (APP.authState !== 'ready') return;
  if (typeof ADMIN_STATE !== 'undefined' && ADMIN_STATE.open) {
    if (typeof stopAdminPreviewAudio === 'function') stopAdminPreviewAudio();
    ADMIN_STATE.open = false;
  }
  if (typeof AI_STATE !== 'undefined') AI_STATE.open = false;
  ACTIVITY_STATE.open = true;
  if (pushUrl && location.pathname !== '/activity') {
    history.pushState({ activity: true }, '', '/activity');
  }
  ACTIVITY_STATE.loading = true;
  renderAll();
  await loadActivityLogs();
  ACTIVITY_STATE.loading = false;
  if (ACTIVITY_STATE.open) renderAll();
}

function closeActivityLog(pushUrl = true) {
  ACTIVITY_STATE.open = false;
  if (pushUrl && location.pathname === '/activity') {
    history.pushState({ vivahGuard: true }, '', '/' + (APP.homeTab || 'home'));
  }
  renderAll();
}

async function loadActivityLogs() {
  let q = sb
    .from('activity_logs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(200);

  if (ACTIVITY_STATE.filterMode === 'user' && ACTIVITY_STATE.filterVal) {
    q = q.eq('user_id', ACTIVITY_STATE.filterVal);
  } else if (ACTIVITY_STATE.filterMode === 'project' && ACTIVITY_STATE.filterVal) {
    q = q.eq('project_id', ACTIVITY_STATE.filterVal);
  } else if (ACTIVITY_STATE.filterMode === 'date' && ACTIVITY_STATE.filterVal) {
    const day = ACTIVITY_STATE.filterVal; // YYYY-MM-DD in IST (+05:30)
    q = q
      .gte('created_at', `${day}T00:00:00+05:30`)
      .lte('created_at', `${day}T23:59:59+05:30`);
  }

  const { data } = await q;
  ACTIVITY_STATE.logs = Array.isArray(data) ? data : [];
}

async function setActivityUserFilter(uid) {
  ACTIVITY_STATE.filterMode = uid ? 'user' : 'all';
  ACTIVITY_STATE.filterVal = uid || '';
  ACTIVITY_STATE.loading = true;
  renderAll();
  await loadActivityLogs();
  ACTIVITY_STATE.loading = false;
  if (ACTIVITY_STATE.open) renderAll();
}

async function setActivityProjectFilter(pid) {
  ACTIVITY_STATE.filterMode = pid ? 'project' : 'all';
  ACTIVITY_STATE.filterVal = pid || '';
  ACTIVITY_STATE.loading = true;
  renderAll();
  await loadActivityLogs();
  ACTIVITY_STATE.loading = false;
  if (ACTIVITY_STATE.open) renderAll();
}

async function setActivityDateFilter(day) {
  ACTIVITY_STATE.filterMode = day ? 'date' : 'all';
  ACTIVITY_STATE.filterVal = day || '';
  ACTIVITY_STATE.loading = true;
  renderAll();
  await loadActivityLogs();
  ACTIVITY_STATE.loading = false;
  if (ACTIVITY_STATE.open) renderAll();
}

function formatLogTime(iso) {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: IST,
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    }).format(d);
  } catch (e) {
    return '';
  }
}

function renderActivityLogView() {
  const pool = (APP.allUsers && APP.allUsers.length) ? APP.allUsers : (APP.members || []);
  const selectedUser = ACTIVITY_STATE.filterMode === 'user' ? ACTIVITY_STATE.filterVal : '';
  const selectedPrj = ACTIVITY_STATE.filterMode === 'project' ? ACTIVITY_STATE.filterVal : '';
  const selectedDate = ACTIVITY_STATE.filterMode === 'date' ? ACTIVITY_STATE.filterVal : '';

  const userOpts = pool.map(u =>
    `<option value="${esc(u.id)}" ${u.id === selectedUser ? 'selected' : ''}>${esc(u.name || u.email || u.id)}</option>`
  ).join('');

  const prjOpts = (APP.projects || []).map(p =>
    `<option value="${esc(p.project_id)}" ${p.project_id === selectedPrj ? 'selected' : ''}>${esc(p.naam)}</option>`
  ).join('');

  const rows = ACTIVITY_STATE.logs.map(item => `
    <div class="act-row">
      <div class="act-top">
        <span class="act-user">${esc(item.user_name || 'Member')}</span>
        <span class="act-time">${esc(formatLogTime(item.created_at))}</span>
      </div>
      <div class="act-sum">${esc(item.summary)}</div>
      ${item.project_name ? `<div class="act-prj">📁 ${esc(item.project_name)}</div>` : ''}
    </div>
  `).join('');

  return `
    <div class="ws-body">
      <div class="adm-wrap">
        <div class="act-filters" style="flex-wrap:wrap;">
          <select class="adm-sel" style="flex:1; min-width:110px; height:36px;" onchange="setActivityUserFilter(this.value)">
            <option value="">सभी मेंबर</option>
            ${userOpts}
          </select>
          <select class="adm-sel" style="flex:1; min-width:110px; height:36px;" onchange="setActivityProjectFilter(this.value)">
            <option value="">सभी प्रोजेक्ट</option>
            ${prjOpts}
          </select>
          <input type="date" class="adm-sel" style="height:36px;" value="${esc(selectedDate)}"
            aria-label="तारीख़ चुनें" onchange="setActivityDateFilter(this.value)" />
        </div>
        ${ACTIVITY_STATE.loading
          ? '<div class="empty-state">लोड हो रहा है...</div>'
          : `<div class="adm-list">${rows || '<div class="empty-state">अभी कोई गतिविधि दर्ज नहीं है।</div>'}</div>`
        }
      </div>
    </div>
  `;
}
