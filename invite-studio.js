const INVITE_STUDIO_STATE = {
  open: false,
  loading: false,
  card: null,
  stories: []
};

async function openInviteStudio(pushUrl = true) {
  if (APP.authState !== 'ready') return;
  if (typeof canEditInviteStudio === 'function' && !canEditInviteStudio()) {
    return showToast('Aapko Invite Studio ki anumati nahi hai');
  }
  if (typeof ADMIN_STATE !== 'undefined') ADMIN_STATE.open = false;
  if (typeof ACTIVITY_STATE !== 'undefined') ACTIVITY_STATE.open = false;
  if (typeof AI_STATE !== 'undefined') AI_STATE.open = false;

  if (typeof EXPORT_STATE !== 'undefined') EXPORT_STATE.open = false;
  INVITE_STUDIO_STATE.open = true;
  if (pushUrl && location.pathname !== '/invite-studio') {
    history.pushState({ inviteStudio: true }, '', '/invite-studio');
  }
  INVITE_STUDIO_STATE.loading = true;
  renderAll();

  await loadInviteStudioData();
  INVITE_STUDIO_STATE.loading = false;
  if (INVITE_STUDIO_STATE.open) renderAll();
}

function closeInviteStudio(pushUrl = true) {
  INVITE_STUDIO_STATE.open = false;
  if (pushUrl && location.pathname === '/invite-studio') {
    history.pushState({ vivahGuard: true }, '', '/' + (APP.homeTab || 'home'));
  }
  renderAll();
}

async function loadInviteStudioData() {
  const [cardRes, storyRes] = await Promise.all([
    sb.from('invite_card').select('*').eq('id', 'main').maybeSingle(),
    sb.from('invite_stories').select('*').order('created_at', { ascending: false }).limit(20)
  ]);
  INVITE_STUDIO_STATE.card = (cardRes && cardRes.data) || {
    id: 'main',
    tag_text: 'सस्नेह निमंत्रण',
    title: 'रोशन भैया का शुभ विवाह',
    subtitle: '',
    date_text: 'बुधवार, 05 मई 2027',
    schedule_rows: [
      { label: 'बारात प्रस्थान', value: 'शाम 6:00 बजे' },
      { label: 'जयमाल व प्रीतिभोज', value: 'रात 8:00 बजे से' }
    ],
    venue_name: 'जौनपुर, उत्तर प्रदेश',
    venue_address: '',
    map_url: '',
    music_url: '',
    note_text: '',
    whatsapp_template: '',
    groom_name: '',
    bride_name: '',
    dada_dadi_names: '',
    dada_dadi_photo: '',
    var_parents_names: '',
    var_parents_photo: '',
    vadhu_parents_names: '',
    vadhu_parents_photo: '',
    groom_photo: ''
  };
  APP.inviteCard = INVITE_STUDIO_STATE.card;
  INVITE_STUDIO_STATE.stories = (storyRes && Array.isArray(storyRes.data)) ? storyRes.data : [];
}

function pickStudioPortraitPhoto(fieldKey) {
  if (typeof openFileUploadPicker !== 'function') return showToast('Photo picker उपलब्ध नहीं है');
  const firstPrj = (APP.projects && APP.projects[0] && APP.projects[0].project_id) || 'PRJ-01';
  openFileUploadPicker({
    projectId: firstPrj,
    defaultTitle: 'Invite Portrait',
    onDone: savedFile => {
      if (!savedFile || !savedFile.file_url) return;
      if (!INVITE_STUDIO_STATE.card) INVITE_STUDIO_STATE.card = { id: 'main' };
      INVITE_STUDIO_STATE.card[fieldKey] = savedFile.file_url;
      renderAll();
      showToast('Portrait photo lag gayi — neeche Save dabayein');
    }
  });
}

