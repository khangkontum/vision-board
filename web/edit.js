import { W, hex, hue, dark, pickOf, SHAPES, COLORS, PHOTO_STYLES, TEXT_STYLES, CUT_STYLES, WALLS, BOARDS, PAD, STICKERS, DOODLES, FLAG_NAMES, clean, clamp, height, size, draw, back, picture, samePicture, paint, uid, vi, language, setLanguage, extra, fontsReady } from '/core.js';
import { Board, forget, loaded, el, calm, sound, isQuiet, setQuiet, confetti, mine, keep } from '/board.js';
import { lift, isPlain } from '/plain.js';
import { STARTERS, CUTS, cover } from '/demo.js';
const ic = d => el('span', { html: `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>` });
const I = { undo: '<path d="M4 9h10a6 6 0 0 1 0 12h-3M8 4 3.5 9 8 14"/>', cut: '<circle cx="6" cy="18" r="3"/><circle cx="18" cy="18" r="3"/><path d="M8 15.5 16 3M16 15.5 8 3"/>', look: '<path d="M4 5h9v9H4zM11 10l9 2-2.5 9-8.5-2.5 1-4"/>', color: '<path d="M12 3s7 7 7 12a7 7 0 0 1-14 0c0-5 7-12 7-12z"/>', up: '<path d="M4 15l8 5 8-5M4 11l8 5 8-5-8-5z"/>', bin: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"/>', flip: '<path d="M12 3v18M9 7l-6 11h6zM15 7l6 11h-6z"/>', pen: '<path d="M4 20l1-5L16 4l4 4L9 19z"/>', gear: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="3"/><circle cx="8" cy="17" r="3"/>' };

let doc, B, id, key, rev = 0, pub = false, share = '', sel = null, past = [], future = [], pen = null, view = { s: 1, x: 0, y: 0 };
let wall, zoomer, ring, pill, tray, nameBox, state, undoBtn, hint, sheetEl = null, toastEl = null;
const api = (path, o = {}) => fetch(`/api/b/${id}${path}`, { ...o, headers: { 'X-Key': key, ...o.headers } });
const json = b => ({ headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });

let fontsIn = false;
export async function open() {
  id = location.pathname.split('/')[2]; key = location.hash.slice(1) || mine().find(b => b.id === id)?.key || '';
  const r = /^[a-z2-7]{32}$/.test(key) ? await api('').catch(() => null) : null;
  if (!r?.ok) return loaded(), document.body.append(el('main', { class: 'home' }, el('h1', {}, vi('Chưa mở được bảng này', "This board won't open")), el('p', {}, r === null && key ? vi('Mạng đang trục trặc, tải lại trang thử nhé.', 'The connection failed. Reload the page.') : vi('Link sửa bị thiếu hoặc bảng đã bị xóa. Hỏi chủ bảng xin lại link sửa đầy đủ.', 'The edit link is incomplete, or the board was deleted.')), el('a', { class: 'btn red', href: '/', style: 'text-decoration:none' }, vi('Về trang đầu', 'Go to the start'))));
  const d = await r.json(); doc = clean(d.doc); rev = d.rev; pub = d.public; share = d.share; remember();
  build(); layout(); await B.set(doc, true); fontsReady().then(() => { fontsIn = true; }); layout(); after(); if (navigator.connection?.saveData !== true && doc.pieces.some(p => p.t === 'p')) setTimeout(() => import('/cut.js').then(m => m.sharpen()).catch(() => { }), 5000);
}
const remember = () => { forget(share); keep([{ id, key, share, name: doc.name }, ...mine().filter(b => b.id !== id)]); document.title = doc.name || vi('Bảng của tui', 'My board'); };

// ---- the page ----
function build() {
  zoomer = el('div', { id: 'zoom' }); wall = el('div', { id: 'wall' }, zoomer); B = new Board(zoomer); B.doc = doc; ring = el('div', { id: 'sel', hidden: true }); B.stage.append(ring);
  hint = el('div', { id: 'hint', hidden: doc.pieces.length > 0 }, vi('Thả ảnh vào đây, dán ảnh vừa chép,', 'Drop pictures here, paste a copied one,'), el('br'), vi('hoặc lấy đồ từ khay bên dưới', 'or take things from the tray below')); B.stage.append(hint);
  nameBox = el('input', { id: 'name', value: doc.name, maxlength: 80, placeholder: vi('Đặt tên bảng…', 'Name this board…'), 'aria-label': vi('Tên bảng', 'Board name'), oninput: () => { doc.name = nameBox.value; remember(); save(); }, onkeydown: e => e.key === 'Enter' && nameBox.blur() });
  state = el('span', { id: 'state', role: 'status' }); undoBtn = el('button', { class: 'round', 'aria-label': vi('Hoàn tác', 'Undo'), title: vi('Hoàn tác', 'Undo'), hidden: true, onclick: undo }, ic(I.undo));
  const top = el('header', { id: 'top' }, nameBox, undoBtn, state, el('button', { class: 'round', 'aria-label': vi('Chỉnh bảng', 'Board settings'), title: vi('Chỉnh bảng', 'Board settings'), onclick: settings }, ic(I.gear)), el('button', { class: 'btn red', onclick: shareSheet }, vi('Khoe', 'Share')));
  const inked = fn => async () => { if (!fontsIn) { wall.style.cursor = 'progress'; await fontsReady(); wall.style.cursor = ''; } fn(); }; // these trays are drawn in every font
  const tool = (name, svg, fn) => el('button', { onclick: fn, html: `<svg viewBox="0 0 58 62" aria-hidden="true">${svg}</svg>` }, name);
  tray = el('nav', { id: 'tray', 'aria-label': vi('Khay đồ nghề', 'Tools') },
    tool(vi('Ảnh', 'Photo'), '<g transform="rotate(-10 20 40)"><path d="M6 14h32v40H6z" fill="#fffdf8"/><path d="M9 17h26v27H9z" fill="#22a7c9"/></g><g transform="rotate(8 40 40)"><path d="M17 10h34v43H17z" fill="#fffdf8"/><path d="M20 13h28v30H20z" fill="#ffb04a"/><circle cx="40" cy="22" r="5" fill="#fff3b0"/><path d="M20 43V34l9-9 9 10 4-4 6 6v6z" fill="#1b6b60"/></g>', photos),
    tool(vi('Chữ', 'Words'), '<g transform="rotate(-9 16 32)"><path d="M3 14h24v34H3z" fill="#1d1a18"/><path d="M8 42l6-22h3l6 22h-4.5l-1.2-5h-4.6l-1.2 5z" fill="#fff"/></g><g transform="rotate(7 42 34)"><path d="M28 12h27v38H28z" fill="#e0322b"/><text x="41.5" y="40" text-anchor="middle" font-family="Playfair Display,serif" font-style="italic" font-weight="800" font-size="31" fill="#fff">b</text></g>', inked(() => words())),
    tool(vi('Đồ dán', 'Stickers'), '<path d="M20 58 31 30l14 5z" fill="#ffc629"/><circle cx="27" cy="28" r="23" fill="#ffb3cd"/><circle cx="27" cy="28" r="14" fill="#fffdf8"/><circle cx="27" cy="28" r="10.5" fill="#8c5a2c"/><path d="M27 51h26l-2-4 2-4-2-4H43c-4 7-9 11-16 12z" fill="#ff8fb5"/>', inked(stickers)),
    tool(vi('Bút', 'Pen'), '<g transform="rotate(24 30 32)"><path d="M22 8h16v34H22z" fill="#1463ff"/><path d="M22 8h16v9H22z" fill="#0b3ba6"/><path d="M22 42h16l-5 10h-6z" fill="#f4e6bd"/><path d="M27 52h6l-3 7z" fill="#1463ff"/></g>', penMode),
    tool(vi('Xếp hộ', 'Shuffle'), '<g transform="rotate(-12 29 34)"><rect x="9" y="14" width="40" height="40" rx="9" fill="#fffdf8"/><path d="M9 45a9 9 0 0 0 9 9h22a9 9 0 0 0 9-9v-5H9z" fill="#e5d9c6"/><g fill="#e0322b"><circle cx="19" cy="24" r="4"/><circle cx="39" cy="24" r="4"/><circle cx="29" cy="33" r="4"/><circle cx="19" cy="42" r="4"/><circle cx="39" cy="42" r="4"/></g></g>', dice));
  pill = el('div', { id: 'pill', hidden: true, role: 'toolbar' }); document.body.append(wall, top, tray, pill);
  addEventListener('resize', layout); new ResizeObserver(layout).observe(tray); pointers(); keys(); drops();
  addEventListener('beforeunload', e => { if (waiting.size || dirty) e.preventDefault(); });
  addEventListener('pagehide', () => { if (dirty) push(true); });
}
function layout() { const t = Math.max(60, document.getElementById('top').offsetHeight + 8), b = tray.offsetHeight + 8; B.fit(10, t, innerWidth - 20, innerHeight - t - b); overlay(); }
function after(grab) { hint.hidden = doc.pieces.length > 0; undoBtn.hidden = !past.length; if (sel && !doc.pieces.includes(sel)) sel = null; if (!grab) B.sync(); overlay(); }
const mark = () => { past.push(JSON.stringify(doc)); if (past.length > 80) past.shift(); future = []; };
function change(fn, entrance) { mark(); fn(); B.sync(entrance); after(); save(); }
function jump(from, to) { if (!from.length) return; closeStrip(); to.push(JSON.stringify(doc)); const k = sel?.i, h = height(doc); doc = clean(JSON.parse(from.pop())); nameBox.value = doc.name; sel = doc.pieces.find(p => p.i === k) || null; B.doc = doc; if (height(doc) !== h) layout(); document.body.style.setProperty('--wall', pickOf(WALLS, doc.wall)); B.ground(); after(); save(); }
const undo = () => jump(past, future), redo = () => jump(future, past);

function toast(text, ...acts) { toastEl?.remove(); const t = toastEl = el('div', { id: 'toast', role: 'status' }, el('span', { style: 'padding:6px 8px 6px 0' }, text), acts.map(([n, f]) => el('button', { onclick: () => { t.remove(); f(); } }, n))); document.body.append(t); clearTimeout(toast.t); toast.t = setTimeout(() => t.remove(), acts.length ? 7000 : 3600); }

// ---- saving ----
let dirty = false, timer = 0, sending = false, stuck = false; const waiting = new Map();
const wire = () => ({ ...doc, pieces: doc.pieces.filter(p => !p.src?.startsWith('blob:')) });
function save() { dirty = true; clearTimeout(timer); timer = setTimeout(push, 700); }
async function push(leaving) {
  if (sending || stuck) return; sending = true; dirty = false; state.textContent = vi('Đang lưu…', 'Saving…'); const body = JSON.stringify({ doc: wire(), rev });
  try {
    const r = await api('', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body, keepalive: leaving === true && body.length < 60000 });
    if (r.status === 409) { stuck = true; state.textContent = ''; toastForever(); } else if (!r.ok) throw r.status; else { rev = (await r.json()).rev; state.textContent = waiting.size ? vi('Đang tải ảnh lên…', 'Uploading pictures…') : vi('Đã lưu', 'Saved'); if (pub) { clearTimeout(push.t); push.t = setTimeout(thumb, 4000); } }
  } catch { dirty = true; state.textContent = vi('Chưa lưu được, đang thử lại…', 'Not saved yet, retrying…'); clearTimeout(timer); timer = setTimeout(push, 4000); }
  sending = false; if (dirty && !stuck) { clearTimeout(timer); timer = setTimeout(push, 900); }
}
function toastForever() { toast(vi('Bảng này vừa được sửa ở máy khác.', 'This board was changed on another device.'), [vi('Lấy bản kia', 'Take that one'), () => { dirty = false; waiting.clear(); location.reload(); }], [vi('Giữ bản này', 'Keep this one'), async () => { const r = await api('').catch(() => null); if (!r?.ok) return toastForever(); rev = (await r.json()).rev; stuck = false; save(); }]); clearTimeout(toast.t); }
let busy = 0; const line = [];
function upload(url, blob) { waiting.set(url, blob); line.push(url); state.textContent = vi('Đang tải ảnh lên…', 'Uploading pictures…'); pump(); }
async function pump() {
  while (busy < 3 && line.length) {
    const url = line.shift(), blob = waiting.get(url); busy++;
    (async () => {
      for (let n = 0; ; n++) {
        try { const r = await api('/img', { method: 'POST', headers: { 'Content-Type': blob.type }, body: blob }); if (r.status === 507) { toast(vi('Bảng này hết chỗ chứa ảnh rồi. Gỡ bớt ảnh hoặc làm bảng mới nhé.', 'This board has no room for more pictures.')); break; } if (!r.ok) throw r.status;
          const { src } = await r.json(); samePicture(url, src); const sw = t => t.replaceAll(url, src); past = past.map(sw); future = future.map(sw); for (const p of doc.pieces) if (p.src === url) { p.src = src; const e = B.els.get(p.i); if (e) { if (e.src === url) e.src = src; e.sig = JSON.stringify({ ...p, x: 0, y: 0, r: 0 }); } } break; }
        catch { if (n > 4) { toast(vi('Một ảnh chưa tải lên được, sẽ mất khi đóng trang.', "A picture didn't upload and will be lost when you leave."), [vi('Thử lại', 'Retry'), () => upload(url, blob)]); break; } await new Promise(r => setTimeout(r, 1500 * (n + 1))); }
      }
      waiting.delete(url); busy--; save(); pump();
    })();
  }
}

