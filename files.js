const FILES_STATE = {
  filter: 'all', // 'all' | 'task' | 'payment'
  editor: null
};

let FILE_ZOOM_SCALE = 1;
const EXPANDED_ATT_STRIPS = {};

function toggleAttStripExpand(key) {
  EXPANDED_ATT_STRIPS[key] = !EXPANDED_ATT_STRIPS[key];
  if (APP.projectId) renderProjectView();
  else renderHomeView();
}

function stepLightboxZoom(delta) {
  FILE_ZOOM_SCALE = Math.min(3, Math.max(1, +(FILE_ZOOM_SCALE + delta).toFixed(2)));
  const img = document.getElementById('flbZoomImg');
  const lbl = document.getElementById('flbZoomLbl');
  if (img) {
    img.style.transform = `scale(${FILE_ZOOM_SCALE})`;
    img.style.transformOrigin = 'center top';
  }
  if (lbl) lbl.innerText = Math.round(FILE_ZOOM_SCALE * 100) + '%';
}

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
    if (typeof canViewProject === 'function' && f.project_id && !canViewProject(f.project_id)) return false;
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

function formatFileShortDate(iso) {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: IST,
      day: '2-digit',
      month: 'short'
    }).format(new Date(iso));
  } catch (e) {
    return '';
  }
}

