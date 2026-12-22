/* A survey drawing or a picture under the plan: a scan, an aerial photograph, a page of a PDF or a
   DXF, laid on the site at its true size, locked under the design and drawn with it.

   d.under [{ id, name, a, kind: 'img' | 'cad', w, h, x, y, k, rot, op, hide, free, noPrint }]
     a     the key of its content, kept beside the design (assets, below), not in it
     w, h  its size in its own units: pixels of a picture, drawing units of a DXF
     x, y  where its lower left corner stands on the site grid (E, N)
     cx, cy  where a DXF says that corner stands (E, N); mm: millimetres of a PDF page to a pixel
     k     metres to one of its units; rot, degrees counter-clockwise about that corner
     op    how strongly it is drawn, 0.05 to 1; free: unlocked, so the pointer can pick and move it

   Where it stands is set by its own coordinates (a DXF on the site grid), by a distance known between
   two points of it, or by two points of it and the two places they belong (fitTwo). */

const fin = v => v !== null && v !== '' && isFinite(+v);
export function cleanUnder(list) {
  return (Array.isArray(list) ? list : []).filter(u => u && typeof u.id === 'string' && typeof u.a === 'string' && +u.w > 0 && +u.h > 0).slice(0, 8).map(u => {
    const o = { id: u.id, name: typeof u.name === 'string' ? u.name.slice(0, 120) : 'Background', a: u.a, kind: u.kind === 'cad' ? 'cad' : 'img', w: +u.w, h: +u.h, x: fin(u.x) ? +u.x : 0, y: fin(u.y) ? +u.y : 0, k: +u.k > 0 ? +u.k : 0.1, rot: fin(u.rot) ? ((+u.rot % 360) + 360) % 360 : 0, op: fin(u.op) ? Math.min(1, Math.max(0.05, +u.op)) : 0.5 };
    for (const k of ['cx', 'cy', 'mm']) if (fin(u[k])) o[k] = +u[k];
    for (const k of ['hide', 'free', 'noPrint']) if (u[k] === true) o[k] = true;
    return o;
  });
}

/* ---- Its content, beside the design: a picture as a data URL, a DXF as its lines ---- */
const STORE = new Map();
export const asset = id => STORE.get(id) || null;
export function keep(data) {
  const s = typeof data === 'string' ? data : JSON.stringify(data);
  let h = 5381, g = 52711;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h = (h * 33) ^ c; g = (g * 33) ^ c; }
  const id = 'a' + (h >>> 0).toString(36) + (g >>> 0).toString(36) + s.length.toString(36);
  if (!STORE.has(id)) { STORE.set(id, data); toDb(id, data); }
  return id;
}
// What a design file carries of them, and taking them from one
export const assetsOf = d => { const o = {}; for (const u of d.under || []) if (STORE.has(u.a)) o[u.a] = STORE.get(u.a); return o; };
export function takeAssets(o) { if (o && typeof o === 'object') for (const [id, v] of Object.entries(o)) if (/^a[a-z0-9]{6,40}$/.test(id) && okAsset(v)) { STORE.set(id, v); toDb(id, v); } }
const okAsset = v => typeof v === 'string' ? /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v) : !!v && Array.isArray(v.l) && v.l.every(p => Array.isArray(p) && p.every(Number.isFinite)) && (!v.t || Array.isArray(v.t));
/* Between visits they are kept in the browser's own database (a picture is too big for the store the
   design is kept in) */
