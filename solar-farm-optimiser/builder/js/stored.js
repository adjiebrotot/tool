/* Solar Farm Site Optimiser: a Quick Start's stored file, unpacked. _build/qs.mjs writes them. */
export const STORED = {
  merredin: { name: 'Merredin', place: 'Western Australia', size: '388 ha', box: [118.22239, -31.5618, 118.25618, -31.52118], points: ['100 MW grid connection', 'Trackers on gently rolling farmland'] },
  nyngan: { name: 'Nyngan', place: 'New South Wales', size: '449 ha', box: [147.06636, -31.56963, 147.10605, -31.54135], points: ['102 MW grid connection', 'Fixed thin film panels on flat ground', 'Checked against its real output'] },
  java: { name: 'A site in Java', place: 'Indonesia', size: '120 ha', box: [108.06404, -6.56515, 108.08029, -6.54447], points: ['Near the equator, more cloud', 'Paid Indonesia’s ceiling price', 'Shows how the best spacing moves'] }
};
const ints = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new Int16Array(u.buffer); };
export function weatherOf(w) {
  const o = { t0: w.t0, n: w.n, elev: w.elev }; for (const [k, f] of Object.entries(w.k)) o[k] = Array.from(ints(w[k]), v => v === -32768 ? null : v / f); return o;
}
export function mapOf(m) {
  const d = ints(m.d), a = new Float32Array(d.length), W = m.W, v = new Int32Array(d.length); for (let i = 0; i < d.length; i++) { v[i] = d[i] + (i % W ? v[i - 1] : i ? v[i - W] : 0); a[i] = (v[i] + m.z0) / 100; } return { z: m.z, s: m.s, x0: m.x0, y0: m.y0, W, H: m.H, a };
}
const kept = new Map();
export async function stored(key) {
  if (!kept.has(key)) { const r = await fetch(new URL(`../../qs/${key}.json`, import.meta.url)); if (!r.ok) throw new Error('The stored site did not load.'); const f = await r.json(); kept.set(key, { ...f, wx: weatherOf(f.wx), map: mapOf(f.map) }); }
  return kept.get(key);
}
/* The Quick Start whose stored heights cover a box, if any. */
export const covering = b => Object.keys(STORED).find(k => { const q = STORED[k].box; return b[0] >= q[0] && b[1] >= q[1] && b[2] <= q[2] && b[3] <= q[3]; });