// ==========================================
// 1. TRIGGER FILE / CAMERA PICKER
// ==========================================
function openFileUploadPicker({ projectId, taskId = null, paymentId = null, defaultTitle = '', onDone = null }) {
  const pid = projectId || APP.projectId;
  if (!pid) return showToast('Pehle project chunein');
  if (typeof canEditProject === 'function' && !canEditProject(pid)) {
    return showToast('Aapko file upload karne ki anumati nahi hai');
  }

  openModal(`
    <div class="inv-modal-head">
      <h3 class="modal-title" style="margin:0;">Parchi / Receipt jodein</h3>
      <button type="button" class="inv-modal-close" onclick="closeModal()" aria-label="Band karein">✕</button>
    </div>
    <div class="task-sub" style="margin-bottom:12px;">
      Photo chunne ke baad aap use Rotate aur Crop kar sakenge.
    </div>
    <input id="fileCamInp" type="file" accept="image/*" capture="environment" class="hidden" />
    <input id="fileGalInp" type="file" accept="image/jpeg,image/png,image/webp,image/*" class="hidden" />
    <div class="paise-grid" style="margin-top:4px;">
      <button type="button" class="btn-primary" style="padding:11px 12px;"
        onclick="document.getElementById('fileCamInp').click()">📷 Camera kholein</button>
      <button type="button" class="btn-ghost" style="padding:11px 12px;"
        onclick="document.getElementById('fileGalInp').click()">🖼️ Gallery se chunein</button>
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
        rotation: 0,
        crop: { x: 0.04, y: 0.04, w: 0.92, h: 0.92 },
        drag: null,
        projectId,
        taskId: taskId || null,
        paymentId: paymentId || null,
        defaultTitle: defaultTitle || '',
        onDone: typeof onDone === 'function' ? onDone : null
      };
      renderCropRotateModal();
    };
    img.onerror = () => showToast('Image load nahi ho payi');
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
}

function renderCropRotateModal() {
  const ed = FILES_STATE.editor;
  if (!ed) return;
  openModal(`
    <div class="inv-modal-head">
      <h3 class="modal-title" style="margin:0;">Photo edit karein</h3>
      <button type="button" class="inv-modal-close" onclick="closeFileEditor()" aria-label="Band karein">✕</button>
    </div>

    <div class="fedit-stage">
      <canvas id="feditCanvas" class="fedit-canvas"></canvas>
    </div>

    <div class="fedit-tools">
      <button type="button" class="btn-ghost" style="padding:6px 12px; font-size:0.82rem;"
        onclick="rotateEditorImage(90)">↻ 90° ghumayein</button>
      <button type="button" class="btn-ghost" style="padding:6px 12px; font-size:0.82rem;"
        onclick="resetEditorCrop()">Poora frame</button>
    </div>

    <input id="feditTitleInp" class="modal-inp" style="margin-top:8px;"
      value="${esc(ed.defaultTitle)}" placeholder="Parchi ka naam (jaise: Halwai ration list)" />

    <div class="modal-actions" style="justify-content:space-between;">
      <button type="button" class="btn-ghost" onclick="closeFileEditor()">Radd karein</button>
      <div style="display:flex; gap:8px;">
        <button id="feditSaveMoreBtn" type="button" class="btn-ghost" onclick="compressAndUploadEditedFile(true)">Save + 1 aur</button>
        <button id="feditSaveBtn" type="button" class="btn-primary" onclick="compressAndUploadEditedFile(false)">Save</button>
      </div>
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
  const maxH = 280;
  const dims = getRotatedDimensions(ed.img, ed.rotation);
  const scale = Math.min(maxW / dims.w, maxH / dims.h);
  const cw = Math.max(120, Math.round(dims.w * scale));
  const ch = Math.max(120, Math.round(dims.h * scale));

  cvs.width = cw;
  cvs.height = ch;

  ctx.save();
  ctx.clearRect(0, 0, cw, ch);
  ctx.translate(cw / 2, ch / 2);
  ctx.rotate((ed.rotation * Math.PI) / 180);
  const drawW = ed.rotation === 90 || ed.rotation === 270 ? ch : cw;
  const drawH = ed.rotation === 90 || ed.rotation === 270 ? cw : ch;
  ctx.drawImage(ed.img, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();

  const cx = ed.crop.x * cw;
  const cy = ed.crop.y * ch;
  const cboxW = ed.crop.w * cw;
  const cboxH = ed.crop.h * ch;

  ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
  ctx.fillRect(0, 0, cw, cy);
  ctx.fillRect(0, cy + cboxH, cw, ch - (cy + cboxH));
  ctx.fillRect(0, cy, cx, cboxH);
  ctx.fillRect(cx + cboxW, cy, cw - (cx + cboxW), cboxH);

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
      ed.crop.x = Math.min(1 - o.w, Math.max(0, o.x + (nx - d.startX)));
      ed.crop.y = Math.min(1 - o.h, Math.max(0, o.y + (ny - d.startY)));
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

  const rotCvs = document.createElement('canvas');
  rotCvs.width = dims.w;
  rotCvs.height = dims.h;
  const rCtx = rotCvs.getContext('2d');
  rCtx.translate(dims.w / 2, dims.h / 2);
  rCtx.rotate((ed.rotation * Math.PI) / 180);
  rCtx.drawImage(ed.img, -ed.img.naturalWidth / 2, -ed.img.naturalHeight / 2);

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

async function compressAndUploadEditedFile(addAnother = false) {
  const ed = FILES_STATE.editor;
  if (!ed) return;
  const btn = document.getElementById(addAnother ? 'feditSaveMoreBtn' : 'feditSaveBtn');
  setBtnBusy(btn, true, 'Upload...');

  try {
    const { blob, ext } = await renderCompressedBlob(ed);
    if (!blob) {
      setBtnBusy(btn, false);
      return showToast('Compress nahi ho paya');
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
    const fallbackTitle = (tsk && tsk.kaam) || (pay && (pay.paid_to || `Receipt ${formatINR(pay.amount)}`)) || 'Parchi / Photo';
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
    if (typeof saveCache === 'function') saveCache();
    if (typeof logActivity === 'function') {
      logActivity({
        projectId: ed.projectId,
        actionType: 'file_add',
        summary: `Nayi parchi/receipt jodi: ${title}`
      });
    }

    const nextContext = {
      projectId: ed.projectId,
      taskId: ed.taskId,
      paymentId: ed.paymentId,
      defaultTitle: ed.defaultTitle,
      onDone: ed.onDone
    };

    closeFileEditor();
    showToast(`Save ho gaya (${Math.round(blob.size / 1024)} KB)`);

    if (nextContext.onDone) nextContext.onDone(saved || row);
    else renderAll();

    if (addAnother) {
      openFileUploadPicker(nextContext);
    }
  } catch (e) {
    setBtnBusy(btn, false);
    showToast('Upload mein samasya aayi');
  }
}

// ==========================================
// 3. VIEWER + ZOOM + TITLE EDIT + LINKED SUMMARY + ADMIN DELETE
// ==========================================
function toggleFileTitleEdit(editing) {
  const viewBox = document.getElementById('flbTitleView');
  const editBox = document.getElementById('flbTitleEdit');
  if (!viewBox || !editBox) return;
  viewBox.classList.toggle('hidden', editing);
  editBox.classList.toggle('hidden', !editing);
  if (editing) {
    const inp = document.getElementById('flbTitleInp');
    if (inp) { inp.focus(); inp.select(); }
  }
}

async function saveFileTitle(fileId) {
  const f = (APP.files || []).find(x => x.file_id === fileId);
  if (!f) return;
  if (typeof canEditProject === 'function' && !canEditProject(f.project_id)) return;
  const nextTitle = (document.getElementById('flbTitleInp')?.value || '').trim();
  if (!nextTitle) return showToast('Naam likhein');

  const btn = document.getElementById('flbTitleSaveBtn');
  setBtnBusy(btn, true, '');
  const { error } = await sb
    .from('project_files')
    .update({ title: nextTitle })
    .eq('file_id', fileId);
  setBtnBusy(btn, false);
  if (error) return showToast('Update fail: ' + (error.message || 'error'));

  f.title = nextTitle;
  if (typeof logActivity === 'function') {
    logActivity({
      projectId: f.project_id,
      actionType: 'file_edit',
      summary: `Parchi ka naam badla: ${nextTitle}`
    });
  }
  saveCache();
  showToast('Naam update ho gaya');
  openFileLightbox(fileId);
  renderAll();
}

function openFileLightbox(fileId) {
  const f = (APP.files || []).find(x => x.file_id === fileId);
  if (!f) return;
  FILE_ZOOM_SCALE = 1;

  const canEdit = typeof canEditProject === 'function' ? canEditProject(f.project_id) : true;
  const tsk = f.task_id ? APP.tasks.find(t => t.task_id === f.task_id) : null;
  const pay = f.payment_id ? (APP.payments || []).find(p => p.pay_id === f.payment_id) : null;

  let linkedSummaryHtml = '';
  if (pay) {
    const by = typeof resolvePersonName === 'function' ? (resolvePersonName(pay.paid_by, pay.paid_by_name) || '—') : '';
    const dt = typeof formatDayMon === 'function' ? formatDayMon(pay.paid_on) : '';
    linkedSummaryHtml = `
      <button type="button" class="flb-link-card"
        onclick="closeModal(); openPaymentDetailModal('${esc(pay.pay_id)}')">
        <div class="flb-link-main">
          <span class="flb-link-tag">Hisaab</span>
          <b>${formatINR(pay.amount)}</b>
          ${pay.paid_to ? `<span>→ ${esc(pay.paid_to)}</span>` : ''}
        </div>
        <div class="flb-link-sub">
          <span>${esc([dt, by ? 'By: ' + by : ''].filter(Boolean).join(' · '))}</span>
          <span>Kholein ›</span>
        </div>
      </button>
    `;
  } else if (tsk) {
    const dt = typeof formatDayMon === 'function' ? formatDayMon(tsk.tarikh) : '';
    const st = typeof stageDisplayLabel === 'function' ? stageDisplayLabel(taskStage(tsk)) : '';
    linkedSummaryHtml = `
      <button type="button" class="flb-link-card"
        onclick="closeModal(); openTaskPage('${esc(tsk.project_id)}', '${esc(tsk.task_id)}', false)">
        <div class="flb-link-main">
          <span class="flb-link-tag">Kaam</span>
          <b>${esc(tsk.kaam)}</b>
        </div>
        <div class="flb-link-sub">
          <span>${esc([st, dt].filter(Boolean).join(' · '))}</span>
          <span>Kholein ›</span>
        </div>
      </button>
    `;
  }

  const canDel = typeof isAdminUser === 'function' && isAdminUser();
  const editSvg = typeof editIconSvg === 'function' ? editIconSvg() : '✎';

  openModal(`
    <div id="flbTitleView" class="inv-modal-head">
      <div style="display:flex; align-items:center; gap:6px; min-width:0; flex:1;">
        <h3 class="modal-title" style="margin:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${esc(f.title || 'File')}</h3>
        ${canEdit ? `<button type="button" class="adm-act-btn" title="Naam badlein" onclick="toggleFileTitleEdit(true)">${editSvg}</button>` : ''}
      </div>
      <button type="button" class="inv-modal-close" onclick="closeModal()" aria-label="Band karein">✕</button>
    </div>

    <div id="flbTitleEdit" class="dd-custom-row hidden" style="margin-top:0; margin-bottom:10px;">
      <input id="flbTitleInp" class="modal-inp" value="${esc(f.title || '')}"
        onkeydown="if(event.key==='Enter'){event.preventDefault();saveFileTitle('${esc(f.file_id)}');}"
        placeholder="Parchi ka naam likhein" />
      <button id="flbTitleSaveBtn" type="button" class="dd-ok-btn" onclick="saveFileTitle('${esc(f.file_id)}')" title="Save karein">✓</button>
      <button type="button" class="inv-modal-close" onclick="toggleFileTitleEdit(false)" aria-label="Radd karein">✕</button>
    </div>

    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:8px;">
      <span class="task-sub" style="margin:0;">${f.uploader_name ? `By: ${esc(f.uploader_name)} · ${esc(formatFileShortDate(f.created_at))}` : ''}</span>
      <div style="display:inline-flex; align-items:center; gap:4px;">
        <button type="button" class="font-chip" style="width:28px; height:26px;" onclick="stepLightboxZoom(-0.35)" title="Zoom Out">−</button>
        <span id="flbZoomLbl" class="font-val" style="font-size:0.74rem;">100%</span>
        <button type="button" class="font-chip" style="width:28px; height:26px;" onclick="stepLightboxZoom(0.35)" title="Zoom In">+</button>
      </div>
    </div>

    <div class="flb-box">
      <img id="flbZoomImg" src="${esc(f.file_url)}" alt="${esc(f.title)}" class="flb-img" style="transition:transform 0.18s ease;" />
    </div>

    ${linkedSummaryHtml}

    <div class="modal-actions" style="justify-content:space-between;">
      ${canDel
        ? `<button id="flbDelBtn" type="button" class="btn-ghost" style="color:var(--no);"
            onclick="deleteProjectFile('${esc(f.file_id)}')">Delete karein</button>`
        : '<span></span>'}
      <div style="display:flex; gap:8px;">
        <a class="btn-ghost" style="text-decoration:none;" href="${esc(f.file_url)}" target="_blank" rel="noopener">Full size ↗</a>
        <button type="button" class="btn-primary" onclick="closeModal()">Band karein</button>
      </div>
    </div>
  `);
}

async function deleteProjectFile(fileId) {
  if (typeof isAdminUser !== 'function' || !isAdminUser()) return;
  const f = (APP.files || []).find(x => x.file_id === fileId);
  if (!f) return;

  const btn = document.getElementById('flbDelBtn');
  setBtnBusy(btn, true, 'Delete...');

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
      summary: `Admin ne file hatayi: ${f.title}`
    });
  }
  saveCache();
  closeModal();
  showToast('File delete ho gayi');
  renderAll();
}

// ==========================================
// 4. CLEAN LIST VIEW FOR PROJECT FILES TAB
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
  APP.tasks.forEach(t => { taskMap[t.task_id] = t; });
  const payMap = {};
  (APP.payments || []).forEach(p => { payMap[p.pay_id] = p; });

  const rows = list.map(f => {
    const tsk = f.task_id ? taskMap[f.task_id] : null;
    const pay = f.payment_id ? payMap[f.payment_id] : null;

    let primaryTitle = f.title || 'Parchi / Photo';
    let subParts = [];

    if (pay) {
      const payLabel = `${formatINR(pay.amount)}${pay.paid_to ? ' · ' + pay.paid_to : ''}`;
      if (!f.title || f.title === 'रसीद' || f.title.startsWith('रसीद ₹') || f.title.startsWith('Receipt')) {
        primaryTitle = payLabel;
      } else {
        subParts.push(`Hisaab: ${payLabel}`);
      }
    } else if (tsk) {
      if (!f.title || f.title === tsk.kaam) {
        primaryTitle = tsk.kaam;
        subParts.push('Kaam ki parchi');
      } else {
        subParts.push(`Kaam: ${tsk.kaam}`);
      }
    }

    const dt = formatFileShortDate(f.created_at);
    if (dt) subParts.push(dt);
    if (f.uploader_name) subParts.push(firstName(f.uploader_name));

    return `
      <button type="button" class="file-list-row" onclick="openFileLightbox('${esc(f.file_id)}')">
        <div class="file-list-main">
          <div class="file-list-title">${esc(primaryTitle)}</div>
          <div class="file-list-sub">${esc(subParts.join(' · '))}</div>
        </div>
        <img src="${esc(f.file_url)}" alt="${esc(primaryTitle)}" loading="lazy" class="file-list-thumb" />
      </button>
    `;
  }).join('');

  return `
    <div class="ws-body">
      <div class="adm-wrap">
        <div class="an-filter-bar" style="margin-bottom:12px;">
          <button type="button" class="tab-pill ${fMode === 'all' ? 'active' : ''}"
            onclick="setFilesFilter('all')">Sabhi (${all.length})</button>
          <button type="button" class="tab-pill ${fMode === 'task' ? 'active' : ''}"
            onclick="setFilesFilter('task')">Kaam Parchi</button>
          <button type="button" class="tab-pill ${fMode === 'payment' ? 'active' : ''}"
            onclick="setFilesFilter('payment')">Kharch Receipts</button>
        </div>
        ${list.length
          ? `<div class="adm-list">${rows}</div>`
          : '<div class="empty-state">Abhi koi parchi ya receipt upload nahi hai.</div>'
        }
      </div>
    </div>
  `;
}

