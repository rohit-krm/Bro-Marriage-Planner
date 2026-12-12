let bubbleHoldTimer = null;
let noteHoldTimer = null;
const CHAT_PAGE_LIMIT = {};
const CHAT_OLDEST_REACHED = {};
const CHAT_LOADING_OLDER = {};
let CHAT_SELECT_MODE = false;
const CHAT_SELECTED_IDS = new Set();

function draftKey(kind, id) { return `vivah27_draft_${myUid() || 'anon'}_${kind}_${id || 'new'}`; }
function readDraft(kind, id, fallback) {
  const v = localStorage.getItem(draftKey(kind, id));
  return v == null ? (fallback || '') : v;
}
function writeDraft(kind, id, val) {
  const k = draftKey(kind, id);
  if (!val) localStorage.removeItem(k);
  else localStorage.setItem(k, val);
}
function clearDraft(kind, id) { localStorage.removeItem(draftKey(kind, id)); }

function formatNoteStamp(iso) {
  if (!iso) return '';
  const dk = dateKeyFromIso(iso);
  const m = dk.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  const dayMon = m ? `${m[1]} ${MON_TITLE[Number(m[2]) - 1] || m[2]}` : dk;
  return [dayMon, timeLabelFromIso(iso)].filter(Boolean).join(' · ');
}

function formatChatMessageLinks(raw) {
  const escaped = esc(raw || '');
  return escaped.replace(/(https?:\/\/[^\s<]+)/gi, url =>
    `<a href="${url}" target="_blank" rel="noopener" class="chat-link" onclick="event.stopPropagation()">${url}</a>`
  );
}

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

function openEditProjectNoteModal() {
  if (!requireOnlineAction()) return;
  const prj = getActiveProject();
  if (!prj) return;
  if (typeof canEditProject === 'function' && !canEditProject(prj.project_id)) {
    return showToast('Aapko sirf dekhne ki anumati hai');
  }
  openModal(`
    <h3 class="modal-title">${esc(prj.naam)}</h3>
    <div class="task-sub" style="margin-bottom:8px;">Default Note</div>
    <textarea id="mPrjNote" class="modal-inp" rows="5" placeholder="Venue ya khaas baat...">${esc(prj.note || '')}</textarea>
    <div class="modal-actions">
      <button class="btn-ghost" onclick="closeModal()">Band karein</button>
      <button id="savePrjNoteBtn" class="btn-primary" onclick="saveProjectNote()">Save</button>
    </div>
  `);
}

async function saveProjectNote() {
  if (!requireOnlineAction()) return;
  const prj = getActiveProject();
  if (!prj) return;
  if (typeof canEditProject === 'function' && !canEditProject(prj.project_id)) return;
  const note = document.getElementById('mPrjNote').value.trim();
  const btn = document.getElementById('savePrjNoteBtn');
  setBtnBusy(btn, true, 'Save...');
  const { error } = await sb.from('projects').update({ note }).eq('project_id', prj.project_id);
  setBtnBusy(btn, false);
  if (error) return showToast('Note save nahi hua');
  prj.note = note;
  saveCache();
  closeModal();
  showToast('Saved');
  renderProjectView();
}

function noteAuthorAvatar(note) {
  const pool = (APP.allUsers && APP.allUsers.length) ? APP.allUsers : APP.members;
  const m = note.updated_by ? pool.find(x => x.id === note.updated_by) : null;
  const nm = firstName((m && m.name) || note.updated_by_name || 'Member');
  if (m && m.dp) return `<img class="note-av" src="${esc(m.dp)}" alt="" />`;
  return `<span class="note-av">${esc((nm[0] || 'M').toUpperCase())}</span>`;
}

function startNoteHold(noteId) {
  if (APP.projectId && typeof canEditProject === 'function' && !canEditProject(APP.projectId)) return;
  clearNoteHold();
  noteHoldTimer = setTimeout(() => openNotePinModal(noteId), 520);
}
function clearNoteHold() { if (noteHoldTimer) { clearTimeout(noteHoldTimer); noteHoldTimer = null; } }

