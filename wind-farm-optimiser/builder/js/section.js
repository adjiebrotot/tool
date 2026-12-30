/* The Section view: the ground before and after along one line, across a crane pad, along a road or where the reader drew */
import { esc, num, short } from '../../../farm-kit/builder-shell.js';
import { CUT, FILL } from './plan.js';
import { item, names, own } from './state.js';
const FE = window.FarmEarth, FH = window.FarmHeights;
const D2R = Math.PI / 180;
const STEP = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000];

export function createSection(app, host) {
  const S = { kind: 'pad', id: null, road: 0, line: null, before: true, up: null, zoom: 1, pan: 0, off: 0 };
  let drag = null;
  S.list = () => { const R = app.E.R, N = names(app.d); if (!R) return []; if (S.kind === 'pad') return own(app.d).map((q, i) => [q.id, `${i + 1}: across the pad at ${N.get(q.id)}`]); if (S.kind === 'road') return R.roads.map((r, i) => [i, `${i + 1}: ${r.a < 0 ? 'the grid connection' : N.get(R.ids[r.a])} to ${N.get(R.ids[r.b])}`]).concat(R.hand.map((r, i) => [R.roads.length + i, `Drawn road ${i + 1}`])); return S.line ? [[0, 'The line drawn']] : []; };
  S.now = () => (S.kind === 'pad' ? S.id : S.kind === 'road' ? S.road : 0);
  S.set = v => { if (S.kind === 'pad') S.id = +v; else S.road = +v; S.zoom = 1; S.pan = S.off = 0; };
  // The line itself, with the heights along it
  S.read = () => {
    const G = app.data.ground(), R = app.E.R, B = app.E.earth(); if (!G || !B) return null; const at = (x, y) => FH.at(G, x, y);
    if (S.kind === 'pad') {
      if (!own(app.d).some(q => q.id === S.id)) { const q = own(app.d)[0]; if (!q) return null; S.id = app.sel && own(app.d).some(o => o.id === app.sel.id) ? app.sel.id : q.id; }
      const q = item(app.d, S.id), p = app.E.padOf(S.id); if (!p) return null; let dx = p.cx - q.x, dy = p.cy - q.y; const l = Math.hypot(dx, dy) || 1, a = p.ang * D2R; if (l < 2) { dx = -Math.sin(a); dy = Math.cos(a); } else { dx /= l; dy /= l; }
      const w = q.base && q.base.w || app.d.base.w, d = q.base && q.base.d || app.d.base.d, far = l + p.w / 2 + 26, back = w / 2 + 18, A = [q.x - dx * back, q.y - dy * back], C = [q.x + dx * far, q.y + dy * far];
      return { P: FE.section(at, B, A, C, 0.5), len: back + far, tower: back, base: { w, d }, pad: { a: back + l - p.w / 2, b: back + l + p.w / 2, z: p.level, w: p.w }, H: app.E.hubOf(q), up: 3, name: names(app.d).get(S.id) };
    }
    if (S.kind === 'road') { const L = R.roads.concat(R.hand), r = L[Math.min(S.road, L.length - 1)]; if (!r || !r.st) return null; const P = r.st.map(s => ({ s: s.s, z: s.z, g: s.g, x: s.x, y: s.y })); let st = 0, k = 1; for (let i = 1; i < P.length; i++) { const v = Math.abs(P[i].g - P[i - 1].g) / Math.max(1e-6, P[i].s - P[i - 1].s) * 100; if (v > st) { st = v; k = i; } } return { P, len: r.len || P[P.length - 1].s, road: r, steep: { v: st, s: (P[k].s + P[k - 1].s) / 2, z: P[k].g }, up: 8 }; }
    if (!S.line) return null; const [a, b] = S.line, l = Math.hypot(b[0] - a[0], b[1] - a[1]); return { P: FE.section(at, B, a, b, Math.max(0.5, l / 900)), len: l, up: l > 1500 ? 10 : l > 400 ? 5 : 2 };
  };
  S.draw = () => {
    const W = host.clientWidth, H = host.clientHeight, inset = app.inset(), q = S.read(); if (!W) return;
    if (!q) { host.innerHTML = `<div class="fk-msg"><div>${!app.data.S.G ? 'Waits for the heights.' : S.kind === 'line' ? 'No line drawn yet.' : S.kind === 'road' ? 'No road yet. It needs turbines and a grid connection.' : 'Place a turbine first.'}${S.kind === 'line' && app.data.S.G ? '<br><button type="button" class="btn-secondary" id="secDraw">Draw a line on the plan</button>' : ''}</div></div>`; const b = host.querySelector('#secDraw'); if (b) b.addEventListener('click', () => app.act('sectionline')); S.info = null; return; }
    const m = app.plan.look().mode, L = app.plan.look(), up = S.up || q.up, x0 = inset.l + 34, wide = W - inset.l - inset.r - 44, kx = wide / q.len * S.zoom, ky = kx * up, zs = q.P.flatMap(p => [p.z, p.g]), lo = Math.min(...zs), hi = Math.max(...zs), cardH = innerWidth < 768 && inset.b > 90 ? 0 : 128, room = H - inset.t - inset.b - cardH - 20;
    const mid = (lo + hi) / 2, tall = q.tower != null, zBase = tall ? H - inset.b - cardH - Math.max(90, (q.base.d + 0.4) * ky + 62) : inset.t + room * 0.5 + (hi - lo) * ky / 2, z0 = tall ? lo : lo, X = s => x0 + s * kx - S.pan, Y = z => zBase - (z - z0) * ky + S.off; void mid;
    const col = { cut: CUT[m][2], fill: FILL[m][2], soil: L.night ? '#2B2A2C' : '#EFE8DA' }, out = [], s0 = Math.max(0, (S.pan - x0) / kx), s1 = Math.min(q.len, (S.pan - x0 + W) / kx);
    const zt = zBase / ky + z0 + S.off / ky, zb = z0 - (H - zBase - S.off) / ky, st = STEP.find(s => s * ky >= 30) || 5000; for (let z = Math.ceil(zb / st) * st; z <= zt; z += st) out.push(`<path d="M0 ${Y(z).toFixed(1)}H${W}" stroke="${L.line}"/><text class="wf-t is-soft" x="${inset.l + 4}" y="${(Y(z) - 5).toFixed(1)}">${short(z, 1)} m</text>`);
    const P = q.P, g = P.map(p => `${X(p.s).toFixed(1)} ${Y(p.g).toFixed(1)}`), ends = [`M${Math.min(0, X(0)).toFixed(1)} ${Y(P[0].g).toFixed(1)}L`, `L${Math.max(W, X(q.len)).toFixed(1)} ${Y(P[P.length - 1].g).toFixed(1)}`];
    out.push(`<path d="${ends[0]}${g.join('L')}${ends[1]}V${H}H0Z" fill="${col.soil}"/>`);
    // Between the two lines: cut where the ground came down, fill where it went up
    ['cut', 'fill'].forEach(k => { let run = [], d = ''; const shut = () => { if (run.length > 1) d += 'M' + run.map(p => `${X(p.s).toFixed(1)} ${Y(p.z).toFixed(1)}`).join('L') + 'L' + run.slice().reverse().map(p => `${X(p.s).toFixed(1)} ${Y(p.g).toFixed(1)}`).join('L') + 'Z'; run = []; }; P.forEach((p, i) => { const v = p.g - p.z, on = k === 'cut' ? v < -0.004 : v > 0.004; if (on) { if (!run.length && i) run.push({ s: P[i - 1].s, z: P[i - 1].g, g: P[i - 1].g }); run.push(p); } else if (run.length) { run.push({ s: p.s, z: p.g, g: p.g }); shut(); } }); shut(); if (d) out.push(`<path d="${d}" fill="${col[k]}"/>`); });
    if (tall) {
      const t = X(q.tower), zf = P.reduce((b, p) => (Math.abs(p.s - q.tower) < Math.abs(b.s - q.tower) ? p : b), P[0]).g, w = q.base.w * kx / 2, y0 = Y(zf - 0.4), y1 = Y(zf - 0.4 - q.base.d * 0.68), y2 = Y(zf - 0.4 - q.base.d), n = w * 0.34, tw = 2.6 * kx, top = Math.max(inset.t + 44, 0);
      out.push(`<path d="M${t - n} ${y0}H${t + n}L${t + w} ${y1}V${y2}H${t - w}V${y1}Z" fill="${L.night ? '#4A5876' : '#CDD2DB'}" stroke="${L.ink}"/>`, `<path d="M${t - tw} ${Y(zf)}L${t - tw * 0.93} ${top}H${t + tw * 0.93}L${t + tw} ${Y(zf)}Z" fill="${L.night ? '#26324A' : '#F3F5F8'}" stroke="${L.ink}"/>`, `<path d="M${t - tw - 14} ${top - 2}h${tw + 6}l10 -12l10 22l8 -10h${tw + 0}" fill="none" stroke="${L.ink}"/>`, Y(zf) - top > 130 ? `<text class="wf-t is-b" x="${t + tw + 24}" y="${top + 26}">Tower goes on up to</text><text class="wf-t is-b" x="${t + tw + 24}" y="${top + 44}">the hub, ${short(q.H, 1)} m</text>` : '');
      out.push(app.plan.pill(t, y2 + 26, `Foundation, ${short(q.base.w, 1)} m wide, ${short(q.base.d, 1)} m deep`));
      const a = X(q.pad.a), b = X(q.pad.b), y = Math.min(Y(hi), Y(q.pad.z)) - 34; out.push(`<path d="M${a} ${y - 7}v14M${b} ${y - 7}v14M${a} ${y}H${b}" stroke="${L.ink}" fill="none"/>`, app.plan.pill((a + b) / 2, y, `Crane pad, ${short(q.pad.w, 1)} m, ${num(q.pad.z, 2)}`));
    }
    if (S.before) out.push(`<path d="M${P.map(p => `${X(p.s).toFixed(1)} ${Y(p.z).toFixed(1)}`).join('L')}" fill="none" stroke="${L.night ? '#C9B68C' : '#8A7A4E'}" stroke-width="1.5" stroke-dasharray="6 4"/>`);
    out.push(`<path d="${ends[0]}${g.join('L')}${ends[1]}" fill="none" stroke="${L.ink}" stroke-width="2.4" stroke-linejoin="round"/>`);
    if (q.steep && q.steep.v > 0.2) out.push(app.plan.pill(X(q.steep.s), Y(q.steep.z) - 26, `${num(q.steep.v, 1)}% at the steepest`));
    host.innerHTML = `<svg class="wf-sec" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Section">${out.join('')}</svg>`;
    const dv = P.map(p => p.g - p.z), cut = Math.max(0, ...dv.map(v => -v)), fill = Math.max(0, ...dv), top = Math.max(0.25, Math.ceil(Math.max(cut, fill) * 2) / 2);
    S.info = { cut, fill, q, up, scale: 1 / (kx * 0.0254 / 96) };
    const w = 900, h = 86, Xd = s => s / q.len * w, Yd = v => h / 2 - v / top * (h / 2 - 6), bars = k => 'M0 ' + h / 2 + 'L' + P.map((p, i) => `${Xd(p.s).toFixed(1)} ${Yd(k === 'cut' ? Math.min(0, dv[i]) : Math.max(0, dv[i])).toFixed(1)}`).join('L') + `L${w} ${h / 2}Z`;
    S.depth = `<h2>Depth of cut and fill along this line, m</h2><svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" class="wf-depth" role="img" aria-label="Depth of cut and fill"><path d="M0 6H${w}M0 ${h - 6}H${w}" stroke="${L.line}" vector-effect="non-scaling-stroke"/><path d="${bars('fill')}" fill="${col.fill}"/><path d="${bars('cut')}" fill="${col.cut}"/><path d="M0 ${h / 2}H${w}" stroke="${L.ink}" vector-effect="non-scaling-stroke"/></svg><span class="wf-depth-a">+${short(top, 2)}</span><span class="wf-depth-b">−${short(top, 2)}</span>`;
    void s0; void s1;
  };
  S.zoomBy = f => { const W = host.clientWidth, i = app.inset(), c = i.l + (W - i.l - i.r) / 2 - i.l - 34, was = S.zoom; S.zoom = Math.max(1, Math.min(30, S.zoom * f)); S.pan = (S.pan + c) * S.zoom / was - c; if (S.zoom === 1) S.pan = S.off = 0; app.redraw(); };
  S.fit = () => { S.zoom = 1; S.pan = S.off = 0; app.redraw(); };
  host.addEventListener('wheel', e => { e.preventDefault(); S.zoomBy(Math.exp(-e.deltaY * 0.0014)); }, { passive: false });
  host.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; drag = { x: e.clientX, y: e.clientY, p: S.pan, o: S.off }; host.setPointerCapture(e.pointerId); });
  host.addEventListener('pointermove', e => { if (!drag) return; S.pan = drag.p - (e.clientX - drag.x); S.off = drag.o + (e.clientY - drag.y); app.redraw(); });
  ['pointerup', 'pointercancel'].forEach(t => host.addEventListener(t, () => { drag = null; }));
  S.panel = () => {
    const F = app.fields, i = S.info, K = F.kv, d = app.d; if (!i) return F.group('Section', F.note('Nothing to cut yet.')); const q = i.q, tower = q.tower != null, f = app.secFields;
    const head = `<div class="fk-head" style="--cat:var(--fk-cat-earth)"><span class="fk-ic">${app.icon(tower ? 'crane-pad' : 'access-road')}</span><div class="fk-head-t"><b>${tower ? 'Crane pad at ' + esc(q.name) : S.kind === 'road' ? 'Along a road' : 'Along a line'}</b><span>${tower ? 'Cut across its short side' : num(q.len) + ' m long'}</span></div></div>`;
    const on = F.group('On this line', `<div class="fk-kvs">${K('Deepest cut', num(i.cut, 2) + ' m')}${K('Deepest fill', num(i.fill, 2) + ' m')}${K('Side slopes', '1 in ' + short(d.earth.batter, 1))}${tower ? K('Pad slope once built', 'level, limit ' + short(d.pad.slope, 1) + '%') : q.steep ? K('Steepest', num(q.steep.v, 1) + '%', 'limit ' + short(d.road.climb, 1)) : ''}</div>`);
    const base = tower ? F.group('Foundation', F.row(F.num('base.w', 'Width', { unit: 'm', min: 1 }), F.num('base.d', 'Depth', { unit: 'm', min: 0.5 })), `<div class="fk-kvs">${K('Soil dug for it', num(Math.PI / 4 * q.base.w * q.base.w * q.base.d) + ' m³')}</div>`, F.note('Counted and shown apart. Most of it goes back on top.')) : '';
    const t = tower ? item(d, S.id) : null, r = t && app.E.typeOf(t).rotor / 2, up = t ? F.group('Turbine above', `<div class="fk-kvs">${K('Hub height', short(q.H, 1) + ' m')}${K('Tip height', num(q.H + r, 1) + ' m, limit ' + short(d.tip, 1))}${K('Blade clears the ground by', num(q.H - r, 1) + ' m')}</div>`) : '';
    return head + on + base + up + F.group('Section', f.num('up', 'Heights drawn', { unit: 'times', min: 1, max: 100, blank: i.up }), `<div class="fk-acts">${F.btn('sectionline', 'Draw a line on the plan')}</div>`);
  };
  return S;
}