// Reusable 3-column square thumbnail strip with "+X See more"
function renderAttachedFilesStrip({ projectId, taskId = null, paymentId = null, defaultTitle = '', label = 'Parchi / Receipt', readOnly = false }) {
  const list = projectFilesFor(projectId, taskId, paymentId);
  const stripKey = `${projectId}_${taskId || 'none'}_${paymentId || 'none'}`;
  const isExpanded = Boolean(EXPANDED_ATT_STRIPS[stripKey]);
  const visibleList = isExpanded ? list : list.slice(0, 3);
  const extraCount = Math.max(0, list.length - visibleList.length);
  const canAdd = !readOnly && (typeof canEditProject !== 'function' || canEditProject(projectId));

  const squares = visibleList.map(f => `
    <button type="button" class="att-sq-card" onclick="openFileLightbox('${esc(f.file_id)}')">
      <div class="att-sq-img-wrap">
        <img src="${esc(f.file_url)}" alt="${esc(f.title || 'Photo')}" loading="lazy" />
      </div>
      <div class="att-sq-cap">${esc(f.title || 'Photo')}</div>
    </button>
  `).join('');

  return `
    <div class="att-strip">
      <div class="att-head">
        <span class="modal-lbl" style="margin:0;">📎 ${esc(label)} (${list.length})</span>
        ${canAdd ? `
          <button type="button" class="adm-save-btn"
            onclick="openFileUploadPicker({ projectId: '${esc(projectId)}', taskId: ${taskId ? `'${esc(taskId)}'` : 'null'}, paymentId: ${paymentId ? `'${esc(paymentId)}'` : 'null'}, defaultTitle: '${esc(defaultTitle)}' })">+ Photo jodein</button>
        ` : ''}
      </div>
      ${visibleList.length ? `<div class="att-sq-grid">${squares}</div>` : ''}
      ${extraCount > 0 ? `
        <button type="button" class="att-more-btn" onclick="toggleAttStripExpand('${esc(stripKey)}')">+${extraCount} See more</button>
      ` : (isExpanded && list.length > 3 ? `
        <button type="button" class="att-more-btn" onclick="toggleAttStripExpand('${esc(stripKey)}')">Kam dikhayein</button>
      ` : '')}
    </div>
  `;
}

