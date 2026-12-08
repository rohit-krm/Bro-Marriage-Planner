function applyFontSize(px) {
  APP.fontPx = Math.min(18, Math.max(14, px));
  document.documentElement.style.setProperty('--fs', APP.fontPx + 'px');
  localStorage.setItem(FS_KEY, String(APP.fontPx));
  const fv = document.getElementById('fontVal');
  if (fv) fv.innerText = String(APP.fontPx);
}

function stepFont(delta) { applyFontSize(APP.fontPx + delta); }
function toggleProfileMenu() { document.getElementById('profileMenu').classList.toggle('hidden'); }
function closeProfileMenu() { document.getElementById('profileMenu').classList.add('hidden'); }

function renderTypingLine() {
  const el = document.getElementById('typingLine');
  if (!el) return;
  const now = Date.now();
  const names = [];
  Object.keys(APP.typingByUser).forEach(k => {
    if (APP.typingByUser[k].exp <= now) delete APP.typingByUser[k];
    else names.push(APP.typingByUser[k].name);
  });
  if (!names.length) el.innerText = '';
  else if (names.length === 1) el.innerText = `${names[0]} type kar rahe hain...`;
  else el.innerText = `${names.length} log type kar rahe hain...`;
}

function updateProfileUi() {
  const img = document.getElementById('profileImg');
  const init = document.getElementById('profileInitial');
  const loggedIn = Boolean(APP.session && APP.profile);
  document.getElementById('pmLogoutBtn').classList.toggle('hidden', !loggedIn);
  document.getElementById('pmSyncBtn').classList.toggle('hidden', !loggedIn);

  if (loggedIn && APP.profile.dp) {
    img.src = APP.profile.dp;
    img.classList.remove('hidden');
    init.classList.add('hidden');
  } else {
    img.classList.add('hidden');
    init.classList.remove('hidden');
    init.innerText = loggedIn ? (firstName(APP.profile.name)[0] || 'M').toUpperCase() : 'V';
  }
  document.getElementById('pmName').innerText = loggedIn ? APP.profile.name : 'Vivah 2027';
  document.getElementById('pmEmail').innerText = loggedIn ? APP.profile.email : 'लॉगिन ज़रूरी है';
  updateOnlineUi();
}

function updateOnlineUi() {
  const badge = document.getElementById('onlineBadge');
  const box = document.getElementById('pmOnline');
  const me = myUid();
  const others = (APP.onlineNames || []).filter(u => typeof u === 'string' || u.uid !== me);
  if (APP.authState === 'ready' && others.length > 0) {
    badge.innerText = String(others.length);
    badge.classList.remove('hidden');
    const items = others.map(u => {
      const name = typeof u === 'string' ? u : u.name;
      const dp = typeof u === 'string' ? '' : (u.dp || '');
      const av = dp
        ? `<img class="online-av" src="${esc(dp)}" alt="" />`
        : `<span class="online-av">${esc((name[0] || 'M').toUpperCase())}</span>`;
      return `<div class="online-row">${av}<span class="online-name">${esc(name)}</span><span class="live-dot"></span></div>`;
    }).join('');
    box.innerHTML = `<div style="margin-bottom:4px;">Online (${others.length})</div>${items}`;
    box.classList.remove('hidden');
  } else {
    badge.classList.add('hidden');
    box.classList.add('hidden');
  }
}

function showToast(msg) {
  let el = document.getElementById('syncToast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'syncToast';
    el.className = 'sync-toast';
    document.body.appendChild(el);
  }
  el.innerText = msg;
  el.classList.remove('hidden');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.add('hidden'), 1800);
}

async function manualRefresh() {
  const btn = document.getElementById('pmSyncBtn');
  if (btn) btn.innerHTML = '<span>रिफ्रेश हो रहा है...</span><span class="mini-spin"></span>';
  try {
    if (APP.session) await bootSession(APP.session, false);
    closeProfileMenu();
    showToast('अपडेट हो गया');
  } catch (e) {
    showToast('सिंक नहीं हो पाया');
  } finally {
    if (btn) btn.innerHTML = '<span>रिफ्रेश करें</span>';
  }
}