function renderNotesHtml(pid) {
  const prj = APP.projects.find(p => p.project_id === pid);
  const canEdit = typeof canEditProject === 'function' ? canEditProject(pid) : true;
  const defTxt = String((prj && prj.note) || '').trim();
  const defCard = defTxt
    ? `
      <div class="default-note-card" ${canEdit ? 'onclick="openEditProjectNoteModal()"' : 'style="cursor:default;"'}>
        <div class="default-note-head">
          <span class="default-note-tag">Default Notes</span>
          ${canEdit ? `<span class="default-note-right">${editIconSvg()}</span>` : ''}
        </div>
        <div class="default-note-body">${esc(defTxt)}</div>
      </div>
    `
    : `
      <div class="default-note-card" ${canEdit ? 'onclick="openEditProjectNoteModal()"' : 'style="cursor:default;"'}>
        <div class="default-note-empty-row">
          <span class="default-note-tag">Default Notes</span>
          <span class="default-note-right">
            <span class="default-note-empty-val">Empty</span>
            ${canEdit ? editIconSvg() : ''}
          </span>
        </div>
      </div>
    `;

  const list = (APP.notesByProject[pid] || []).slice().sort((a, b) => {
    if (Boolean(b.pinned) !== Boolean(a.pinned)) return b.pinned ? 1 : -1;
    return String(b.updated_at || '').localeCompare(String(a.updated_at || ''));
  });

  const cards = list.map(n => {
    const who = firstName(n.updated_by_name || 'Member');
    const stamp = formatNoteStamp(n.updated_at);
    return `
      <div class="note-card ${n.pinned ? 'pinned' : ''}"
        onclick="openNoteReader('${n.note_id}')"
        ${canEdit ? `oncontextmenu="event.preventDefault(); openNotePinModal('${n.note_id}')"` : ''}
        ontouchstart="startNoteHold('${n.note_id}')"
        ontouchend="clearNoteHold()"
        ontouchmove="clearNoteHold()">
        <div class="note-title">${n.pinned ? '📌 ' : ''}${esc(n.title)}</div>
        <div class="note-meta-sub">
          ${noteAuthorAvatar(n)}
          <span>${esc(who)}</span>
          <span>· Last updated ${esc(stamp)}</span>
        </div>
        ${n.body ? `<div class="note-body">${esc(n.body)}</div>` : ''}
      </div>
    `;
  }).join('');

  return `<div class="ws-body"><div class="note-list">${defCard}${cards || '<div class="empty-state">Abhi koi aur note nahi hai.</div>'}</div></div>`;
}

function openNoteReader(noteId) {
  const pid = APP.projectId;
  const note = (APP.notesByProject[pid] || []).find(n => n.note_id === noteId);
  if (!note) return;
  const canEdit = typeof canEditProject === 'function' ? canEditProject(pid) : true;
  const who = firstName(note.updated_by_name || 'Member');
  const stamp = formatNoteStamp(note.updated_at);

  openModal(`
    <div class="note-dlg">
      <div class="note-dlg-head">
        <h3 class="modal-title" style="margin-bottom:4px;">${note.pinned ? '📌 ' : ''}${esc(note.title)}</h3>
        <div class="note-meta-sub" style="margin-top:2px;">
          ${noteAuthorAvatar(note)}
          <span>${esc(who)}</span>
          <span>· Last updated ${esc(stamp)}</span>
        </div>
      </div>
      <div class="note-dlg-scroll">
        <div class="note-full-body" style="margin:0;">${esc(note.body || '—')}</div>
      </div>
      <div class="modal-actions" style="justify-content:space-between; flex-shrink:0;">
        ${canEdit
          ? `<button class="btn-ghost" onclick="togglePinNote('${note.note_id}')">${note.pinned ? 'Unpin' : 'Pin'}</button>`
          : '<span></span>'}
        <div style="display:flex; gap:8px;">
          <button class="btn-ghost" onclick="closeModal()">Band karein</button>
          ${canEdit ? `<button class="btn-primary btn-ic" onclick="openNoteEditor('${note.note_id}')">${editBtnHtml('Edit')}</button>` : ''}
        </div>
      </div>
    </div>
  `);
}