// ==========================================================
// GLOBAL FILES TAB (Clean Square Gallery + Mandatory Project Assignment)
// ==========================================================
const GLOBAL_FILES_STATE = {
  query: '',
  projectFilter: 'all',
  linkFilter: 'all' // 'all' | 'task' | 'payment' | 'general'
};

function setGlobalFilesFilter(key, val) {
  GLOBAL_FILES_STATE[key] = val;
  if (key === 'query') {
    const mount = document.getElementById('globalFilesMount');
    if (mount) mount.innerHTML = renderGlobalFilesGridHtml();
  } else {
    renderHomeView();
  }
}

function visibleFilesList() {
  const all = Array.isArray(APP.files) ? APP.files : [];
  if (typeof isLimitedUser === 'function' && isLimitedUser()) {
    const map = typeof allowedProjectMap === 'function' ? allowedProjectMap() : {};
    return all.filter(f => Boolean(map[f.project_id]));
  }
  return all;
}

function renderGlobalFilesGridHtml() {
  const visFiles = visibleFilesList();
  const prjMap = {};
  (APP.projects || []).forEach(p => { prjMap[p.project_id] = p.naam; });
  const taskMap = {};
  (APP.tasks || []).forEach(t => { taskMap[t.task_id] = t.kaam; });

  const q = GLOBAL_FILES_STATE.query.trim().toLowerCase();
  const pf = GLOBAL_FILES_STATE.projectFilter;
  const lf = GLOBAL_FILES_STATE.linkFilter;

  const filtered = visFiles.filter(f => {
    if (pf !== 'all' && f.project_id !== pf) return false;
    if (lf === 'task' && !f.task_id) return false;
    if (lf === 'payment' && !f.payment_id) return false;
    if (lf === 'general' && (f.task_id || f.payment_id)) return false;
    if (!q) return true;
    const hay = [
      f.title,
      prjMap[f.project_id],
      f.task_id ? taskMap[f.task_id] : ''
    ].filter(Boolean).join(' ').toLowerCase();
    return hay.includes(q);
  });

  if (!filtered.length) {
    return '<div class="empty-state">Koi file nahi mili — upar "+ File" se upload karein.</div>';
  }

  const cardsHtml = filtered.map(f => {
    const pName = prjMap[f.project_id] || f.project_id || 'Project';
    const rawTitle = String(f.title || 'File').trim();
    return `
      <div class="gf-sq-card" title="${esc(rawTitle + ' · ' + pName)}" onclick="openGlobalFileInspectModal('${esc(f.file_id)}')">
        <div class="gf-sq-box">
          <img src="${esc(f.file_url)}" alt="${esc(rawTitle)}" loading="lazy" />
        </div>
        <div class="gf-sq-title">${esc(rawTitle)}</div>
      </div>
    `;
  }).join('');

  return `<div class="gfiles-grid">${cardsHtml}</div>`;
}