function getActiveProject() { return APP.projects.find(p => p.project_id === APP.projectId) || null; }

function goHome() {
  if (APP.authState !== 'ready') return;
  APP.projectId = null; APP.focusTaskId = null; APP.subTab = 'task';
  syncUrl(); syncTypingChannel(); renderAll(); armHomeGuard();
}

function openProject(pid, tab) {
  APP.projectId = pid; APP.focusTaskId = null; APP.subTab = tab || 'task';
  syncUrl(); syncTypingChannel(); renderAll();
}

function switchSubTab(tab) {
  APP.subTab = tab; APP.focusTaskId = null;
  syncUrl(); syncTypingChannel(); renderProjectView();
}

function focusTask(taskId) {
  APP.focusTaskId = taskId;
  syncUrl(); renderProjectView();
}

async function shareCurrent() {
  const prj = getActiveProject();
  const url = location.origin + currentRoutePath();
  const title = prj ? prj.naam : APP.appName;
  if (navigator.share) {
    try { await navigator.share({ title, url }); return; } catch (e) {}
  }
  if (navigator.clipboard && navigator.clipboard.writeText) {
    try { await navigator.clipboard.writeText(url); } catch (e) {}
  }
  window.open('https://wa.me/?text=' + encodeURIComponent(`${title} — ${url}`), '_blank', 'noopener');
}

function getCountdownParts() {
  const target = new Date(APP.weddingDate || '2027-05-05T00:00:00+05:30').getTime();
  const diff = Math.max(0, target - Date.now());
  return {
    days: Math.floor(diff / 86400000),
    hours: Math.floor((diff / 3600000) % 24),
    mins: Math.floor((diff / 60000) % 60),
    secs: Math.floor((diff / 1000) % 60)
  };
}

function startCountdownLoop() {
  if (APP.timer) clearInterval(APP.timer);
  const paint = () => {
    const p = getCountdownParts();
    const dEl = document.getElementById('heroDays');
    const hEl = document.getElementById('heroHms');
    if (dEl) dEl.innerText = `${p.days} Din Baaki`;
    if (hEl) hEl.innerText = `${String(p.hours).padStart(2,'0')}h : ${String(p.mins).padStart(2,'0')}m : ${String(p.secs).padStart(2,'0')}s`;
  };
  paint();
  APP.timer = setInterval(paint, 1000);
}

function syncHeaderMode(prj) {
  const bar = document.getElementById('topBar');
  const brand = document.getElementById('homeBrand');
  const slot = document.getElementById('prjHeaderSlot');
  const shareBtn = document.getElementById('hdrShareBtn');
  if (prj && APP.authState === 'ready') {
    bar.classList.add('in-project');
    brand.classList.add('hidden');
    slot.classList.remove('hidden');
    shareBtn.classList.remove('hidden');
    document.getElementById('hdrPrjTitle').innerText = prj.naam;
    document.getElementById('hdrPrjSub').innerText = [prj.project_id, formatDateIN(prj.tarikh)].filter(Boolean).join(' • ');
  } else {
    bar.classList.remove('in-project');
    brand.classList.remove('hidden');
    slot.classList.add('hidden');
    shareBtn.classList.add('hidden');
  }
}

function weddingRingsHtml() {
  return `
    <div class="mandala-spin">
      <svg width="40" height="40" viewBox="0 0 40 40" fill="none" aria-hidden="true">
        <circle cx="16" cy="21" r="9" stroke="#881337" stroke-width="2.6"></circle>
        <circle cx="24" cy="21" r="9" stroke="#D97706" stroke-width="2.6"></circle>
        <polygon points="16,8 19,12 13,12" fill="#D97706"></polygon>
      </svg>
    </div>
  `;
}