function openNotePinModal(noteId) {
  if (!requireOnlineAction()) return;
  const pid = APP.projectId;
  if (typeof canEditProject === 'function' && !canEditProject(pid)) return;
  const note = (APP.notesByProject[pid] || []).find(n => n.note_id === noteId);
  if (!note) return;
  openModal(`
    <h3 class="modal-title">${esc(note.title)}</h3>
    <div class="task-sub">${note.pinned ? 'Pin hatayein?' : 'Upar pin karein? (Ek baar mein 1 note pin rehta hai)'}</div>
    <div class="modal-actions">
      <button class="btn-ghost" onclick="closeModal()">Band karein</button>
      <button class="btn-primary" onclick="closeModal(); togglePinNote('${note.note_id}')">${note.pinned ? 'Unpin' : 'Pin'}</button>
    </div>
  `);
}

async function togglePinNote(noteId) {
  if (!requireOnlineAction()) return;
  const pid = APP.projectId;
  if (typeof canEditProject === 'function' && !canEditProject(pid)) return;
  const list = APP.notesByProject[pid] || [];
  const note = list.find(n => n.note_id === noteId);
  if (!note) return;
  const nextPin = !note.pinned;
  list.forEach(n => { n.pinned = n.note_id === noteId ? nextPin : false; });
  saveCache(); closeModal(); renderProjectView();
  if (nextPin) await sb.from('notes').update({ pinned: false }).eq('project_id', pid).neq('note_id', noteId);
  const { error } = await sb.from('notes').update({ pinned: nextPin }).eq('note_id', noteId);
  if (error) showToast('Pin fail: ' + (error.message || 'error'));
}

function saveNoteDraft(noteId) {
  const keyId = noteId || (APP.projectId + '_new');
  writeDraft('note_t', keyId, document.getElementById('mNoteTitle')?.value || '');
  writeDraft('note_b', keyId, document.getElementById('mNoteBody')?.value || '');
}

function openNoteEditor(noteId) {
  if (!requireOnlineAction()) return;
  const pid = APP.projectId;
  if (!pid) return;
  if (typeof canEditProject === 'function' && !canEditProject(pid)) {
    return showToast('Aapko sirf dekhne ki anumati hai');
  }
  const note = noteId ? (APP.notesByProject[pid] || []).find(n => n.note_id === noteId) : null;
  const keyId = noteId || (pid + '_new');
  const draftTitle = readDraft('note_t', keyId, note ? note.title : '');
  const draftBody = readDraft('note_b', keyId, note ? note.body : '');

  openModal(`
    <h3 class="modal-title">${note ? 'Note mein likhein' : 'Naya Note'}</h3>
    <input id="mNoteTitle" class="modal-inp" value="${esc(draftTitle)}"
      oninput="saveNoteDraft('${note ? note.note_id : ''}')" placeholder="Title (jaise Tent, Gaadi)" />
    <textarea id="mNoteBody" class="modal-inp" rows="6"
      oninput="saveNoteDraft('${note ? note.note_id : ''}')" placeholder="Poori baat likhein...">${esc(draftBody)}</textarea>
    <div class="modal-actions" style="justify-content:${note ? 'space-between' : 'flex-end'};">
      ${note ? `<button class="btn-ghost" style="color:var(--no);" onclick="confirmDeleteNote('${note.note_id}')">Hatayein</button>` : ''}
      <div style="display:flex; gap:8px;">
        <button class="btn-ghost" onclick="closeModal()">Band karein</button>
        <button id="saveNoteBtn" class="btn-primary" onclick="saveNoteItem('${note ? note.note_id : ''}')">Save</button>
      </div>
    </div>
  `);
}