// ---- pictures coming in ----
async function shrink(blob) { // smaller, upright, without the place and camera data a phone writes into photos
  const m = await createImageBitmap(blob, { imageOrientation: 'from-image' }), k = Math.min(1, 1400 / Math.max(m.width, m.height)), c = el('canvas'); c.width = Math.max(1, Math.round(m.width * k)); c.height = Math.max(1, Math.round(m.height * k)); const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(m, 0, 0, c.width, c.height); m.close?.();
  let clear = 0; if (!/jpe?g/.test(blob.type)) { const d = g.getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 400) if (d[i] < 30) clear++; clear = clear / (d.length / 400) > .03; }
  return { ...(await pack(c, clear)), ar: c.width / c.height, clear };
}
async function pack(c, clear) { const to = (t, q) => new Promise(r => c.toBlob(r, t, q)); let b = await to('image/webp', .85); if (b?.type !== 'image/webp') b = clear ? await to('image/png') : await to('image/jpeg', .86); return { blob: b, url: URL.createObjectURL(b) }; }
function spot(w, h) { const H = height(doc), L = doc.pieces.filter(p => p.t !== 'k'); let best = [W / 2, H / 2], top = -1; for (let n = 0; n < 40; n++) { const x = w * .42 + Math.random() * (W - w * .84), y = h * .42 + Math.random() * Math.max(1, H - h * .84), d = Math.min(99, ...L.map(p => Math.hypot(p.x - x, p.y - y))) - Math.hypot(x - 50, y - H / 2) * .22; if (d > top) { top = d; best = [x, y]; } } return best; }
const tilt = (n = 5) => +(Math.random() * n * 2 - n).toFixed(1);
function photoPiece(src, ar, at, clear) { const many = doc.pieces.filter(p => p.t === 'p').length, a = (many > 14 ? 15 : many > 6 ? 20 : 25) * (height(doc) < 80 ? 1 : 1.35), w = a * Math.sqrt(ar) * .95, h = w / ar, [x, y] = at || spot(w, h); return { i: uid(), t: clear ? 'c' : 'p', src, x, y, w, h, r: tilt(), c: 0, st: clear ? 'sticker' : ['torn', 'torn', 'pol', 'edge'][Math.random() * 4 | 0], ...(clear ? {} : { crop: [0, 0, 1, 1] }) }; }
function lay(p) { if (p.t === 'p') { const n = doc.pieces.findLastIndex(q => q.t === 'p' || q.k === 'sheet' || q.k === 'sun'); doc.pieces.splice(n + 1, 0, p); } else if (p.k === 'sheet' || p.k === 'sun') doc.pieces.unshift(p); else doc.pieces.push(p); }
async function addBlobs(blobs, at) {
  if (blobs.length === 1 && !addBlobs.asPicture) { const b = await import('/pack.js').then(m => m.unpack(blobs[0])).catch(() => null); if (b) { const one = [blobs[0]]; toast(vi('Trong ảnh này có cả một bảng', 'There is a whole board inside this picture'), [vi('Mở bảng đó', 'Open it'), () => openBoard(b)], [vi('Chỉ lấy ảnh', 'Just the picture'), async () => { addBlobs.asPicture = true; try { await addBlobs(one, at); } finally { addBlobs.asPicture = false; } }]); return clearTimeout(toast.t); } }
  blobs = [...blobs].filter(b => /^image\//.test(b.type) || /\.(hei[cf]|jpe?g|png|webp|gif|avif)$/i.test(b.name || '')); if (!blobs.length) return; if (blobs.length > 40) { blobs = blobs.slice(0, 40); toast(vi('Mỗi lần tối đa 40 ảnh nhé', 'Up to 40 pictures at a time')); } let bad = 0, n = 0; const plain = []; mark();
  for (const b of blobs) { let s; try { s = await shrink(b); } catch { bad++; continue; } const p = photoPiece(s.url, s.ar, at && [at[0] + n * 3, at[1] + n * 2], s.clear); lay(p); n++; B.sync(true); hint.hidden = true; sound('stick'); upload(s.url, s.blob); if (blobs.length === 1) sel = p; if (p.t === 'p') { const m = await picture(s.url); if (isPlain(m) && lift(m)) plain.push(p.i); } }
  if (!n) past.pop(); after(); if (n) save(); if (bad) toast(vi(`${bad} ảnh không đọc được. Nếu là ảnh HEIC, đổi sang JPG rồi thử lại.`, `${bad} could not be read. If HEIC, save as JPG first.`));
  else if (plain.length) toast(plain.length > 1 ? vi(`${plain.length} ảnh có nền trơn`, `${plain.length} pictures have a plain background`) : vi('Ảnh này nền trơn', 'This one has a plain background'), [vi('Bỏ nền luôn', 'Remove it'), async () => { mark(); let k = 0; for (const i of plain) { const p = doc.pieces.find(q => q.i === i), r = p && lift(await picture(p.src)); if (r) { await swap(p, r); k++; } } if (!k) past.pop(); else sound('snip'); after(); save(); }]);
  else if (n && !tip.cut) { tip.cut = 1; setTimeout(() => document.getElementById('cut') || toast(vi('Mẹo: bấm hai lần vào ảnh để tách vật bên trong', 'Tip: double-tap a picture to cut something out of it')), 900); }
  import('/cut.js').then(m => m.sharpen()).catch(() => { });
}
const tip = {};
async function addLink(url, at) {
  if (/^data:image\/(png|jpeg|webp|gif);base64,/.test(url)) { const [h, d] = url.split(','), s = atob(d); return addBlobs([new Blob([Uint8Array.from(s, c => c.charCodeAt(0))], { type: h.slice(5, h.indexOf(';')) })], at); }
  toast(vi('Đang lấy ảnh…', 'Fetching the picture…')); const r = new URL(url, location.href).origin === location.origin ? await fetch(url).catch(() => null) : await api('/fetch', { method: 'POST', ...json({ url }) }).catch(() => null);
  if (!r?.ok) return toast(vi('Trang đó không cho lấy ảnh. Chép ảnh (chuột phải, Copy image) rồi dán vào đây.', "That site won't hand over the picture. Copy the image and paste it here.")); toastEl?.remove(); addBlobs([await r.blob()], at);
}
function drops() {
  const has = e => [...(e.dataTransfer?.types || [])].some(t => /Files|uri|html/.test(t)); let depth = 0;
  addEventListener('dragenter', e => { if (has(e)) { depth++; document.body.classList.add('dropping'); } }); addEventListener('dragleave', () => { if (--depth <= 0) { depth = 0; document.body.classList.remove('dropping'); } }); addEventListener('dragover', e => e.preventDefault());
  addEventListener('drop', e => { e.preventDefault(); depth = 0; document.body.classList.remove('dropping'); closeSheet(); const at = B.at(e.clientX, e.clientY).map((v, i) => clamp(v, 4, (i ? height(doc) : W) - 4)), d = e.dataTransfer; if (d.files.length) return addBlobs(d.files, at); const h = d.getData('text/html'), m = h && new DOMParser().parseFromString(h, 'text/html').querySelector('img')?.getAttribute('src'), l = d.getData('text/uri-list').split('\n')[0].trim(), u = /^(https?:|data:)/.test(m || '') ? m : l || m; if (u) addLink(u, at); });
  addEventListener('paste', e => { if (document.getElementById('cut')) return; const d = e.clipboardData, f = [...d.files]; if (f.length) { e.preventDefault(); closeSheet(); return addBlobs(f); } if (/INPUT|TEXTAREA/.test(e.target.tagName)) return; const s = d.getData('text/plain').trim(); if (!s) return; e.preventDefault(); if (/^https?:\/\/\S+$/.test(s)) addLink(s); else addText(s.slice(0, 300), 'hand', 1); });
}

// ---- choosing, moving, turning ----
function overlay() {
  if (!sel || pen || op || sheetEl) closeStrip(); if (!sel || pen) { ring.hidden = pill.hidden = true; return; } const [w, h] = size(sel), H = height(doc), s = ring.style, kind = sel.t === 'p' ? 'tr l rr t bb' : sel.t === 's' && STICKERS[sel.k].free ? 'tr l rr t bb' : 'tr', z = `${sel.i}|${kind}`;
  if (ring.z !== z) { closeStrip(); ring.z = z; ring.replaceChildren(...kind.split(' ').map(k => el('b', { class: k === 'tr' ? 'tr' : 'sd ' + k, 'data-h': k }))); fillPill(); }
  ring.hidden = false; s.left = sel.x + '%'; s.top = sel.y / H * 100 + '%'; s.width = w + 1.6 + '%'; s.height = (h + 1.6) / H * 100 + '%'; s.setProperty('--r', sel.r + 'deg');
  pill.hidden = !!op || !!sheetEl; if (pill.hidden) return; const r = ring.getBoundingClientRect(), q = pill.offsetWidth / 2, low = tray.getBoundingClientRect().top; let y = r.bottom + 26; if (y + 64 > low) y = r.top - 26 - 62; if (y < 62) y = Math.max(62, low - 76); pill.style.left = clamp(r.left + r.width / 2, q + 8, innerWidth - q - 8) + 'px'; pill.style.top = y + 'px';
}
// colours typed as a code: kept on this device, and found again in the board itself
const HEX = /^#[0-9a-f]{6}$/, typed = () => { let l = []; try { l = JSON.parse(localStorage.getItem('vb-hex')) || []; } catch { } return [...new Set([...(Array.isArray(l) ? l : []), ...doc.pieces.map(p => p.c), doc.bc, doc.wall].filter(c => typeof c === 'string' && HEX.test(c)))].slice(0, 12); };
const keepHex = c => { try { const l = JSON.parse(localStorage.getItem('vb-hex')) || []; localStorage.setItem('vb-hex', JSON.stringify([c, ...l.filter(x => x !== c)].slice(0, 12))); } catch { } };
// use(colour, first): called while the colour is being chosen, first only once per visit; done(): when it is settled
function code(now, use, done) {
  let first = true, last = ''; const set = c => { if (!c || c === last) return; last = c; use(c, first); first = false; well.value = c; }, end = () => { if (last) { keepHex(last); const c = last; last = ''; first = true; done?.(c); } };
  const well = el('input', { type: 'color', value: now, 'aria-label': vi('Chọn màu bất kỳ', 'Pick any color'), oninput: () => { set(well.value); text.value = well.value; }, onchange: end });
  const text = el('input', { type: 'text', value: now, placeholder: '#ffcc00', maxlength: 24, spellcheck: 'false', autocomplete: 'off', autocapitalize: 'off', 'aria-label': vi('Mã màu', 'Color code'), onfocus: () => text.select(), oninput: () => { const c = hex(text.value); text.classList.toggle('bad', !c && text.value.replace('#', '').length > 5); set(c); }, onchange: () => { const c = hex(text.value); if (c) { text.value = c; end(); } else { text.value = well.value; text.classList.remove('bad'); } }, onkeydown: e => { if (e.key === 'Enter') text.blur(); } });
  return el('span', { class: 'hex' }, well, text);
}
const sway = (fn, first) => { if (first) mark(); fn(); B.sync(); overlay(); undoBtn.hidden = false; save(); };

// a strip of choices over the piece: colours, edges or flags
let strip = null; const closeStrip = () => { strip?.remove(); strip = null; };
function choices(p, n, mk, is, set, name, lead) {
  const was = strip?.dataset.k === name; closeStrip(); if (was) return; strip = el('div', { id: 'strip', role: 'group', 'aria-label': name }); strip.dataset.k = name; const fill = () => strip.replaceChildren(...(lead ? lead(() => { if (strip) { fill(); } }) : []), ...Array.from({ length: n }, (_, i) => el('button', { 'aria-label': `${name} ${i + 1}`, 'aria-pressed': String(is(i)), class: is(i) ? 'on' : '', onclick: () => { change(() => set(i)); fillPill(); fill(); overlay(); sound('stick'); } }, mk(i))));
  fill(); document.body.append(strip); const r = pill.getBoundingClientRect(), y = r.top - strip.offsetHeight - 6, q = strip.offsetWidth / 2; strip.style.left = clamp(r.left + r.width / 2, q + 8, innerWidth - q - 8) + 'px'; strip.style.top = (y < 62 ? r.bottom + 6 : y) + 'px'; strip.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'center' });
}
const colors = p => choices(p, COLORS.length, i => el('i', { style: `background:${COLORS[i]}` }), i => typeof p.c === 'number' && p.c % COLORS.length === i, i => { p.c = i; }, vi('Màu', 'Color'), again => [code(hue(p.c), (c, first) => sway(() => { p.c = c; }, first), again), ...typed().map(c => el('button', { 'aria-label': c, title: c, class: p.c === c ? 'on' : '', onclick: () => { change(() => { p.c = c; }); again(); } }, el('i', { style: `background:${c}` })))]);
const edges = (p, L) => choices(p, L.length, i => thumbOf({ ...p, i: 'edge', x: 0, y: 0, r: 0, w: 12, h: 12 * clamp(p.h / p.w, .75, 1.3), crop: p.crop, st: L[i] }, 44, B.els.get(p.i)?.img), i => p.st === L[i], i => { p.st = L[i]; if (L[i] === 'line' && !p.c) p.c = 10; }, vi('Viền', 'Edge'));
function fillPill() {
  const b = (name, icon, fn, hot) => el('button', { onclick: fn, class: hot ? 'hot' : '' }, ic(icon), name), p = sel, L = [];
  if (p.t === 'p') L.push(b(vi('Tách vật', 'Cut out'), I.cut, () => cutOne(p), true), b(vi('Viền', 'Edge'), I.look, () => edges(p, PHOTO_STYLES)));
  if (p.t === 'c') L.push(b(vi('Viền', 'Edge'), I.look, () => edges(p, CUT_STYLES)), b(vi('Lật', 'Flip'), I.flip, () => change(() => { p.fl = p.fl ? 0 : 1; })), b(vi('Cắt tiếp', 'Cut more'), I.cut, () => scissors(p)));
  if (p.t === 'x') L.push(b(vi('Sửa chữ', 'Edit'), I.pen, () => words(p), true));
  if (STICKERS[p.k]?.holds) L.push(b(vi('Viết lên', 'Write on it'), I.pen, () => words(null, p), true));
  if (p.k === 'flag') L.push(b(vi('Nước', 'Country'), I.color, () => choices(p, FLAG_NAMES.length, i => thumbOf({ i: 'f', t: 's', k: 'flag', w: 9.6, h: 6.4, c: i }, 40), i => p.c % FLAG_NAMES.length === i, i => { p.c = i; }, vi('Nước', 'Country')))); else if ('xsk'.includes(p.t) || p.st === 'line') L.push(b(vi('Màu', 'Color'), I.color, () => colors(p)));
  L.push(b(vi('Lên / xuống', 'Front / back'), I.up, () => change(() => { const a = doc.pieces, n = a.indexOf(p), up = n < a.length - 1; a.splice(n, 1); up ? a.push(p) : a.unshift(p); toast(up ? vi('Đã đưa lên trên cùng', 'On top') : vi('Đã đưa xuống dưới cùng', 'At the bottom')); })), b(vi('Gỡ', 'Remove'), I.bin, () => fall(p)));
  pill.replaceChildren(...L);
}
function choose(p) { sel = p; overlay(); }
function fall(p) { const e = B.els.get(p.i); mark(); doc.pieces.splice(doc.pieces.indexOf(p), 1); B.els.delete(p.i); sel = null; if (e) { e.classList.add('held'); B.frame.classList.add('open'); const end = () => { e.remove(); if (!op) B.frame.classList.remove('open'); }; calm ? end() : e.animate([{ translate: '0 0', rotate: '0deg' }, { translate: `0 ${innerHeight}px`, rotate: (Math.random() < .5 ? -1 : 1) * 50 + 'deg', opacity: .6 }], { duration: 620, easing: 'cubic-bezier(.5,0,.9,.6)' }).finished.then(end, end); } sound('fall'); after(); save(); toast(vi('Đã gỡ xuống', 'Taken down'), [vi('Dán lại', 'Put back'), undo]); }

