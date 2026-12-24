/* The findings of the checks, and what the designer decided about each: a finding accepted with a
   reason stays accepted for as long as it is the same finding, and prints on the drawing as a
   deviation (sheet.js).

   A finding is known by its rule and by what it is about, never by its words, so a name changed or
   a figure moved keeps it: key = rule | owner ids in order. d.accept keeps
     { key, why, by, date, title, text, v }
   title and text as they stood when it was accepted. If they read differently now, the finding
   says so (changed), and is accepted again or opened again by the designer. v is the wording they
   were written in: one kept from an earlier wording is compared by its figures, so a sentence
   reworded here never marks a saved design's deviation as changed. */

import { statusMap } from './status.js';
import { foundWords } from './findwords.js';

const uniq = a => [...new Set(a.filter(Boolean))];
export const idsOf = c => uniq(c.ids && c.ids.length ? c.ids : [c.o]);
export const keyOf = c => (c.code || 'rule') + '|' + idsOf(c).slice().sort().join(',');
// The wording of the findings: one more whenever the text of a finding is rewritten
export const WORDING = 2;
// The figures a finding quotes, for telling that it is no longer the one that was accepted
const figures = t => String(t || '').match(/\d+(?:[.,]\d+)*/g) || [];
function sameWords(a, c) {
  if (a.title !== c.title) return false;
  if ((a.v || 1) === WORDING) return a.text === c.text;
  const was = new Set(figures(a.text));
  return figures(c.text).every(n => was.has(n));
}

/* Sorts the checks' findings: each takes its key, the deviation it was accepted as (acc, changed)
   and whether everything it is about is to be removed (gone: it leaves with the plant). */
export function settle(list, d) {
  const by = new Map((d.accept || []).map(a => [a.key, a])), st = statusMap(d), n = new Map();
  for (const c of list) {
    // (two findings of one rule about the same things: told apart by their order)
    // (a finding about the fence was about the whole of it once: accepted then, it is still)
    let k = keyOf(c); if (c.code && by.has(c.code + '|')) k = c.code + '|';
    const i = n.get(k) || 0; n.set(k, i + 1); if (i) k += '#' + (i + 1);
    c.key = k; delete c.acc; delete c.changed; delete c.gone;
    if (c.sev === 'info') continue;
    const a = by.get(k), ids = idsOf(c).filter(id => st.has(id));
    if (a) { c.acc = a; c.changed = !sameWords(a, c); }
    else if (ids.some(id => st.get(id) === 'rm')) c.gone = true;
  }
  return list;
}
// Still to be dealt with: not accepted, not about plant on its way out
export const isOpen = c => c.sev !== 'info' && !c.acc && !c.gone;
// Findings of the same rule still open, for accepting them together
export const alike = (list, c) => list.filter(x => x !== c && isOpen(x) && x.code === c.code && x.sev === c.sev);
// A first reason to start from, where everything the finding is about stands already
export function reasonFor(c, d) {
  const st = statusMap(d), ids = idsOf(c).filter(id => st.has(id));
  if (!ids.length || !ids.every(id => st.get(id) === 'ex')) return '';
  return d.draw && d.draw.lang === 'id' ? 'Instalasi eksisting, dipertahankan sesuai kondisi terpasang.' : 'Existing installation, kept as built.';
}

export function accept(d, list, why, by, date) {
  const keys = new Set(list.map(c => c.key));
  d.accept = (d.accept || []).filter(a => !keys.has(a.key));
  for (const c of list) d.accept.push({ key: c.key, why, by, date, title: c.title, text: c.text, v: WORDING });
}
export function reopen(d, keys) {
  const off = new Set(keys);
  d.accept = (d.accept || []).filter(a => !off.has(a.key));
}
/* The deviations as the drawings number them (D1, D2…), in the order they were accepted: findings
   of one rule accepted for the same reason are one deviation, with the items it covers. stale:
   accepted findings that are no longer found, kept until the designer drops them. */
export function deviations(d, list) {
  const by = new Map(list.filter(c => c.acc).map(c => [c.key, c])), groups = new Map(), stale = [];
  for (const a of d.accept || []) {
    const c = by.get(a.key);
    if (!c) { stale.push(a); continue; }
    const k = [c.code, a.why, a.by, a.date].join('|');
    if (!groups.has(k)) groups.set(k, { no: 'D' + (groups.size + 1), code: c.code, why: a.why, by: a.by, date: a.date, ref: c.ref, found: [] });
    groups.get(k).found.push(c);
  }
  const out = [...groups.values()];
  for (const g of out) { g.title = g.found.length === 1 ? g.found[0].title : foundWords(g.code); g.changed = g.found.some(c => c.changed); }
  return { list: out, stale };
}
export function cleanAccept(list) {
  const s = (v, n) => (typeof v === 'string' ? v.slice(0, n) : ''), out = [], seen = new Set();
  for (const a of Array.isArray(list) ? list.slice(0, 2000) : []) {
    if (!a || !s(a.key, 400) || !s(a.why, 500).trim() || seen.has(a.key)) continue;
    seen.add(a.key);
    out.push(Object.assign({ key: s(a.key, 400), why: s(a.why, 500).trim(), by: s(a.by, 80), date: s(a.date, 10), title: s(a.title, 300), text: s(a.text, 1200) }, Number.isInteger(a.v) && a.v > 1 ? { v: a.v } : null));
  }
  return out;
}