async function saveNoteItem(noteId) {
  if (!requireOnlineAction()) return;
  const pid = APP.projectId;
  if (!pid) return;
  if (typeof canEditProject === 'function' && !canEditProject(pid)) return;
  const title = document.getElementById('mNoteTitle').value.trim();
  const body = document.getElementById('mNoteBody').value.trim();
  if (!title) return;

  const btn = document.getElementById('saveNoteBtn');
  setBtnBusy(btn, true, 'Save...');
  const who = firstName(APP.profile && APP.profile.name);
  const keyId = noteId || (pid + '_new');

  if (noteId) {
    const existing = (APP.notesByProject[pid] || []).find(n => n.note_id === noteId);
    const payload = { title, body, updated_by: myUid(), updated_by_name: who };
    const { error } = await sb.from('notes').update(payload).eq('note_id', noteId);
    setBtnBusy(btn, false);
    if (error) return showToast('Note fail: ' + (error.message || 'error'));
    upsertNoteLocal({
      note_id: noteId, project_id: pid, pinned: Boolean(existing && existing.pinned),
      ...payload, updated_at: new Date().toISOString()
    });
    clearDraft('note_t', keyId); clearDraft('note_b', keyId);
    saveCache(); closeModal(); showToast('Saved'); renderProjectView();
    return;
  }

  const newId = nextCode(allNotesFlat(), 'note_id', 'NTE-', 2);
  const row = { note_id: newId, project_id: pid, title, body, pinned: false, updated_by: myUid(), updated_by_name: who };
  const { error } = await sb.from('notes').insert(row);
  setBtnBusy(btn, false);
  if (error) return showToast('Note fail: ' + (error.message || 'error'));
  upsertNoteLocal({ ...row, updated_at: new Date().toISOString() });
  clearDraft('note_t', keyId); clearDraft('note_b', keyId);
  saveCache(); closeModal(); showToast('Saved'); renderProjectView();
}

function confirmDeleteNote(noteId) {
  if (!requireOnlineAction()) return;
  const pid = APP.projectId;
  const note = (APP.notesByProject[pid] || []).find(n => n.note_id === noteId);
  if (!note) return;
  openModal(`
    <h3 class="modal-title">Note hatayein?</h3>
    <div class="task-sub"><b>${esc(note.title)}</b> hat jayega.</div>
    <div class="modal-actions">
      <button class="btn-ghost" onclick="openNoteEditor('${noteId}')">Nahi</button>
      <button class="btn-primary" onclick="deleteNoteNow('${noteId}')">Haan, hatayein</button>
    </div>
  `);
}

async function deleteNoteNow(noteId) {
  if (!requireOnlineAction()) return;
  const pid = APP.projectId;
  clearDraft('note_t', noteId); clearDraft('note_b', noteId);
  closeModal();
  if (pid) APP.notesByProject[pid] = (APP.notesByProject[pid] || []).filter(n => n.note_id !== noteId);
  saveCache(); renderProjectView();
  const { error } = await sb.from('notes').delete().eq('note_id', noteId);
  if (error) showToast('Delete nahi hua');
}

function canDeleteChatMsg(m) {
  if (!m) return false;
  if (typeof isAdminUser === 'function' && isAdminUser()) return true;
  return Boolean(m.user_id && m.user_id === myUid());
}

function toggleChatSelectMode(forceOff) {
  if (forceOff === true) {
    CHAT_SELECT_MODE = false;
    CHAT_SELECTED_IDS.clear();
  } else {
    CHAT_SELECT_MODE = !CHAT_SELECT_MODE;
    CHAT_SELECTED_IDS.clear();
  }
  if (APP.projectId) renderProjectView();
}

function toggleChatMsgSelect(msgId) {
  const key = String(msgId);
  if (CHAT_SELECTED_IDS.has(key)) CHAT_SELECTED_IDS.delete(key);
  else CHAT_SELECTED_IDS.add(key);
  if (APP.projectId) renderProjectView();
}

function confirmDeleteSelectedChats(pid) {
  if (!requireOnlineAction()) return;
  const count = CHAT_SELECTED_IDS.size;
  if (!count) return;
  openModal(`
    <h3 class="modal-title">${count} message delete karein?</h3>
    <div class="task-sub" style="margin-bottom:12px;">Chune gaye messages hamesha ke liye hat jayenge.</div>
    <div class="modal-actions">
      <button type="button" class="btn-ghost" onclick="closeModal()">Nahi</button>
      <button id="delSelChatBtn" type="button" class="btn-primary adm-del-btn" onclick="execDeleteSelectedChats('${esc(pid)}')">Haan, Delete</button>
    </div>
  `);
}