const inside = (q, p) => { const a = -p.r * Math.PI / 180, dx = q.x - p.x, dy = q.y - p.y; return Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) < p.w / 2 && Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) < p.h / 2; };
function riders(p) { if (!STICKERS[p.k]?.holds) return []; const L = doc.pieces; return L.filter((q, i) => q.t === 'x' && L.slice(0, i).findLast(h => STICKERS[h.k]?.holds && inside(q, h)) === p); }

let op = null; const fingers = new Map();
function pointers() {
  let lastTap = { t: 0 };
  const show = () => { zoomer.style.transform = `translate(${view.x}px,${view.y}px) scale(${view.s})`; B.zoom = view.s; B.sharpen(); overlay(); };
  const zoomAt = (s, x, y) => { s = clamp(s, 1, 5); const k = s / view.s; view.x = x - (x - view.x) * k; view.y = y - (y - view.y) * k; view.s = s; if (s === 1) view.x = view.y = 0; show(); };
  const centre = p => { const r = B.layer.getBoundingClientRect(); return [r.left + p.x / W * r.width, r.top + p.y / height(doc) * r.height]; };
  const grow = (p, a, k) => { const big = Math.max(a.w || 0, a.h || 0) || a.f * 3, q = clamp(k, 2.2 / big, 170 / big); if (p.t === 'x') p.f = a.f * q; else { p.w = a.w * q; p.h = a.h * q; if (p.sw) p.sw = a.sw * q; } };
  const two = () => { const [a, b] = [...fingers.values()]; return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, a: Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI }; };
  const begin = () => { if (!op.moved) { op.moved = true; mark(); if (op.k === 'move') op.kids = riders(op.p).map(q => [q, q.x, q.y]); if (op.p) { B.els.get(op.p.i)?.classList.add('held'); B.frame.classList.add('open'); pill.hidden = true; } } };
  wall.addEventListener('pointerdown', e => {
    if (e.button > 0) return; if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); if (sheetEl) { closeSheet(); return; } try { wall.setPointerCapture(e.pointerId); } catch { } fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pen) { if (fingers.size === 1) op = { k: 'ink', pts: [B.at(e.clientX, e.clientY)] }; else { op = null; live(null); } return; }
    if (fingers.size === 2) { const p = op?.p || null, t = two(); if (op?.moved && op.k !== 'move') return; if (p && view.s >= 1) { op = { k: 'pinch', p, a: { ...p }, t, moved: op.moved, c: B.at(t.x, t.y) }; } else op = { k: 'zoom', t, v: { ...view } }; return; }
    if (fingers.size > 2) return; const h = e.target.dataset?.h;
    if (h && sel) { const c = centre(sel); op = h === 'tr' ? { k: 'turn', p: sel, a: { ...sel }, c, d: Math.hypot(e.clientX - c[0], e.clientY - c[1]) || 1, an: Math.atan2(e.clientY - c[1], e.clientX - c[0]) * 180 / Math.PI } : { k: 'side', p: sel, a: structuredClone(sel), h, at: B.at(e.clientX, e.clientY) }; return; }
    let p = B.pick(e.clientX, e.clientY); op = p ? { k: 'move', p, a: { x: p.x, y: p.y }, at: B.at(e.clientX, e.clientY), s: [e.clientX, e.clientY], was: sel === p } : { k: 'pan', s: [e.clientX, e.clientY], v: { ...view } };
  });
  addEventListener('pointermove', e => {
    if (!fingers.has(e.pointerId)) { if (e.pointerType === 'mouse' && !pen && e.target.closest?.('#wall') && !e.target.dataset.h) wall.style.cursor = B.pick(e.clientX, e.clientY) ? 'grab' : ''; return; } fingers.set(e.pointerId, [e.clientX, e.clientY]); if (!op) return; const p = op.p, H = height(doc);
    if (op.k === 'ink') { for (const c of e.getCoalescedEvents?.() || [e]) op.pts.push(B.at(c.clientX, c.clientY)); live(op.pts); return; }
    if (op.k === 'zoom' && fingers.size > 1) { const t = two(), s = clamp(op.v.s * t.d / op.t.d, 1, 5), k = s / op.v.s; view.s = s; view.x = t.x - (op.t.x - op.v.x) * k; view.y = t.y - (op.t.y - op.v.y) * k; show(); return; }
    if (op.k === 'pan') { if (view.s > 1) { view.x = op.v.x + e.clientX - op.s[0]; view.y = op.v.y + e.clientY - op.s[1]; show(); } op.far = Math.max(op.far || 0, Math.hypot(e.clientX - op.s[0], e.clientY - op.s[1])); return; }
    if (op.k === 'move') { if (!op.moved && Math.hypot(e.clientX - op.s[0], e.clientY - op.s[1]) < (e.pointerType === 'mouse' ? 4 : 8)) return; begin(); if (sel !== p) { sel = p; } const [x, y] = B.at(e.clientX, e.clientY); p.x = op.a.x + x - op.at[0]; p.y = op.a.y + y - op.at[1]; for (const [q, a, b] of op.kids || []) { q.x = a + p.x - op.a.x; q.y = b + p.y - op.a.y; B.place(q); } const out = p.x < -2 || p.y < -2 || p.x > W + 2 || p.y > H + 2; B.els.get(p.i)?.classList.toggle('out', out); if (out && !op.told) { op.told = 1; toast(vi('Thả ra ngoài bảng là gỡ xuống', 'Let go outside the board to take it down')); } wall.style.cursor = 'grabbing'; }
    if (op.k === 'turn') { begin(); const d = Math.hypot(e.clientX - op.c[0], e.clientY - op.c[1]), an = Math.atan2(e.clientY - op.c[1], e.clientX - op.c[0]) * 180 / Math.PI; grow(p, op.a, d / op.d); p.r = level(op.a.r + an - op.an); }
    if (op.k === 'pinch' && fingers.size > 1) { begin(); const t = two(), [x, y] = B.at(t.x, t.y); grow(p, op.a, t.d / op.t.d); p.r = level(op.a.r + t.a - op.t.a); p.x = op.a.x + x - op.c[0]; p.y = op.a.y + y - op.c[1]; }
    if (op.k === 'side') { begin(); pull(p, op, B.at(e.clientX, e.clientY)); B.place(p); B.render(p); overlay(); return; }
    B.place(p); overlay();
  });
  const level = r => { r = ((r + 180) % 360 + 360) % 360 - 180; return Math.abs(r) < 2.5 ? 0 : +r.toFixed(2); };
  const up = e => {
    if (!fingers.delete(e.pointerId)) return; const o = op; if (!o) return; if (o.k === 'ink') { op = null; finishInk(o.pts); return; } if ((o.k === 'pinch' || o.k === 'zoom') && fingers.size) { op = { k: 'done', p: o.p, moved: o.moved }; if (fingers.size) return; } if (fingers.size) return; op = null; wall.style.cursor = '';
    if (o.p) { const q = B.els.get(o.p.i); q?.classList.remove('held', 'out'); if (o.moved) { B.frame.classList.remove('open'); const p = o.p, H = height(doc); if (o.k === 'move' && (p.x < -2 || p.y < -2 || p.x > W + 2 || p.y > H + 2)) { past.pop(); if (o.fresh) { doc.pieces.splice(doc.pieces.indexOf(p), 1); sel = null; return after(); } const b = { ...o.a }; fallFrom(p, b); return; } sel = p; B.sync(); sound('stick'); save(); after(); if (o.fresh) holdTip(p.k); return; }
      if (e.type !== 'pointercancel') { const now = performance.now(); if (lastTap.p === o.p.i && now - lastTap.t < 380) { lastTap = { t: 0 }; choose(o.p); if (o.p.t === 'x') words(o.p); else if (STICKERS[o.p.k]?.holds) words(null, o.p); else if (o.p.t === 'p') cutOne(o.p); else if (o.p.src) scissors(o.p); return; } lastTap = { t: now, p: o.p.i }; choose(o.p); } return; }
    if (view.s < 1.06 && (view.s > 1 || view.x || view.y)) open.reset(); if (o.k === 'pan' && (o.far || 0) < 6) choose(null); overlay();
  };
  carry = (p, e) => {
    const s = sheetEl; if (s) { sheetEl = null; s.classList.add('away'); [...tray.children].forEach((b, i) => i !== 3 && b.classList.remove('on')); addEventListener('pointerup', () => s.remove(), { once: true }); addEventListener('pointercancel', () => s.remove(), { once: true }); } // kept until the finger lifts: removing it would end the touch
    const [x, y] = B.at(e.clientX, e.clientY); p.x = x; p.y = y; mark(); lay(p); sel = p; fingers.clear(); fingers.set(e.pointerId, [e.clientX, e.clientY]);
    op = { k: 'move', p, a: { x, y }, at: [x, y], s: [e.clientX, e.clientY], moved: true, told: 1, fresh: true }; B.sync(); B.frame.classList.add('open'); B.els.get(p.i)?.classList.add('held'); hint.hidden = true; wall.style.cursor = 'grabbing'; overlay();
  };
  const fallFrom = (p, b) => { const x = p.x, y = p.y; p.x = b.x; p.y = b.y; const s = JSON.stringify(doc); p.x = x; p.y = y; fall(p); past[past.length - 1] = s; };
  addEventListener('pointerup', up); addEventListener('pointercancel', up);
  wall.addEventListener('wheel', e => { e.preventDefault(); if (e.ctrlKey || e.metaKey) zoomAt(view.s * Math.exp(-e.deltaY * .01), e.clientX, e.clientY); else if (view.s > 1) { view.x -= e.deltaX; view.y -= e.deltaY; show(); } }, { passive: false });
  open.reset = () => { view = { s: 1, x: 0, y: 0 }; show(); };
}
function pull(p, o, [mx, my]) { // drag one side: a photo shows more or less of itself, paper and tape just stretch
  const a = o.a, t = a.r * Math.PI / 180, dx = mx - o.at[0], dy = my - o.at[1], lx = dx * Math.cos(t) + dy * Math.sin(t), ly = -dx * Math.sin(t) + dy * Math.cos(t), flat = o.h === 'l' || o.h === 'rr', first = o.h === 'l' || o.h === 't', len = flat ? a.w : a.h; let d = (flat ? lx : ly) * (first ? -1 : 1), lim = [(p.t === 's' ? 1.2 : 3) - len, 160 - len];
  if (p.t === 'p') { const i = flat ? 0 : 1, full = len / a.crop[i + 2], f = a.fl && flat ? !first : first; lim[1] = (f ? a.crop[i] : 1 - a.crop[i] - a.crop[i + 2]) * full; d = clamp(d, ...lim); const c = [...a.crop]; c[i + 2] = clamp((len + d) / full, .01, 1); if (f) c[i] = clamp(a.crop[i] - d / full, 0, 1 - c[i + 2]); else c[i] = Math.min(c[i], 1 - c[i + 2]); p.crop = c; } else d = clamp(d, ...lim);
  flat ? p.w = a.w + d : p.h = a.h + d; const s = d / 2 * (first ? -1 : 1), ox = flat ? s : 0, oy = flat ? 0 : s; p.x = a.x + ox * Math.cos(t) - oy * Math.sin(t); p.y = a.y + ox * Math.sin(t) + oy * Math.cos(t);
}
function keys() {
  addEventListener('keydown', e => {
    if (document.getElementById('cut')) return; if (e.key === 'Escape') { if (sheetEl) return closeSheet(); if (pen) return penMode(); return choose(null); } if (/INPUT|TEXTAREA/.test(e.target.tagName)) return; const c = e.metaKey || e.ctrlKey, k = e.key.toLowerCase();
    if (c && k === 'z') { e.preventDefault(); return e.shiftKey ? redo() : undo(); } if (c && k === 'y') { e.preventDefault(); return redo(); } if (c && k === '0') { e.preventDefault(); return open.reset(); }
    if (k === 'tab' && e.target === document.body && doc.pieces.length) { e.preventDefault(); const n = doc.pieces.indexOf(sel), m = doc.pieces.length; return choose(doc.pieces[(n + (e.shiftKey ? -1 : 1) + m) % m]); }
    if (!sel) return; const p = sel;
    if (k === 'delete' || k === 'backspace') { e.preventDefault(); fall(p); } else if (c && k === 'd') { e.preventDefault(); const q = { ...structuredClone(p), i: uid(), x: p.x + 3, y: p.y + 3 }; change(() => { doc.pieces.push(q); sel = q; }); } else if (k.startsWith('arrow')) { e.preventDefault(); const s = e.shiftKey ? 3 : .5; change(() => { p.x += (k === 'arrowright') * s - (k === 'arrowleft') * s; p.y += (k === 'arrowdown') * s - (k === 'arrowup') * s; }); } else if (k === '[' || k === ']') change(() => { const a = doc.pieces, n = a.indexOf(p), m = clamp(n + (k === ']' ? 1 : -1), 0, a.length - 1); a.splice(n, 1); a.splice(m, 0, p); });
  });
}

