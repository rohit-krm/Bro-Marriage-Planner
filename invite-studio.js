const INVITE_STUDIO_STATE = {
  open: location.pathname.replace(/^\/+|\/+$/g, '') === 'invite-studio',
  tab: 'card_design', // 'card_design' | 'wa_msg' | 'portraits'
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

function switchInviteStudioTab(tab) {
  INVITE_STUDIO_STATE.tab = ['card_design', 'wa_msg', 'portraits'].includes(tab) ? tab : 'card_design';
  renderAll();
}

async function loadInviteStudioData() {
  const [cardRes, storyRes] = await Promise.all([
    sb.from('invite_card').select('*').eq('id', 'main').maybeSingle(),
    sb.from('invite_stories').select('*').order('created_at', { ascending: false }).limit(20)
  ]);
  INVITE_STUDIO_STATE.card = Object.assign({
    id: 'main',
    tag_text: '॥ श्री गणेशाय नमः ॥',
    title: 'रोशन भैया का शुभ विवाह',
    subtitle: 'सस्नेह निमंत्रण',
    date_text: 'बुधवार, 05 मई 2027',
    schedule_rows: [
      { label: 'बारात प्रस्थान', value: 'सायं 6:00 बजे' },
      { label: 'जयमाल व प्रीतिभोज', value: 'रात्रि 8:00 बजे से' }
    ],
    venue_name: 'ग्राम चकशिवरामगिरी (बनपुरवा), जौनपुर',
    venue_address: '',
    map_url: '',
    music_url: '',
    note_text: 'आपकी स्नेहमयी उपस्थिति हमारे परिवार के लिए परम सौभाग्य का विषय होगी।',
    whatsapp_template: '॥ श्री गणेशाय नमः ॥\n\nसस्नेह निमंत्रण 🙏\n\nआदरणीय {name},\nरोशन भैया के शुभ विवाह (05 मई 2027) के पावन अवसर पर आप सपरिवार सादर आमंत्रित हैं।\n\nडिजिटल निमंत्रण कार्ड देखें:\n{link}',
    card_theme: 'royal_maroon',
    groom_name: 'रोशन मौर्य',
    bride_name: '',
    dada_dadi_names: '',
    dada_dadi_photo: '',
    var_parents_names: '',
    var_parents_photo: '',
    vadhu_parents_names: '',
    vadhu_parents_photo: '',
    groom_photo: ''
  }, (cardRes && cardRes.data) || {});
  APP.inviteCard = INVITE_STUDIO_STATE.card;
  INVITE_STUDIO_STATE.stories = (storyRes && Array.isArray(storyRes.data)) ? storyRes.data : [];
}

function insertWaTemplateTag(tag) {
  const ta = document.getElementById('stuWaTpl');
  if (!ta) return;
  const start = ta.selectionStart || ta.value.length;
  const end = ta.selectionEnd || ta.value.length;
  ta.value = ta.value.slice(0, start) + tag + ta.value.slice(end);
  ta.focus();
  ta.selectionStart = ta.selectionEnd = start + tag.length;
  updateWaPreviewBox();
}

function updateWaPreviewBox() {
  const ta = document.getElementById('stuWaTpl');
  const prev = document.getElementById('stuWaLivePreview');
  if (!ta || !prev) return;
  const c = INVITE_STUDIO_STATE.card || {};
  const sample = (ta.value || '')
    .replace(/\{name\}/gi, 'श्री इन्द्रजीत मौर्य जी (सपरिवार)')
    .replace(/\{link\}/gi, `${location.origin}/invite`)
    .replace(/\{date\}/gi, c.date_text || '05 मई 2027')
    .replace(/\{venue\}/gi, c.venue_name || 'जौनपुर');
  prev.innerText = sample;
}

function pickStudioPortraitPhoto(fieldKey) {
  if (!requireOnlineAction()) return;
  if (typeof openFileUploadPicker !== 'function') return showToast('Photo picker uplabdh nahi hai');
  const firstPrj = (APP.projects && APP.projects[0] && APP.projects[0].project_id) || 'PRJ-01';
  openFileUploadPicker({
    projectId: firstPrj,
    defaultTitle: 'Invite Portrait',
    onDone: savedFile => {
      if (!savedFile || !savedFile.file_url) return;
      if (!INVITE_STUDIO_STATE.card) INVITE_STUDIO_STATE.card = { id: 'main' };
      INVITE_STUDIO_STATE.card[fieldKey] = savedFile.file_url;
      renderAll();
      showToast('Photo set ho gayi — neeche Save dabayein');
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

async function saveInviteStudioSection() {
  if (!requireOnlineAction()) return;
  const c = Object.assign({ id: 'main' }, INVITE_STUDIO_STATE.card || {});

  if (INVITE_STUDIO_STATE.tab === 'card_design') {
    const schedule_rows = Array.from(document.querySelectorAll('#stuSchedBox .adm-sched-row'))
      .map(r => ({
        label: (r.querySelector('.adm-sch-lbl')?.value || '').trim(),
        value: (r.querySelector('.adm-sch-val')?.value || '').trim()
      }))
      .filter(x => x.label || x.value);

    Object.assign(c, {
      card_theme: document.getElementById('stuCardTheme')?.value || 'royal_maroon',
      tag_text: (document.getElementById('stuTag')?.value || '').trim() || '॥ श्री गणेशाय नमः ॥',
      title: (document.getElementById('stuTitle')?.value || '').trim() || 'शुभ विवाह निमंत्रण',
      subtitle: (document.getElementById('stuSub')?.value || '').trim(),
      groom_name: (document.getElementById('stuGroomName')?.value || '').trim(),
      bride_name: (document.getElementById('stuBrideName')?.value || '').trim(),
      date_text: (document.getElementById('stuDate')?.value || '').trim(),
      schedule_rows,
      venue_name: (document.getElementById('stuVenue')?.value || '').trim(),
      venue_address: (document.getElementById('stuAddr')?.value || '').trim(),
      map_url: (document.getElementById('stuMap')?.value || '').trim(),
      note_text: (document.getElementById('stuNote')?.value || '').trim()
    });
  } else if (INVITE_STUDIO_STATE.tab === 'wa_msg') {
    Object.assign(c, {
      whatsapp_template: (document.getElementById('stuWaTpl')?.value || '').trim()
    });
  } else if (INVITE_STUDIO_STATE.tab === 'portraits') {
    Object.assign(c, {
      dada_dadi_names: (document.getElementById('stuDadaNames')?.value || '').trim(),
      var_parents_names: (document.getElementById('stuVarParents')?.value || '').trim(),
      vadhu_parents_names: (document.getElementById('stuVadhuParents')?.value || '').trim()
    });
  }

  c.updated_at = new Date().toISOString();
  const btn = document.getElementById('stuSaveAllBtn');
  setBtnBusy(btn, true, 'Save...');
  const { error } = await sb.from('invite_card').upsert(c, { onConflict: 'id' });
  setBtnBusy(btn, false);
  if (error) return showToast('Save fail: ' + (error.message || 'error'));

  INVITE_STUDIO_STATE.card = c;
  APP.inviteCard = c;
  if (typeof ADMIN_STATE !== 'undefined') ADMIN_STATE.inviteData = c;
  saveCache();
  showToast('Invite Studio save ho gaya');
  renderAll();
}

function postNewDailyStory() {
  if (!requireOnlineAction()) return;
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
  if (!requireOnlineAction()) return;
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
  const tab = INVITE_STUDIO_STATE.tab;

  const tabsBar = `
    <div class="sub-bar">
      <div class="sub-inner" style="overflow-x:auto;">
        <div class="tab-pills">
          <button type="button" class="tab-pill ${tab === 'card_design' ? 'active' : ''}" onclick="switchInviteStudioTab('card_design')">🎨 HD Card Design</button>
          <button type="button" class="tab-pill ${tab === 'wa_msg' ? 'active' : ''}" onclick="switchInviteStudioTab('wa_msg')">💬 WhatsApp Message</button>
          <button type="button" class="tab-pill ${tab === 'portraits' ? 'active' : ''}" onclick="switchInviteStudioTab('portraits')">🖼️ Portraits & Story</button>
        </div>
      </div>
    </div>
  `;

  let innerHtml = '';

  if (tab === 'card_design') {
    const sched = Array.isArray(c.schedule_rows) && c.schedule_rows.length ? c.schedule_rows : [{ label: '', value: '' }];
    const theme = c.card_theme || 'royal_maroon';

    innerHtml = `
      <div class="task-page-card" style="margin-bottom:12px;">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:10px;">
          <div>
            <h3 class="modal-title" style="margin:0;">Personalized HD Card Design</h3>
            <div class="task-sub">Har atithi ko WhatsApp bhejte samay unke naam ke saath HD Card PNG banega.</div>
          </div>
          <button type="button" class="hdr-act-btn" onclick="previewPersonalizedGuestCard('श्री इन्द्रजीत मौर्य जी (सपरिवार)', 'Gota')">👁️ Sample Card</button>
        </div>

        <label class="modal-lbl">Card Theme Style</label>
        <select id="stuCardTheme" class="modal-sel">
          <option value="royal_maroon" ${theme === 'royal_maroon' ? 'selected' : ''}>Royal Maroon & Gold (शाही मैरून-गोल्ड)</option>
          <option value="sacred_saffron" ${theme === 'sacred_saffron' ? 'selected' : ''}>Sacred Saffron & Cream (केसरिया-क्रीम)</option>
          <option value="emerald_gold" ${theme === 'emerald_gold' ? 'selected' : ''}>Emerald & Ivory (पन्ना-आइवरी)</option>
        </select>

        <div class="paise-grid">
          <div>
            <label class="modal-lbl">Shubh Mantra / Top Tag</label>
            <input id="stuTag" class="modal-inp" value="${esc(c.tag_text || '')}" placeholder="॥ श्री गणेशाय नमः ॥" />
          </div>
          <div>
            <label class="modal-lbl">Up-Shirshak</label>
            <input id="stuSub" class="modal-inp" value="${esc(c.subtitle || '')}" placeholder="सस्नेह निमंत्रण" />
          </div>
        </div>

        <label class="modal-lbl">Mukhya Shirshak (Card Heading)</label>
        <input id="stuTitle" class="modal-inp" value="${esc(c.title || '')}" placeholder="रोशन भैया का शुभ विवाह" />

        <div class="paise-grid">
          <div>
            <label class="modal-lbl">Var (Dulha) ka Naam</label>
            <input id="stuGroomName" class="modal-inp" value="${esc(c.groom_name || '')}" placeholder="रोशन मौर्य" />
          </div>
          <div>
            <label class="modal-lbl">Vadhu (Dulhan) ka Naam</label>
            <input id="stuBrideName" class="modal-inp" value="${esc(c.bride_name || '')}" placeholder="आयुष्मती ..." />
          </div>
        </div>

        <label class="modal-lbl">Vivah Tithi (Date Text)</label>
        <input id="stuDate" class="modal-inp" value="${esc(c.date_text || '')}" placeholder="बुधवार, 05 मई 2027" />

        <div style="display:flex; justify-content:space-between; align-items:center; margin:6px 0 4px;">
          <label class="modal-lbl" style="margin:0;">Mangalik Karyakram (Card par chhapne wale)</label>
          <button type="button" class="adm-save-btn" onclick="addStudioScheduleRow()">+ Line jodein</button>
        </div>
        <div id="stuSchedBox">
          ${sched.map(r => `
            <div class="adm-sched-row">
              <input class="modal-inp adm-sch-lbl" value="${esc(r.label || '')}" placeholder="Karyakram" />
              <input class="modal-inp adm-sch-val" value="${esc(r.value || '')}" placeholder="Samay" />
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

        <label class="modal-lbl">Vishesh Aagrah Sandesh (Card ke neeche)</label>
        <textarea id="stuNote" class="modal-inp" rows="2">${esc(c.note_text || '')}</textarea>

        <div class="modal-actions">
          <button id="stuSaveAllBtn" type="button" class="btn-primary" onclick="saveInviteStudioSection()">Save Card Design</button>
        </div>
      </div>
    `;
  } else if (tab === 'wa_msg') {
    const samplePreview = String(c.whatsapp_template || '')
      .replace(/\{name\}/gi, 'श्री इन्द्रजीत मौर्य जी (सपरिवार)')
      .replace(/\{link\}/gi, `${location.origin}/invite`)
      .replace(/\{date\}/gi, c.date_text || '05 मई 2027')
      .replace(/\{venue\}/gi, c.venue_name || 'जौनपुर');

    innerHtml = `
      <div class="task-page-card">
        <h3 class="modal-title" style="margin-bottom:4px;">WhatsApp Nimantran Message Format</h3>
        <div class="task-sub" style="margin-bottom:10px;">Neeche diye gaye tags par tap karke sandesh mein jodein—bhejte samay har atithi ka naam aur link apne-aap jud jayega:</div>

        <div style="display:flex; flex-wrap:wrap; gap:6px; margin-bottom:8px;">
          <button type="button" class="ai-chip" style="padding:5px 10px; font-size:0.76rem;" onclick="insertWaTemplateTag('{name}')">+ {name} (Atithi ka Naam)</button>
          <button type="button" class="ai-chip" style="padding:5px 10px; font-size:0.76rem;" onclick="insertWaTemplateTag('{link}')">+ {link} (Digital Card Link)</button>
          <button type="button" class="ai-chip" style="padding:5px 10px; font-size:0.76rem;" onclick="insertWaTemplateTag('{date}')">+ {date} (Vivah Tithi)</button>
          <button type="button" class="ai-chip" style="padding:5px 10px; font-size:0.76rem;" onclick="insertWaTemplateTag('{venue}')">+ {venue} (Sthan)</button>
        </div>

        <textarea id="stuWaTpl" class="notion-note" style="min-height:150px;" oninput="updateWaPreviewBox()"
          placeholder="॥ श्री गणेशाय नमः ॥&#10;&#10;आदरणीय {name},&#10;...">${esc(c.whatsapp_template || '')}</textarea>

        <label class="modal-lbl" style="margin-top:10px;">Live WhatsApp Preview:</label>
        <div id="stuWaLivePreview" style="background:#D9FDD3; border:1px solid #BBF7D0; border-radius:14px; padding:12px; font-size:0.88rem; line-height:1.5; white-space:pre-wrap; color:#18181B;">${esc(samplePreview)}</div>

        <div class="modal-actions">
          <button id="stuSaveAllBtn" type="button" class="btn-primary" onclick="saveInviteStudioSection()">Save Message Format</button>
        </div>
      </div>
    `;
  } else {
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

    innerHtml = `
      <div class="task-page-card" style="margin-bottom:12px;">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
          <div>
            <h3 class="modal-title" style="margin:0;">Aaj ki Jhalak (Daily Story)</h3>
            <div class="task-sub">Mehmano ke digital card par aaj ki nayi photo aur caption dikhayein.</div>
          </div>
          <button type="button" class="btn-primary" onclick="postNewDailyStory()">+ Nayi Photo</button>
        </div>
        ${storiesHtml ? `<div style="margin-top:8px;">${storiesHtml}</div>` : ''}
      </div>

      <div class="task-page-card">
        <h3 class="modal-title" style="margin-bottom:8px;">Parivar Circle Portraits</h3>
        ${portraitSlot('Dada - Dadi Ji', 'dada_dadi_photo', c.dada_dadi_photo)}
        <input id="stuDadaNames" class="modal-inp" value="${esc(c.dada_dadi_names || '')}" placeholder="Dada - Dadi ji ke naam" />

        ${portraitSlot('Var Paksh (Hamare Mummy-Papa)', 'var_parents_photo', c.var_parents_photo)}
        <input id="stuVarParents" class="modal-inp" value="${esc(c.var_parents_names || '')}" placeholder="Mata-Pita ke naam" />

        ${portraitSlot('Vadhu Paksh (Bhabhi ke Mummy-Papa)', 'vadhu_parents_photo', c.vadhu_parents_photo)}
        <input id="stuVadhuParents" class="modal-inp" value="${esc(c.vadhu_parents_names || '')}" placeholder="Vadhu ke Mata-Pita ke naam" />

        ${portraitSlot('Dulha (Var)', 'groom_photo', c.groom_photo)}

        <div class="modal-actions">
          <button id="stuSaveAllBtn" type="button" class="btn-primary" onclick="saveInviteStudioSection()">Save Portraits</button>
        </div>
      </div>
    `;
  }

  return `
    ${tabsBar}
    <div class="ws-body">
      <div class="adm-wrap" style="padding-bottom:32px;">
        ${innerHtml}
      </div>
    </div>
  `;
}
