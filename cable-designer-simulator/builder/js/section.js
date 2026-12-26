/* A cable drawn from its design, two ways: the cross-section, and from the side with each layer cut
   back a step so that the next one shows. Both to the same scale, from the layers the solver meshes. */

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
/* Strands of a round conductor: [layers, radius of one]. The usual number of wires for the size. */
function strands(c) { const A = c.con.area, n = A <= 50 ? 1 : A <= 120 ? 2 : A <= 300 ? 3 : A <= 500 ? 4 : A <= 1000 ? 5 : 6; return n; }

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
    if (q.key === 'con' && c.con.shape !== 'solid' && k * q.r1 > 9) out.push(conductorWires(c, q, k, e));
  }
  return `<g transform="${at}${L.S ? ` rotate(${S(-rot)})` : ''}">${out.join('')}</g>`;
}
const gradId = f => f.slice(1);
const wireRing = (R, n, r, k, f, e, a = '') => { let s = ''; for (let i = 0; i < n; i++) { const t = TAU * i / n; s += `<circle ${a} cx="${S(R * k * Math.cos(t))}" cy="${S(R * k * Math.sin(t))}" r="${S(r * k)}" fill="${f}" stroke="${e}" stroke-width=".5"/>`; } return s; };
function conductorWires(c, q, k, e) {
  const n = strands(c), R = q.r1, r0 = q.r0, mil = c.con.shape === 'milliken'; let s = '';
  const ring = (rm, m, r) => { for (let i = 0; i < m; i++) { const t = TAU * (i + 0.5 * (rm * 7 % 1)) / m; s += `<circle cx="${S(rm * k * Math.cos(t))}" cy="${S(rm * k * Math.sin(t))}" r="${S(r * k)}"/>`; } };
  if (r0 > 0) { const l = Math.max(2, Math.min(4, n - 1)), d = (R - r0) / l; for (let j = 0; j < l; j++) { const rm = r0 + d * (j + 0.5); ring(rm, Math.floor(TAU * rm / d), d / 2 * 0.94); } }
  else {
    const d = 2 * R / (2 * n + 1); ring(0, 1, d / 2 * 0.96); for (let j = 1; j <= n; j++) ring(d * j, 6 * j, d / 2 * 0.96);
  }
  let cut = ''; if (mil) { const m = c.con.area >= 2000 ? 6 : 5; for (let i = 0; i < m; i++) { const t = TAU * i / m + Math.PI / 2; cut += `M0 0L${S(R * k * Math.cos(t))} ${S(-R * k * Math.sin(t))}`; } cut = `<path d="${cut}" stroke="#2a2e35" stroke-width="${S(Math.max(1, k * 0.7))}" fill="none"/>`; }
  return `<g fill="none" stroke="${e}" stroke-width="${S(Math.min(0.8, k * 0.14))}" stroke-opacity=".75">${s}</g>${cut}`;
}
function sectorWires(c, L, k, e) {
  const P = L.S, r = Math.max(0.9, Math.sqrt(c.con.area / 61 / Math.PI)), box = [Infinity, -Infinity, Infinity, -Infinity]; for (const [x, y] of P) { box[0] = Math.min(box[0], x); box[1] = Math.max(box[1], x); box[2] = Math.min(box[2], y); box[3] = Math.max(box[3], y); }
  const inside = (x, y) => { let q = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i][1] > y !== P[j][1] > y && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) q = !q; return q; };
  const dist = (x, y) => { let m = Infinity; P.forEach((a, i) => { const b = P[(i + 1) % P.length], ux = b[0] - a[0], uy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * ux + (y - a[1]) * uy) / (ux * ux + uy * uy || 1))); m = Math.min(m, Math.hypot(x - a[0] - t * ux, y - a[1] - t * uy)); }); return m; };
  let s = '', row = 0; for (let y = box[2] - L.ro; y <= box[3] + L.ro; y += r * 1.732, row++) for (let x = box[0] - L.ro + (row % 2) * r; x <= box[1] + L.ro; x += 2 * r) { const z = dist(x, y); if (inside(x, y) || z < L.ro - r * 0.95) s += `<circle cx="${S(x * k)}" cy="${S(-y * k)}" r="${S(r * k * 0.95)}"/>`; }
  return `<g fill="none" stroke="${e}" stroke-width=".5" stroke-opacity=".7">${s}</g>`;
}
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
  return (o.flat ? '' : defs([...o.used], o.id, 'r')) + out.join('');
}
const mix = (h, t, w) => '#' + [1, 3, 5].map(i => Math.round(parseInt(h.slice(i, i + 2), 16) * (1 - w) + t * w).toString(16).padStart(2, '0')).join('');
const defs = (cols, id, kind) => `<defs>${cols.map(f => kind === 'r' ? `<linearGradient id="${id}${gradId(f)}" x1="0" y1="0" x2=".35" y2="1"><stop offset="0" stop-color="${mix(f, 255, 0.10)}"/><stop offset="1" stop-color="${mix(f, 0, 0.10)}"/></linearGradient>`
  : `<linearGradient id="${id}s${gradId(f)}" x1="0" x2="1"><stop offset="0" stop-color="${mix(f, 0, 0.42)}"/><stop offset=".16" stop-color="${mix(f, 0, 0.12)}"/><stop offset=".36" stop-color="${mix(f, 255, 0.34)}"/><stop offset=".56" stop-color="${f}"/><stop offset=".86" stop-color="${mix(f, 0, 0.25)}"/><stop offset="1" stop-color="${mix(f, 0, 0.5)}"/></linearGradient>`).join('')}</defs>`;
