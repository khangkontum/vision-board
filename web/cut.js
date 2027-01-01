// The scissors table. Tap a thing: a small model running in this browser finds its outline. Drag: cut by hand.
import { el, sound, calm } from '/board.js';
import { vi } from '/core.js';
const CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm';
let ready; // one model for the whole visit
const told = new Set(); const tell = (done, all) => told.forEach(f => f(done, all));
async function bytes(url, on) { const r = await fetch(url); if (!r.ok) throw new Error(url); const all = 6227884, rd = r.body.getReader(), b = []; let n = 0; for (; ;) { const { done, value } = await rd.read(); if (done) break; b.push(value); n += value.length; on(n, all); } const o = new Uint8Array(n); let i = 0; for (const c of b) { o.set(c, i); i += c.length; } return o; }
export function sharpen() {
  return ready ||= (async () => {
    const [{ FilesetResolver, InteractiveSegmenter }, model] = await Promise.all([import('/m/vision_bundle.mjs'), bytes('/m/magic.tflite', tell)]);
    const make = async base => InteractiveSegmenter.createFromOptions(await FilesetResolver.forVisionTasks(base), { baseOptions: { modelAssetBuffer: model.slice(), delegate: 'CPU' }, outputCategoryMask: false, outputConfidenceMasks: true });
    try { return await make(CDN); } catch (e) { console.warn('own copy', e); return make('/m'); }
  })().catch(e => { ready = null; throw e; });
}