async function execDeleteSelectedChats(pid) {
  if (!requireOnlineAction()) return;
  const ids = Array.from(CHAT_SELECTED_IDS);
  if (!ids.length) return closeModal();

  const btn = document.getElementById('delSelChatBtn');
  setBtnBusy(btn, true, 'Delete...');
  const { error } = await sb.from('chat').delete().in('msg_id', ids);
  setBtnBusy(btn, false);
  if (error) return showToast('Delete fail: ' + (error.message || 'error'));

  APP.chatByProject[pid] = (APP.chatByProject[pid] || []).filter(m => !CHAT_SELECTED_IDS.has(String(m.msg_id)));
  CHAT_SELECTED_IDS.clear();
  CHAT_SELECT_MODE = false;
  saveCache();
  closeModal();
  showToast('Delete ho gaya');
  renderProjectView();
}

function openBubbleActionMenu(encoded, msgId) {
  if (APP.projectId && typeof canEditProject === 'function' && !canEditProject(APP.projectId)) return;
  let txt = '';
  try { txt = decodeURIComponent(encoded); } catch (e) {}
  const clean = txt.replace(/\s+/g, ' ').trim();
  const list = APP.chatByProject[APP.projectId] || [];
  const msgObj = list.find(x => String(x.msg_id) === String(msgId));
  const canDel = canDeleteChatMsg(msgObj);

  openModal(`
    <h3 class="modal-title">Sandesh Vikalp</h3>
    <div class="task-sub" style="margin-bottom:10px;">${esc(clean)}</div>
    <div class="modal-actions" style="justify-content:space-between; flex-wrap:wrap;">
      ${canDel
        ? `<button type="button" class="btn-ghost" style="color:var(--no);"
            onclick="closeModal(); CHAT_SELECT_MODE=true; CHAT_SELECTED_IDS.clear(); CHAT_SELECTED_IDS.add('${esc(String(msgId))}'); renderProjectView();">🗑️ Select / Delete</button>`
        : '<span></span>'}
      <div style="display:flex; gap:8px;">
        <button type="button" class="btn-ghost" onclick="closeModal()">Band karein</button>
        <button type="button" class="btn-primary" onclick="openAddTaskModal('${encodeURIComponent(clean)}', true)">+ Kaam mein jodein</button>
      </div>
    </div>
  `);
}

function startBubbleHold(encoded, msgId) {
  if (APP.projectId && typeof canEditProject === 'function' && !canEditProject(APP.projectId)) return;
  clearBubbleHold();
  bubbleHoldTimer = setTimeout(() => openBubbleActionMenu(encoded, msgId), 520);
}
function clearBubbleHold() { if (bubbleHoldTimer) { clearTimeout(bubbleHoldTimer); bubbleHoldTimer = null; } }

function memberChipVariant(seed) {
  const s = String(seed || 'M');
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h % 5;
}

async function handleChatScrollTop(pid) {
  const box = document.getElementById('chatScroll');
  if (!box || box.scrollTop > 40) return;
  if (CHAT_LOADING_OLDER[pid] || CHAT_OLDEST_REACHED[pid]) return;
  if (isAppOffline()) {
    pulseOfflineBar('You are offline — purane messages load nahi ho sakte');
    return;
  }

  const allCached = APP.chatByProject[pid] || [];
  const curLimit = CHAT_PAGE_LIMIT[pid] || 15;
  if (allCached.length > curLimit) {
    const prevHeight = box.scrollHeight;
    CHAT_PAGE_LIMIT[pid] = curLimit + 15;
    patchChatMessages(pid, false);
    box.scrollTop = box.scrollHeight - prevHeight;
    return;
  }

  const oldest = allCached[0];
  if (!oldest || !oldest.created_at) return;

  CHAT_LOADING_OLDER[pid] = true;
  const loaderEl = document.getElementById('chatOlderSpin');
  if (loaderEl) loaderEl.classList.remove('hidden');

  const { data } = await sb
    .from('chat')
    .select('*')
    .eq('project_id', pid)
    .lt('created_at', oldest.created_at)
    .order('created_at', { ascending: false })
    .limit(15);

  CHAT_LOADING_OLDER[pid] = false;
  if (loaderEl) loaderEl.classList.add('hidden');

  if (!Array.isArray(data) || !data.length) {
    CHAT_OLDEST_REACHED[pid] = true;
    return;
  }
  data.reverse();
  const prevHeight = box.scrollHeight;
  APP.chatByProject[pid] = data.concat(allCached);
  CHAT_PAGE_LIMIT[pid] = (CHAT_PAGE_LIMIT[pid] || 15) + data.length;
  saveCache();
  patchChatMessages(pid, false);
  box.scrollTop = box.scrollHeight - prevHeight;
}