function renderGateView() {
  const gate = document.getElementById('gateView');
  if (APP.authState === 'checking') {
    gate.innerHTML = `<div class="gate-card">${weddingRingsHtml()}<h2 class="gate-title">तैयारी हो रही है...</h2><p class="gate-sub">खाता जांचा जा रहा है</p></div>`;
    return;
  }
  if (APP.authState === 'pending') {
    gate.innerHTML = `
      <div class="gate-card">
        <div class="clock-badge">
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
            <circle cx="12" cy="12" r="9"></circle>
            <line class="clock-hand-hr" x1="12" y1="12" x2="12" y2="8"></line>
            <line class="clock-hand-min" x1="12" y1="12" x2="16" y2="12"></line>
          </svg>
        </div>
        <h2 class="gate-title">अप्रूवल पेंडिंग है</h2>
        <p class="gate-sub">1–2 घंटे में पेज रिफ्रेश करें — मंजूरी मिलते ही खुल जाएगा।</p>
        <div class="gate-actions">
          <button class="btn-primary" onclick="bootSession(APP.session, true)">रिफ्रेश करें</button>
          <button class="btn-ghost" onclick="logoutAccount()">Sign out</button>
        </div>
      </div>
    `;
    return;
  }
  gate.innerHTML = `
    <div class="gate-card">
      ${weddingRingsHtml()}
      <h2 class="gate-title">Vivah 2027</h2>
      <p class="gate-sub">सिर्फ परिवार के लिए — आगे बढ़ने के लिए लॉगिन करें।</p>
      <button class="btn-primary" onclick="loginWithGoogle()">Google से लॉगिन</button>
    </div>
  `;
}

function renderAll() {
  const gate = document.getElementById('gateView');
  const home = document.getElementById('homeView');
  const prjView = document.getElementById('projectView');
  if (APP.authState !== 'ready') {
    syncHeaderMode(null);
    home.classList.add('hidden');
    prjView.classList.add('hidden');
    gate.classList.remove('hidden');
    renderGateView();
    return;
  }
  gate.classList.add('hidden');
  const prj = getActiveProject();
  syncHeaderMode(prj);
  if (prj) {
    home.classList.add('hidden');
    prjView.classList.remove('hidden');
    renderProjectView();
  } else {
    prjView.classList.add('hidden');
    home.classList.remove('hidden');
    renderHomeView();
  }
}

function renderHomeView() {
  const p = getCountdownParts();
  const rows = APP.projects.map(pr => {
    const count = APP.tasks.filter(t => t.project_id === pr.project_id).length;
    const sub = [pr.project_id, formatDateIN(pr.tarikh)].filter(Boolean).join(' • ');
    return `
      <button class="rec-row" onclick="openProject('${pr.project_id}', 'task')">
        <div>
          <div class="rec-name">${esc(pr.naam)}</div>
          <div class="rec-sub">${esc(sub)}</div>
        </div>
        <div class="rec-right">
          <span class="rec-badge">${count} kaam</span>
          <span class="rec-chev">›</span>
        </div>
      </button>
    `;
  }).join('');

  document.getElementById('homeView').innerHTML = `
    <div class="home-inner">
      <div class="hero-cd">
        <div class="hero-date">${esc(formatDateIN(APP.weddingDate) || '05-05-2027')}</div>
        <div id="heroDays" class="hero-days">${p.days} Din Baaki</div>
        <div id="heroHms" class="hero-hms">${String(p.hours).padStart(2,'0')}h : ${String(p.mins).padStart(2,'0')}m : ${String(p.secs).padStart(2,'0')}s</div>
      </div>
      <div class="list-head">
        <h2 class="list-title">Projects</h2>
        <button class="btn-primary" onclick="openAddProjectModal()">+ Project</button>
      </div>
      <div class="recycler">${rows || '<div class="empty-state">Abhi koi project nahi hai.</div>'}</div>
    </div>
  `;
}