function addStudioScheduleRow() {
  const box = document.getElementById('stuSchedBox');
  if (!box) return;
  const div = document.createElement('div');
  div.className = 'adm-sched-row';
  div.innerHTML = `
    <input class="modal-inp adm-sch-lbl" placeholder="Karyakram (jaise Haldi)" />
    <input class="modal-inp adm-sch-val" placeholder="Tarikh / Samay" />
    <button type="button" class="adm-act-btn" onclick="this.parentElement.remove()">✕</button>
  `;
  box.appendChild(div);
}

async function saveInviteStudioAll() {
  const c = INVITE_STUDIO_STATE.card || { id: 'main' };
  const schedule_rows = Array.from(document.querySelectorAll('#stuSchedBox .adm-sched-row'))
    .map(r => ({
      label: (r.querySelector('.adm-sch-lbl')?.value || '').trim(),
      value: (r.querySelector('.adm-sch-val')?.value || '').trim()
    }))
    .filter(x => x.label || x.value);

  const payload = {
    id: 'main',
    tag_text: (document.getElementById('stuTag')?.value || '').trim() || 'सस्नेह निमंत्रण',
    title: (document.getElementById('stuTitle')?.value || '').trim() || 'विवाह निमंत्रण',
    subtitle: (document.getElementById('stuSub')?.value || '').trim(),
    date_text: (document.getElementById('stuDate')?.value || '').trim(),
    schedule_rows,
    venue_name: (document.getElementById('stuVenue')?.value || '').trim(),
    venue_address: (document.getElementById('stuAddr')?.value || '').trim(),
    map_url: (document.getElementById('stuMap')?.value || '').trim(),
    note_text: (document.getElementById('stuNote')?.value || '').trim(),
    whatsapp_template: (document.getElementById('stuWaTpl')?.value || '').trim(),
    dada_dadi_names: (document.getElementById('stuDadaNames')?.value || '').trim(),
    dada_dadi_photo: c.dada_dadi_photo || '',
    var_parents_names: (document.getElementById('stuVarParents')?.value || '').trim(),
    var_parents_photo: c.var_parents_photo || '',
    vadhu_parents_names: (document.getElementById('stuVadhuParents')?.value || '').trim(),
    vadhu_parents_photo: c.vadhu_parents_photo || '',
    groom_name: (document.getElementById('stuGroomName')?.value || '').trim(),
    groom_photo: c.groom_photo || '',
    bride_name: (document.getElementById('stuBrideName')?.value || '').trim(),
    updated_at: new Date().toISOString()
  };

  const btn = document.getElementById('stuSaveAllBtn');
  setBtnBusy(btn, true, 'Save...');
  const { error } = await sb.from('invite_card').upsert(payload, { onConflict: 'id' });
  setBtnBusy(btn, false);
  if (error) return showToast('Save fail: ' + (error.message || 'error'));

  INVITE_STUDIO_STATE.card = payload;
  APP.inviteCard = payload;
  if (typeof ADMIN_STATE !== 'undefined') ADMIN_STATE.inviteData = payload;
  showToast('Invite Studio save ho gaya');
}

function postNewDailyStory() {
  if (typeof openFileUploadPicker !== 'function') return;
  const firstPrj = (APP.projects && APP.projects[0] && APP.projects[0].project_id) || 'PRJ-01';
  openFileUploadPicker({
    projectId: firstPrj,
    defaultTitle: 'Aaj ki jhalak',
    onDone: async savedFile => {
      if (!savedFile || !savedFile.file_url) return;
      const story_id = 'STY-' + Date.now().toString(36).toUpperCase();
      const row = {
        story_id,
        image_url: savedFile.file_url,
        caption: savedFile.title || 'Aaj ki jhalak',
        posted_by: myUid() || null,
        poster_name: (APP.profile && APP.profile.name) || 'Member'
      };
      const { error } = await sb.from('invite_stories').insert(row);
      if (error) return showToast('Story save fail: ' + (error.message || 'error'));
      INVITE_STUDIO_STATE.stories.unshift(row);
      renderAll();
      showToast('Aaj ki jhalak post ho gayi');
    }
  });
}

