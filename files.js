const FILES_STATE = {
  filter: 'all', // 'all' | 'task' | 'payment'
  editor: null
};

async function loadProjectFiles() {
  const { data } = await sb
    .from('project_files')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(500);
  if (Array.isArray(data)) APP.files = data;
  else if (!Array.isArray(APP.files)) APP.files = [];
}

function projectFilesFor(pid, taskId = null, paymentId = null) {
  const list = Array.isArray(APP.files) ? APP.files : [];
  return list.filter(f => {
    if (pid && f.project_id !== pid) return false;
    if (taskId && f.task_id !== taskId) return false;
    if (paymentId && f.payment_id !== paymentId) return false;
    return true;
  });
}

function setFilesFilter(f) {
  FILES_STATE.filter = ['all', 'task', 'payment'].includes(f) ? f : 'all';
  renderProjectView();
}

// ==========================================
// 1. TRIGGER FILE / CAMERA PICKER
// ==========================================
function openFileUploadPicker({ projectId, taskId = null, paymentId = null, defaultTitle = '', onDone = null }) {
  const pid = projectId || APP.projectId;
  if (!pid) return showToast('पहले प्रोजेक्ट चुनें');

  openModal(`
    <div class="inv-modal-head">
      <h3 class="modal-title" style="margin:0;">पर्ची / रसीद जोड़ें</h3>
      <button type="button" class="inv-modal-close" onclick="closeModal()" aria-label="बंद करें">✕</button>
    </div>
    <div class="task-sub" style="margin-bottom:12px;">
      फोटो चुनने के बाद आप उसे घुमा (Rotate) और काट (Crop) सकेंगे।
    </div>
    <input id="fileCamInp" type="file" accept="image/*" capture="environment" class="hidden" />
    <input id="fileGalInp" type="file" accept="image/jpeg,image/png,image/webp,image/*" class="hidden" />
    <div class="paise-grid" style="margin-top:4px;">
      <button type="button" class="btn-primary" style="padding:11px 12px;"
        onclick="document.getElementById('fileCamInp').click()">📷 कैमरा खोलें</button>
      <button type="button" class="btn-ghost" style="padding:11px 12px;"
        onclick="document.getElementById('fileGalInp').click()">🖼️ गैलरी से चुनें</button>
    </div>
  `);

  const handlePicked = ev => {
    const file = ev.target && ev.target.files && ev.target.files[0];
    if (!file) return;
    openImageCropRotateEditor({ file, projectId: pid, taskId, paymentId, defaultTitle, onDone });
  };
  document.getElementById('fileCamInp').onchange = handlePicked;
  document.getElementById('fileGalInp').onchange = handlePicked;
}

// ==========================================
// 2. BUILT-IN CROP + 90° ROTATE + COMPRESS EDITOR
// ==========================================
function openImageCropRotateEditor({ file, projectId, taskId, paymentId, defaultTitle, onDone }) {
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      FILES_STATE.editor = {
        img,
        rotation: 0, // 0, 90, 180, 270
        crop: { x: 0.04, y: 0.04, w: 0.92, h: 0.92 }, // normalized 0..1 on rotated canvas
        drag: null,
        projectId,
        taskId: taskId || null,
        paymentId: paymentId || null,
        defaultTitle: defaultTitle || '',
        onDone: typeof onDone === 'function' ? onDone : null,
        dispRect: { x: 0, y: 0, w: 1, h: 1 }
      };
      renderCropRotateModal();
    };
    img.onerror = () => showToast('इमेज लोड नहीं हो पाई');
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
}

