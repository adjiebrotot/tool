/* What the designer sets on the drawing set itself: the revisions, their own notes, which of the
   standard notes print, the number and name of a sheet and whether it is in the set, and section
   lines drawn anywhere on the plan (cuts), each with a sheet of its own.

   d.revs    [{ r, date, s, drn, chk, app }] oldest first; none: one row made of the title block
   d.notes   [{ s, on }] on: '' every sheet, a kind of sheet ('plan', 'sec', 'side', 'sld') or one sheet
   d.noteOff [key] the standard notes left off, by their keys (sheet.js stdNotes)
   d.sheets  { view: { no, name, off } }
   d.cuts    [{ id, a, b, side, depth, name }] a line from a to b on the site grid (E, N), looked at
             towards its left (side 1) or its right (-1), as deep as depth metres (0: all there is) */

const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
const fin = v => v !== null && v !== '' && isFinite(+v);
const R2 = v => Math.round(v * 100) / 100;

export const NOTE_ON = [['', 'Every sheet'], ['plan', 'The plan'], ['sec', 'Every section'], ['side', 'Every side elevation'], ['sld', 'The single line diagram']];
// The switchyard a side elevation is of, and the leg of it (past which of its busbars' bends)
export const sideOf = v => { const [id, k] = v.slice(5).split('@'); return { id, leg: +k || 0 }; };
// The kind of sheet a view is, for the notes: a section line's is a section
export const kindOf = v => v.startsWith('cut:') || v.startsWith('sec:') ? 'sec' : v.startsWith('side:') ? 'side' : v;
export const notesOn = (d, v) => (d.notes || []).filter(n => !n.on || n.on === v || n.on === kindOf(v));

export function cleanCut(c) {
  if (!c || !c.id || ![c.a, c.b].every(p => Array.isArray(p) && fin(p[0]) && fin(p[1]))) return null;
  const a = [R2(+c.a[0]), R2(+c.a[1])], b = [R2(+c.b[0]), R2(+c.b[1])];
  if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1) return null;
  const o = { id: String(c.id), a, b, side: +c.side < 0 ? -1 : 1, depth: fin(c.depth) && +c.depth > 0 ? Math.min(2000, R2(+c.depth)) : 0 };
  if (str(c.name, 80).trim()) o.name = str(c.name, 80);
  return o;
}
export function cleanSheetSet(src, d) {
  const revs = (Array.isArray(src.revs) ? src.revs : []).filter(r => r && typeof r === 'object').slice(0, 40)
    .map(r => ({ r: str(r.r, 8), date: /^\d{4}-\d\d-\d\d$/.test(r.date) ? r.date : '', s: str(r.s, 200), drn: str(r.drn, 40), chk: str(r.chk, 40), app: str(r.app, 40) }));
  if (revs.length) d.revs = revs;
  const cuts = (Array.isArray(src.cuts) ? src.cuts : []).map(cleanCut).filter(Boolean).slice(0, 60);
  if (cuts.length) d.cuts = cuts;
  const has = v => typeof v === 'string' && viewIn(d, v);
  const notes = (Array.isArray(src.notes) ? src.notes : []).filter(n => n && str(n.s, 1000).trim()).slice(0, 80).map(n => ({ s: str(n.s, 1000), on: NOTE_ON.some(k => k[0] === n.on) || has(n.on) ? n.on : '' }));
  if (notes.length) d.notes = notes;
  const off = [...new Set((Array.isArray(src.noteOff) ? src.noteOff : []).filter(k => typeof k === 'string' && k.length < 20))];
  if (off.length) d.noteOff = off;
  if (src.sheets && typeof src.sheets === 'object') for (const [v, s] of Object.entries(src.sheets)) {
    if (!has(v) || !s) continue;
    const o = {};
    if (str(s.no, 40).trim()) o.no = str(s.no, 40).trim();
    if (str(s.name, 120).trim()) o.name = str(s.name, 120).trim();
    if (s.off === true) o.off = true;
    if (Object.keys(o).length) (d.sheets = d.sheets || {})[v] = o;
  }
}
// Whether a design has the sheet v
export function viewIn(d, v) {
  if (v === 'plan' || v === 'sld' || v === 'dev') return true;
  const id = v.slice(v.indexOf(':') + 1);
  if (v.startsWith('sec:')) return d.yards.some(y => y.bays.some(b => b.id === id));
  if (v.startsWith('side:')) { const e = sideOf(v); return d.yards.some(y => y.id === e.id && (!e.leg || (y.bends || []).length >= e.leg)); }
  return v.startsWith('cut:') && (d.cuts || []).some(c => c.id === id);
}
// What belongs to a sheet the design no longer has goes with the sheet
export function pruneSheets(d) {
  const gone = v => !viewIn(d, v);
  if (d.marks) { d.marks = d.marks.filter(m => !gone(m.v)); if (!d.marks.length) delete d.marks; }
  if (d.notes) { d.notes = d.notes.filter(n => !n.on || !n.on.includes(':') || !gone(n.on)); if (!d.notes.length) delete d.notes; }
  if (d.sheets) { for (const v of Object.keys(d.sheets)) if (gone(v)) delete d.sheets[v]; if (!Object.keys(d.sheets).length) delete d.sheets; }
}