async function deleteDailyStory(storyId) {
  const { error } = await sb.from('invite_stories').delete().eq('story_id', storyId);
  if (error) return showToast('Delete fail');
  INVITE_STUDIO_STATE.stories = INVITE_STUDIO_STATE.stories.filter(s => s.story_id !== storyId);
  renderAll();
  showToast('Story hatayi gayi');
}

function renderInviteStudioView() {
  if (INVITE_STUDIO_STATE.loading) {
    return '<div class="ws-body"><div class="empty-state">Invite Studio load ho raha hai...</div></div>';
  }
  const c = INVITE_STUDIO_STATE.card || {};
  const sched = Array.isArray(c.schedule_rows) && c.schedule_rows.length ? c.schedule_rows : [{ label: '', value: '' }];

  const portraitSlot = (label, fieldKey, url) => `
    <div style="display:flex; align-items:center; gap:10px; padding:8px; border:1px solid var(--line); border-radius:12px; background:#FAF8F5; margin-bottom:8px;">
      ${url
        ? `<img src="${esc(url)}" alt="" style="width:46px; height:46px; border-radius:50%; object-fit:cover; border:2px solid var(--accent); flex-shrink:0;" />`
        : `<div style="width:46px; height:46px; border-radius:50%; background:var(--accent-soft); color:var(--accent); display:grid; place-items:center; font-weight:800; flex-shrink:0;">👤</div>`}
      <div style="flex:1; min-width:0;">
        <div style="font-size:0.84rem; font-weight:800;">${esc(label)}</div>
        <div class="task-sub" style="margin:0;">${url ? 'Photo set hai' : 'Circle portrait photo chunein'}</div>
      </div>
      <button type="button" class="adm-save-btn" onclick="pickStudioPortraitPhoto('${fieldKey}')">📷 Photo</button>
    </div>
  `;

  const storiesHtml = INVITE_STUDIO_STATE.stories.map(s => `
    <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; padding:8px 0; border-bottom:1px solid var(--line);">
      <div style="display:flex; align-items:center; gap:10px; min-width:0;">
        <img src="${esc(s.image_url)}" alt="" style="width:44px; height:44px; border-radius:10px; object-fit:cover;" />
        <div style="min-width:0;">
          <div style="font-size:0.86rem; font-weight:700; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${esc(s.caption || 'Story')}</div>
          <div class="task-sub" style="margin:0;">By ${esc(firstName(s.poster_name))}</div>
        </div>
      </div>
      <button type="button" class="adm-act-btn" style="color:var(--no);" onclick="deleteDailyStory('${esc(s.story_id)}')">✕</button>
    </div>
  `).join('');

  return `
    <div class="ws-body">
      <div class="adm-wrap" style="padding-bottom:32px;">
        <!-- Card 1: Daily Story -->
        <div class="task-page-card" style="margin-bottom:12px;">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
            <div>
              <h3 class="modal-title" style="margin:0;">Aaj ki Jhalak (Daily Story)</h3>
              <div class="task-sub">Mehmano ke card par aaj ki nayi photo aur caption dikhayein.</div>
            </div>
            <button type="button" class="btn-primary" onclick="postNewDailyStory()">+ Nayi Photo</button>
          </div>
          ${storiesHtml ? `<div style="margin-top:8px;">${storiesHtml}</div>` : ''}
        </div>

        <!-- Card 2: Family Circle Portraits -->
        <div class="task-page-card" style="margin-bottom:12px;">
          <h3 class="modal-title" style="margin-bottom:8px;">Parivar Circle Portraits</h3>

          ${portraitSlot('Dada - Dadi Ji', 'dada_dadi_photo', c.dada_dadi_photo)}
          <input id="stuDadaNames" class="modal-inp" value="${esc(c.dada_dadi_names || '')}" placeholder="Dada - Dadi ji ke naam" />

          ${portraitSlot('Var Paksh (Hamare Mummy-Papa)', 'var_parents_photo', c.var_parents_photo)}
          <input id="stuVarParents" class="modal-inp" value="${esc(c.var_parents_names || '')}" placeholder="Mata-Pita ke naam" />

          ${portraitSlot('Vadhu Paksh (Bhabhi ke Mummy-Papa)', 'vadhu_parents_photo', c.vadhu_parents_photo)}
          <input id="stuVadhuParents" class="modal-inp" value="${esc(c.vadhu_parents_names || '')}" placeholder="Vadhu ke Mata-Pita ke naam" />

          ${portraitSlot('Dulha (Var)', 'groom_photo', c.groom_photo)}
          <div class="paise-grid">
            <div>
              <label class="modal-lbl">Dulha ka Naam</label>
              <input id="stuGroomName" class="modal-inp" value="${esc(c.groom_name || '')}" placeholder="Roshan Maurya" />
            </div>
            <div>
              <label class="modal-lbl">Dulhan ka Naam (Bina photo)</label>
              <input id="stuBrideName" class="modal-inp" value="${esc(c.bride_name || '')}" placeholder="Shubh Naam" />
            </div>
          </div>
        </div>

        <!-- Card 3: Card Text, Events & WhatsApp Invite Message -->
        <div class="task-page-card">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
            <h3 class="modal-title" style="margin:0;">Card Vivaran & WhatsApp Message</h3>
            <a class="btn-ghost" style="text-decoration:none; padding:5px 11px; font-size:0.78rem;" href="/invite" target="_blank">Preview ↗</a>
          </div>

          <label class="modal-lbl">Upar ka Tag</label>
          <input id="stuTag" class="modal-inp" value="${esc(c.tag_text || '')}" />

          <label class="modal-lbl">Mukhya Shirshak</label>
          <input id="stuTitle" class="modal-inp" value="${esc(c.title || '')}" />

          <label class="modal-lbl">Up-Shirshak</label>
          <input id="stuSub" class="modal-inp" value="${esc(c.subtitle || '')}" />

          <label class="modal-lbl">Vivah Tithi</label>
          <input id="stuDate" class="modal-inp" value="${esc(c.date_text || '')}" />

          <div style="display:flex; justify-content:space-between; align-items:center; margin:6px 0 4px;">
            <label class="modal-lbl" style="margin:0;">Mangalik Karyakram</label>
            <button type="button" class="adm-save-btn" onclick="addStudioScheduleRow()">+ Line jodein</button>
          </div>
          <div id="stuSchedBox">
            ${sched.map(r => `
              <div class="adm-sched-row">
                <input class="modal-inp adm-sch-lbl" value="${esc(r.label || '')}" placeholder="Karyakram" />
                <input class="modal-inp adm-sch-val" value="${esc(r.value || '')}" placeholder="Tarikh / Samay" />
                <button type="button" class="adm-act-btn" onclick="this.parentElement.remove()">✕</button>
              </div>
            `).join('')}
          </div>

          <label class="modal-lbl">Sthan (Venue)</label>
          <input id="stuVenue" class="modal-inp" value="${esc(c.venue_name || '')}" />

          <label class="modal-lbl">Poora Pata</label>
          <input id="stuAddr" class="modal-inp" value="${esc(c.venue_address || '')}" />

          <label class="modal-lbl">Google Maps Link</label>
          <input id="stuMap" class="modal-inp" value="${esc(c.map_url || '')}" />

          <label class="modal-lbl">Vishesh Sandesh</label>
          <textarea id="stuNote" class="modal-inp" rows="2">${esc(c.note_text || '')}</textarea>

          <label class="modal-lbl">WhatsApp Nimantran Sandesh ({name} aur {link} lagayein)</label>
          <textarea id="stuWaTpl" class="modal-inp" rows="4" placeholder="सस्नेह निमंत्रण 🙏&#10;आदरणीय {name} जी...&#10;{link}">${esc(c.whatsapp_template || '')}</textarea>

          <div class="modal-actions">
            <button id="stuSaveAllBtn" type="button" class="btn-primary" onclick="saveInviteStudioAll()">Save Invite Studio</button>
          </div>
        </div>
      </div>
    </div>
  `;
}