/* A small round picture for a list. */
export function thumb(c, size = 30) { let L; try { L = layers(c); } catch { return `<svg width="${size}" height="${size}"></svg>`; } const k = (size - 2) / L.De; return `<svg viewBox="${-size / 2} ${-size / 2} ${size} ${size}" width="${size}" height="${size}" aria-hidden="true">${radial(c, k, { L, flat: true })}</svg>`; }

/* ---- From the side, cut back in steps ---- */
const TILT = 0.17;   // how far an end is seen from above
/* About 0 across, 0 at the top and H at the bottom. */
export function peeled(c, k, H, o = {}) {
  const id = (o.id || 'p') + 'p', used = new Set(); let L; try { L = o.L || layers(c); } catch { return ''; }
  const one = c.cores === 1, all = one ? [...L.core.filter(q => q.key !== 'duct'), ...L.outer] : null, wt = q => ({ con: 1.5, ins: 1.35, sh: 1.25, arm: 1.3, jk: 1.7, ms: 1.1, fill: 0.55 })[q.key] || 0.72, out = [];
  const outer = L.outer, sum = l => l.reduce((a, q) => a + wt(q), 0), top = L.De / 2 * k * TILT, room = H - 2 * top, u = one ? room / sum(all) : (room - Math.max(...L.cores.map(q => Math.abs(q.y))) * k * TILT * 2) / (sum(outer) + sum(L.core));
  const hi = q => o.hi && o.hi.includes(q.key) ? ' is-hi' : '';
  // one cylinder: x centre, radius, top y and bottom y, all in pixels
  const cyl = (q, x, r, y0, y1, own) => {
    const [f, e] = tone(c, q), ry = r * TILT, w = 0.8; used.add(f); let body = `M${S(x - r)} ${S(y0)}`, extra = '';
    if (q.cor && k * q.cor > 1.2) {   // corrugations
      const n = Math.max(3, Math.round((y1 - y0) / Math.max(5, (c.sh.pitch || 25) * k))), h = (y1 - y0) / n, a = Math.min(q.cor * k * 0.8, r * 0.08); let l = '', g = ''; for (let i = 0; i < n; i++) { l += `Q${S(x - r + a)} ${S(y0 + h * (i + 0.5))} ${S(x - r)} ${S(y0 + h * (i + 1))}`; extra += `<path d="M${S(x - r + a * 0.6)} ${S(y0 + h * (i + 0.5))}A${S(r - a * 0.6)} ${S(ry)} 0 0 0 ${S(x + r - a * 0.6)} ${S(y0 + h * (i + 0.5))}" fill="none" stroke="${e}" stroke-opacity=".55"/>`; } for (let i = n; i > 0; i--) g += `Q${S(x + r - a)} ${S(y0 + h * (i - 0.5))} ${S(x + r)} ${S(y0 + h * (i - 1))}`;
      body = `M${S(x - r)} ${S(y0)}${l}A${S(r)} ${S(ry)} 0 0 0 ${S(x + r)} ${S(y1)}${g}Z`;
    } else body += `V${S(y1)}A${S(r)} ${S(ry)} 0 0 0 ${S(x + r)} ${S(y1)}V${S(y0)}Z`;
    const nw = q.key === 'con' ? (c.con.shape === 'solid' ? 0 : 6 * strands(c)) : q.wires ? q.wires.n : 0, lay = q.key === 'con' ? 22 * q.r1 : q.wires ? q.wires.lay || 1e9 : (q.key === 'ms' && c.ms.type === 'tape') || (q.key === 'arm' && !q.wires) ? -1 : 0, Dm = q.r0 + q.r1;
    if (nw) {   // wires wound round: the front half of each helix
      const m = Math.max(8, Math.min(nw, Math.floor(TAU * r / 3.2))), turn = lay > 0 ? TAU / (lay * k) : 0; let d = '';
      for (let i = 0; i < m; i++) { let pen = false; for (let s = 0; s <= 8; s++) { const y = (y1 - y0) * s / 8, t = TAU * i / m + y * turn, a = ((t % TAU) + TAU) % TAU; if (a <= Math.PI) { d += (pen ? 'L' : 'M') + S(x - r * Math.cos(a)) + ' ' + S(y0 + y + ry * Math.sin(a)); pen = true; } else pen = false; } }
      extra += `<path d="${d}" fill="none" stroke="${e}" stroke-width=".9" stroke-opacity=".8"/>`;
    } else if (lay === -1 && r > 5) { const b = Math.max(7, Math.min(r * 0.9, 26)); let d = ''; for (let y = y0 - r * 0.7 + b; y < y1; y += b) { const p = []; for (let s = 0; s <= 10; s++) { const a = Math.PI * s / 10, yy = y + r * 0.7 * s / 10 + ry * Math.sin(a); p.push([x - r * Math.cos(a), yy, yy - ry * Math.sin(a)]); } const v = p.filter(z => z[2] >= y0 && z[2] <= y1); if (v.length > 1) d += v.map((z, i) => (i ? 'L' : 'M') + S(z[0]) + ' ' + S(z[1])).join(''); } extra += `<path d="${d}" fill="none" stroke="${e}" stroke-opacity=".7"/>`; }
    out.push(`<g data-part="${q.key}" class="cds-cyl${hi(q)}"><path d="${body}" fill="url(#${id}s${gradId(f)})" stroke="${e}" stroke-width="${w}"/>${extra}<ellipse cx="${S(x)}" cy="${S(y0)}" rx="${S(r)}" ry="${S(ry)}" fill="${mix(f, 255, q.key === 'con' ? 0.12 : 0.05)}" stroke="${e}" stroke-width="${w}"/>${own || ''}</g>`);
    if (q.key === 'con' && c.con.shape !== 'solid' && r > 10) { const n = strands(c), d = 2 * r / (2 * n + 1); let s = ''; for (let j = 0; j <= n; j++) for (let i = 0; i < (j ? 6 * j : 1); i++) { const t = TAU * i / Math.max(1, 6 * j); s += `<ellipse cx="${S(x + d * j * Math.cos(t))}" cy="${S(y0 + d * j * Math.sin(t) * TILT)}" rx="${S(d * 0.47)}" ry="${S(d * 0.47 * TILT)}"/>`; } out.push(`<g fill="none" stroke="${e}" stroke-width=".5" stroke-opacity=".6">${s}</g>`); }
  };
  if (one) { let y1 = H - top; for (const q of [...all].reverse()) { const y0 = y1 - wt(q) * u; cyl(q, 0, q.r1 * k, y0, y1); y1 = y0; } }
  else {
    let y1 = H - top; for (const q of [...outer].reverse()) { const y0 = y1 - wt(q) * u; cyl(q, 0, q.r1 * k, y0, y1); y1 = y0; }
    const eq = L.S ? Math.max(...L.S.map(p => Math.hypot(...p))) * 0.5 : 0, cs = L.cores.map((q, i) => L.S ? { x: (eq + 0.12 * L.ro) * 1.15 * Math.cos(q.rot), y: (eq + 0.12 * L.ro) * 1.15 * Math.sin(q.rot), i } : { ...q, i }).sort((a, b) => b.y - a.y), sc = L.S ? (Math.sqrt(c.con.area / 0.9 / Math.PI)) - L.ro : 0;
    for (const p of cs) { let b = y1 - p.y * k * TILT; for (const q of [...L.core].filter(z => z.key !== 'duct').reverse()) { const y0 = b - wt(q) * u; cyl(q, p.x * k, (q.r1 + sc) * k, y0, b); b = y0; } }
  }
  return defs([...used], id, 's') + out.join('');
}