// ---- scissors ----
// One press: on a plain ground the thing comes off at once, otherwise the scissors open with a first guess made.
async function cutOne(p) {
  let img; try { img = await picture(p.src); } catch { return toast(vi('Ảnh chưa tải xong, chờ chút nhé', 'The picture is still loading')); }
  const r = lift(img); if (!r) return scissors(p, true); closeSheet(); mark(); await swap(p, r); after(); save(); sound('snip'); toast(vi('Đã bỏ nền', 'Background gone'), [vi('Cắt tay', 'By hand'), () => { undo(); const q = doc.pieces.find(x => x.i === p.i); if (q) scissors(q); }], [vi('Như cũ', 'Undo'), undo]);
}
async function swap(p, r) { // the photo becomes the thing that was in it, in the same place
  const [x, y, w, h] = where(p, r), { blob, url } = await pack(r.canvas, true), k = Math.max(1, 9 / Math.max(w, h)), n = { i: uid(), t: 'c', src: url, x, y, w: w * k, h: h * k, r: p.r, c: 0, st: 'sticker', fl: p.fl || 0 }, at = doc.pieces.indexOf(p); if (at < 0) return;
  doc.pieces.splice(at, 1); const top = doc.pieces.findLastIndex(q => q.t === 'p'); doc.pieces.splice(Math.max(at, top + 1), 0, n); sel = n; upload(url, blob); B.sync(); B.els.get(n.i)?.animate([{ scale: 1 }, { scale: 1.14, rotate: '-3deg' }, { scale: 1 }], { duration: 420, easing: 'ease-out' });
}
function where(p, r) { const c = p.crop || [0, 0, 1, 1], fw = p.w / c[2], fh = p.h / c[3], f = p.fl ? -1 : 1, lx = ((r.x + r.w / 2) - (c[0] + c[2] / 2)) * fw * f, ly = ((r.y + r.h / 2) - (c[1] + c[3] / 2)) * fh, t = p.r * Math.PI / 180; return [clamp(p.x + lx * Math.cos(t) - ly * Math.sin(t), 2, 98), clamp(p.y + lx * Math.sin(t) + ly * Math.cos(t), 2, height(doc) - 2), r.w * fw, r.h * fh]; }
async function scissors(p, guess) {
  let img; try { img = await picture(p.src); } catch { return toast(vi('Ảnh chưa tải xong, chờ chút nhé', 'The picture is still loading')); } closeSheet(); choose(null); tip.cut = 1; toastEl?.remove(); const { cutOut } = await import('/cut.js'), r = await cutOut(img, guess); if (!r) return choose(p);
  const [x, y, fw, fh] = where(p, r), { blob, url } = await pack(r.canvas, true);
  // it comes off the picture exactly where it was
  const k = Math.min(1, 60 / Math.max(fw, fh)), n = { i: uid(), t: 'c', src: url, x, y, w: Math.max(3, fw * k), h: 0, r: p.r, c: 0, st: 'sticker', fl: p.fl || 0 }; n.h = n.w * r.canvas.height / r.canvas.width;
  change(() => { doc.pieces.push(n); sel = n; }); upload(url, blob); B.els.get(n.i)?.animate([{ scale: 1 }, { scale: 1.16, rotate: '-3deg' }, { scale: 1 }], { duration: 420, easing: 'ease-out' });
  toast(vi('Cắt xong! Ảnh gốc vẫn nằm đó', 'Cut out! The original is still there'), [vi('Gỡ ảnh gốc', 'Remove original'), () => { if (doc.pieces.some(q => q.i === p.i)) fall(doc.pieces.find(q => q.i === p.i)); }]);
}