// The revisions the sheets print, oldest first: the designer's, or one made of the title block
export const revsOf = d => d.revs && d.revs.length ? d.revs : [{ r: 'A', date: d.meta.date, s: d.meta.status || 'Concept', drn: d.meta.drawn, chk: d.meta.checked, app: d.meta.approved }];
// The revision after a revision mark: B after A, AA after Z, 2 after 1, P3 after P2
export function nextRev(r) {
  const m = /^(.*?)(\d+)$/.exec(r || '');
  if (m) return m[1] + String(+m[2] + 1).padStart(m[2].length, '0');
  if (!/^[A-Za-z]+$/.test(r || '')) return 'A';
  const s = r.toUpperCase().split('');
  let i = s.length - 1;
  while (i >= 0 && s[i] === 'Z') s[i--] = 'A';
  if (i < 0) return 'A' + s.join('');
  s[i] = String.fromCharCode(s[i].charCodeAt(0) + 1);
  return s.join('');
}

/* A section line as the views use it, in the site's own metres: o where it starts, h the way it runs
   to the right as it is looked at, L its length, depth how far it sees */
export function cutLine(d, c) {
  const g = [d.site.e0 || 0, d.site.n0 || 0], a = [c.a[0] - g[0], c.a[1] - g[1]], b = [c.b[0] - g[0], c.b[1] - g[1]], [p, q] = c.side < 0 ? [b, a] : [a, b], L = Math.hypot(q[0] - p[0], q[1] - p[1]);
  return { o: p, e: q, h: [(q[0] - p[0]) / L, (q[1] - p[1]) / L], L, depth: c.depth > 0 ? c.depth : 1e9 };
}
/* The site grid's corner set anew: what is drawn on the plan and the section lines stay on the design,
   and a background stays on the ground it was set out on. all: the background keeps its place too */
export function shiftGrid(d, e0, n0, all) {
  const dx = e0 - (d.site.e0 || 0), dy = n0 - (d.site.n0 || 0), R = v => Math.round(v * 1000) / 1000;
  d.site.e0 = e0; d.site.n0 = n0;
  for (const m of d.marks || []) if (m.v === 'plan') for (const q of m.p) { q[0] = R(q[0] + dx); q[1] = R(q[1] + dy); }
  for (const c of d.cuts || []) for (const k of ['a', 'b']) c[k] = [R2(c[k][0] + dx), R2(c[k][1] + dy)];
  if (all) for (const u of d.under || []) { u.x = R(u.x + dx); u.y = R(u.y + dy); }
}
export const cutOf = (d, v) => (d.cuts || []).find(c => c.id === (v.startsWith('cut:') ? v.slice(4) : v));
