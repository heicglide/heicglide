/* HEIC Glide — shared in-browser image tool engine.
   Configure with data attributes on #tool:
   data-tool   = convert | compress | strip | pdf
   data-accept = accept attribute for the file input
   data-output = image/jpeg | image/png | image/webp (convert / strip)
   data-ext    = output extension (jpg, png, webp, pdf)
   All processing happens locally; files are never uploaded. */
(() => {
  const root = document.getElementById('tool');
  if (!root) return;
  const mode = root.dataset.tool || 'convert';
  const outType = root.dataset.output || 'image/jpeg';
  const outExt = root.dataset.ext || 'jpg';
  const input = root.querySelector('input[type=file]');
  const drop = root.querySelector('.tool-drop');
  const chooseBtn = root.querySelector('.tool-choose');
  const list = root.querySelector('.tool-list');
  const actions = root.querySelector('.tool-actions');
  const zipBtn = root.querySelector('.tool-zip');
  const clearBtn = root.querySelector('.tool-clear');
  const pdfBtn = root.querySelector('.tool-pdf');
  const qualityEl = root.querySelector('#tool-quality');
  const qualityOut = root.querySelector('#tool-quality-value');
  const widthEl = root.querySelector('#tool-maxwidth');
  input.accept = root.dataset.accept || 'image/*';

  let rows = [];
  const libs = {};
  function loadScript(key, src, global) {
    if (window[global]) return Promise.resolve(window[global]);
    if (!libs[key]) {
      libs[key] = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = src; s.async = true;
        s.onload = () => window[global] ? resolve(window[global]) : reject(new Error(key + ' unavailable'));
        s.onerror = () => reject(new Error(key + ' could not load'));
        document.head.appendChild(s);
      });
    }
    return libs[key];
  }
  const heic2any = () => loadScript('heic2any', 'https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js', 'heic2any');
  const jszip = () => loadScript('jszip', 'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js', 'JSZip');
  const jspdf = () => loadScript('jspdf', 'https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js', 'jspdf');

  const esc = (v) => String(v).replace(/[&<>'"]/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
  const isHeic = (f) => /\.(heic|heif)$/i.test(f.name) || /image\/(heic|heif)/i.test(f.type);
  const baseName = (n) => n.replace(/\.[^.]+$/, '');
  const size = (b) => b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(0) + ' KB' : (b / 1048576).toFixed(2) + ' MB';
  const uid = () => (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now() + Math.random());

  if (qualityEl && qualityOut) {
    const sync = () => { qualityOut.textContent = qualityEl.value + '%'; };
    qualityEl.addEventListener('input', sync); sync();
  }

  async function decode(file) {
    let blob = file;
    if (isHeic(file)) {
      const h = await heic2any();
      const r = await h({ blob: file, toType: 'image/png' });
      blob = Array.isArray(r) ? r[0] : r;
    }
    if ('createImageBitmap' in window) {
      try { return await createImageBitmap(blob, { imageOrientation: 'from-image' }); } catch (_) { /* fall through */ }
    }
    return await new Promise((resolve, reject) => {
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('This browser cannot read this image format')); };
      img.src = url;
    });
  }

  function draw(img, type, maxWidth) {
    let w = img.width, h = img.height;
    if (maxWidth && w > maxWidth) { h = Math.round(h * maxWidth / w); w = maxWidth; }
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    if (type === 'image/jpeg') { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h); }
    ctx.drawImage(img, 0, 0, w, h);
    return c;
  }

  const toBlob = (canvas, type, q) => new Promise((resolve, reject) =>
    canvas.toBlob((b) => b ? resolve(b) : reject(new Error('Export failed')), type, q));

  async function process(row) {
    row.busy = true; row.status = isHeic(row.file) ? 'Decoding HEIC locally…' : 'Reading image…'; render();
    try {
      const img = await decode(row.file);
      row.width = img.width; row.height = img.height;
      if (mode === 'pdf') {
        row.canvas = draw(img, 'image/jpeg', 2400);
        row.status = 'Ready for PDF (' + img.width + '×' + img.height + ')';
      } else {
        let type = outType, ext = outExt, q = 0.92, maxW = 0;
        if (mode === 'compress') {
          q = qualityEl ? Number(qualityEl.value) / 100 : 0.75;
          maxW = widthEl ? Number(widthEl.value) || 0 : 0;
        }
        if (mode === 'strip') {
          if (/png/i.test(row.file.type) || /\.png$/i.test(row.file.name)) { type = 'image/png'; ext = 'png'; }
          else if (/webp/i.test(row.file.type)) { type = 'image/webp'; ext = 'webp'; }
          else { type = 'image/jpeg'; ext = 'jpg'; }
          q = 0.95;
        }
        const blob = await toBlob(draw(img, type, maxW), type, q);
        row.blob = blob;
        row.url = URL.createObjectURL(blob);
        row.output = baseName(row.file.name) + (mode === 'strip' ? '-clean' : mode === 'compress' ? '-compressed' : '') + '.' + ext;
        const delta = row.file.size ? Math.round((1 - blob.size / row.file.size) * 100) : 0;
        row.status = size(row.file.size) + ' → ' + size(blob.size) +
          (mode === 'compress' ? (delta > 0 ? ' (' + delta + '% smaller)' : ' (already well compressed)') :
           mode === 'strip' ? ' · metadata removed' : ' · ready');
      }
      row.busy = false;
      if (window.trackHeicGlideEvent) window.trackHeicGlideEvent('tool_complete', { tool: root.dataset.name || mode, output_format: mode === 'pdf' ? 'pdf' : outExt });
    } catch (e) {
      console.error(e);
      row.busy = false; row.error = true;
      row.status = /cannot read/.test(e.message) ? 'Your browser cannot read this format. Try Chrome or Safari.' : 'Could not process this file. Try again.';
    }
    render();
  }

  function rowHtml(r) {
    const act = r.url
      ? `<a class="download-button" href="${r.url}" download="${esc(r.output)}">Download</a>`
      : `<button class="download-button" type="button" disabled>${r.busy ? 'Working…' : (r.error ? 'Error' : 'Ready')}</button>`;
    return `<div class="file-row"><span class="file-thumb" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="18" rx="3"/><path d="m7 16 3.5-4 2.3 2.2 1.7-1.8 2.5 3.6M8 7.5h4"/></svg></span><div class="file-meta"><div class="file-name" title="${esc(r.file.name)}">${esc(r.file.name)}</div><div class="file-status ${r.error ? 'error' : ''}">${esc(r.status)}</div></div>${mode === 'pdf' ? '' : act}</div>`;
  }

  function render() {
    list.innerHTML = rows.map(rowHtml).join('');
    const done = rows.filter((r) => r.blob || r.canvas);
    if (actions) actions.hidden = rows.length === 0;
    if (zipBtn) zipBtn.hidden = done.length < 2 || mode === 'pdf';
    if (pdfBtn) pdfBtn.disabled = done.length === 0 || rows.some((r) => r.busy);
  }

  function add(files) {
    Array.from(files).forEach((file) => {
      const row = { id: uid(), file, status: 'Waiting…', busy: false };
      rows.push(row);
      process(row);
    });
    render();
  }

  if (zipBtn) zipBtn.addEventListener('click', async () => {
    zipBtn.disabled = true; zipBtn.textContent = 'Building ZIP…';
    try {
      const Z = await jszip();
      const zip = new Z();
      const used = {};
      rows.filter((r) => r.blob).forEach((r) => {
        let n = r.output; let i = 1;
        while (used[n]) n = baseName(r.output) + '-' + (i++) + '.' + r.output.split('.').pop();
        used[n] = 1; zip.file(n, r.blob);
      });
      const blob = await zip.generateAsync({ type: 'blob' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = 'heicglide-' + (root.dataset.name || 'images') + '.zip';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    } catch (e) { console.error(e); alertInline('ZIP could not be created. Download files one by one.'); }
    zipBtn.disabled = false; zipBtn.textContent = 'Download all (ZIP)';
  });

  if (pdfBtn) pdfBtn.addEventListener('click', async () => {
    pdfBtn.disabled = true; const label = pdfBtn.textContent; pdfBtn.textContent = 'Building PDF…';
    try {
      const lib = await jspdf();
      const ready = rows.filter((r) => r.canvas);
      let doc;
      ready.forEach((r, i) => {
        const c = r.canvas; const portrait = c.height >= c.width;
        const orient = portrait ? 'p' : 'l';
        if (i === 0) doc = new lib.jsPDF({ orientation: orient, unit: 'pt', format: 'a4' });
        else doc.addPage('a4', orient);
        const pw = doc.internal.pageSize.getWidth(), ph = doc.internal.pageSize.getHeight(), m = 24;
        const s = Math.min((pw - 2 * m) / c.width, (ph - 2 * m) / c.height);
        const w = c.width * s, h = c.height * s;
        doc.addImage(c.toDataURL('image/jpeg', 0.9), 'JPEG', (pw - w) / 2, (ph - h) / 2, w, h);
      });
      doc.save('heicglide-photos.pdf');
      if (window.trackHeicGlideEvent) window.trackHeicGlideEvent('tool_complete', { tool: 'heic-to-pdf', output_format: 'pdf', pages: ready.length });
    } catch (e) { console.error(e); alertInline('PDF could not be created. Please try again.'); }
    pdfBtn.textContent = label; render();
  });

  function alertInline(msg) {
    const p = document.createElement('p'); p.className = 'tool-error'; p.textContent = msg;
    list.after(p); setTimeout(() => p.remove(), 6000);
  }

  if (clearBtn) clearBtn.addEventListener('click', () => { rows.forEach((r) => r.url && URL.revokeObjectURL(r.url)); rows = []; render(); });
  chooseBtn.addEventListener('click', (e) => { e.stopPropagation(); input.click(); });
  drop.addEventListener('click', () => input.click());
  drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } });
  input.addEventListener('change', () => { add(input.files); input.value = ''; });
  ['dragenter', 'dragover'].forEach((n) => drop.addEventListener(n, (e) => { e.preventDefault(); drop.classList.add('dragover'); }));
  ['dragleave', 'drop'].forEach((n) => drop.addEventListener(n, (e) => { e.preventDefault(); drop.classList.remove('dragover'); }));
  drop.addEventListener('drop', (e) => add(e.dataTransfer.files));
  render();
})();