let db = null;
function open() {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('no database'));
  return db || (db = new Promise((ok, no) => { const r = indexedDB.open('sdb-under', 1); r.onupgradeneeded = () => r.result.createObjectStore('a'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }));
}
const run = (mode, fn) => open().then(b => new Promise((ok, no) => { const t = b.transaction('a', mode), q = fn(t.objectStore('a')); t.oncomplete = () => ok(q && q.result); t.onerror = () => no(t.error); }));
function toDb(id, v) { run('readwrite', s => s.put(v, id)).catch(() => { /* a private window: kept until it closes */ }); }
// The content of a design's backgrounds, read back from the last visit; says whether any came
export async function recall(d) {
  let any = false;
  for (const u of d.under || []) if (!STORE.has(u.a)) { try { const v = await run('readonly', s => s.get(u.a)); if (v && okAsset(v)) { STORE.set(u.a, v); any = true; } } catch (e) { /* none kept */ } }
  return any;
}
// Those the design opened from the last visit no longer uses, let go before anything can be undone
export function dropAssets(used) { run('readonly', s => s.getAllKeys()).then(ks => { const gone = (ks || []).filter(k => !used.has(k)); if (gone.length) return run('readwrite', s => { for (const k of gone) s.delete(k); }); }).catch(() => {}); }

/* ---- Where a point of it stands ---- */
const cs = u => [Math.cos(u.rot * Math.PI / 180), Math.sin(u.rot * Math.PI / 180)];
// From its own units (x right, y up from its lower left corner) to the site grid, and back
export function outOf(u, p) { const [c, s] = cs(u), x = p[0] * u.k, y = p[1] * u.k; return [u.x + x * c - y * s, u.y + x * s + y * c]; }
export function into(u, p) { const [c, s] = cs(u), x = p[0] - u.x, y = p[1] - u.y; return [(x * c + y * s) / u.k, (y * c - x * s) / u.k]; }
export const cornersOf = u => [[0, 0], [u.w, 0], [u.w, u.h], [0, u.h]].map(p => outOf(u, p));
const R = (v, n) => Math.round(v * n) / n;
// Its scale by a distance known between two places on it as it lies: the first stays where it is
export function scaleBy(u, p, q, dist) {
  const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
  if (!(dist > 0) || !(L > 1e-6)) return false;
  const a = into(u, p);
  u.k = u.k * dist / L;
  const n = outOf(u, a);
  u.x = R(u.x + p[0] - n[0], 1e4); u.y = R(u.y + p[1] - n[1], 1e4);
  return true;
}
// Two places on it, p and q as it lies, taken to where they belong, P and Q: moved, turned and scaled
export function fitTwo(u, p, q, P, Q) {
  const L0 = Math.hypot(q[0] - p[0], q[1] - p[1]), L1 = Math.hypot(Q[0] - P[0], Q[1] - P[1]);
  if (!(L0 > 1e-6) || !(L1 > 1e-6)) return false;
  const a = into(u, p), turn = Math.atan2(Q[1] - P[1], Q[0] - P[0]) - Math.atan2(q[1] - p[1], q[0] - p[0]);
  u.k = u.k * L1 / L0;
  u.rot = R((((u.rot + turn * 180 / Math.PI) % 360) + 360) % 360, 1e5);
  const n = outOf(u, a);
  u.x = R(u.x + P[0] - n[0], 1e4); u.y = R(u.y + P[1] - n[1], 1e4);
  return true;
}

