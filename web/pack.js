// A board kept in a picture: an ordinary PNG with one extra chunk, "vbRd", that holds the document and its photos.
// Chunk data: "VB1\n", length of the JSON (uint32), JSON { doc, files: [{ size, type }] }, then the photos one after the other.
// In the JSON a photo is named by its place in the list. The edit key and the board's id never go into the file.
import { clean } from '/core.js';
const SIGN = [137, 80, 78, 71, 13, 10, 26, 10], NAME = 'vbRd', MAGIC = 'VB1\n', bytes = s => new TextEncoder().encode(s), text = b => new TextDecoder().decode(b);
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = (...parts) => { let c = ~0; for (const b of parts) for (let i = 0; i < b.length; i++) c = TABLE[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
const u32 = n => { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, n); return b; };
const read = async b => new Uint8Array(await b.arrayBuffer()), num = (b, i) => new DataView(b.buffer, b.byteOffset).getUint32(i);

export async function pack(png, doc) { // PNG blob + document -> PNG blob with the board inside
  const srcs = [...new Set(doc.pieces.map(p => p.src).filter(Boolean))], files = [];
  for (const s of srcs) { const r = await fetch(s); if (!r.ok) throw new Error('photo ' + r.status); files.push(await r.blob()); }
  const head = bytes(JSON.stringify({ doc: { ...doc, pieces: doc.pieces.map(p => p.src ? { ...p, src: srcs.indexOf(p.src) } : p) }, files: files.map(f => ({ size: f.size, type: f.type })) }));
  const data = [bytes(MAGIC), u32(head.length), head, ...await Promise.all(files.map(read))], size = data.reduce((n, b) => n + b.length, 0), end = png.size - 12; // before IEND
  return new Blob([png.slice(0, end), u32(size), bytes(NAME), ...data, u32(crc(bytes(NAME), ...data)), png.slice(end)], { type: 'image/png' });
}

// null: no board in this file. Throws when there is one but it is damaged.
export async function unpack(file) {
  const s = await read(file.slice(0, 8)); if (SIGN.some((v, i) => s[i] !== v)) return null;
  for (let at = 8; at + 12 <= file.size;) {
    const h = await read(file.slice(at, at + 8)), n = num(h, 0), name = text(h.subarray(4)); if (name === 'IEND') return null;
    if (name !== NAME) { at += n + 12; continue; }
    const d = await read(file.slice(at + 8, at + 8 + n)), c = await read(file.slice(at + 8 + n, at + 12 + n));
    if (d.length !== n || c.length !== 4 || crc(h.subarray(4), d) !== num(c, 0) || text(d.subarray(0, 4)) !== MAGIC) throw new Error('damaged');
    const k = num(d, 4), { doc, files } = JSON.parse(text(d.subarray(8, 8 + k))); let i = 8 + k;
    return { doc, files: files.slice(0, 500).map(f => { const b = new Blob([d.subarray(i, i += f.size)], { type: String(f.type) }); return b; }) };
  }
  return null;
}

// Makes a new board out of it and returns its address. Boards that already exist are never touched.
export async function revive({ doc, files }, step = () => { }) {
  const ask = async (url, o) => { const r = await fetch(url, o); if (!r.ok) throw r.status; return r.json(); }, as = b => ({ headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
  const b = await ask('/api/boards', { method: 'POST', ...as({ doc: clean({ ...doc, pieces: [] }) }) }), auth = { 'X-Key': b.key }, used = [...new Set(doc.pieces.map(p => p.src).filter(n => Number.isInteger(n) && files[n]))], src = new Map(); let n = 0;
  try {
    await Promise.all([0, 1, 2].map(async () => { for (let i; (i = used.pop()) !== undefined;) { src.set(i, (await ask(`/api/b/${b.id}/img`, { method: 'POST', headers: { ...auth, 'Content-Type': files[i].type }, body: files[i] })).src); step(++n, src.size + used.length); } }));
    const d = clean({ ...doc, pieces: doc.pieces.map(p => p.src === undefined ? p : { ...p, src: src.get(p.src) }) });
    const o = as({ doc: d, rev: b.rev }); await ask('/api/b/' + b.id, { method: 'PUT', headers: { ...auth, ...o.headers }, body: o.body });
  } catch (e) { fetch('/api/b/' + b.id, { method: 'DELETE', headers: auth }).catch(() => { }); throw e; }
  return `/b/${b.id}#${b.key}`;
}