/* ---- The sheet of the cable editor: section, its labels, and the stepped side view ---- */
export function sheet(c, W, H, o = {}) {
  let L; try { L = layers(c); } catch { return { svg: '', L: null }; }
  const rows = [...[...L.outer].reverse().filter(q => q.key !== 'fill' || L.outer.length < 9), ...[...L.core].reverse()], narrow = W < 560, lab = narrow ? 0 : Math.min(250, W * 0.33), side = narrow ? W * 0.38 : Math.min((W - lab) * 0.42, H * 0.95), left = W - lab - side, D = Math.min(H - 16, left - 16), k = D / L.De, cx = left / 2, cy = H / 2, ks = Math.min(k, (side - 14) / L.De), out = [];
  out.push(`<g transform="translate(${S(cx)} ${S(cy)})">${radial(c, k, { L, hi: o.hi, id: 'e' })}</g>`);
  if (lab) {
    const x0 = left + 14, x1 = left + lab - 6, step = Math.min(24, (H - 14) / rows.length), y0 = (H - step * (rows.length - 1)) / 2, fs = Math.min(12, step * 0.72);
    rows.forEach((q, i) => {
      const y = y0 + i * step, core = L.core.includes(q), mid = L.S ? (Math.min(...L.S.map(p => p[0])) + Math.max(...L.S.map(p => p[0]))) / 2 : 0, last = L.S && L.cores.reduce((a, b) => Math.cos(b.rot) > Math.cos(a.rot) + 1e-6 ? b : a), at = L.S && core ? { x: (q.key === 'con' ? mid : Math.max(...L.S.map(p => p[0])) + (q.r0 + q.r1) / 2) * Math.cos(last.rot), y: (q.key === 'con' ? mid : Math.max(...L.S.map(p => p[0])) + (q.r0 + q.r1) / 2) * Math.sin(last.rot) } : core && L.cores.length > 1 ? L.cores.reduce((a, b) => b.x > a.x ? b : a) : { x: 0, y: 0 }, rm = L.S && core ? 0 : q.key === 'fill' ? L.Rf * 0.97 : q.key === 'con' && !q.r0 ? q.r1 * 0.55 : (q.r0 + q.r1) / 2, ox = cx + at.x * k, oy = cy - at.y * k;
      const a = Math.asin(Math.max(-0.96, Math.min(0.96, (y - oy) / (rm * k || 1)))), px = L.S && core ? ox : ox + rm * k * Math.cos(a), py = L.S && core ? oy : oy + rm * k * Math.sin(a), h = o.hi && o.hi.includes(q.key), dia = L.S && q.key === 'con' ? c.con.area + ' mm²' : L.S && core ? show1(q.r1 - q.r0) + ' mm' : '⌀ ' + show1(2 * q.r1) + ' mm';
      out.push(`<g class="cds-lbl${h ? ' is-hi' : ''}" data-part="${q.key}"><path d="M${S(px)} ${S(py)}L${S(x0 - 8)} ${S(y)}H${S(x0 - 2)}"/><circle cx="${S(px)}" cy="${S(py)}" r="1.8"/><text x="${S(x0 + 3)}" y="${S(y + fs * 0.35)}" font-size="${S(fs)}">${esc(layerName(c, q))}</text><text class="cds-dia" x="${S(x1)}" y="${S(y + fs * 0.35)}" text-anchor="end" font-size="${S(fs * 0.95)}">${dia}</text></g>`);
    });
  }
  out.push(`<g transform="translate(${S(W - side / 2)} 6)">${peeled(c, ks, H - 12, { L, hi: o.hi, id: 'e' })}</g>`);
  return { svg: out.join(''), L, k };
}
const show1 = v => v.toFixed(v < 10 ? 2 : 1);