function renderProjectView() {
  const view = document.getElementById('projectView');
  const prj = getActiveProject();
  if (!prj) return goHome();
  syncHeaderMode(prj);

  view.innerHTML = `
    <div class="sub-bar">
      <div class="sub-inner">
        <div class="tab-pills">
          <button class="tab-pill ${APP.subTab==='task'?'active':''}" onclick="switchSubTab('task')">Kaam</button>
          <button class="tab-pill ${APP.subTab==='chat'?'active':''}" onclick="switchSubTab('chat')">Charcha</button>
        </div>
        ${APP.subTab === 'task' ? `<button class="btn-primary" onclick="openAddTaskModal()">+ Kaam</button>` : ''}
      </div>
    </div>
    ${APP.subTab === 'task' ? renderTasksHtml(prj.project_id) : renderChatHtml(prj.project_id)}
  `;

  if (APP.subTab === 'chat') {
    const box = document.getElementById('chatScroll');
    if (box) box.scrollTop = box.scrollHeight;
    renderTypingLine();
  }
}

function renderTasksHtml(pid) {
  const list = APP.tasks.filter(t => t.project_id === pid);
  const totalMem = Math.max(1, APP.members.length);
  if (!list.length) return '<div class="empty-state">Abhi koi kaam nahi hai.</div>';

  const rows = list.map((t, idx) => {
    const ticks = Array.isArray(t.tick_by) ? t.tick_by : [];
    const crosses = Array.isArray(t.cross_by) ? t.cross_by : [];
    const myTick = ticks.includes(myUid());
    const myCross = crosses.includes(myUid());
    const meta = [formatDateIN(t.tarikh), t.note].filter(Boolean).join(' • ');
    return `
      <div class="task-row ${t.pakka ? 'pakka' : ''} ${APP.focusTaskId === t.task_id ? 'focused' : ''}">
        <div class="task-main" onclick="focusTask('${t.task_id}'); togglePakkaConfirm('${t.task_id}', ${Boolean(t.pakka)})">
          <span class="task-num">${idx + 1}</span>
          <div style="flex:1; min-width:0;">
            <div class="task-title">${t.pakka ? '✓ ' : ''}${esc(t.kaam)}</div>
            ${meta ? `<div class="task-sub">${esc(meta)}</div>` : ''}
          </div>
        </div>
        <div class="vote-group">
          <button class="sq-btn ${myTick ? 'tick-on' : ''}" onclick="confirmVote('${t.task_id}', 'tick')">✓</button>
          <button class="sq-btn ${myCross ? 'cross-on' : ''}" onclick="confirmVote('${t.task_id}', 'cross')">✕</button>
          <button class="ring-btn ${ticks.length ? 'has-votes' : ''}" onclick="showVoteBreakdown('${t.task_id}')">${ticks.length}/${totalMem}</button>
        </div>
      </div>
    `;
  }).join('');

  return `<div class="ws-body"><div class="task-list">${rows}</div></div>`;
}

function buildChatInnerHtml(pid) {
  const prj = APP.projects.find(p => p.project_id === pid);
  const title = (prj && prj.naam) || 'इस प्रोजेक्ट';
  const msgs = APP.chatByProject[pid] || [];
  let lastDay = '';
  const items = msgs.map(m => {
    const senderFirst = firstName(m.naam);
    const mine = m.user_id ? m.user_id === myUid() : senderFirst.toLowerCase() === firstName(APP.profile && APP.profile.name).toLowerCase();
    const dpUrl = m.dp || (mine && APP.profile ? APP.profile.dp : '');
    const avHtml = dpUrl
      ? `<img class="msg-av" src="${esc(dpUrl)}" alt="" />`
      : `<span class="msg-av">${esc((senderFirst[0] || 'M').toUpperCase())}</span>`;
    const dk = dateKeyFromIso(m.created_at);
    let sep = '';
    if (dk && dk !== lastDay) {
      lastDay = dk;
      sep = `<div class="day-sep">${esc(dayPillLabel(dk))}</div>`;
    }
    return `
      ${sep}
      <div class="msg-row ${mine ? 'mine' : ''}">
        <div class="msg-bubble">
          <div class="msg-sender">${avHtml}<span class="msg-who">${esc(senderFirst)}</span></div>
          <div class="msg-text">${esc(m.message)}</div>
          <div class="msg-time">${esc(timeLabelFromIso(m.created_at))}</div>
        </div>
      </div>
    `;
  }).join('');

  return `<div class="chat-intro">${esc(title)} पर सब लोग अपनी राय लिख सकते हैं।</div>${items}`;
}