/* ---- Drawing it: under everything on the plan. C: site metres to paper; print: into a file ---- */
const f3 = v => (Math.round(v * 1000) / 1000).toString();
const PATHS = new Map();
export function underSvg(d, C, print, esc) {
  const g = [d.site.e0 || 0, d.site.n0 || 0], out = [];
  for (const u of d.under || []) {
    const v = asset(u.a);
    if (!v || u.hide || (print && u.noPrint)) continue;
    // (its lower left corner and its two sides on paper, as the matrix that lays it there)
    const at = p => { const q = outOf(u, p); return C([q[0] - g[0], q[1] - g[1]]); }, o = at([0, 0]), a = at([u.w, 0]), b = at([0, u.h]);
    const X = [(a[0] - o[0]) / u.w, (a[1] - o[1]) / u.w], Y = [(b[0] - o[0]) / u.h, (b[1] - o[1]) / u.h];
    const pick = u.free && !print ? ' data-o="' + u.id + '"' : ' pointer-events="none"';
    if (u.kind === 'img') {
      // (a picture runs down from its top left corner)
      const t = at([0, u.h]);
      out.push('<g class="sd-under"' + pick + ' opacity="' + u.op + '" transform="matrix(' + [X[0], X[1], -Y[0], -Y[1], t[0], t[1]].map(n => n.toFixed(6)).join(' ') + ')"><image href="' + v + '" width="' + u.w + '" height="' + u.h + '" preserveAspectRatio="none"/></g>');
    } else {
      let D = PATHS.get(u.a);
      if (!D) { D = v.l.map(l => { let s = 'M' + f3(l[0]) + ' ' + f3(l[1]) + 'L'; for (let i = 2; i < l.length; i += 2) s += (i > 2 ? ' ' : '') + f3(l[i]) + ' ' + f3(l[i + 1]); return s; }).join(''); PATHS.set(u.a, D); }
      const s = Math.hypot(X[0], X[1]) || 1;
      out.push('<g class="sd-under"' + pick + ' opacity="' + u.op + '" transform="matrix(' + [X[0], X[1], Y[0], Y[1], o[0], o[1]].map(n => n.toFixed(6)).join(' ') + ')"><path class="sd-ucad"' + (print ? ' stroke-width="' + f3(0.13 / s) + '"' : '') + ' d="' + D + '"/>' +
        (v.t || []).map(t => '<text class="sd-ucadt" transform="translate(' + f3(t[0]) + ' ' + f3(t[1]) + ') scale(1 -1)' + (t[3] ? ' rotate(' + f3(-t[3]) + ')' : '') + '" font-size="' + f3(t[2] / 0.7) + '">' + esc(t[4]) + '</text>').join('') + '</g>');
    }
  }
  return out.join('');
}

/* ---- Reading a DXF ----------------------------------------------------------------------------
   The lines of its model space: LINE, LWPOLYLINE, POLYLINE, CIRCLE, ARC, ELLIPSE, SPLINE (by its
   fitted or control points), SOLID, POINT, TEXT and MTEXT, and the blocks INSERT places. Gives
   { l: [[x, y, x, y, …]], t: [[x, y, h, rot, words]], x, y, w, h, k } with everything from the lower left
   corner x, y of what is drawn, k metres to a drawing unit (0: the file does not say). */
