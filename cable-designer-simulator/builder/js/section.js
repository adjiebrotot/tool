/* The cross-section of a cable, drawn to scale from its design: the layers the solver meshes. The cable
   editor's 3D view (cable3d.js) takes its colours, strands and labels from here. */

import { layers } from './engine/cable.js';
import { esc } from './dom.js';

const TAU = 2 * Math.PI, S = v => +v.toFixed(2);
const RED = '#c4702f', GREY = '#b4bdc8';
/* The colour of a layer: [face, edge]. */
export function tone(c, q) {
  const metal = m => ({ cu: [RED, '#7d4015'], al: [GREY, '#737e8c'], bronze: ['#b88a45', '#74531f'], pb: ['#8d9098', '#5b5e66'], ss: ['#aab3ba', '#6b747b'], steel: ['#9aa5a6', '#5d6869'] })[m] || [GREY, '#737e8c'];
  switch (q.key) {
    case 'duct': return ['#f3d98b', '#a88a33'];
    case 'con': return metal(c.con.mat);
    case 'ins': case 'belt': return { xlpe: ['#eef1f5', '#a5adb9'], pe: ['#eef1f5', '#a5adb9'], epr: ['#c98a80', '#8c5148'], pvc: ['#dfe3e8', '#98a0ab'], oil: ['#dcbf8c', '#97793f'], ppl: ['#e3cda0', '#97793f'], mi: ['#cda874', '#8a6a37'] }[c.ins.mat];
    case 'tape': case 'cs': case 'is': return ['#33383f', '#15181c'];
    case 'wb': return ['#6a6f76', '#3b3f45'];
    case 'ms': return metal(c.ms.mat);
    case 'sh': return metal({ pb: 'pb', al: 'al', cal: 'al', cu: 'cu', ss: 'ss' }[c.sh.type]);
    case 'fill': return ['#c9c4b8', '#8f8a7d'];
    case 'bed': return ['#4a4e55', '#24272b'];
    case 'arm': return metal(c.arm.type === 'tape' ? 'steel' : c.arm.type);
    case 'ij': return c.ij.mat === 'pvc' ? ['#4b4f57', '#24272b'] : ['#2c3037', '#111317'];
    case 'jk': return { pp: ['#3a372f', '#171510'], pvc: ['#30343b', '#121418'], cr: ['#2f3136', '#121418'] }[c.jk.mat] || ['#24282f', '#0d0f12'];
  }
  return ['#888', '#444'];
}
export function layerName(c, q) {
  const ins = { xlpe: 'XLPE', epr: 'EPR', pe: 'PE', pvc: 'PVC', oil: 'Oil-filled paper', ppl: 'PPL', mi: 'Paper' }[c.ins.mat], jk = { pe: 'PE', pvc: 'PVC', cr: 'Polychloroprene', pp: 'Polypropylene yarn', semi: 'Semiconducting' };
  return q.key === 'con' ? (c.con.mat === 'cu' ? 'Copper conductor' : 'Aluminium conductor') : q.key === 'ins' ? ins + ' insulation' : q.key === 'jk' ? (c.jk.mat === 'pp' ? jk.pp : jk[c.jk.mat] + ' jacket') : q.key === 'sh' && q.cor ? 'Corrugated Al sheath' : q.key === 'arm' && c.arm.type === 'ss' ? 'Stainless wire armour' : q.key === 'ms' ? { cu: 'Copper', al: 'Aluminium', bronze: 'Bronze' }[c.ms.mat] + ' ' + { wire: 'wires', tape: 'tape', foil: 'foil' }[c.ms.type] : q.name;
}
/* The layers of wires round the middle one of a round conductor: the usual number for the size. */
const rings = c => { const A = c.con.area, n = A <= 50 ? 1 : A <= 120 ? 2 : A <= 300 ? 3 : A <= 500 ? 4 : A <= 1000 ? 5 : 6; return n; };