function autoGrowChatInput(el) {
  if (!el) return;
  el.style.height = 'auto';
  const cs = getComputedStyle(el);
  const maxH = parseFloat(cs.maxHeight) || 110;
  const nextH = Math.min(el.scrollHeight, maxH);
  el.style.height = nextH + 'px';
  el.style.overflowY = el.scrollHeight > maxH ? 'auto' : 'hidden';
}

function handleChatKey(ev, pid) {
  const isTouch = window.matchMedia('(pointer: coarse)').matches;
  if (!isTouch && ev.key === 'Enter' && !ev.shiftKey) {
    ev.preventDefault();
    submitChat(pid);
  }
}

function renderChatHtml(pid) {
  return `
    <div class="chat-wrap">
      <div id="chatScroll" class="chat-scroll">
        <div id="chatInner" class="chat-inner">${buildChatInnerHtml(pid)}</div>
      </div>
      <div id="typingLine" class="typing-line"></div>
      <div class="chat-bar">
        <textarea id="chatInp" class="inp chat-inp" rows="1" placeholder="Sandesh likhein..."
          oninput="autoGrowChatInput(this); notifyTyping(true)"
          onblur="notifyTyping(false)"
          onkeydown="handleChatKey(event, '${pid}')"></textarea>
        <button class="btn-primary" onclick="submitChat('${pid}')">Bhejein</button>
      </div>
    </div>
  `;
}

function patchChatMessages(pid) {
  const inner = document.getElementById('chatInner');
  const box = document.getElementById('chatScroll');
  if (!inner || !box) return;
  const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 90;
  inner.innerHTML = buildChatInnerHtml(pid);
  if (nearBottom) box.scrollTop = box.scrollHeight;
}

async function submitChat(pid) {
  const inp = document.getElementById('chatInp');
  const text = (inp && inp.value || '').trim();
  if (!text || !APP.profile) return;
  inp.value = '';
  autoGrowChatInput(inp);
  notifyTyping(false);

  const tmpId = 'TMP_' + Date.now();
  const sender = firstName(APP.profile.name);
  APP.chatByProject[pid] = (APP.chatByProject[pid] || []).concat({
    msg_id: tmpId,
    project_id: pid,
    user_id: myUid(),
    naam: sender,
    dp: APP.profile.dp || '',
    message: text,
    created_at: new Date().toISOString()
  });
  saveCache();
  patchChatMessages(pid);
  const box = document.getElementById('chatScroll');
  if (box) box.scrollTop = box.scrollHeight;

  const { data, error } = await sb.from('chat').insert({
    project_id: pid,
    user_id: myUid(),
    naam: sender,
    dp: APP.profile.dp || '',
    message: text
  }).select().single();

  if (error) {
    APP.chatByProject[pid] = (APP.chatByProject[pid] || []).filter(m => m.msg_id !== tmpId);
    saveCache();
    patchChatMessages(pid);
    showToast('Save fail: ' + (error.message || 'access check'));
    return;
  }

  if (data) {
    APP.chatByProject[pid] = (APP.chatByProject[pid] || [])
      .filter(m => m.msg_id !== tmpId && String(m.msg_id) !== String(data.msg_id))
      .concat(data);
    saveCache();
    patchChatMessages(pid);
  }
}

function confirmVote(taskId, voteType) {
  const label = voteType === 'tick' ? 'Sahi (✓)' : 'Cross (✕)';
  openModal(`
    <h3 class="modal-title">Confirm karein</h3>
    <div class="task-sub"><b>${esc(firstName(APP.profile && APP.profile.name))}</b>: <b>${label}</b> mark karein?</div>
    <div class="modal-actions">
      <button class="btn-ghost" onclick="closeModal()">Nahi</button>
      <button class="btn-primary" onclick="closeModal(); applyVote('${taskId}', '${voteType}')">Haan</button>
    </div>
  `);
}