function renderHomeFilesHtml() {
  const visFiles = visibleFilesList();
  const visPrjs = sortProjectsList(typeof visibleProjectsList === 'function' ? visibleProjectsList() : APP.projects);
  const lf = GLOBAL_FILES_STATE.linkFilter;

  const prjOpts = visPrjs.map(p =>
    `<option value="${esc(p.project_id)}" ${GLOBAL_FILES_STATE.projectFilter === p.project_id ? 'selected' : ''}>${esc(p.naam)}</option>`
  ).join('');

  const chips = [
    { id: 'all', lbl: `All (${visFiles.length})` },
    { id: 'task', lbl: 'Kaam' },
    { id: 'payment', lbl: 'Hisaab' },
    { id: 'general', lbl: 'General' }
  ].map(c => `<button type="button" class="wt-sub-chip ${lf === c.id ? 'active' : ''}" onclick="setGlobalFilesFilter('linkFilter', '${c.id}')">${c.lbl}</button>`).join('');

  return `
    <div style="display:flex; gap:6px; align-items:center; margin-bottom:8px;">
      <select class="adm-sel" style="height:36px; max-width:165px; font-weight:500;" onchange="setGlobalFilesFilter('projectFilter', this.value)">
        <option value="all" ${GLOBAL_FILES_STATE.projectFilter === 'all' ? 'selected' : ''}>All Projects</option>
        ${prjOpts}
      </select>
      <input class="modal-inp adm-search" style="margin-bottom:0; flex:1; height:36px; font-size:0.82rem;" value="${esc(GLOBAL_FILES_STATE.query)}"
        oninput="setGlobalFilesFilter('query', this.value)" placeholder="File khojein..." />
    </div>

    <div class="wt-sub-bar" style="margin-bottom:10px;">${chips}</div>

    <div id="globalFilesMount">${renderGlobalFilesGridHtml()}</div>
  `;
}