function buildChatInnerHtml(pid) {
  const prj = APP.projects.find(p => p.project_id === pid);
  const title = (prj && prj.naam) || 'Is project';
  const canEdit = typeof canEditProject === 'function' ? canEditProject(pid) : true;
  const fullMsgs = APP.chatByProject[pid] || [];
  const limit = CHAT_PAGE_LIMIT[pid] || 15;
  const msgs = fullMsgs.slice(-limit);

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
    if (dk && dk !== lastDay) { lastDay = dk; sep = `<div class="day-sep">${esc(dayPillLabel(dk))}</div>`; }
    const encMsg = encodeURIComponent(String(m.message || ''));
    const msgIdStr = String(m.msg_id || '');
    const isPending = msgIdStr.startsWith('TMP_');
    const chipCls = `mem-chip-c${memberChipVariant(m.user_id || senderFirst)}`;
    const deletable = canDeleteChatMsg(m);
    const isSelected = CHAT_SELECTED_IDS.has(msgIdStr);

    const selBox = CHAT_SELECT_MODE && deletable
      ? `<input type="checkbox" ${isSelected ? 'checked' : ''} style="accent-color:var(--accent); width:18px; height:18px; margin-right:8px; align-self:center; flex-shrink:0;"
          onclick="event.stopPropagation(); toggleChatMsgSelect('${esc(msgIdStr)}')" />`
      : '';

    return `
      ${sep}
      <div class="msg-row ${mine ? 'mine' : ''}" ${CHAT_SELECT_MODE && deletable ? `onclick="toggleChatMsgSelect('${esc(msgIdStr)}')"` : ''}>
        ${!mine ? selBox : ''}
        <div class="msg-bubble ${mine ? 'mine-card' : 'other-card'} ${isSelected ? 'msg-selected' : ''}"
          ontouchstart="startBubbleHold('${encMsg}', '${esc(msgIdStr)}')"
          ontouchend="clearBubbleHold()"
          ontouchmove="clearBubbleHold()">
          ${canEdit && !CHAT_SELECT_MODE ? `<button type="button" class="msg-chev" onclick="openBubbleActionMenu('${encMsg}', '${esc(msgIdStr)}')" title="Vikalp">▾</button>` : ''}
          ${!mine ? `<div class="msg-sender"><span class="mem-name-chip ${chipCls}">${avHtml}<span>${esc(senderFirst)}</span></span></div>` : ''}
          <div class="msg-text">${formatChatMessageLinks(m.message)}</div>
          <div class="msg-time">
            <span>${esc(timeLabelFromIso(m.created_at))}</span>
            ${mine ? `<span style="color:${isPending ? 'var(--muted)' : '#15803D'}; font-weight:800;">${isPending ? '✓' : '✓✓'}</span>` : ''}
          </div>
        </div>
        ${mine ? selBox : ''}
      </div>
    `;
  }).join('');

  return `
    <div id="chatOlderSpin" class="hidden" style="text-align:center; padding:6px;"><span class="mini-spin" style="display:inline-block;"></span></div>
    <div class="chat-intro">${esc(title)} par sab log apni raay likh sakte hain.</div>
    ${items}
  `;
}

function autoGrowChatInput(el) { autoGrowInput(el); }

function onChatInputFocus() {
  const scrollNow = () => {
    const box = document.getElementById('chatScroll');
    if (box) box.scrollTop = box.scrollHeight;
  };
  scrollNow();
  setTimeout(scrollNow, 160);
  setTimeout(scrollNow, 340);
}

function handleChatKey(ev, pid) {
  if (ev.key === 'Enter' && !ev.shiftKey) {
    ev.preventDefault();
    submitChat(pid);
  }
}