function renderCropRotateModal() {
  const ed = FILES_STATE.editor;
  if (!ed) return;
  openModal(`
    <div class="inv-modal-head">
      <h3 class="modal-title" style="margin:0;">फोटो एडिट करें</h3>
      <button type="button" class="inv-modal-close" onclick="closeFileEditor()" aria-label="बंद करें">✕</button>
    </div>

    <div class="fedit-stage">
      <canvas id="feditCanvas" class="fedit-canvas"></canvas>
    </div>

    <div class="fedit-tools">
      <button type="button" class="btn-ghost" style="padding:6px 12px; font-size:0.82rem;"
        onclick="rotateEditorImage(90)">↻ 90° घुमाएं</button>
      <button type="button" class="btn-ghost" style="padding:6px 12px; font-size:0.82rem;"
        onclick="resetEditorCrop()">पूरा फ्रेम</button>
    </div>

    <input id="feditTitleInp" class="modal-inp" style="margin-top:8px;"
      value="${esc(ed.defaultTitle)}" placeholder="पर्ची का नाम / विवरण (जैसे: हलवाई राशन लिस्ट)" />

    <div class="modal-actions">
      <button type="button" class="btn-ghost" onclick="closeFileEditor()">रद्द करें</button>
      <button id="feditSaveBtn" type="button" class="btn-primary" onclick="compressAndUploadEditedFile()">सेव करें</button>
    </div>
  `);

  setTimeout(() => {
    bindCropCanvasEvents();
    drawCropEditorCanvas();
  }, 20);
}

function closeFileEditor() {
  FILES_STATE.editor = null;
  closeModal();
}

function rotateEditorImage(deg) {
  const ed = FILES_STATE.editor;
  if (!ed) return;
  ed.rotation = (ed.rotation + deg + 360) % 360;
  ed.crop = { x: 0.04, y: 0.04, w: 0.92, h: 0.92 };
  drawCropEditorCanvas();
}

function resetEditorCrop() {
  const ed = FILES_STATE.editor;
  if (!ed) return;
  ed.crop = { x: 0, y: 0, w: 1, h: 1 };
  drawCropEditorCanvas();
}

function getRotatedDimensions(img, rot) {
  const swap = rot === 90 || rot === 270;
  return {
    w: swap ? img.naturalHeight : img.naturalWidth,
    h: swap ? img.naturalWidth : img.naturalHeight
  };
}