// Opens the table on a picture; resolves {canvas,x,y,w,h} (box as fractions of the picture) or null.
export function cutOut(img, guess) {
  return new Promise(resolve => {
    const k = Math.min(1, 1400 / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height)), w = Math.round((img.naturalWidth || img.width) * k), h = Math.round((img.naturalHeight || img.height) * k);
    const base = el('canvas'); base.width = w; base.height = h; base.getContext('2d').drawImage(img, 0, 0, w, h);
    const view = el('canvas', { 'aria-label': vi('Ảnh để cắt', 'Picture to cut') }); view.width = w; view.height = h; const g = view.getContext('2d');
    const mask = el('canvas'); mask.width = w; mask.height = h; const mg = mask.getContext('2d', { willReadFrequently: true });
    let layers = [], path = null, raf = 0, rim = null, shut = false, busy = false;
    const small = el('small'), say = s => { small.textContent = s; };
    const undo = el('button', { class: 'btn pale', onclick: () => { layers.pop(); compose(); } }, vi('Bỏ vùng vừa chọn', 'Undo')), go = el('button', { class: 'btn red', onclick: () => finish() }, vi('Cắt ra', 'Cut it out'));
    const box = el('div', { id: 'cut', role: 'dialog', 'aria-modal': 'true', 'aria-label': vi('Cắt ảnh', 'Cut a picture') },
      el('div', { class: 'tip' }, vi('Chạm vào vật muốn cắt, hoặc kéo để tự cắt quanh nó', 'Tap the thing you want, or drag to cut around it'), small), el('button', { class: 'round x', 'aria-label': vi('Đóng', 'Close'), onclick: () => close(null) }, el('span', { html: '<svg class="ic" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>' })),
      el('div', { class: 'mat' }, view), el('div', { class: 'bar' }, undo, go));
    document.body.append(box);
    const close = v => { if (shut) return; shut = true; cancelAnimationFrame(raf); told.delete(prog); removeEventListener('resize', fit); removeEventListener('keydown', key, true); box.remove(); resolve(v); };
    const key = e => { if (e.key === 'Escape') { e.stopPropagation(); close(null); } else if (e.key === 'Enter' && layers.length && e.target.tagName !== 'BUTTON') finish(); else if ((e.metaKey || e.ctrlKey) && e.key === 'z') { e.preventDefault(); e.stopPropagation(); layers.pop(); compose(); } };
    addEventListener('keydown', key, true);
    const fit = () => { const m = box.querySelector('.mat'), s = Math.min((m.clientWidth - 20) / w, (m.clientHeight - 20) / h); view.style.width = w * s + 'px'; view.style.height = h * s + 'px'; }; fit(); addEventListener('resize', fit);
    const prog = (n, all) => { if (n < all) say(vi('Đang mài kéo thông minh… ', 'Sharpening the smart scissors… ') + Math.min(99, Math.round(n / all * 100)) + '% ' + vi('(kéo tay thì dùng được ngay)', '(cutting by hand works now)')); else say(vi('Sắp xong…', 'Nearly there…')); };
    told.add(prog); say(vi('Đang mài kéo thông minh…', 'Sharpening the smart scissors…'));
    sharpen().then(() => { say(vi('Chạm thêm để lấy thêm, chạm lại vào vùng sáng để bỏ', 'Tap more to add, tap a lit part to drop it')); if (guess && !shut && !layers.length && !path) tap(w / 2, h / 2, true); }, () => say(vi('Kéo thông minh không mở được, bạn cứ cắt bằng tay nhé', "Smart scissors didn't load. Cutting by hand still works")));

    // the chosen parts, as one mask with soft edges, and its rim for the moving dashes
    function compose() {
      mg.clearRect(0, 0, w, h); for (const l of layers) mg.drawImage(l, 0, 0); rim = null; undo.disabled = go.disabled = !layers.length;
      if (layers.length) { const q = el('canvas'), a = q.getContext('2d'), o = Math.max(2, Math.round(Math.max(w, h) / 260)); q.width = w; q.height = h; for (let i = 0; i < 16; i++) a.drawImage(mask, Math.cos(i * .3927) * o, Math.sin(i * .3927) * o); a.globalCompositeOperation = 'destination-out'; a.drawImage(mask, 0, 0); a.drawImage(mask, 0, 0); rim = q; }
    }
    const lit = el('canvas'); lit.width = w; lit.height = h; const lg = lit.getContext('2d'), ants = el('canvas'); ants.width = w; ants.height = h; const ag = ants.getContext('2d');
    const paint = t => {
      raf = requestAnimationFrame(paint); g.clearRect(0, 0, w, h); g.drawImage(base, 0, 0);
      if (layers.length) { g.fillStyle = '#120c08b8'; g.fillRect(0, 0, w, h); lg.globalCompositeOperation = 'source-over'; lg.clearRect(0, 0, w, h); lg.drawImage(mask, 0, 0); lg.globalCompositeOperation = 'source-in'; lg.drawImage(base, 0, 0); g.drawImage(lit, 0, 0);
        const s = Math.max(w, h) / 46; ag.globalCompositeOperation = 'source-over'; ag.clearRect(0, 0, w, h); ag.fillStyle = '#fff'; ag.fillRect(0, 0, w, h); ag.fillStyle = '#e0322b'; const f = calm ? 0 : t / 40 % (s * 2); for (let x = -h - s * 2 + f; x < w + s * 2; x += s * 2) { ag.beginPath(); ag.moveTo(x, h); ag.lineTo(x + s, h); ag.lineTo(x + s + h, 0); ag.lineTo(x + h, 0); ag.fill(); } ag.globalCompositeOperation = 'destination-in'; ag.drawImage(rim, 0, 0); g.drawImage(ants, 0, 0); }
      if (path) { g.beginPath(); path.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.lineJoin = g.lineCap = 'round'; g.strokeStyle = '#fff'; g.lineWidth = Math.max(w, h) / 160; g.stroke(); g.setLineDash([w / 70, w / 70]); g.strokeStyle = '#e0322b'; g.stroke(); g.setLineDash([]); }
    };
    compose(); raf = requestAnimationFrame(paint);

    const point = e => { const r = view.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * w, (e.clientY - r.top) / r.height * h]; };
    view.addEventListener('pointerdown', e => { if (path || e.button) return; view.setPointerCapture(e.pointerId); path = [point(e)]; path.at = [e.clientX, e.clientY]; path.far = 0; });
    view.addEventListener('pointermove', e => { if (!path) return; path.far = Math.max(path.far, Math.hypot(e.clientX - path.at[0], e.clientY - path.at[1])); for (const c of e.getCoalescedEvents?.() || [e]) path.push(point(c)); });
    view.addEventListener('pointercancel', () => path = null);
    view.addEventListener('pointerup', () => { const p = path; path = null; if (!p) return; if (p.far < 9) return tap(...p[0]); if (p.length > 4) lasso(p); });
    const lasso = p => { const c = el('canvas'); c.width = w; c.height = h; const a = c.getContext('2d'); a.filter = `blur(${Math.max(w, h) / 1100}px)`; a.beginPath(); p.forEach(([x, y], i) => i ? a.lineTo(x, y) : a.moveTo(x, y)); a.closePath(); a.fill(); layers.push(c); sound('snip'); compose(); };
    const alphaAt = (c, x, y) => c.getContext('2d').getImageData(clampi(x, w), clampi(y, h), 1, 1).data[3], clampi = (v, n) => Math.max(0, Math.min(n - 1, Math.round(v)));
    async function tap(x, y, guessing) {
      if (x < 0 || y < 0 || x > w || y > h || busy) return; for (let i = layers.length - 1; i >= 0; i--) if (alphaAt(layers[i], x, y) > 100) { layers.splice(i, 1); sound('snip'); return compose(); }
      busy = true; box.classList.add('busy');
      try {
        const s = await sharpen(); if (shut) return; await new Promise(r => setTimeout(r, 20)); let got = null;
        s.segment(base, { keypoint: { x: x / w, y: y / h } }, r => { const m = r.confidenceMasks[r.confidenceMasks.length - 1]; got = { d: m.getAsFloat32Array().slice(), w: m.width, h: m.height }; });
        const c = el('canvas'); c.width = got.w; c.height = got.h; const a = c.getContext('2d'), I = a.createImageData(got.w, got.h); let n = 0; for (let i = 0; i < got.d.length; i++) { const v = Math.max(0, Math.min(1, (got.d[i] - .35) / .3)), q = v * v * (3 - 2 * v); I.data[i * 4 + 3] = q * 255; n += q; }
        if (guessing && (layers.length || n < got.d.length * .01 || n > got.d.length * .85)) return; if (n < got.d.length * .0004) { say(vi('Chưa thấy vật nào ở đó, thử chạm chỗ khác hoặc kéo tay', 'Nothing found there. Try another spot, or cut by hand')); return; }
        a.putImageData(I, 0, 0); const f = el('canvas'); f.width = w; f.height = h; const b = f.getContext('2d'); b.imageSmoothingQuality = 'high'; b.drawImage(c, 0, 0, w, h); layers.push(f); sound('snip'); compose(); say(guessing ? vi('Đoán là vật này. Chạm vào vùng sáng để bỏ, chạm chỗ khác để chọn', 'My guess. Tap the lit part to drop it, tap elsewhere to choose') : vi('Chạm thêm để lấy thêm, chạm lại vào vùng sáng để bỏ', 'Tap more to add, tap a lit part to drop it'));
      } catch (e) { console.error(e); say(vi('Kéo thông minh bị kẹt, cắt bằng tay giúp nhé', 'The smart scissors jammed. Please cut by hand')); } finally { busy = false; box.classList.remove('busy'); }
    }
    function finish() {
      if (!layers.length) return; const d = mg.getImageData(0, 0, w, h).data; let x0 = w, y0 = h, x1 = -1, y1 = -1; for (let y = 0, i = 3; y < h; y++) for (let x = 0; x < w; x++, i += 4) if (d[i] > 60) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (x1 - x0 < 8 || y1 - y0 < 8) return say(vi('Vùng này nhỏ quá, chọn to hơn chút', 'That part is too small')); const c = el('canvas'); c.width = x1 - x0 + 1; c.height = y1 - y0 + 1; const a = c.getContext('2d'); a.drawImage(mask, -x0, -y0); a.globalCompositeOperation = 'source-in'; a.drawImage(base, -x0, -y0); sound('snip'); close({ canvas: c, x: x0 / w, y: y0 / h, w: c.width / w, h: c.height / h });
    }
    box.tabIndex = -1; box.focus({ preventScroll: true });
  });
}
