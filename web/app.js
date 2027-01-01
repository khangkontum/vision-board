import { clean, paint, vi, language, setLanguage, fontsReady } from '/core.js';
import { Board, el, confetti, sound, calm, mine } from '/board.js';
import { demo } from '/demo.js';
document.documentElement.lang = language();
const B = document.body, mode = B.dataset.mode;
async function start(doc, btn) {
  if (btn) btn.disabled = true;
  try { const r = await fetch('/api/boards', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ doc }) }); if (!r.ok) throw r.status; const b = await r.json(); location.href = `/b/${b.id}#${b.key}`; }
  catch (e) { if (btn) { btn.disabled = false; btn.textContent = e === 429 ? vi('Chờ chút rồi thử lại nhé', 'Please wait a little') : vi('Chưa mở được, bấm lại nhé', "Didn't open. Try again"); } }
}
async function open(file, btn) {
  const say = t => { btn.textContent = t; }; btn.disabled = true; say(vi('Đang mở…', 'Opening…'));
  try { const { unpack, revive } = await import('/pack.js'); let b; try { b = await unpack(file); } catch { btn.disabled = false; return say(vi('File này bị hỏng. Chọn file khác', 'This file is damaged. Choose another')); }
    if (!b) { btn.disabled = false; return say(vi('Ảnh này không có bảng bên trong. Chọn file khác', 'No board inside this picture. Choose another')); } location.href = await revive(b); }
  catch (e) { console.error(e); btn.disabled = false; say(e === 429 ? vi('Chờ chút rồi thử lại nhé', 'Please wait a little') : vi('Chưa mở được, thử lại nhé', "Didn't open. Try again")); }
}
const fresh = () => clean({ shape: innerWidth < 600 && innerHeight > innerWidth ? 'tall' : 'wide', year: new Date().getMonth() === 11 ? new Date().getFullYear() + 1 : new Date().getFullYear() });

if (mode === 'home') {
  const show = el('div', { class: 'show' }), L = mine();
  const pick = el('input', { type: 'file', accept: 'image/png,.png', hidden: true, onchange: () => { const f = pick.files[0]; pick.value = ''; if (f) open(f, old); } }), old = el('button', { class: 'btn pale', onclick: () => pick.click() }, vi('Mở bảng đã tải về', 'Open a saved board'));
  addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f && !old.disabled) open(f, old); });
  B.append(el('main', { class: 'home' }, el('h1', {}, vi('Tự cắt dán vision board của bạn', 'Cut and paste your own vision board')), show,
    el('div', { class: 'row' }, el('button', { class: 'btn red', onclick: e => start(fresh(), e.currentTarget) }, vi('Làm bảng của mình', 'Make my board')), old, pick),
    L.length ? el('section', { class: 'mine' }, el('h2', {}, vi('Bảng trên máy này', 'Boards on this device')), el('ul', {}, L.map(b => el('li', {}, el('a', { href: `/b/${b.id}#${b.key}` }, b.name || vi('Bảng chưa đặt tên', 'Untitled board')))))) : null,
    el('button', { onclick: () => setLanguage(language() === 'vi' ? 'en' : 'vi') }, el('u', {}, vi('English', 'Tiếng Việt')))));
  const b = new Board(show); b.set(clean(demo()), true); new ResizeObserver(() => b.doc && b.sharpen()).observe(show);
}
if (mode === 'gone') B.append(el('main', { class: 'home' }, el('h1', {}, vi('Bảng này không mở được', "This board can't be opened")), el('p', {}, vi('Có thể chủ bảng đã cất nó đi, hoặc link bị thiếu.', 'Its owner may have put it away, or the link is incomplete.')), el('a', { class: 'btn red', href: '/', style: 'text-decoration:none' }, vi('Làm bảng của mình', 'Make my own'))));
if (mode === 'view') {
  const wall = el('div', { id: 'wall' }), z = el('div', { id: 'zoom' }); wall.append(z); B.append(wall, el('div', { class: 'viewbar' }, el('span'), el('a', { class: 'btn pale', href: '/' }, vi('Làm bảng của mình', 'Make my own'))));
  const r = await fetch('/api/v/' + location.pathname.split('/')[2]).catch(() => null);
  if (!r?.ok) location.reload(); else {
    const b = new Board(z); b.doc = clean((await r.json()).doc); B.querySelector('.viewbar span').textContent = b.doc.name; const fit = () => b.fit(10, 12, innerWidth - 20, innerHeight - 92); fit(); await b.set(b.doc, 'slow'); addEventListener('resize', fit);
    if (!calm) addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; const x = (e.clientX / innerWidth - .5) * -1, y = (e.clientY / innerHeight - .5) * -1, n = b.doc.pieces.length; b.doc.pieces.forEach((p, i) => { const q = b.els.get(p.i), d = (p.t === 'p' ? 3 : 9) * (.5 + i / n); q?.style.setProperty('--px', (x * d).toFixed(1) + 'px'); q?.style.setProperty('--py', (y * d).toFixed(1) + 'px'); }); wall.style.cursor = b.pick(e.clientX, e.clientY) ? 'zoom-in' : ''; });
    let down = null; wall.style.touchAction = 'pinch-zoom'; wall.addEventListener('pointerdown', e => down = [e.clientX, e.clientY]);
    wall.addEventListener('pointerup', async e => { if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 8) return; const p = b.pick(e.clientX, e.clientY); if (!p) return; if (p.t !== 'p' && p.t !== 'c') { sound('yay'); return confetti(e.clientX, e.clientY); }
      const { draw, size, picture, PAD, extra } = await import('/core.js'), [w, h] = size(p), a = w + PAD * 2, c = h + (PAD + extra(p)) * 2, u = Math.min(innerWidth * .94 / a, innerHeight * .92 / c, 1300 / w) * Math.min(devicePixelRatio || 1, 2), k = el('canvas', { role: 'img' }); k.width = a * u; k.height = c * u; k.style.width = k.width / Math.min(devicePixelRatio || 1, 2) + 'px'; const g = k.getContext('2d'); g.translate(k.width / 2, k.height / 2); g.scale(u, u); draw(g, p, await picture(p.src), u, b.doc);
      const o = el('button', { id: 'look', 'aria-label': vi('Đóng', 'Close'), onclick: () => o.remove() }, k); document.body.append(o); o.focus({ preventScroll: true }); });
    addEventListener('keydown', e => e.key === 'Escape' && document.getElementById('look')?.remove());
  }
}
if (mode === 'edit') (await import('/edit.js')).open();
