/* Solar Farm Site Optimiser: the page's side of the worker. */
import { S, emit, on } from './state.js';
import { debounce } from '../../../farm-kit/builder-shell.js';
const w = new Worker(new URL('../../sf-worker.js', import.meta.url), { type: 'module' }), open = new Map(); let id = 0;
w.onmessage = e => { const m = e.data, q = open.get(m.id); if (!q) return; if (m.say) { if (q.say) q.say(m.say); return; } open.delete(m.id); if (m.error) { console.error('Solar Farm worker:', m.stack || m.error); q.no(Object.assign(new Error(m.error), { worker: true })); } else q.ok(m.gone ? undefined : m.ok); };
w.onerror = e => { const q = [...open.values()]; open.clear(); q.forEach(x => x.no(new Error(e.message || 'The worker stopped.'))); };
export const ask = (type, load, say) => new Promise((ok, no) => { open.set(++id, { ok, no, say }); w.postMessage({ type, id, ...load }); });
export const stop = all => w.postMessage({ type: 'stop', all });

/* The figures of the design on the page, after every change. The last answer wins. */
let seq = 0, calm = 0; const run = debounce(async o => {
  const my = ++seq; clearTimeout(calm); if (!S.doc.rings.length) { S.fig = S.land = null; S.busy = false; emit('fig'); return; }
  S.busy = true; emit('busy'); try { const l = await ask('land', { job: S.job }); if (my !== seq) return; if (l) { S.land = l; emit('land'); } if (!S.wx || S.searching) { if (!S.wx) { S.fig = null; emit('fig'); } return; }
    const f = await ask('figure', { job: S.job, pick: S.pick }); if (my !== seq || !f) return; S.fig = f; S.at = Date.now(); emit('fig'); if (f.quick) calm = setTimeout(settled, 1500, my); } catch (e) { if (my === seq) { S.fig = null; emit('fig'); emit('trouble', e); } } finally { if (my === seq) { S.busy = false; emit('busy'); } }
}, 60);
/* An edit starts from the heights the last design had, which is quick and lands within a few cubic metres. Once the edits stop, the
   ground is worked out from nothing, so a design gives the same figures however it was reached, and whoever opens its link. */
async function settled(my) { if (my !== seq || S.searching) return; const f = await ask('figure', { job: S.job, pick: S.pick, cold: true }).catch(() => null); if (f && my === seq && !S.searching) { S.fig = f; S.at = Date.now(); emit('fig'); } }
on('work', o => run(o)); export const work = run;