const UNIT = { 1: 0.0254, 2: 0.3048, 4: 0.001, 5: 0.01, 6: 1, 7: 1000, 10: 0.9144, 14: 0.1 };
const MAX_PTS = 400000;
export function readDxf(text) {
  if (/^AutoCAD Binary DXF/.test(text)) throw new Error('It is a binary DXF. Save it as an ASCII DXF first.');
  const L = text.split(/\r\n|\r|\n/), T = [];
  for (let i = 0; i + 1 < L.length; i += 2) T.push([+L[i].trim(), L[i + 1].trim()]);
  let i = 0, k = 0;
  const blocks = new Map(), top = [], hidden = new Set();
  // Entities until one of ends: each { type, c: Map code → [values], v: its vertices }
  const ents = ends => {
    const out = [];
    let e = null, poly = null;
    while (i < T.length) {
      const [c, v] = T[i];
      if (c === 0) {
        if (ends.includes(v)) break;
        i++;
        if (v === 'SEQEND') { poly = null; e = null; continue; }
        e = { type: v, c: new Map(), v: [] };
        if (v === 'VERTEX' && poly) poly.v.push(e); else { out.push(e); poly = v === 'POLYLINE' ? e : null; }
        continue;
      }
      if (e) { if (!e.c.has(c)) e.c.set(c, []); e.c.get(c).push(v); if (e.type === 'LWPOLYLINE') { if (c === 10) e.v.push([+v, 0, 0]); else if (e.v.length && (c === 20 || c === 42)) e.v[e.v.length - 1][c === 20 ? 1 : 2] = +v; } }
      i++;
    }
    return out;
  };
  while (i < T.length) {
    const [c, v] = T[i];
    if (c === 9 && v === '$INSUNITS') { k = UNIT[+T[i + 1][1]] || 0; i += 2; continue; }
    if (c === 0 && v === 'LAYER') { i++; let nm = '', off = false; while (i < T.length && T[i][0] !== 0) { if (T[i][0] === 2) nm = T[i][1]; if (T[i][0] === 62 && +T[i][1] < 0) off = true; if (T[i][0] === 70 && (+T[i][1] & 1)) off = true; i++; } if (off) hidden.add(nm); continue; }
    if (c === 0 && v === 'BLOCK') { i++; let nm = '', x = 0, y = 0; while (i < T.length && T[i][0] !== 0) { if (T[i][0] === 2) nm = T[i][1]; if (T[i][0] === 10) x = +T[i][1]; if (T[i][0] === 20) y = +T[i][1]; i++; } blocks.set(nm, { x, y, e: ents(['ENDBLK']) }); continue; }
    if (c === 2 && v === 'ENTITIES' && i && T[i - 1][1] === 'SECTION') { i++; top.push(...ents(['ENDSEC'])); continue; }
    i++;
  }
  const lines = [], words = [];
  let n = 0;
  const put = (pts, M) => { if (pts.length < 2 || n > MAX_PTS) return; const l = []; for (const p of pts) { if (!isFinite(p[0]) || !isFinite(p[1])) return; const q = M(p); l.push(q[0], q[1]); } n += pts.length; lines.push(l); };
  const arc = (c, r, a0, a1) => { let s = a1 - a0; while (s <= 0) s += 2 * Math.PI; const m = Math.max(6, Math.ceil(s / 0.2)), o = []; for (let j = 0; j <= m; j++) o.push([c[0] + r * Math.cos(a0 + s * j / m), c[1] + r * Math.sin(a0 + s * j / m)]); return o; };
  // A side with a bulge is an arc: the tangent of a quarter of the angle it turns through
  const bulged = (P, shut) => { const o = []; for (let j = 0; j < P.length; j++) { const a = P[j], b = P[j + 1] || (shut ? P[0] : null); o.push(a); if (!b || !a[2]) continue; const t = 4 * Math.atan(a[2]), dx = b[0] - a[0], dy = b[1] - a[1], L2 = Math.hypot(dx, dy); if (L2 < 1e-9) continue; const h = (1 / a[2] - a[2]) / 4, cx = (a[0] + b[0]) / 2 - dy * h, cy = (a[1] + b[1]) / 2 + dx * h, r = Math.hypot(a[0] - cx, a[1] - cy), a0 = Math.atan2(a[1] - cy, a[0] - cx), m = Math.max(2, Math.ceil(Math.abs(t) / 0.2)); for (let q = 1; q < m; q++) o.push([cx + r * Math.cos(a0 + t * q / m), cy + r * Math.sin(a0 + t * q / m)]); } if (shut && P.length) o.push(P[0]); return o; };
  const one = e => (c, def = 0) => { const v = e.c.get(c); return v ? +v[0] : def; };
  const D2R = Math.PI / 180;
  const draw = (list, M, deep, turn, size) => {
    for (const e of list) {
      const g = one(e), s = (c, def = '') => (e.c.get(c) || [def])[0];
      if (hidden.has(s(8)) || g(60) === 1 || g(67) === 1) continue;   // (a layer turned off, an unseen entity, a paper space one)
      // (an entity drawn on the back of the page, as a mirrored block writes it)
      const N = g(230, 1) < 0 ? p => M([-p[0], p[1], p[2]]) : M, ty = e.type;
      if (ty === 'LINE') put([[g(10), g(20)], [g(11), g(21)]], M);
      else if (ty === 'LWPOLYLINE') put(bulged(e.v, (g(70) & 1) === 1), N);
      else if (ty === 'POLYLINE') {
        if (g(70) & 80) continue;   // (a mesh)
        put(bulged(e.v.filter(v => !(one(v)(70) & 16)).map(v => [one(v)(10), one(v)(20), one(v)(42)]), (g(70) & 1) === 1), N);
      } else if (ty === 'CIRCLE') put(arc([g(10), g(20)], g(40), 0, 2 * Math.PI), N);
      else if (ty === 'ARC') put(arc([g(10), g(20)], g(40), g(50) * D2R, g(51) * D2R), N);
      else if (ty === 'ELLIPSE') { const mx = g(11), my = g(21), q = g(40, 1), a0 = g(41), a1 = g(42, 2 * Math.PI), o = []; for (let j = 0; j <= 40; j++) { const a = a0 + (a1 - a0) * j / 40, u = Math.cos(a), v = Math.sin(a) * q; o.push([g(10) + mx * u - my * v, g(20) + my * u + mx * v]); } put(o, M); }
      else if (ty === 'SPLINE') { const x = e.c.get(11) || e.c.get(10) || [], y = e.c.get(11) ? e.c.get(21) : e.c.get(20) || []; put(x.map((v, j) => [+v, +y[j]]), M); }
      else if (ty === 'SOLID' || ty === '3DFACE') put([[g(10), g(20)], [g(11), g(21)], [g(13), g(23)], [g(12), g(22)], [g(10), g(20)]], N);
      else if (ty === 'TEXT' || ty === 'MTEXT') {
        const t = (ty === 'MTEXT' ? (e.c.get(3) || []).join('') + s(1) : s(1)).replace(/\\U\+([0-9A-Fa-f]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/\\P/g, ' ').replace(/\\[A-Za-z][^;\\]*;|[{}]|\\[LlOoKk]/g, '').replace(/%%[dD]/g, '°').replace(/%%[pP]/g, '±').replace(/%%[cC]/g, 'Ø').trim();
        const h = g(40) * size;
        if (t && h > 0 && words.length < 4000) { const q = N([g(10), g(20)]); words.push([q[0], q[1], h, g(50) + turn, t.slice(0, 200)]); }
      } else if (ty === 'INSERT' && deep < 6) {
        const B = blocks.get(s(2));
        if (!B) continue;
        const sx = g(41, 1) || 1, sy = g(42, 1) || 1, a = g(50) * D2R, co = Math.cos(a), si = Math.sin(a), nc = Math.max(1, g(70, 1)), nr = Math.max(1, g(71, 1));
        for (let ci = 0; ci < Math.min(nc, 50); ci++) for (let ri = 0; ri < Math.min(nr, 50); ri++) draw(B.e, p => { const x = (p[0] - B.x) * sx + ci * g(44), y = (p[1] - B.y) * sy + ri * g(45); return N([g(10) + x * co - y * si, g(20) + x * si + y * co]); }, deep + 1, turn + g(50), size * Math.abs(sy));
      }
    }
  };
  draw(top, p => p, 0, 0, 1);
  if (!lines.length) throw new Error('No lines were found in it.');
  /* What stands far off the rest (a stray point at the origin, a title block kilometres away) would
     shrink the survey to a dot: its extent is that of the middle 99.8% of its points */
  const span = c => { const v = []; for (const l of lines) for (let j = c; j < l.length; j += 2) v.push(l[j]); v.sort((a, b) => a - b); const q = Math.floor(v.length * 0.001), lo = v[q], hi = v[v.length - 1 - q], m = (hi - lo) * 0.5 || 1; return v[0] < lo - m || v[v.length - 1] > hi + m ? [lo, hi] : [v[0], v[v.length - 1]]; };
  const [x0, x1] = span(0), [y0, y1] = span(1), pad = Math.max(x1 - x0, y1 - y0) * 0.25;
  const near = l => { for (let j = 0; j < l.length; j += 2) if (l[j] < x0 - pad || l[j] > x1 + pad || l[j + 1] < y0 - pad || l[j + 1] > y1 + pad) return false; return true; };
  const r = v => Math.round(v * 1e4) / 1e4;
  return { l: lines.filter(near).map(l => l.map((v, j) => r(v - (j % 2 ? y0 : x0)))), t: words.filter(t => near([t[0], t[1]])).map(t => [r(t[0] - x0), r(t[1] - y0), r(t[2]), r(t[3]), t[4]]), x: x0, y: y0, w: Math.max(x1 - x0, 1e-3), h: Math.max(y1 - y0, 1e-3), k };
}
