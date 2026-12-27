/* The builder's own steps, taken one after another as a reader takes them (edit.js, standalone.js, perimeter.js,
   refit.js), for the rebuilds of real substations in this folder. A step the builder refuses, or a point that is
   not there, is kept in h.missed. */
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
export const B = process.env.SDB_JS || pathToFileURL(join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'builder', 'js')).href + '/';
const M = await import(B + 'model.js'), E = await import(B + 'edit.js'), S0 = await import(B + 'standalone.js');
const { layout } = await import(B + 'layout.js'), { layoutPlant } = await import(B + 'generator.js');
const { refit, keepDiagonal } = await import(B + 'refit.js'), C = await import(B + 'conductors.js');
export { M, E, S0, C, layout, layoutPlant };
export const ft = (f, i = 0) => Math.round((f + i / 12) * 0.3048 * 1000) / 1000;
export function hand(title) {
  const d = M.normalise(M.blankDesign()), steps = [], missed = [], f = id => M.findAny(d, id);
  d.meta = Object.assign({}, d.meta, { title });
  const did = (say, fn, plan = true, fit = true) => {
    const was = JSON.parse(JSON.stringify(d)); let r;
    try { r = fn(); } catch (e) { missed.push(say + ': ' + e.message); return null; }
    if (fit && JSON.stringify(was) !== JSON.stringify(d)) { const L0 = layoutPlant(was); refit(d, was, L0, plan); keepDiagonal(d, L0, layoutPlant(d)); }
    steps.push(say); return r;
  };
  return { d, steps, missed, did, f,
    miss: (...a) => { missed.push(a.join(' ')); },
    set: (say, fn) => did(say, fn, false, false),
    el: (id, P, o = {}) => did('Properties of ' + id, () => { const q = f(id), e = q.el || q.item; if (P) e.P = Object.assign({}, e.P, P); Object.assign(e, o); }, false, false) };
}