function renderChatHtml(pid) {
  const canEdit = typeof canEditProject === 'function' ? canEditProject(pid) : true;
  const sendSvg = typeof sendIconSvg === 'function' ? sendIconSvg() : '➤';

  const selectActionBar = CHAT_SELECT_MODE
    ? `
      <div class="chat-bar" style="justify-content:space-between; background:#FEF2F2; border-top-color:#FECACA;">
        <button type="button" class="btn-ghost" onclick="toggleChatSelectMode(true)">Cancel</button>
        <span style="font-size:0.86rem; font-weight:800; color:var(--ink);">${CHAT_SELECTED_IDS.size} selected</span>
        <button type="button" class="btn-primary adm-del-btn" ${CHAT_SELECTED_IDS.size ? '' : 'disabled'}
          onclick="confirmDeleteSelectedChats('${pid}')">🗑️ Delete</button>
      </div>
    `
    : '';

  const footerBar = CHAT_SELECT_MODE
    ? selectActionBar
    : (canEdit
      ? `
        <div id="typingLine" class="typing-line"></div>
        <div class="chat-bar">
          <textarea id="chatInp" class="inp chat-inp" rows="1" placeholder="Type here..."
            onfocus="onChatInputFocus()"
            oninput="autoGrowChatInput(this); writeDraft('chat', '${pid}', this.value); notifyTyping(true)"
            onblur="notifyTyping(false)"
            onkeydown="handleChatKey(event, '${pid}')"></textarea>
          <button type="button" class="btn-primary send-ic-btn" aria-label="Send" onclick="submitChat('${pid}')">${sendSvg}</button>
        </div>
      `
      : `<div class="ai-exhausted" style="background:#FAF8F5; color:var(--muted); border-top-color:var(--line);">View Only — Aap sirf chat padh sakte hain</div>`);

  return `
    <div class="chat-wrap">
      <div id="chatScroll" class="chat-scroll" onscroll="handleChatScrollTop('${pid}')">
        <div id="chatInner" class="chat-inner">${buildChatInnerHtml(pid)}</div>
      </div>
      ${footerBar}
    </div>
  `;
}

function patchChatMessages(pid, autoScroll = true) {
  const inner = document.getElementById('chatInner');
  const box = document.getElementById('chatScroll');
  if (!inner || !box) return;
  const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 90;
  inner.innerHTML = buildChatInnerHtml(pid);
  if (autoScroll && nearBottom) box.scrollTop = box.scrollHeight;
}

async function submitChat(pid) {
  if (!requireOnlineAction('You are offline — message nahi bheja ja sakta')) return;
  if (typeof canEditProject === 'function' && !canEditProject(pid)) return;
  const inp = document.getElementById('chatInp');
  const text = (inp && inp.value || '').trim();
  if (!text || !APP.profile) return;
  inp.value = '';
  clearDraft('chat', pid);
  autoGrowChatInput(inp);
  notifyTyping(false);
  inp.focus();

  const tmpId = 'TMP_' + Date.now();
  const sender = firstName(APP.profile.name);
  APP.chatByProject[pid] = (APP.chatByProject[pid] || []).concat({
    msg_id: tmpId, project_id: pid, user_id: myUid(),
    naam: sender, dp: APP.profile.dp || '', message: text, created_at: new Date().toISOString()
  });
  saveCache(); patchChatMessages(pid);
  const box = document.getElementById('chatScroll');
  if (box) box.scrollTop = box.scrollHeight;

  const { data, error } = await sb.from('chat').insert({
    project_id: pid, user_id: myUid(), naam: sender, dp: APP.profile.dp || '', message: text
  }).select().single();

  if (error) {
    APP.chatByProject[pid] = (APP.chatByProject[pid] || []).filter(m => m.msg_id !== tmpId);
    saveCache(); patchChatMessages(pid);
    showToast('Save fail: ' + (error.message || 'access check'));
    return;
  }
  if (data) {
    APP.chatByProject[pid] = (APP.chatByProject[pid] || [])
      .filter(m => m.msg_id !== tmpId && String(m.msg_id) !== String(data.msg_id))
      .concat(data);
    saveCache(); patchChatMessages(pid);
  }
}
