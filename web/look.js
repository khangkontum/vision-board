// Looking at a shared board. A camera over the board: tap a thing and it flies there, swipe for the next one, tap again for
// the whole board; two fingers (or the wheel) zoom freely.
import { clean, vi, size, height, extra, dark, pickOf, WALLS } from '/core.js';
import { Board, el, confetti, sound, calm } from '/board.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), MAX = 9;
const arrow = d => el('span', { html: `<svg class="ic" viewBox="0 0 24 24"><path d="${d}"/></svg>` });

export async function look(raw) {
  const doc = clean(raw), wall = el('div', { id: 'wall' }), zoom = el('div', { id: 'zoom' }), b = new Board(zoom); b.doc = doc; wall.append(zoom);
  const list = tour(doc), count = el('b', { 'aria-live': 'polite' }), touch = matchMedia('(pointer:coarse)').matches;
  const whole = el('div', { class: 'part' }, el('p', {}, el('strong', {}, doc.name), list.length && touch ? el('small', {}, vi('Chạm vào một món để xem gần', 'Tap something to look closer')) : null),
    list.length ? el('button', { class: 'btn red', onclick: () => to(0) }, vi('Xem từng món', 'Look closer')) : null, el('a', { class: 'btn pale', href: '/' }, vi('Làm bảng của mình', 'Make my own')));
  const near = el('div', { class: 'part near', hidden: true }, el('button', { class: 'round', 'aria-label': vi('Món trước', 'Previous'), onclick: () => step(-1) }, arrow('M15 5l-7 7 7 7')), count, el('button', { class: 'round', 'aria-label': vi('Món kế', 'Next'), onclick: () => step(1) }, arrow('M9 5l7 7-7 7')), el('button', { class: 'btn pale', onclick: () => now >= 0 ? leave() : home() }, vi('Xem cả bảng', 'Whole board')));
  const bar = el('div', { class: 'viewbar' }, whole, near); bar.style.color = dark(pickOf(WALLS, doc.wall)) ? '#fff' : 'var(--ink)'; document.body.append(wall, bar);

  // ---- camera: screen = board * k + (x, y) ----
  const cam = { x: 0, y: 0, k: 1 }; let now = -1, free = false, raf = 0, room = 96, deep = false;
  const vw = () => wall.clientWidth, vh = () => wall.clientHeight;
  const seen = p => { const e = b.els.get(p.i); if (!e) return false; const r = e.getBoundingClientRect(); return r.right > -40 && r.left < vw() + 40 && r.bottom > -40 && r.top < vh() + 40; };
  b.zoomOf = p => cam.k > 1.05 && seen(p) ? cam.k : 1; // only what is in sight is drawn large, or a phone runs out of memory
  const put = () => { zoom.style.transform = `translate(${cam.x}px,${cam.y}px) scale(${cam.k})`; }, rest = () => { b.zoom = cam.k; b.sharpen(); shown(); };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };
  function fly(t, ms = 480) {
    stop(); const f = { ...cam }, t0 = performance.now(); if (calm) ms = 0; b.zoom = t.k; shown(t.k);
    const go = at => { const q = ms ? clamp((at - t0) / ms, 0, 1) : 1, e = 1 - (1 - q) ** 3; for (const i of ['x', 'y', 'k']) cam[i] = f[i] + (t[i] - f[i]) * e; put(); if (q < 1) raf = requestAnimationFrame(go); else { raf = 0; rest(); } }; go(t0);
  }
  const frame = () => ({ x: b.frame.offsetLeft, y: b.frame.offsetTop, w: b.frame.offsetWidth, h: b.frame.offsetHeight });
  // the nearest place where the board still fills the view
  function kept(c) {
    const k = clamp(c.k, 1, MAX); if (k <= 1.001) return { x: 0, y: 0, k: 1 }; const f = frame(), side = (v, at, len, view) => len * k <= view ? (view - len * k) / 2 - at * k : clamp(v, view - 14 - (at + len) * k, 14 - at * k);
    return { k, x: side(c.x, f.x, f.w, vw()), y: side(c.y, f.y, f.h, vh() - room) };
  }
  // the view that shows one thing as large as it goes
  function onto(group) {
    const [x0, y0, x1, y1] = around(group), u = b.unit, H = vh() - room, k = clamp(Math.min((vw() - 28) / ((x1 - x0) * u), (H - 36) / ((y1 - y0) * u)), 1, MAX), f = frame(), pad = parseFloat(getComputedStyle(b.frame).paddingLeft);
    return { k, x: vw() / 2 - (f.x + pad + (x0 + x1) / 2 * u) * k, y: H / 2 + 4 - (f.y + pad + (y0 + y1) / 2 * u) * k };
  }
  function fit() { bar.classList.toggle('low', vh() < 480); whole.hidden = false; near.hidden = true; room = bar.offsetHeight + 12; shown(); /* room for the larger of the two bars */ b.fit(10, 10, vw() - 20, vh() - room - 10); if (now >= 0 && !free) fly(onto(list[now]), 0); else fly(kept(cam), 0); }

  // ---- one thing at a time ----
  const box = (o, p) => { const a = -o.r * Math.PI / 180, dx = p.x - o.x, dy = p.y - o.y, [w, h] = size(o); return Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) < w / 2 && Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) < h / 2 + extra(o); };
  function light() {
    const some = list[now] || [], all = doc.pieces; b.layer.classList.toggle('one', some.length > 0);
    all.forEach((q, i) => { const on = some.some(p => { const n = all.indexOf(p); return q === p || (i > n && q.t !== 'p' && q.t !== 'c' && box(p, q)) || (p.t === 'x' && i < n && q.t === 's' && box(q, p)); }); b.els.get(q.i)?.classList.toggle('lit', on); }); shown();
  }
  // the bar: about the board, about one thing, or only the way back while zoomed in
  function shown(k = cam.k) { const one = now >= 0, away = one || k > 1.01; whole.hidden = away; near.hidden = !away; near.classList.toggle('only', !one); if (one) count.textContent = `${now + 1}/${list.length}`; }
  function to(i) { const first = now < 0; now = (i + list.length) % list.length; free = false; light(); fly(onto(list[now]), first ? 520 : 420); if (!deep) { deep = true; history.pushState({ near: 1 }, ''); } } // the phone's back button returns to the whole board
  const step = d => to(now + d), home = () => { now = -1; free = false; light(); fly({ x: 0, y: 0, k: 1 }); }, leave = () => { if (deep) history.back(); else home(); };
  addEventListener('popstate', () => { deep = false; home(); });

  // ---- fingers ----
  const P = new Map(); let g = null, tapped = 0;
  const mid = () => { const [p, q] = [...P.values()]; return q ? { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, d: Math.hypot(p.x - q.x, p.y - q.y) || 1 } : { x: p.x, y: p.y, d: 1 }; };
  const grip = () => { const m = mid(); g = { ...g, m, c: { ...cam }, n: P.size, trail: [[performance.now(), m.x, m.y]] }; };
  wall.addEventListener('pointerdown', e => { if (e.button) return; stop(); try { wall.setPointerCapture(e.pointerId); } catch { } P.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (P.size === 1) g = { at: [e.clientX, e.clientY], far: 0, most: 1 }; if (P.size > 2) return; g.most = Math.max(g.most, P.size); grip(); });
  wall.addEventListener('pointermove', e => {
    if (!P.has(e.pointerId) || !g) return; P.set(e.pointerId, { x: e.clientX, y: e.clientY }); const m = mid(); g.far = Math.max(g.far, Math.hypot(e.clientX - g.at[0], e.clientY - g.at[1])); if (P.size === 1 && g.far < 8) return;
    if (P.size > 1) { if (now >= 0 && Math.abs(m.d / g.m.d - 1) > .06) free = true; let k = g.c.k * m.d / g.m.d; k = k > MAX ? MAX * (k / MAX) ** .3 : k < 1 ? k ** .5 : k; cam.k = k; cam.x = m.x - (g.m.x - g.c.x) / g.c.k * k; cam.y = m.y - (g.m.y - g.c.y) / g.c.k * k; }
    else if (now >= 0 && !free) { cam.x = g.c.x + m.x - g.m.x; cam.y = g.c.y + (m.y - g.m.y) * .35; }
    else if (cam.k > 1.01) { const c = { k: cam.k, x: g.c.x + m.x - g.m.x, y: g.c.y + m.y - g.m.y }, q = kept(c); cam.x = q.x + (c.x - q.x) * .35; cam.y = q.y + (c.y - q.y) * .35; }
    put(); g.trail.push([performance.now(), m.x, m.y]); if (g.trail.length > 6) g.trail.shift();
  });
  const up = e => {
    if (!P.delete(e.pointerId) || !g) return; if (P.size) return grip(); const q = g, [t0, x0, y0] = q.trail[0], [t1, x1, y1] = q.trail.at(-1), dt = Math.max(16, t1 - t0), fresh = performance.now() - t1 < 60, vx = fresh ? (x1 - x0) / dt : 0, vy = fresh ? (y1 - y0) / dt : 0; g = null;
    if (e.type === 'pointercancel') return settle(0, 0); if (q.most === 1 && q.far < 8) return tap(e.clientX, e.clientY);
    if (now >= 0 && !free) { const dx = x1 - q.at[0]; if (q.most === 1 && (Math.abs(dx) > vw() * .22 || (Math.abs(vx) > .35 && Math.abs(dx) > 24)) && Math.abs(dx) > Math.abs(y1 - q.at[1])) return list.length > 1 ? step(dx < 0 ? 1 : -1) : fly(onto(list[now]), 260); return fly(onto(list[now]), 260); }
    settle(vx, vy);
  };
  const settle = (vx, vy) => { const c = kept({ k: cam.k, x: cam.x + vx * 220, y: cam.y + vy * 220 }); if (c.k === 1 && now >= 0) return leave(); fly(c, Math.hypot(vx, vy) > .1 ? 620 : 260); };
  addEventListener('pointerup', up); addEventListener('pointercancel', up); for (const n of ['gesturestart', 'gesturechange']) addEventListener(n, e => e.preventDefault()); // Safari's own page zoom
  function tap(x, y) {
    const t = performance.now(); if (t - tapped < 320) return; tapped = t; if (now >= 0) return leave(); const p = b.pick(x, y); let i = list.findIndex(l => l.includes(p)); if (i < 0 && p?.t === 'x') i = list.findLastIndex(([o]) => o.t === 'p' && box(o, p));
    if (i >= 0) return to(i); if (cam.k > 1.01) return fly({ x: 0, y: 0, k: 1 }); if (p) { sound('yay'); confetti(x, y); }
  }
  let calmDown = 0; wall.addEventListener('wheel', e => { e.preventDefault(); stop(); if (now >= 0) free = true; if (e.ctrlKey || e.deltaMode || Math.abs(e.deltaY) >= 80) { const k = clamp(cam.k * Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0022)), 1, MAX); cam.x = e.clientX - (e.clientX - cam.x) / cam.k * k; cam.y = e.clientY - (e.clientY - cam.y) / cam.k * k; cam.k = k; } else if (cam.k > 1.01) { cam.x -= e.deltaX; cam.y -= e.deltaY; } Object.assign(cam, kept(cam)); put(); clearTimeout(calmDown); calmDown = setTimeout(() => cam.k === 1 && now >= 0 ? leave() : rest(), 160); }, { passive: false });
  addEventListener('keydown', e => { if (e.key === 'Escape') return now >= 0 ? leave() : home(); const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d && list.length) { e.preventDefault(); now < 0 ? to(d > 0 ? 0 : list.length - 1) : step(d); } });
  // with a mouse the pieces float a little
  if (!calm) addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || P.size) return; const on = cam.k < 1.01, x = on ? .5 - e.clientX / innerWidth : 0, y = on ? .5 - e.clientY / innerHeight : 0, n = doc.pieces.length; doc.pieces.forEach((p, i) => { const q = b.els.get(p.i), d = (p.t === 'p' ? 3 : 9) * (.5 + i / n); q?.style.setProperty('--px', (x * d).toFixed(1) + 'px'); q?.style.setProperty('--py', (y * d).toFixed(1) + 'px'); }); wall.style.cursor = now >= 0 ? 'zoom-out' : list.flat().includes(b.pick(e.clientX, e.clientY)) ? 'zoom-in' : ''; });

  fit(); await b.set(doc, 'slow'); fit(); addEventListener('resize', fit);
}