function syncGlobalFileTargetDropdowns(selectedTaskId = '', selectedPayId = '') {
  const pid = document.getElementById('gfPrjSel')?.value || '';
  const tSel = document.getElementById('gfTaskSel');
  const pSel = document.getElementById('gfPaySel');
  if (tSel) {
    const tList = (APP.tasks || []).filter(t => t.project_id === pid && taskStage(t) !== 'Archive');
    tSel.innerHTML = `<option value="">-- Optional: Kaam chunein --</option>` +
      tList.map(t => `<option value="${esc(t.task_id)}" ${t.task_id === selectedTaskId ? 'selected' : ''}>${esc(t.kaam)}</option>`).join('');
  }
  if (pSel) {
    const taskMap = {};
    (APP.tasks || []).forEach(t => { taskMap[t.task_id] = t.kaam; });
    const pList = (APP.payments || []).filter(p => p.project_id === pid);
    pSel.innerHTML = `<option value="">-- Optional: Hisaab chunein --</option>` +
      pList.map(p => {
        const lbl = `${formatDayMon(p.paid_on) || ''} · ${formatINR(p.amount)}${p.task_id && taskMap[p.task_id] ? ' (' + taskMap[p.task_id] + ')' : ''}`;
        return `<option value="${esc(p.pay_id)}" ${p.pay_id === selectedPayId ? 'selected' : ''}>${esc(lbl)}</option>`;
      }).join('');
  }
}

function openGlobalFileUploadModal() {
  if (!requireOnlineAction()) return;
  const editablePrjs = sortProjectsList(typeof visibleProjectsList === 'function' ? visibleProjectsList() : APP.projects)
    .filter(p => typeof canEditProject !== 'function' || canEditProject(p.project_id));
  if (!editablePrjs.length) return showToast('Aapko file upload karne ki anumati nahi hai');

  const preselectedPid = (GLOBAL_FILES_STATE.projectFilter !== 'all' && editablePrjs.some(p => p.project_id === GLOBAL_FILES_STATE.projectFilter))
    ? GLOBAL_FILES_STATE.projectFilter
    : '';

  const prjOpts = `<option value="">-- Project Chunein (Zaroori) --</option>` + editablePrjs.map(p =>
    `<option value="${esc(p.project_id)}" ${p.project_id === preselectedPid ? 'selected' : ''}>${esc(p.naam)}</option>`
  ).join('');

  openModal(`
    <div class="inv-modal-head" style="margin-bottom:8px;">
      <h3 class="modal-title" style="margin:0;">Nayi File Jodein</h3>
      <button type="button" class="inv-modal-close" onclick="closeModal()">✕</button>
    </div>
    <label class="modal-lbl">Project Chunein (Zaroori) *</label>
    <select id="gfPrjSel" class="modal-sel" onchange="syncGlobalFileTargetDropdowns('', '')">${prjOpts}</select>
    <div class="paise-grid">
      <div>
        <label class="modal-lbl">Kaam (Optional)</label>
        <select id="gfTaskSel" class="modal-sel"></select>
      </div>
      <div>
        <label class="modal-lbl">Hisaab (Optional)</label>
        <select id="gfPaySel" class="modal-sel"></select>
      </div>
    </div>
    <div class="modal-actions">
      <button type="button" class="btn-ghost" onclick="closeModal()">Cancel</button>
      <button type="button" class="btn-primary" onclick="proceedGlobalFileUpload()">Photo Chunein ›</button>
    </div>
  `);
  syncGlobalFileTargetDropdowns('', '');
}

function proceedGlobalFileUpload() {
  const pid = (document.getElementById('gfPrjSel')?.value || '').trim();
  if (!pid) return showToast('Pehle Project chunna zaroori hai');
  const tid = document.getElementById('gfTaskSel')?.value || null;
  const payId = document.getElementById('gfPaySel')?.value || null;
  closeModal();
  if (typeof openFileUploadPicker === 'function') {
    openFileUploadPicker({
      projectId: pid,
      taskId: tid,
      paymentId: payId,
      onDone: () => renderHomeView()
    });
  }
}

let _gfZoomScale = 1;
let _gfPanX = 0;
let _gfPanY = 0;
let _gfPinchStartDist = 0;
let _gfPinchStartScale = 1;
let _gfLastTapMs = 0;
let _gfDragStart = null;

function _applyGfImageTransform() {
  const img = document.getElementById('gfFocusImg');
  if (!img) return;
  if (_gfZoomScale <= 1) {
    _gfZoomScale = 1;
    _gfPanX = 0;
    _gfPanY = 0;
  }
  img.style.transform = `translate(${_gfPanX}px, ${_gfPanY}px) scale(${_gfZoomScale})`;
}