async function applyVote(taskId, voteType) {
  const t = APP.tasks.find(x => x.task_id === taskId);
  if (!t) return;
  const uid = myUid();
  const ticks = (Array.isArray(t.tick_by) ? t.tick_by : []).filter(x => x !== uid);
  const crosses = (Array.isArray(t.cross_by) ? t.cross_by : []).filter(x => x !== uid);
  if (voteType === 'tick') ticks.push(uid);
  if (voteType === 'cross') crosses.push(uid);
  t.tick_by = ticks;
  t.cross_by = crosses;
  saveCache();
  renderProjectView();
  await sb.from('tasks').update({ tick_by: ticks, cross_by: crosses }).eq('task_id', taskId);
}

function showVoteBreakdown(taskId) {
  const t = APP.tasks.find(x => x.task_id === taskId);
  if (!t) return;
  const ticks = Array.isArray(t.tick_by) ? t.tick_by : [];
  const crosses = Array.isArray(t.cross_by) ? t.cross_by : [];
  let yesN = 0;
  let noN = 0;

  const rows = APP.members.map(m => {
    const st = ticks.includes(m.id) ? 'yes' : (crosses.includes(m.id) ? 'no' : 'idle');
    if (st === 'yes') yesN++;
    if (st === 'no') noN++;
    return `
      <tr>
        <td>${esc(firstName(m.name))}</td>
        <td class="${st === 'yes' ? 'cell-yes' : 'cell-idle'}">${st === 'yes' ? '✓' : '—'}</td>
        <td class="${st === 'no' ? 'cell-no' : 'cell-idle'}">${st === 'no' ? '✕' : '—'}</td>
      </tr>
    `;
  }).join('');

  const total = Math.max(1, APP.members.length);
  const pendN = Math.max(0, total - yesN - noN);

  openModal(`
    <h3 class="modal-title">${esc(t.kaam)}</h3>
    <div class="vote-bar">
      <div class="vb-yes" style="width:${(yesN / total) * 100}%"></div>
      <div class="vb-no" style="width:${(noN / total) * 100}%"></div>
      <div class="vb-pend" style="width:${(pendN / total) * 100}%"></div>
    </div>
    <div class="vote-legend">
      <span>हां: ${yesN}</span>
      <span>ना: ${noN}</span>
      <span>बाकी: ${pendN}</span>
    </div>
    <table class="vote-tbl">
      <thead><tr><th>सदस्य</th><th>हां</th><th>ना</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <div class="modal-actions"><button class="btn-primary" onclick="closeModal()">Band</button></div>
  `);
}

function togglePakkaConfirm(taskId, currentlyPakka) {
  openModal(`
    <h3 class="modal-title">Status badlein</h3>
    <div class="task-sub">Is kaam ko <b>${currentlyPakka ? 'Open' : 'Pakka'}</b> mark karein?</div>
    <div class="modal-actions">
      <button class="btn-ghost" onclick="closeModal()">Nahi</button>
      <button class="btn-primary" onclick="closeModal(); applyPakka('${taskId}')">Haan</button>
    </div>
  `);
}

async function applyPakka(taskId) {
  const t = APP.tasks.find(x => x.task_id === taskId);
  if (!t) return;
  t.pakka = !t.pakka;
  saveCache();
  renderProjectView();
  await sb.from('tasks').update({ pakka: t.pakka }).eq('task_id', taskId);
}

function openAddProjectModal() {
  openModal(`
    <h3 class="modal-title">Naya Project</h3>
    <input id="mPrjName" class="modal-inp" placeholder="Naam (jaise Baarat, Card)" />
    <input id="mPrjDate" type="date" class="modal-inp" />
    <div class="modal-actions">
      <button class="btn-ghost" onclick="closeModal()">Cancel</button>
      <button class="btn-primary" onclick="saveNewProject()">Save</button>
    </div>
  `);
}