function drawCropEditorCanvas() {
  const ed = FILES_STATE.editor;
  const cvs = document.getElementById('feditCanvas');
  if (!ed || !cvs) return;
  const ctx = cvs.getContext('2d');

  const maxW = Math.min(340, window.innerWidth - 68);
  const maxH = 290;
  const dims = getRotatedDimensions(ed.img, ed.rotation);
  const scale = Math.min(maxW / dims.w, maxH / dims.h);
  const cw = Math.max(120, Math.round(dims.w * scale));
  const ch = Math.max(120, Math.round(dims.h * scale));

  cvs.width = cw;
  cvs.height = ch;
  ed.dispRect = { x: 0, y: 0, w: cw, h: ch };

  ctx.save();
  ctx.clearRect(0, 0, cw, ch);
  ctx.translate(cw / 2, ch / 2);
  ctx.rotate((ed.rotation * Math.PI) / 180);
  const drawW = ed.rotation === 90 || ed.rotation === 270 ? ch : cw;
  const drawH = ed.rotation === 90 || ed.rotation === 270 ? cw : ch;
  ctx.drawImage(ed.img, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();

  // Darken outside crop box
  const cx = ed.crop.x * cw;
  const cy = ed.crop.y * ch;
  const cboxW = ed.crop.w * cw;
  const cboxH = ed.crop.h * ch;

  ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
  ctx.fillRect(0, 0, cw, cy);
  ctx.fillRect(0, cy + cboxH, cw, ch - (cy + cboxH));
  ctx.fillRect(0, cy, cx, cboxH);
  ctx.fillRect(cx + cboxW, cy, cw - (cx + cboxW), cboxH);

  // Crop border & corner handles
  ctx.strokeStyle = '#FBBF24';
  ctx.lineWidth = 2;
  ctx.strokeRect(cx, cy, cboxW, cboxH);

  const hs = 12;
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#881337';
  ctx.lineWidth = 2;
  [
    [cx, cy],
    [cx + cboxW, cy],
    [cx, cy + cboxH],
    [cx + cboxW, cy + cboxH]
  ].forEach(([hx, hy]) => {
    ctx.beginPath();
    ctx.arc(hx, hy, hs / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  });
}

function bindCropCanvasEvents() {
  const cvs = document.getElementById('feditCanvas');
  const ed = FILES_STATE.editor;
  if (!cvs || !ed) return;

  const getNormPt = ev => {
    const r = cvs.getBoundingClientRect();
    const t = ev.touches ? ev.touches[0] : ev;
    return {
      nx: Math.min(1, Math.max(0, (t.clientX - r.left) / r.width)),
      ny: Math.min(1, Math.max(0, (t.clientY - r.top) / r.height))
    };
  };

  const onDown = ev => {
    ev.preventDefault();
    const { nx, ny } = getNormPt(ev);
    const c = ed.crop;
    const tol = 0.08;
    const corners = [
      { name: 'tl', x: c.x, y: c.y },
      { name: 'tr', x: c.x + c.w, y: c.y },
      { name: 'bl', x: c.x, y: c.y + c.h },
      { name: 'br', x: c.x + c.w, y: c.y + c.h }
    ];
    let hit = corners.find(k => Math.hypot(nx - k.x, ny - k.y) <= tol);
    if (hit) {
      ed.drag = { mode: hit.name, startX: nx, startY: ny, orig: { ...c } };
    } else if (nx >= c.x && nx <= c.x + c.w && ny >= c.y && ny <= c.y + c.h) {
      ed.drag = { mode: 'move', startX: nx, startY: ny, orig: { ...c } };
    } else {
      ed.crop = { x: nx, y: ny, w: 0.05, h: 0.05 };
      ed.drag = { mode: 'br', startX: nx, startY: ny, orig: { ...ed.crop } };
    }
    drawCropEditorCanvas();
  };

  const onMove = ev => {
    if (!ed.drag) return;
    ev.preventDefault();
    const { nx, ny } = getNormPt(ev);
    const d = ed.drag;
    const o = d.orig;
    const minSize = 0.12;

    if (d.mode === 'move') {
      const dx = nx - d.startX;
      const dy = ny - d.startY;
      ed.crop.x = Math.min(1 - o.w, Math.max(0, o.x + dx));
      ed.crop.y = Math.min(1 - o.h, Math.max(0, o.y + dy));
    } else if (d.mode === 'br') {
      ed.crop.w = Math.min(1 - o.x, Math.max(minSize, nx - o.x));
      ed.crop.h = Math.min(1 - o.y, Math.max(minSize, ny - o.y));
    } else if (d.mode === 'tl') {
      const right = o.x + o.w;
      const bottom = o.y + o.h;
      const newX = Math.min(right - minSize, Math.max(0, nx));
      const newY = Math.min(bottom - minSize, Math.max(0, ny));
      ed.crop = { x: newX, y: newY, w: right - newX, h: bottom - newY };
    } else if (d.mode === 'tr') {
      const bottom = o.y + o.h;
      const newY = Math.min(bottom - minSize, Math.max(0, ny));
      const newW = Math.min(1 - o.x, Math.max(minSize, nx - o.x));
      ed.crop = { x: o.x, y: newY, w: newW, h: bottom - newY };
    } else if (d.mode === 'bl') {
      const right = o.x + o.w;
      const newX = Math.min(right - minSize, Math.max(0, nx));
      const newH = Math.min(1 - o.y, Math.max(minSize, ny - o.y));
      ed.crop = { x: newX, y: o.y, w: right - newX, h: newH };
    }
    drawCropEditorCanvas();
  };

  const onUp = () => { ed.drag = null; };

  cvs.addEventListener('mousedown', onDown);
  window.addEventListener('mousemove', onMove);
  window.addEventListener('mouseup', onUp);
  cvs.addEventListener('touchstart', onDown, { passive: false });
  cvs.addEventListener('touchmove', onMove, { passive: false });
  cvs.addEventListener('touchend', onUp);
}

async function renderCompressedBlob(ed) {
  const dims = getRotatedDimensions(ed.img, ed.rotation);

  // 1. Render full rotated image onto offscreen canvas
  const rotCvs = document.createElement('canvas');
  rotCvs.width = dims.w;
  rotCvs.height = dims.h;
  const rCtx = rotCvs.getContext('2d');
  rCtx.translate(dims.w / 2, dims.h / 2);
  rCtx.rotate((ed.rotation * Math.PI) / 180);
  rCtx.drawImage(ed.img, -ed.img.naturalWidth / 2, -ed.img.naturalHeight / 2);

  // 2. Extract cropped region and scale down to max 1350px
  const sx = Math.round(ed.crop.x * dims.w);
  const sy = Math.round(ed.crop.y * dims.h);
  const sw = Math.max(40, Math.round(ed.crop.w * dims.w));
  const sh = Math.max(40, Math.round(ed.crop.h * dims.h));

  const maxSide = 1350;
  const ratio = Math.min(1, maxSide / Math.max(sw, sh));
  const outW = Math.round(sw * ratio);
  const outH = Math.round(sh * ratio);

  const outCvs = document.createElement('canvas');
  outCvs.width = outW;
  outCvs.height = outH;
  const oCtx = outCvs.getContext('2d');
  oCtx.fillStyle = '#FFFFFF';
  oCtx.fillRect(0, 0, outW, outH);
  oCtx.drawImage(rotCvs, sx, sy, sw, sh, 0, 0, outW, outH);

  // 3. Auto-compress under 350 KB (guaranteed < 1 MB with crisp text)
  const toBlob = (type, q) => new Promise(res => outCvs.toBlob(b => res(b), type, q));
  let quality = 0.82;
  let blob = await toBlob('image/webp', quality);
  let ext = 'webp';
  if (!blob) {
    blob = await toBlob('image/jpeg', quality);
    ext = 'jpg';
  }
  while (blob && blob.size > 350 * 1024 && quality > 0.42) {
    quality -= 0.1;
    blob = await toBlob(ext === 'webp' ? 'image/webp' : 'image/jpeg', quality);
  }
  return { blob, ext };
}

async function compressAndUploadEditedFile() {
  const ed = FILES_STATE.editor;
  if (!ed) return;
  const btn = document.getElementById('feditSaveBtn');
  setBtnBusy(btn, true, 'अपलोड...');

  try {
    const { blob, ext } = await renderCompressedBlob(ed);
    if (!blob) {
      setBtnBusy(btn, false);
      return showToast('कम्प्रेस नहीं हो पाया');
    }

    const file_id = 'FIL-' + Date.now().toString(36).toUpperCase();
    const storage_path = `${ed.projectId}/${file_id}.${ext}`;
    const mime = ext === 'webp' ? 'image/webp' : 'image/jpeg';

    const { error: upErr } = await sb.storage
      .from('project-docs')
      .upload(storage_path, blob, { contentType: mime, upsert: true });

    if (upErr) {
      setBtnBusy(btn, false);
      return showToast('Upload fail: ' + (upErr.message || 'error'));
    }

    const { data: pub } = sb.storage.from('project-docs').getPublicUrl(storage_path);
    const file_url = (pub && pub.publicUrl) || '';

    const typedTitle = (document.getElementById('feditTitleInp')?.value || '').trim();
    const tsk = ed.taskId ? APP.tasks.find(t => t.task_id === ed.taskId) : null;
    const pay = ed.paymentId ? (APP.payments || []).find(p => p.pay_id === ed.paymentId) : null;
    const fallbackTitle = (tsk && tsk.kaam) || (pay && (pay.paid_to || 'रसीद')) || 'पर्ची / फोटो';
    const title = typedTitle || fallbackTitle;

    const row = {
      file_id,
      project_id: ed.projectId,
      task_id: ed.taskId || null,
      payment_id: ed.paymentId || null,
      title,
      file_url,
      storage_path,
      uploaded_by: myUid() || null,
      uploader_name: (APP.profile && APP.profile.name) || 'Member'
    };

    const { data: saved, error: dbErr } = await sb
      .from('project_files')
      .insert(row)
      .select()
      .maybeSingle();

    setBtnBusy(btn, false);
    if (dbErr) {
      return showToast('Save fail: ' + (dbErr.message || 'error'));
    }

    APP.files = [saved || row].concat(APP.files || []);
    if (typeof logActivity === 'function') {
      logActivity({
        projectId: ed.projectId,
        actionType: 'file_add',
        summary: `नई पर्ची/रसीद जोड़ी: ${title}`
      });
    }
    const cb = ed.onDone;
    closeFileEditor();
    showToast(`सेव हो गया (${Math.round(blob.size / 1024)} KB)`);
    if (cb) cb(saved || row);
    else renderAll();
  } catch (e) {
    setBtnBusy(btn, false);
    showToast('अपलोड में समस्या आई');
  }
}

// ==========================================
// 3. FULLSCREEN LIGHTBOX & ADMIN-ONLY DELETE
// ==========================================
function openFileLightbox(fileId) {
  const f = (APP.files || []).find(x => x.file_id === fileId);
  if (!f) return;

  const tsk = f.task_id ? APP.tasks.find(t => t.task_id === f.task_id) : null;
  const pay = f.payment_id ? (APP.payments || []).find(p => p.pay_id === f.payment_id) : null;
  const tagParts = [];
  if (tsk) tagParts.push('काम: ' + tsk.kaam);
  if (pay) tagParts.push('खर्च: ' + formatINR(pay.amount));
  if (f.uploader_name) tagParts.push('द्वारा: ' + f.uploader_name);

  const canDel = typeof isAdminUser === 'function' && isAdminUser();

  openModal(`
    <div class="inv-modal-head">
      <h3 class="modal-title" style="margin:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${esc(f.title || 'फ़ाइल')}</h3>
      <button type="button" class="inv-modal-close" onclick="closeModal()" aria-label="बंद करें">✕</button>
    </div>
    ${tagParts.length ? `<div class="task-sub" style="margin-bottom:8px;">${esc(tagParts.join(' · '))}</div>` : ''}
    <div class="flb-box">
      <img src="${esc(f.file_url)}" alt="${esc(f.title)}" class="flb-img" />
    </div>
    <div class="modal-actions" style="justify-content:space-between;">
      ${canDel
        ? `<button id="flbDelBtn" type="button" class="btn-ghost" style="color:var(--no);"
            onclick="deleteProjectFile('${esc(f.file_id)}')">डिलीट करें</button>`
        : '<span></span>'}
      <div style="display:flex; gap:8px;">
        <a class="btn-ghost" style="text-decoration:none;" href="${esc(f.file_url)}" target="_blank" rel="noopener">फुल साइज ↗</a>
        <button type="button" class="btn-primary" onclick="closeModal()">बंद करें</button>
      </div>
    </div>
  `);
}

async function deleteProjectFile(fileId) {
  if (typeof isAdminUser !== 'function' || !isAdminUser()) return;
  const f = (APP.files || []).find(x => x.file_id === fileId);
  if (!f) return;

  const btn = document.getElementById('flbDelBtn');
  setBtnBusy(btn, true, 'डिलीट...');

  if (f.storage_path) {
    await sb.storage.from('project-docs').remove([f.storage_path]).catch(() => {});
  }
  const { error } = await sb.from('project_files').delete().eq('file_id', fileId);
  setBtnBusy(btn, false);
  if (error) return showToast('Delete fail: ' + (error.message || 'error'));

  APP.files = (APP.files || []).filter(x => x.file_id !== fileId);
  if (typeof logActivity === 'function') {
    logActivity({
      projectId: f.project_id,
      actionType: 'file_del',
      summary: `एडमिन ने फ़ाइल हटाई: ${f.title}`
    });
  }
  closeModal();
  showToast('फ़ाइल डिलीट हो गई');
  renderAll();
}

// ==========================================
// 4. PROJECT FILES TAB + INLINE STRIPS
// ==========================================
function renderProjectFilesHtml(pid) {
  const all = projectFilesFor(pid);
  const fMode = FILES_STATE.filter;
  const list = all.filter(f => {
    if (fMode === 'task') return Boolean(f.task_id);
    if (fMode === 'payment') return Boolean(f.payment_id);
    return true;
  });

  const taskMap = {};
  APP.tasks.forEach(t => { taskMap[t.task_id] = t.kaam; });
  const payMap = {};
  (APP.payments || []).forEach(p => { payMap[p.pay_id] = p; });

  const cards = list.map(f => {
    let badge = 'प्रोजेक्ट';
    if (f.task_id && taskMap[f.task_id]) badge = 'काम: ' + taskMap[f.task_id];
    else if (f.payment_id && payMap[f.payment_id]) badge = 'रसीद: ' + formatINR(payMap[f.payment_id].amount);

    return `
      <button type="button" class="file-card" onclick="openFileLightbox('${esc(f.file_id)}')">
        <div class="file-thumb-wrap">
          <img src="${esc(f.file_url)}" alt="${esc(f.title)}" loading="lazy" class="file-thumb" />
        </div>
        <div class="file-meta">
          <div class="file-title">${esc(f.title || 'पर्ची')}</div>
          <div class="file-sub">${esc(badge)}</div>
        </div>
      </button>
    `;
  }).join('');

  return `
    <div class="ws-body">
      <div class="adm-wrap">
        <div class="an-filter-bar" style="margin-bottom:12px;">
          <button type="button" class="tab-pill ${fMode === 'all' ? 'active' : ''}"
            onclick="setFilesFilter('all')">सभी (${all.length})</button>
          <button type="button" class="tab-pill ${fMode === 'task' ? 'active' : ''}"
            onclick="setFilesFilter('task')">काम पर्चियाँ</button>
          <button type="button" class="tab-pill ${fMode === 'payment' ? 'active' : ''}"
            onclick="setFilesFilter('payment')">खर्च रसीदें</button>
        </div>
        ${list.length
          ? `<div class="file-grid">${cards}</div>`
          : '<div class="empty-state">अभी कोई पर्ची या रसीद अपलोड नहीं है — ऊपर "+ File" दबाएं।</div>'
        }
      </div>
    </div>
  `;
}

// Reusable compact strip for Task Detail Page & Payment Modal
function renderAttachedFilesStrip({ projectId, taskId = null, paymentId = null, defaultTitle = '', label = 'पर्ची / रसीद' }) {
  const list = projectFilesFor(projectId, taskId, paymentId);
  const thumbs = list.map(f => `
    <button type="button" class="mini-file-chip" onclick="openFileLightbox('${esc(f.file_id)}')">
      <img src="${esc(f.file_url)}" alt="" />
      <span>${esc(f.title || 'फोटो')}</span>
    </button>
  `).join('');

  return `
    <div class="att-strip">
      <div class="att-head">
        <span class="modal-lbl" style="margin:0;">📎 ${esc(label)} (${list.length})</span>
        <button type="button" class="adm-save-btn"
          onclick="openFileUploadPicker({ projectId: '${esc(projectId)}', taskId: ${taskId ? `'${esc(taskId)}'` : 'null'}, paymentId: ${paymentId ? `'${esc(paymentId)}'` : 'null'}, defaultTitle: '${esc(defaultTitle)}' })">+ फोटो जोड़ें</button>
      </div>
      ${thumbs ? `<div class="att-row">${thumbs}</div>` : ''}
    </div>
  `;
}