// what is worth a stop, in reading order: pictures, cut-outs and words; words written on a picture are seen together with it
function tour(doc) {
  const H = height(doc), rows = Math.max(1, Math.round(H / 22)), on = (o, p) => { const [w, h] = size(o); return Math.abs(p.x - o.x) < w / 2 && Math.abs(p.y - o.y) < h / 2 + extra(o); };
  const L = doc.pieces.filter((p, n) => p.t === 'p' || p.t === 'c' || (p.t === 'x' && !doc.pieces.some((o, m) => m < n && o.t === 'p' && on(o, p)))), row = p => Math.min(rows - 1, Math.floor(p.y / (H / rows)));
  L.sort((a, c) => row(a) - row(c) || a.x - c.x); const out = [];
  for (const p of L) { const [x0, y0, x1, y1] = around([p]), mate = p.t === 'x' && out.find(l => l[0].t === 'x' && l.some(q => { const [a, b, c, d] = around([q]); return x0 < c && x1 > a && y0 < d + 2 && y1 > b - 2; })); if (mate) mate.push(p); else out.push([p]); } // lines of one saying
  return out;
}
// the upright box around some pieces, in board units
function around(group) {
  const B = [1e9, 1e9, -1e9, -1e9]; for (const p of group) { const a = p.r * Math.PI / 180, [w, h0] = size(p), e = extra(p), h = h0 + e, W = (Math.abs(w * Math.cos(a)) + Math.abs(h * Math.sin(a))) / 2, T = (Math.abs(w * Math.sin(a)) + Math.abs(h * Math.cos(a))) / 2, y = p.y + e / 2 * Math.cos(a), x = p.x - e / 2 * Math.sin(a); B[0] = Math.min(B[0], x - W); B[1] = Math.min(B[1], y - T); B[2] = Math.max(B[2], x + W); B[3] = Math.max(B[3], y + T); }
  return B;
}