function toggleGfDoubleTapZoom(ev) {
  if (ev) ev.preventDefault();
  _gfZoomScale = _gfZoomScale > 1.1 ? 1 : 2.4;
  if (_gfZoomScale === 1) {
    _gfPanX = 0;
    _gfPanY = 0;
  }
  _applyGfImageTransform();
}

function bindGfInteractiveZoom() {
  const stage = document.getElementById('gfZoomStage');
  if (!stage) return;

  stage.ondblclick = e => toggleGfDoubleTapZoom(e);

  stage.ontouchstart = e => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      _gfPinchStartDist = Math.hypot(dx, dy) || 1;
      _gfPinchStartScale = _gfZoomScale;
    } else if (e.touches.length === 1) {
      const now = Date.now();
      if (now - _gfLastTapMs < 280) {
        toggleGfDoubleTapZoom(e);
        _gfLastTapMs = 0;
        return;
      }
      _gfLastTapMs = now;
      if (_gfZoomScale > 1) {
        _gfDragStart = {
          x: e.touches[0].clientX - _gfPanX,
          y: e.touches[0].clientY - _gfPanY
        };
      }
    }
  };

  stage.ontouchmove = e => {
    if (e.touches.length === 2) {
      e.preventDefault();
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy) || 1;
      _gfZoomScale = Math.min(4, Math.max(1, _gfPinchStartScale * (dist / _gfPinchStartDist)));
      _applyGfImageTransform();
    } else if (e.touches.length === 1 && _gfDragStart && _gfZoomScale > 1) {
      e.preventDefault();
      _gfPanX = e.touches[0].clientX - _gfDragStart.x;
      _gfPanY = e.touches[0].clientY - _gfDragStart.y;
      _applyGfImageTransform();
    }
  };

  stage.ontouchend = () => {
    _gfDragStart = null;
  };
}