// ---- pen ----
let liveCv = null;
function penMode() { pen = pen ? null : { c: penMode.c ?? 3, w: penMode.w ?? .75 }; closeSheet(); tray.children[3].classList.toggle('on', !!pen); document.getElementById('inks')?.remove(); wall.style.cursor = pen ? 'crosshair' : ''; choose(null); if (!pen) return; const b = el('div', { id: 'inks' }, [0, 1, 2, 10, 3, 4, 6].map(c => el('button', { 'aria-label': vi('Màu ', 'Color ') + (c + 1), class: c === pen.c ? 'on' : '', onclick: e => { pen.c = penMode.c = c; [...b.children].forEach(x => x.classList.toggle('on', x === e.currentTarget)); } }, el('i', { style: `background:${COLORS[c]}` }))), typed().slice(0, 4).map(c => el('button', { 'aria-label': c, title: c, class: c === pen.c ? 'on' : '', onclick: e => { pen.c = penMode.c = c; [...b.children].forEach(x => x.classList.toggle('on', x === e.currentTarget)); } }, el('i', { style: `background:${c}` }))), code(hue(pen.c), c => { pen.c = penMode.c = c; [...b.children].forEach(x => x.classList.remove('on')); }), el('button', { 'aria-label': vi('Cỡ nét', 'Line width'), title: vi('Cỡ nét', 'Line width'), onclick: e => { pen.w = penMode.w = { .4: .75, .75: 1.5, 1.5: .4 }[pen.w]; e.currentTarget.firstChild.style.height = pen.w * 9 + 'px'; } }, el('i', { style: `background:#fff;border:0;width:24px;height:${pen.w * 9}px;border-radius:9px` })), el('button', { class: 'ok', onclick: penMode }, vi('Xong', 'Done'))); document.body.append(b); }
function live(pts) { if (!pts) { liveCv?.remove(); liveCv = null; return; } if (!liveCv) { liveCv = el('canvas', { class: 'bg', style: 'position:absolute;inset:0;width:100%;height:100%' }); const r = B.layer.getBoundingClientRect(), k = Math.min(2, devicePixelRatio || 1); liveCv.width = r.width * k; liveCv.height = r.height * k; B.stage.append(liveCv); } const g = liveCv.getContext('2d'), u = liveCv.width / W; g.clearRect(0, 0, liveCv.width, liveCv.height); g.lineCap = g.lineJoin = 'round'; g.lineWidth = pen.w * u; g.strokeStyle = hue(pen.c); g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x * u, y * u) : g.moveTo(x * u, y * u)); g.stroke(); }
function finishInk(P) { live(null); const Q = P.filter((q, i) => !i || i === P.length - 1 || i % Math.ceil(P.length / 900) === 0).reduce((a, q) => { const l = a[a.length - 1]; if (!l || Math.hypot(q[0] - l[0], q[1] - l[1]) > .22) a.push(q); return a; }, []); if (Q.length < 2) Q.push([Q[0][0] + .05, Q[0][1] + .05]); const xs = Q.map(q => q[0]), ys = Q.map(q => q[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(1, Math.max(...xs) - x0), h = Math.max(1, Math.max(...ys) - y0); change(() => doc.pieces.push({ i: uid(), t: 'k', x: x0 + w / 2, y: y0 + h / 2, w, h, r: 0, c: pen.c, sw: pen.w, pts: Q.flatMap(q => [+((q[0] - x0) / w).toFixed(4), +((q[1] - y0) / h).toFixed(4)]) })); }

// ---- paper sheets: photos, words, stickers ----
function sheet(cls, ...kids) { closeSheet(); if (!stuck) toastEl?.remove(); if (pen) penMode(); sheetEl = el('section', { class: 'sheet ' + cls, role: 'dialog' }, ...kids); document.body.append(sheetEl); overlay(); return sheetEl; }
function closeSheet() { if (!sheetEl) return; const s = sheetEl; sheetEl = null; s.remove(); [...tray.children].forEach((b, i) => i !== 3 && b.classList.remove('on')); overlay(); }
const toggled = n => { const was = tray.children[n].classList.contains('on'); closeSheet(); if (was) return true; return false; };
// A thing in the tray can be pressed or pulled out: pulling makes the real piece under the pointer and hands it to the board's own "move".
// Fingers also scroll the tray, so there it takes a sideways pull or a short press first.
let carry = null;
function pullable(btn, make) {
  let from = null, armed = 0, out = false; const clear = () => { clearTimeout(armed); armed = 0; btn.classList.remove('armed'); from = null; };
  btn.addEventListener('dragstart', e => e.preventDefault()); btn.addEventListener('contextmenu', e => { if (from?.touch || out) e.preventDefault(); });
  btn.addEventListener('pointerdown', e => { if (e.button > 0 || !e.isPrimary) return; out = false; from = { x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch' }; if (from.touch) armed = setTimeout(() => { armed = -1; btn.classList.add('armed'); }, 230); });
  btn.addEventListener('pointermove', e => {
    if (!from || out) return; const dx = Math.abs(e.clientX - from.x), dy = Math.abs(e.clientY - from.y); if (Math.hypot(dx, dy) < (from.touch ? 9 : 5)) return;
    if (from.touch && armed !== -1 && dx <= dy) return clear(); const p = make(); if (!p) return clear(); clear(); out = true; carry(p, e);
  });
  btn.addEventListener('touchmove', e => { if (out || armed === -1) e.preventDefault(); }, { passive: false });
  for (const n of ['pointerup', 'pointercancel']) btn.addEventListener(n, clear);
  btn.addEventListener('click', e => { if (out) { out = false; e.stopImmediatePropagation(); } }, true);
  return btn;
}
const thumbOf = (p, px, img = null) => { const [w, h] = size(p), a = w + 2.4, b = h + 2.4 + extra(p) * 2, u = px * 2 / Math.max(a, b), c = el('canvas', { style: `width:${a * u / 2}px;height:${b * u / 2}px` }); c.width = a * u; c.height = b * u; const g = c.getContext('2d'); g.translate(c.width / 2, c.height / 2); g.scale(u, u); draw(g, p, img, u, doc); return c; };
function photos() {
  if (toggled(0)) return; const f = el('input', { type: 'file', accept: 'image/*,.heic,.heif', multiple: true, hidden: true, onchange: () => { const l = [...f.files]; closeSheet(); addBlobs(l); } });
  sheet('', f, el('button', { class: 'pick', onclick: () => f.click() }, el('strong', {}, vi('Chọn ảnh từ máy', 'Choose pictures')), matchMedia('(pointer:fine)').matches ? vi('hoặc kéo thẳng ảnh từ tab khác vào bảng, hoặc chép ảnh rồi dán', 'or drag one straight from another tab, or copy and paste it') : vi('chọn nhiều tấm một lần cũng được', 'you can pick many at once')), el('h2', {}, vi('Hoặc bấm hay kéo ảnh có sẵn ra bảng', 'Or tap or drag one of these')),
    el('div', { class: 'grid' }, [...Object.keys(CUTS), ...STARTERS].map(s => { const img = el('img', { src: `/s/${s}.webp`, alt: '', loading: 'lazy', draggable: 'false' }), cut = s in CUTS; return pullable(el('button', { class: cut ? 'cut' : '', 'aria-label': s, onclick: () => take(s, cut) }, img), () => img.naturalWidth ? photoPiece(`/s/${s}.webp`, img.naturalWidth / img.naturalHeight, [0, 0], cut) : null); }))); tray.children[0].classList.add('on');
  const take = async (s, cut) => { const m = await picture(`/s/${s}.webp`), p = photoPiece(m.src.replace(location.origin, ''), m.naturalWidth / m.naturalHeight, null, !!cut); change(() => lay(p), true); sound('stick'); };
}
function addText(s, st, c, f, on) { const long = Math.max(...s.split('\n').map(l => l.length)), p = { i: uid(), t: 'x', s, st, c, f: f || clamp(36 / Math.max(6, Math.min(18, long)), 2, 5), x: 50, y: 30, r: tilt(4) }; const [w, h] = size(p); if (on) { const k = Math.min(on.w * .74 / w, on.h * .62 / h); p.f *= k; p.x = on.x; p.y = on.y - (on.k === 'think' ? on.h * .1 : on.k === 'say' ? on.h * .08 : 0); p.r = on.r; } else [p.x, p.y] = doc.pieces.length ? spot(w, h) : [W / 2, height(doc) / 2]; change(() => { doc.pieces.push(p); sel = p; }, true); sound('stick'); }
function words(p, on) {
  if (!p && !on && toggled(1)) return; let st = p?.st || (on ? 'fat' : 'mag'), c = p?.c ?? 2; const t = el('textarea', { rows: 2, maxlength: 300, placeholder: vi('Năm nay tui muốn…', 'This year I want to…'), 'aria-label': vi('Chữ', 'Words') }); t.value = p?.s || '';
  const looks = el('div', { class: 'looks' }), tint = { hand: 1, mag: 2, slip: 2, big: 0, brush: 3, fat: 3, type: 0, bold: 0, letter: 3 }, names = { fat: vi('Chữ mập', 'Chunky'), type: vi('Đánh máy', 'Typed card'), bold: vi('Đậm', 'Bold card'), letter: vi('Thư tay', 'Letter'), hand: vi('Viết tay', 'Handwriting'), mag: vi('Cắt báo', 'Magazine letters'), slip: vi('Giấy xé', 'Torn strip'), big: vi('Tựa lớn', 'Headline'), brush: vi('Cọ', 'Brush') };
  if (!p) { if (dark(on ? hue(on.c) : pickOf(BOARDS[doc.back], doc.bc))) tint.hand = tint.fat = on ? 0 : 10; else if (on) tint.fat = tint.hand = on.c === 10 ? 11 : 1; if (on) c = tint.fat; }
  const show = () => looks.replaceChildren(...TEXT_STYLES.map(k => el('button', { class: k === st ? 'on' : '', 'aria-label': names[k], 'aria-pressed': String(k === st), onclick: () => { st = k; if (!p) c = tint[k]; show(); } }, thumbOf({ i: p?.i || 'look', t: 'x', s: t.value.trim().split(/\s+/).slice(0, 2).join(' ').slice(0, 11) || 'Abc', st: k, c: p && (k === p.st || typeof c === 'string') ? c : tint[k], f: 3, r: 0 }, 92))));
  t.addEventListener('input', show); const done = () => { const s = t.value.trim(); closeSheet(); if (!s) return; if (p) change(() => { if (st !== p.st) { p.st = st; if (typeof p.c !== 'string') p.c = tint[st]; } p.s = s; }); else addText(s, st, c, 0, on); };
  t.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) done(); }); sheet('words', t, looks, el('div', { class: 'row' }, el('button', { class: 'btn red', onclick: done }, p ? vi('Xong', 'Done') : vi('Dán lên', 'Stick it on')))); show(); if (!p) tray.children[1].classList.add('on'); t.focus();
}
const holdTip = k => { if (STICKERS[k]?.holds && !tip.hold) { tip.hold = 1; toast(vi('Bấm hai lần vào khung để viết chữ lên', 'Double-tap the shape to write on it')); } };
let dab = null; // the colour picked for the next stickers; none: each in its own
function stickers() {
  if (toggled(2)) return; const n = { tape: vi('Băng keo sọc', 'Striped tape'), dots: vi('Băng keo chấm', 'Dotted tape'), sheet: vi('Giấy xé', 'Torn paper'), sun: vi('Giấy có mặt trời', 'Sun paper'), memo: vi('Giấy nhớ', 'Sticky note'), day: vi('Đếm ngày', 'Day counter'), done: vi('Dấu xong', 'Done stamp'), flag: vi('Cờ', 'Flag'), egg: vi('Quả trứng', 'Egg'), dot: vi('Hình tròn', 'Circle'), cloud: vi('Đám mây', 'Cloud'), think: vi('Bong bóng nghĩ', 'Thought bubble'), say: vi('Bong bóng nói', 'Speech bubble'), label: vi('Nhãn', 'Label'), starry: vi('Sao vẽ tay', 'Hand-cut star'), heart: vi('Tim', 'Heart'), star: vi('Sao', 'Star'), flower: vi('Hoa', 'Flower'), burst: vi('Nhãn nổ', 'Burst'), arrow: vi('Mũi tên', 'Arrow'), ring: vi('Khoanh tròn', 'Ring'), line: vi('Gạch chân', 'Underline') };
  const groups = [[vi('Khung để viết chữ', 'Shapes to write on'), ['egg', 'cloud', 'think', 'say', 'dot', 'label', 'memo']], [vi('Nét vẽ', 'Little drawings'), ['starry', 'arrow', 'ring', 'line', ...Object.keys(DOODLES)]], [vi('Giấy, băng keo, nhãn', 'Paper, tape, labels'), ['tape', 'dots', 'sheet', 'sun', 'star', 'heart', 'flower', 'burst', 'day', 'done', 'flag']]];
  const mk = k => ({ i: uid(), t: 's', k, x: 50, y: 30, w: STICKERS[k].w, h: STICKERS[k].h, c: k === 'flag' ? 0 : dab ?? STICKERS[k].c, r: 0 }), phone = innerWidth < 700;
  const put = k => { const p = mk(k); if (k === 'flag') p.c = Math.random() * FLAG_NAMES.length | 0; [p.x, p.y] = spot(p.w, p.h); p.r = lean(k); change(() => { lay(p); sel = p; }, true); sound(k === 'tape' || k === 'dots' ? 'rip' : 'stick'); if (phone || STICKERS[k].holds) closeSheet(); holdTip(k); }, lean = k => k === 'sheet' || k === 'sun' || STICKERS[k].holds ? tilt(2) : tilt(9);
  const body = () => [el('div', { class: 'dabs' }, el('button', { class: dab === null ? 'on' : '', 'aria-label': vi('Mỗi món một màu', 'Mixed colors'), onclick: () => tint(null) }, el('i', { style: 'background:conic-gradient(#e0322b,#ffc629,#7fe0d2,#1463ff,#b79bff,#e0322b)' })), code(hue(dab ?? 10), c => { dab = c; }, () => tint(dab)), typed().map(c => el('button', { class: dab === c ? 'on' : '', 'aria-label': c, title: c, onclick: () => tint(c) }, el('i', { style: `background:${c}` }))), COLORS.map((c, i) => el('button', { class: dab === i ? 'on' : '', 'aria-label': vi('Màu ', 'Color ') + (i + 1), onclick: () => tint(i) }, el('i', { style: `background:${c}` })))), ...groups.flatMap(([t, L]) => [el('h2', {}, t), el('div', { class: 'grid ' + (L.length > 15 ? 'tiny' : '') }, L.map(k => pullable(el('button', { 'aria-label': n[k] || k, title: n[k], onclick: () => put(k) }, thumbOf({ ...mk(k), i: 'x' + k }, L.length > 15 ? 44 : 66)), () => ({ ...mk(k), r: lean(k) }))))])];
  const s = sheet('bits', ...body()), tint = c => { dab = c; const y = s.scrollTop, x = s.firstChild.scrollLeft; s.replaceChildren(...body()); s.scrollTop = y; s.firstChild.scrollLeft = x; }; tray.children[2].classList.add('on');
}

// ---- dice: lay everything out again ----
function dice() {
  closeSheet(); if (pen) penMode(); const flat = p => p.t === 'p' && ['torn', 'plain', 'edge'].includes(p.st), P = doc.pieces.filter(flat); if (doc.pieces.length < 2) return toast(vi('Dán thêm vài thứ rồi tui xếp cho', 'Add a few things first')); const H = height(doc), b = tray.children[4]; b.classList.remove('roll'); void b.offsetWidth; b.classList.add('roll'); sound('dice'); mark();
  const order = P.map(p => p).sort(() => Math.random() - .5), ar = new Map(P.map(p => [p, p.w / p.crop[2] / (p.h / p.crop[3])]));
  // split the board again and again, each half getting its share of the photos; try a few times, keep the cut that wastes least
  const split = (L, x, y, w, h, out) => { if (L.length === 1) { out.push([L[0], x, y, w, h]); return; } const n = L.length, m = n > 2 ? clamp(Math.round(n * (.35 + Math.random() * .3)), 1, n - 1) : 1, k = clamp(m / n + (Math.random() - .5) * .12, .22, .78); if (w > h * 1.05) { split(L.slice(0, m), x, y, w * k, h, out); split(L.slice(m), x + w * k, y, w * (1 - k), h, out); } else { split(L.slice(0, m), x, y, w, h * k, out); split(L.slice(m), x, y + h * k, w, h * (1 - k), out); } };
  if (P.length) { let best, low = 1e9; for (let n = 0; n < 120; n++) { const o = []; split([...order].sort(() => Math.random() - .5), -1, -1, W + 2, H + 2, o); const c = o.reduce((s, [p, , , w, h]) => s + Math.abs(Math.log(w / h / ar.get(p))), 0); if (c < low) { low = c; best = o; } } for (const [p, x, y, w, h] of best) { const few = P.length < 4 ? .78 : 1; p.w = (w + 1.6) * few; p.h = (h + 1.6) * few; p.x = x + w / 2; p.y = y + h / 2; p.r = tilt(1.8); p.crop = cover(ar.get(p), p.w, p.h, .5, .4); } }
  const kids = new Map(), taken = new Set(); for (const p of doc.pieces) { const l = riders(p).filter(q => !taken.has(q)); if (l.length) { kids.set(p, l.map(q => [q, q.x - p.x, q.y - p.y, p.r])); l.forEach(q => taken.add(q)); } }
  for (const p of doc.pieces) if (p.t === 'p' && !flat(p) && Math.max(p.w, p.h) > 30) { const k = 26 / Math.max(p.w, p.h); p.w *= k; p.h *= k; }
  const rest = doc.pieces.filter(p => !flat(p) && p.k !== 'sheet' && p.k !== 'sun' && !taken.has(p)).map(p => { const [w, h] = size(p); return { p, w, h }; }).sort((a, c) => c.w * c.h - a.w * a.h), main = rest.filter(q => kids.has(q.p)).sort((a, c) => c.w * c.h - a.w * a.h)[0] || rest.filter(q => q.p.t === 'x').sort((a, c) => c.p.f - a.p.f)[0], put = [];
  for (const q of [main, ...rest.filter(q => q !== main)].filter(Boolean)) { let best = null, low = 1e9; for (let n = 0; n < (q === main ? 1 : 260); n++) { const x = q === main ? W / 2 : Math.min(q.w * .46, 48) + Math.random() * Math.max(1, W - q.w * .92), y = q === main ? H / 2 : Math.min(q.h * .46, H / 2) + Math.random() * Math.max(1, H - q.h * .92), c = put.reduce((s, o) => s + Math.max(0, (o.w + q.w) / 2 + .6 - Math.abs(o.x - x)) * Math.max(0, (o.h + q.h) / 2 + .6 - Math.abs(o.y - y)), 0) + Math.random() * .4; if (c < low) { low = c; best = { x, y, w: q.w, h: q.h }; } } Object.assign(q.p, { x: best.x, y: best.y, r: q === main ? tilt(2) : tilt(q.p.t === 'x' || kids.has(q.p) ? 5 : 10) }); put.push(best); for (const [k, x, y, r] of kids.get(q.p) || []) { const a = (q.p.r - r) * Math.PI / 180; k.x = q.p.x + x * Math.cos(a) - y * Math.sin(a); k.y = q.p.y + x * Math.sin(a) + y * Math.cos(a); k.r += q.p.r - r; } }
  for (const p of doc.pieces) if (p.k === 'sheet' || p.k === 'sun') { const [x, y] = spot(p.w, p.h); p.x = x; p.y = y; } doc.pieces.sort((a, c) => rank(a) - rank(c)); for (const [p, l] of kids) { for (const [k] of l) { doc.pieces.splice(doc.pieces.indexOf(k), 1); doc.pieces.splice(doc.pieces.indexOf(p) + 1, 0, k); } } sel = null; B.layer.classList.add('glide'); B.sync(); after(); save(); setTimeout(() => B.layer.classList.remove('glide'), 700);
  if (!tip.dice) { tip.dice = 1; toast(vi('Bấm nữa để đổi cách xếp', 'Press again for another layout'), [vi('Như cũ', 'Put it back'), undo]); }
}
const rank = p => p.t === 'p' ? (['torn', 'plain', 'edge'].includes(p.st) ? 1 : 1.5) : p.k === 'sheet' || p.k === 'sun' ? 0 : p.t === 'c' ? 2 : 3;

// ---- board settings ----
const tog = (name, on, fn, danger) => el('button', { class: 'opt', role: 'switch', 'aria-checked': String(on), onclick: e => { const b = e.currentTarget, v = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', String(v)); fn(v, b); } }, name, el('span', { class: 'tg' }));
const row = (name, fn, cls = '') => el('button', { class: 'opt ' + cls, onclick: fn }, name);
function settings() {
  const was = sheetEl?.dataset.s === 'set'; closeSheet(); if (was) return;
  const tile = (k, c) => { const q = el('canvas'); q.width = q.height = 88; back(q.getContext('2d'), { back: k, bc: c, shape: 'square' }, 300, 300); return q; };
  const ground = (L, f, show, look) => [code(pickOf(L, doc[f]), (c, first) => sway(() => { doc[f] = c; show(); }, first), () => redraw()), ...typed(), ...L.keys()].map(c => c instanceof Node ? c : el('button', { 'aria-label': pickOf(L, c), title: pickOf(L, c), class: (typeof c === 'string' ? doc[f] === c : typeof doc[f] === 'number' && doc[f] % L.length === c) ? 'on' : '', onclick: () => { change(() => { doc[f] = c; }); show(); redraw(); } }, look(c)));
  const body = () => {
    const shapes = { wide: [vi('Ngang', 'Wide'), 50, 32], square: [vi('Vuông', 'Square'), 38, 38], tall: [vi('Dọc', 'Tall'), 30, 42], phone: [vi('Điện thoại', 'Phone'), 25, 44] };
    return [el('h2', {}, vi('Hình dạng', 'Shape')), el('div', { class: 'shapes' }, Object.entries(shapes).map(([k, [n, w, h]]) => el('button', { class: doc.shape === k ? 'on' : '', onclick: () => { if (doc.shape === k) return; const a = height(doc); change(() => { doc.shape = k; const f = height(doc) / a; for (const p of doc.pieces) p.y *= f; }); B.ground(); layout(); redraw(); } }, el('i', { style: `width:${w}px;height:${h}px` }), n))),
      el('h2', {}, vi('Mặt bảng', 'Board')), el('div', { class: 'sw feel' }, Object.keys(BOARDS).map(k => el('button', { 'aria-label': k, class: doc.back === k ? 'on' : '', onclick: () => { change(() => { doc.back = k; if (typeof doc.bc === 'number') doc.bc = 0; }); B.ground(); redraw(); } }, tile(k, doc.back === k || typeof doc.bc === 'string' ? doc.bc : 0)))),
      el('div', { class: 'sw' }, ground(BOARDS[doc.back], 'bc', () => B.ground(), c => tile(doc.back, c))),
      el('h2', {}, vi('Màu tường', 'Wall')), el('div', { class: 'sw' }, ground(WALLS, 'wall', () => document.body.style.setProperty('--wall', pickOf(WALLS, doc.wall)), c => el('i', { style: `background:${pickOf(WALLS, c)}` }))),
      el('h2', {}, vi('Khác', 'More')), tog(vi('Tiếng động', 'Sounds'), !isQuiet(), v => { setQuiet(!v); sound('stick'); }), ...saver(), row(vi('Mở bảng này trên máy khác', 'Open this board on another device'), () => copy(`${location.origin}/b/${id}#${key}`, vi('Đã chép link sửa. Ai có link này cũng sửa được, giữ kín nhé.', 'Edit link copied. Anyone with it can edit, so keep it private.'))), row(vi('Các bảng của tui', 'My boards'), () => { location.href = '/'; }), row(vi('English', 'Tiếng Việt'), () => setLanguage(language() === 'vi' ? 'en' : 'vi')), row(vi('Xóa bảng này', 'Delete this board'), e => { const b = e.currentTarget; if (!b.sure) { b.sure = 1; b.textContent = vi('Bấm lần nữa để xóa hẳn, không lấy lại được', "Press again to delete for good. This can't be undone"); return; } erase(); }, 'danger')];
  }, redraw = () => { if (sheetEl === s) { const y = s.scrollTop; s.replaceChildren(...body()); s.scrollTop = y; } }; const s = sheet('side', ...body()); s.dataset.s = 'set';
}
async function erase() { const r = await api('', { method: 'DELETE' }).catch(() => null); if (!r?.ok) return toast(vi('Chưa xóa được, thử lại nhé', "Couldn't delete it. Try again")); stuck = true; dirty = false; clearTimeout(timer); waiting.clear(); keep(mine().filter(b => b.id !== id)); location.replace('/'); }
async function copy(s, ok) { try { await navigator.clipboard.writeText(s); toast(ok); } catch { toast(s); } }
const file = async (type = 'image/jpeg') => { const c = await paint(doc, doc.shape === 'phone' ? 1620 : innerWidth < 700 ? 2000 : 2800, doc.shape === 'phone' ? 0 : 1.4); return new Promise(r => c.toBlob(r, type, .92)); };
const hand = (b, end) => { const a = el('a', { href: URL.createObjectURL(b), download: (doc.name || 'vision-board').replace(/[\\/:*?"<>|]+/g, ' ').trim() + end }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); toastEl?.remove(); };
async function download() { toast(vi('Đang chụp bảng…', 'Taking a picture…')); hand(await file(), '.jpg'); }
async function downloadBoard() {
  toast(vi('Đang gói bảng vào ảnh…', 'Packing the board into a picture…')); clearTimeout(toast.t);
  try { const { pack } = await import('/pack.js'), now = clean(JSON.parse(JSON.stringify(doc))); hand(await pack(await file('image/png'), now), '.board.png'); } catch (e) { console.error(e); toast(vi('Chưa gói được, thử lại nhé', "Couldn't pack it. Try again")); }
}
async function openBoard(b) {
  toast(vi('Đang mở bảng…', 'Opening the board…')); clearTimeout(toast.t);
  try { const { revive } = await import('/pack.js'), to = await revive(b); if (dirty) { clearTimeout(timer); await push(); } location.href = to; }
  catch (e) { console.error(e); toast(e === 429 ? vi('Chờ chút rồi thử lại nhé', 'Please wait a little') : vi('Chưa mở được, thử lại nhé', "Couldn't open it. Try again")); }
}

// ---- showing it to others ----
async function thumb() { const c = await paint(doc, 1160, 1.7), o = el('canvas'), g = o.getContext('2d'); o.width = 1200; o.height = 630; g.fillStyle = pickOf(WALLS, doc.wall); g.fillRect(0, 0, 1200, 630); const k = Math.min(1160 / c.width, 594 / c.height); g.imageSmoothingQuality = 'high'; g.shadowColor = '#0008'; g.shadowBlur = 24; g.drawImage(c, (1200 - c.width * k) / 2, (630 - c.height * k) / 2, c.width * k, c.height * k); const b = await new Promise(r => o.toBlob(r, 'image/jpeg', .84)); return api('/thumb', { method: 'PUT', headers: { 'Content-Type': 'image/jpeg' }, body: b }).catch(() => null); }
let whole = true; try { whole = localStorage.getItem('vb-whole') !== '0'; } catch { } // pictures carry the board inside
function saver() {
  const why = el('p', { class: 'note', id: 'why', hidden: true }, vi('Ảnh PNG có giấu cả bảng bên trong: kéo nó vào trang này là mở ra sửa tiếp. File sẽ to hơn, và ai có file cũng lấy được ảnh gốc, kể cả phần đã cắt bớt. Chỉ gửi cho bạn bè xem thì nên tắt.', 'A PNG with the whole board hidden inside: drop it on this site to keep editing. The file is bigger, and anyone who has it can get the original photos, cropped parts too. Turn this off for a picture just to show around.'));
  const name = vi('Ảnh mở lại sửa được', 'Keep picture editable'), sw = el('button', { class: 'sw', role: 'switch', 'aria-checked': String(whole), 'aria-label': name, onclick: () => { whole = !whole; sw.setAttribute('aria-checked', String(whole)); try { localStorage.setItem('vb-whole', whole ? '1' : '0'); } catch { } } }, el('span', { class: 'tg' }));
  const ask = el('button', { class: 'ask', 'aria-label': vi('Đây là gì?', 'What is this?'), 'aria-expanded': 'false', 'aria-controls': 'why', onclick: () => { why.hidden = !why.hidden; ask.setAttribute('aria-expanded', String(!why.hidden)); } }, '?');
  return [el('div', { class: 'opt two' }, el('span', { onclick: () => sw.click() }, name), ask, sw), why, el('button', { class: 'btn pale wide', onclick: () => whole ? downloadBoard() : download() }, vi('Tải ảnh về', 'Download picture'))];
}
function shareSheet() {
  const was = sheetEl?.dataset.s === 'share'; closeSheet(); if (was) return; const url = `${location.origin}/v/${share}`, shot = el('div'), rest = el('div'); paint(doc, 900, 1.2).then(c => { c.className = 'shot'; shot.replaceChildren(c); });
  const show = () => rest.replaceChildren(...(pub ? [el('input', { class: 'link', readonly: true, value: url, 'aria-label': 'Link', onclick: e => e.target.select() }), el('div', { class: 'row' }, el('button', { class: 'btn red', onclick: () => copy(url, vi('Đã chép link', 'Link copied')) }, vi('Chép link', 'Copy link')), navigator.share ? el('button', { class: 'btn', onclick: () => navigator.share({ title: doc.name || 'Vision board', url }).catch(() => { }) }, vi('Gửi đi', 'Send')) : null, el('a', { class: 'btn pale', href: url, target: '_blank', rel: 'noopener', style: 'text-decoration:none' }, vi('Xem thử', 'Preview')))].filter(Boolean) : [el('p', { style: 'padding:10px 0 4px' }, vi('Đang để riêng tư, chỉ bạn thấy.', 'Private: only you can see it.'))]));
  const s = sheet('side', shot, tog(vi('Ai có link cũng xem được', 'Anyone with the link can look'), pub, async (v, b) => { b.disabled = true; if (v && dirty) { clearTimeout(timer); await push(); } const r = await api('/share', { method: 'POST', ...json({ public: v }) }).catch(() => null); b.disabled = false; if (!r?.ok) { b.setAttribute('aria-checked', String(pub)); return toast(vi('Chưa đổi được, thử lại nhé', "Didn't work. Try again")); } pub = v; show(); if (v) { const q = b.getBoundingClientRect(); sound('yay'); confetti(q.right - 30, q.top + 20); thumb(); } }), rest, el('div', { style: 'height:8px' }), ...saver()); s.dataset.s = 'share'; show();
}