async function saveNewProject() {
  const naam = document.getElementById('mPrjName').value.trim();
  const tarikh = document.getElementById('mPrjDate').value || null;
  if (!naam) return;
  closeModal();
  const project_id = nextCode(APP.projects, 'project_id', 'PRJ-', 2);
  const row = { project_id, naam, tarikh, status: 'Active' };
  const { error } = await sb.from('projects').insert(row);
  if (error) return showToast('Project save nahi hua');
  APP.projects.push(row);
  saveCache();
  openProject(project_id, 'task');
}

function openAddTaskModal() {
  openModal(`
    <h3 class="modal-title">Naya Kaam</h3>
    <input id="mTskTitle" class="modal-inp" placeholder="Kaam (jaise 20 Bolero, DJ)" />
    <input id="mTskDate" type="date" class="modal-inp" />
    <input id="mTskNote" class="modal-inp" placeholder="Note" />
    <div class="modal-actions">
      <button class="btn-ghost" onclick="closeModal()">Cancel</button>
      <button class="btn-primary" onclick="saveNewTask()">Save</button>
    </div>
  `);
}

async function saveNewTask() {
  const kaam = document.getElementById('mTskTitle').value.trim();
  const tarikh = document.getElementById('mTskDate').value || null;
  const note = document.getElementById('mTskNote').value.trim();
  if (!kaam || !APP.projectId) return;
  closeModal();
  const task_id = nextCode(APP.tasks, 'task_id', 'TSK-', 2);
  const row = { task_id, project_id: APP.projectId, kaam, tarikh, note, tick_by: [], cross_by: [], pakka: false };
  const { error } = await sb.from('tasks').insert(row);
  if (error) return showToast('Kaam save nahi hua');
  APP.tasks.push(row);
  saveCache();
  renderProjectView();
}

function openModal(html) {
  document.getElementById('modalCard').innerHTML = html;
  document.getElementById('modalBackdrop').classList.remove('hidden');
}

function closeModal() {
  document.getElementById('modalBackdrop').classList.add('hidden');
}

function esc(s) {
  return String(s || '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function syncVisualViewport() {
  if (!window.visualViewport) return;
  document.documentElement.style.setProperty('--vvh', window.visualViewport.height + 'px');
  window.scrollTo(0, 0);
  if (APP.subTab === 'chat') {
    const box = document.getElementById('chatScroll');
    if (box) box.scrollTop = box.scrollHeight;
  }
}

let allowExitOnce = false;

function armHomeGuard() {
  if (APP.authState === 'ready' && !APP.projectId && !(history.state && history.state.vivahGuard)) {
    history.pushState({ vivahGuard: true }, '', '/');
  }
}

function openExitConfirm() {
  openModal(`
    <h3 class="modal-title">ऐप बंद करें?</h3>
    <div class="task-sub">क्या आप सच में बंद करना चाहते हैं?</div>
    <div class="modal-actions">
      <button class="btn-ghost" onclick="closeModal()">नहीं</button>
      <button class="btn-primary" onclick="confirmExitApp()">हाँ</button>
    </div>
  `);
}

function confirmExitApp() {
  closeModal();
  allowExitOnce = true;
  history.back();
}

document.addEventListener('click', ev => {
  const wrap = document.querySelector('.profile-wrap');
  if (wrap && !wrap.contains(ev.target)) closeProfileMenu();
});
document.addEventListener('pointerdown', armHomeGuard, { passive: true });

window.addEventListener('popstate', () => {
  if (allowExitOnce) {
    allowExitOnce = false;
    return;
  }
  if (APP.authState !== 'ready') return;
  const { pid } = parseRoute(location.pathname);
  if (!pid && !APP.projectId) {
    history.pushState({ vivahGuard: true }, '', '/');
    openExitConfirm();
    return;
  }
  applyRoute(location.pathname);
  syncTypingChannel();
  renderAll();
  armHomeGuard();
});

if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', syncVisualViewport);
  window.visualViewport.addEventListener('scroll', () => window.scrollTo(0, 0));
  syncVisualViewport();
}
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
setInterval(renderTypingLine, 1200);
initApp();