async function downloadOrShareGlobalFile(fileId, mode) {
  const f = (APP.files || []).find(x => x.file_id === fileId);
  if (!f || !f.file_url) return;
  const cleanName = String(f.title || 'Vivah_File').replace(/[^a-zA-Z0-9ऀ-ॿ_-]+/g, '_') + '.jpg';

  try {
    const resp = await fetch(f.file_url);
    const blob = await resp.blob();
    if (mode === 'share' && navigator.share && navigator.canShare) {
      const fileObj = new File([blob], cleanName, { type: blob.type || 'image/jpeg' });
      if (navigator.canShare({ files: [fileObj] })) {
        await navigator.share({ files: [fileObj], title: f.title || 'Vivah 2027' });
        return;
      }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = cleanName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    showToast('File download ho gayi');
  } catch (e) {
    window.open(f.file_url, '_blank', 'noopener');
  }
}

function openFileExactLocation(fileId) {
  const f = (APP.files || []).find(x => x.file_id === fileId);
  if (!f) return;
  closeModal();

  if (f.payment_id) {
    const pay = (APP.payments || []).find(p => p.pay_id === f.payment_id);
    const pid = (pay && pay.project_id) || f.project_id;
    if (pid && typeof openProject === 'function') {
      openProject(pid, 'hisaab');
    }
    if (typeof openPaymentDetailModal === 'function') {
      setTimeout(() => openPaymentDetailModal(f.payment_id), 80);
    }
    return;
  }

  if (f.task_id) {
    const tsk = (APP.tasks || []).find(t => t.task_id === f.task_id);
    const pid = (tsk && tsk.project_id) || f.project_id;
    if (pid && typeof openTaskPage === 'function') {
      openTaskPage(pid, f.task_id, false);
      return;
    }
  }

  if (f.project_id && typeof openProject === 'function') {
    openProject(f.project_id, 'files');
  }
}

function toggleGfArrangeDrawer() {
  const box = document.getElementById('gfArrangeDrawer');
  if (box) box.classList.toggle('hidden');
}

function openGlobalFileInspectModal(fileId) {
  const f = (APP.files || []).find(x => x.file_id === fileId);
  if (!f) return;
  _gfZoomScale = 1;
  _gfPanX = 0;
  _gfPanY = 0;

  const canEdit = typeof canEditProject === 'function' ? canEditProject(f.project_id) : true;
  const prj = (APP.projects || []).find(p => p.project_id === f.project_id);
  const prjName = (prj && prj.naam) || f.project_id || 'Project';
  const tsk = f.task_id ? (APP.tasks || []).find(t => t.task_id === f.task_id) : null;
  const pay = f.payment_id ? (APP.payments || []).find(p => p.pay_id === f.payment_id) : null;

  let activeLinkChip = '';
  let locationSubLbl = 'Project Files';
  if (pay) {
    activeLinkChip = `<span class="gf-active-tag gf-tag-hisaab">Hisaab · ${formatINR(pay.amount)}</span>`;
    locationSubLbl = `Hisaab (${formatINR(pay.amount)})`;
  } else if (tsk) {
    activeLinkChip = `<span class="gf-active-tag gf-tag-kaam">Kaam · ${esc(tsk.kaam)}</span>`;
    locationSubLbl = `Kaam (${tsk.kaam})`;
  }

  const editablePrjs = sortProjectsList(typeof visibleProjectsList === 'function' ? visibleProjectsList() : APP.projects)
    .filter(p => typeof canEditProject !== 'function' || canEditProject(p.project_id));
  const prjOpts = editablePrjs.map(p =>
    `<option value="${esc(p.project_id)}" ${p.project_id === f.project_id ? 'selected' : ''}>${esc(p.naam)}</option>`
  ).join('');

  const dlSvg = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>`;
  const shareSvg = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"></circle><circle cx="6" cy="12" r="3"></circle><circle cx="18" cy="19" r="3"></circle><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line></svg>`;
  const editSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"></path><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"></path></svg>`;

  openModal(`
    <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:8px;">
      <div style="display:flex; align-items:center; gap:6px;">
        <button type="button" class="gf-ic-btn" title="Download" onclick="downloadOrShareGlobalFile('${esc(f.file_id)}', 'download')">${dlSvg}</button>
        <button type="button" class="gf-ic-btn" title="Share" onclick="downloadOrShareGlobalFile('${esc(f.file_id)}', 'share')">${shareSvg}</button>
        ${canEdit ? `<button type="button" class="gf-ic-btn" title="Arrange / Edit" onclick="toggleGfArrangeDrawer()">${editSvg}</button>` : ''}
      </div>
      <span style="font-size:0.68rem; color:var(--muted);">Double-tap / Pinch to Zoom</span>
      <button type="button" class="inv-modal-close" onclick="closeModal()">✕</button>
    </div>

    <div id="gfZoomStage" class="gf-focus-stage">
      <img id="gfFocusImg" src="${esc(f.file_url)}" alt="${esc(f.title || 'File')}" />
    </div>

    <div style="margin-top:9px; display:flex; flex-direction:column; gap:5px;">
      <div style="font-size:0.9rem; font-weight:600; color:var(--ink); line-height:1.3;">${esc(f.title || 'File')}</div>
      <div style="display:flex; flex-wrap:wrap; align-items:center; gap:5px;">
        <span class="gf-active-tag gf-tag-prj">${esc(prjName)}</span>
        ${activeLinkChip}
      </div>
      <button type="button" class="gf-loc-btn" onclick="openFileExactLocation('${esc(f.file_id)}')">
        <span>Open File Location · ${esc(locationSubLbl)}</span>
        <span>›</span>
      </button>
    </div>

    ${canEdit ? `
      <div id="gfArrangeDrawer" class="hidden" style="margin-top:10px; padding-top:10px; border-top:1px solid var(--line);">
        <label class="modal-lbl">File Title</label>
        <input id="gfEditTitle" class="modal-inp" value="${esc(f.title || '')}" />
        <label class="modal-lbl">Project *</label>
        <select id="gfPrjSel" class="modal-sel" onchange="syncGlobalFileTargetDropdowns('', '')">${prjOpts}</select>
        <div class="paise-grid">
          <div>
            <label class="modal-lbl">Kaam</label>
            <select id="gfTaskSel" class="modal-sel"></select>
          </div>
          <div>
            <label class="modal-lbl">Hisaab</label>
            <select id="gfPaySel" class="modal-sel"></select>
          </div>
        </div>
        <div class="modal-actions" style="margin-top:6px;">
          <button type="button" class="btn-ghost" onclick="toggleGfArrangeDrawer()">Cancel</button>
          <button id="saveGfReassignBtn" type="button" class="btn-primary" onclick="saveGlobalFileReassign('${esc(f.file_id)}')">Save</button>
        </div>
      </div>
    ` : ''}
  `);

  bindGfInteractiveZoom();
  if (canEdit) syncGlobalFileTargetDropdowns(f.task_id || '', f.payment_id || '');
}

async function saveGlobalFileReassign(fileId) {
  if (!requireOnlineAction()) return;
  const f = (APP.files || []).find(x => x.file_id === fileId);
  if (!f) return;
  const title = (document.getElementById('gfEditTitle')?.value || '').trim() || f.title;
  const project_id = (document.getElementById('gfPrjSel')?.value || '').trim();
  if (!project_id) return showToast('Project chunna zaroori hai');
  const task_id = document.getElementById('gfTaskSel')?.value || null;
  const payment_id = document.getElementById('gfPaySel')?.value || null;

  const btn = document.getElementById('saveGfReassignBtn');
  setBtnBusy(btn, true, 'Save...');
  const { error } = await sb.from('project_files')
    .update({ title, project_id, task_id, payment_id })
    .eq('file_id', fileId);
  setBtnBusy(btn, false);
  if (error) return showToast('Save fail: ' + (error.message || 'error'));

  Object.assign(f, { title, project_id, task_id, payment_id });
  if (typeof saveCache === 'function') saveCache();
  showToast('Saved');
  openGlobalFileInspectModal(fileId);
}