/* ---- Cross-section ---- */
/* The rings of one core about 0,0 in mm, outside first. k: pixels per mm, for how much is worth drawing. */
function coreSvg(c, L, core, k, o) {
  const cs = L.cores[core], out = [], at = `translate(${S(cs.x * k)} ${S(-cs.y * k)})`, rot = cs.rot * 180 / Math.PI, list = [...L.core].reverse();
  const sect = r => { const n = L.S.length, p = []; for (let i = 0; i < n; i++) { const a = L.S[i], b = L.S[(i + 1) % n], z = L.S[(i + n - 1) % n], a0 = Math.atan2(-(a[0] - z[0]), a[1] - z[1]), a1 = Math.atan2(-(b[0] - a[0]), b[1] - a[1]); p.push([a[0] + r * Math.cos(a0), a[1] + r * Math.sin(a0)], [a[0] + r * Math.cos(a1), a[1] + r * Math.sin(a1)]); } return p.map((q, i) => (i ? (i % 2 ? `A${S(r * k)} ${S(r * k)} 0 0 0 ` : 'L') : 'M') + S(q[0] * k) + ' ' + S(-q[1] * k)).join('') + 'Z'; };
  for (const q of list) {
    const [f, e] = tone(c, q), a = `data-part="${q.key}"${o.hi && o.hi.includes(q.key) ? ' class="is-hi"' : ''}`, w = S(Math.min(1, Math.max(0.35, k * 0.12)));
    if (L.S) { out.push(`<path ${a} d="${sect(q.r1)}" fill="${f}" stroke="${e}" stroke-width="${w}"/>`); if (q.key === 'con' && k > 1.6) out.push(sectorWires(c, L, k, e)); continue; }
    if (q.key === 'ms' && q.wires && k * q.wires.d > 1.3) { out.push(`<circle ${a} r="${S(q.r1 * k)}" fill="#2a2e35"/>` + wireRing(q.r0 + q.wires.d / 2, q.wires.n, q.wires.d / 2, k, f, e, a)); continue; }
    out.push(`<circle ${a} r="${S(q.r1 * k)}" fill="${o.flat ? f : `url(#${o.id}${gradId(f)})`}" stroke="${e}" stroke-width="${w}"/>`); if (!o.flat) o.used.add(f);
    if (q.key === 'sh' && q.cor && k * q.cor > 2) out.push(`<circle r="${S((q.r1 - q.t) * k)}" fill="none" stroke="${e}" stroke-width=".6"/><circle r="${S((q.r0 + q.t) * k)}" fill="none" stroke="${e}" stroke-width=".6"/>`);
    if (q.key === 'con' && c.con.shape !== 'solid' && k * q.r1 > 9) out.push(conductorWires(c, L, q, k, e));
  }
  return `<g transform="${at}${L.S ? ` rotate(${S(-rot)})` : ''}">${out.join('')}</g>`;
}
const gradId = f => f.slice(1);
const wireRing = (R, n, r, k, f, e, a = '') => { let s = ''; for (let i = 0; i < n; i++) { const t = TAU * i / n; s += `<circle ${a} cx="${S(R * k * Math.cos(t))}" cy="${S(R * k * Math.sin(t))}" r="${S(r * k)}" fill="${f}" stroke="${e}" stroke-width=".5"/>`; } return s; };
/* The strands of a conductor about the middle of its core, [x, y, radius] in mm, the outer layer last. */
export function strands(c, L, q) {
  const o = [];
  if (L.S) {
    const P = L.S, r = Math.max(0.9, Math.sqrt(c.con.area / 61 / Math.PI)), X = P.map(p => p[0]), Y = P.map(p => p[1]);
    const inside = (x, y) => { let q = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i][1] > y !== P[j][1] > y && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) q = !q; return q; };
    const dist = (x, y) => { let m = Infinity; P.forEach((a, i) => { const b = P[(i + 1) % P.length], ux = b[0] - a[0], uy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * ux + (y - a[1]) * uy) / (ux * ux + uy * uy || 1))); m = Math.min(m, Math.hypot(x - a[0] - t * ux, y - a[1] - t * uy)); }); return m; };
    let row = 0; for (let y = Math.min(...Y) - L.ro; y <= Math.max(...Y) + L.ro; y += r * 1.732, row++) for (let x = Math.min(...X) - L.ro + (row % 2) * r; x <= Math.max(...X) + L.ro; x += 2 * r) if (inside(x, y) || dist(x, y) < L.ro - r * 0.95) o.push([x, y, r * 0.95]);
    return o;
  }
  const n = rings(c), R = q.r1, r0 = q.r0, ring = (rm, m, r) => { for (let i = 0; i < m; i++) { const t = TAU * (i + 0.5 * (rm * 7 % 1)) / m; o.push([rm * Math.cos(t), -rm * Math.sin(t), r]); } };
  if (r0 > 0) { const l = Math.max(2, Math.min(4, n - 1)), d = (R - r0) / l; for (let j = 0; j < l; j++) { const rm = r0 + d * (j + 0.5); ring(rm, Math.floor(TAU * rm / d), d / 2 * 0.94); } }
  else { const d = 2 * R / (2 * n + 1); ring(0, 1, d / 2 * 0.96); for (let j = 1; j <= n; j++) ring(d * j, 6 * j, d / 2 * 0.96); }
  return o;
}
/* The angles at which a Milliken conductor is cut into segments. */
export const segments = c => c.con.shape === 'milliken' ? Array.from({ length: c.con.area >= 2000 ? 6 : 5 }, (_, i, m = c.con.area >= 2000 ? 6 : 5) => TAU * i / m + Math.PI / 2) : [];
const strandSvg = (l, k) => l.map(([x, y, r]) => `<circle cx="${S(x * k)}" cy="${S(-y * k)}" r="${S(r * k)}"/>`).join('');
function conductorWires(c, L, q, k, e) {
  const R = q.r1, seg = segments(c), cut = seg.length ? `<path d="${seg.map(t => `M0 0L${S(R * k * Math.cos(t))} ${S(-R * k * Math.sin(t))}`).join('')}" stroke="#2a2e35" stroke-width="${S(Math.max(1, k * 0.7))}" fill="none"/>` : '';
  return `<g fill="none" stroke="${e}" stroke-width="${S(Math.min(0.8, k * 0.14))}" stroke-opacity=".75">${strandSvg(strands(c, L, q), k)}</g>${cut}`;
}
const sectorWires = (c, L, k, e) => `<g fill="none" stroke="${e}" stroke-width=".5" stroke-opacity=".7">${strandSvg(strands(c, L), k)}</g>`;
/* The whole cross-section about 0,0. o: { hi: parts to mark, flat: plain colours, id: prefix of the shading } */
export function radial(c, k, o = {}) {
  o = { id: 'g', used: new Set(), ...o }; let L; try { L = o.L || layers(c); } catch { return ''; } const out = [];
  for (const q of [...L.outer].reverse()) {
    const [f, e] = tone(c, q), a = `data-part="${q.key}"${o.hi && o.hi.includes(q.key) ? ' class="is-hi"' : ''}`, w = S(Math.min(1, Math.max(0.35, k * 0.12)));
    if ((q.key === 'arm' || q.key === 'ms') && q.wires && k * q.wires.d > 1.3) {
      const back = tone(c, { key: 'bed' })[0], two = q.wires.two; out.push(`<circle ${a} r="${S(q.r1 * k)}" fill="${back}"/>`);
      for (let j = 0; j < (two ? 2 : 1); j++) { const R = q.r0 + q.wires.d * (j + 0.5); if (q.wires.w) { const n = q.wires.n, gap = Math.max(0, 1 - n * q.wires.w / (TAU * R)), da = TAU / n * (1 - gap); let d = ''; for (let i = 0; i < n; i++) { const t = TAU * i / n + j * Math.PI / n; d += `M${S((R - q.wires.d * 0.45) * k * Math.cos(t))} ${S((R - q.wires.d * 0.45) * k * Math.sin(t))}L${S((R + q.wires.d * 0.45) * k * Math.cos(t))} ${S((R + q.wires.d * 0.45) * k * Math.sin(t))}A${S((R + q.wires.d * 0.45) * k)} ${S((R + q.wires.d * 0.45) * k)} 0 0 1 ${S((R + q.wires.d * 0.45) * k * Math.cos(t + da))} ${S((R + q.wires.d * 0.45) * k * Math.sin(t + da))}L${S((R - q.wires.d * 0.45) * k * Math.cos(t + da))} ${S((R - q.wires.d * 0.45) * k * Math.sin(t + da))}A${S((R - q.wires.d * 0.45) * k)} ${S((R - q.wires.d * 0.45) * k)} 0 0 0 ${S((R - q.wires.d * 0.45) * k * Math.cos(t))} ${S((R - q.wires.d * 0.45) * k * Math.sin(t))}Z`; } out.push(`<path ${a} d="${d}" fill="${f}" stroke="${e}" stroke-width=".5"/>`); }
        else out.push(wireRing(R, q.wires.n, q.wires.d / 2, k, f, e, a)); }
      continue;
    }
    out.push(`<circle ${a} r="${S(q.r1 * k)}" fill="${o.flat ? f : `url(#${o.id}${gradId(f)})`}" stroke="${e}" stroke-width="${w}"/>`); if (!o.flat) o.used.add(f);
    if (q.key === 'arm' && !q.wires && c.arm.two && k > 1) out.push(`<circle r="${S((q.r0 + q.r1) / 2 * k)}" fill="none" stroke="${e}" stroke-width=".6"/>`);
  }
  for (let i = 0; i < L.cores.length; i++) out.push(coreSvg(c, L, i, k, o));
  return (o.flat ? '' : defs([...o.used], o.id)) + out.join('');
}
const mix = (h, t, w) => '#' + [1, 3, 5].map(i => Math.round(parseInt(h.slice(i, i + 2), 16) * (1 - w) + t * w).toString(16).padStart(2, '0')).join('');
const defs = (cols, id) => `<defs>${cols.map(f => `<linearGradient id="${id}${gradId(f)}" x1="0" y1="0" x2=".35" y2="1"><stop offset="0" stop-color="${mix(f, 255, 0.10)}"/><stop offset="1" stop-color="${mix(f, 0, 0.10)}"/></linearGradient>`).join('')}</defs>`;
/* A small round picture for a list. */
export function thumb(c, size = 30) { let L; try { L = layers(c); } catch { return `<svg width="${size}" height="${size}"></svg>`; } const k = (size - 2) / L.De; return `<svg viewBox="${-size / 2} ${-size / 2} ${size} ${size}" width="${size}" height="${size}" aria-hidden="true">${radial(c, k, { L, flat: true })}</svg>`; }

/* ---- The drawing of the cable editor ---- */
/* The layers it names, outside first. */
export const named = L => [...[...L.outer].reverse().filter(q => q.key !== 'fill' || L.outer.length < 9), ...[...L.core].reverse()];
/* W by H px: each layer's name and size down the right, with an empty leader that cable3d.js draws to the
   layer, and the cross-section where the 3D view goes, on show until it is there (style.css) or if it cannot
   load. room: the width left for the cable. */
export function sheet(c, L, W, H, hi) {
  const rows = named(L), lab = W < 560 ? 0 : Math.min(270, W * 0.33), room = W - lab, k = (Math.min(room, H) - 28) / L.De, x0 = room + 14, x1 = W - 20, step = Math.min(24, (H - 26) / rows.length), y0 = (H - step * (rows.length - 1)) / 2, fs = Math.min(12, step * 0.72);
  const label = (q, i) => { const y = S(y0 + i * step + fs * 0.35), own = L.S && L.core.includes(q), size = own && q.key === 'con' ? c.con.area + ' mm²' : own ? show1(q.r1 - q.r0) + ' mm' : '⌀ ' + show1(2 * q.r1) + ' mm'; return `<g class="cds-lbl${hi && hi.includes(q.key) ? ' is-hi' : ''}" data-part="${q.key}" data-x="${S(x0 - 2)}" data-y="${S(y0 + i * step)}"><path/><circle r="1.8" visibility="hidden"/><text x="${S(x0 + 3)}" y="${y}" font-size="${S(fs)}">${esc(layerName(c, q))}</text><text class="cds-dia" x="${S(x1)}" y="${y}" text-anchor="end" font-size="${S(fs * 0.95)}">${size}</text></g>`; };
  return { room, svg: `<g class="cds-ed-flat" transform="translate(${S(room / 2)} ${S(H / 2)})">${radial(c, k, { L, hi, id: 'e' })}</g>` + (lab ? rows.map(label).join('') : '') };
}
const show1 = v => v.toFixed(v < 10 ? 2 : 1);
