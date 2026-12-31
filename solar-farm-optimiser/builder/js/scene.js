/* Solar Farm Site Optimiser: the 3D view on the page, and the pictures of the three steps it makes for a file or the report. */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { S, on, emit } from './state.js';
import { $, $$, fmt, debounce } from './dom.js';
import { FarmView } from './view3d.js';
import { solidModel, project, siteText } from './model.js';
import { rect } from '../../sf-land.js';

/* From the side fixed panels face, so their glass is seen. */
const from = (d, m) => m.fig.pick.mount === 'fixed' && m.side > 0 ? [d[0], d[1], -d[2]] : d;
const LOOK = { iso: [-0.55, 0.62, 0.82], top: [0, 1, 0.001], s: [0, 0.42, 1], n: [0, 0.42, -1], e: [1, 0.42, 0], w: [-1, 0.42, 0] }, small = () => innerWidth < 760;
/* Cut and fill has its own step only where the ground is changed. */
export const steps = () => S.job.E.dig || S.doc.works.length ? [0, 1, 2] : [0, 2];
export async function open(host) {
  let v = null, ctl = null, made = null, look = 'iso', step = 2, moved = false, pad = [0, 0, 0, 0], tags = document.createElement('div'); tags.className = 'sf-tags'; host.append(tags);
  let frame = 0, settle = 0, moving = false;
  function draw() {
    if (frame || !v || S.view !== '3d') return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (S.view !== '3d' || !v) return;
      const distance = v.cam.position.distanceTo(ctl.target);
      v.cam.near = Math.max(0.15, Math.min(60, distance / 400));
      v.cam.updateProjectionMatrix();
      v.draw();
      names();
    });
  }
  function size() {
    if (!v) return;
    const w = host.clientWidth, h = host.clientHeight;
    const pixels = moving ? 900000 : 2400000;
    v.size(w, h, Math.min(2, devicePixelRatio || 1, Math.sqrt(pixels / (w * h))));
    v.pads(...pad);
  }
  const names = () => { const show = v && step === 2 && $('#names3d').checked ? S.fig.stations : []; if (tags.childElementCount !== show.length) tags.innerHTML = show.map(s => `<span>${s.name}</span>`).join(''); show.forEach((s, i) => { const [x, y, ok] = v.spot(s.x, s.y, 6), e = tags.children[i]; e.hidden = !ok; e.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px) translate(-50%,-100%)`; }); };
  const fit = () => { if (!v) return; ctl.target.copy(v.frame(look === 'iso' ? from(LOOK.iso, v.m) : LOOK[look])); ctl.maxDistance = v.span * 6; ctl.update(); moved = false; draw(); };
  function build(keep) {
    const model = solidModel();
    const options = { rise: +$('#lift3d').value || 3, cells: small() ? 240 : 420, pixels: small() ? 1536 : 2560 };
    const old = keep && v ? [v.cx, v.cy] : null;
    if (v) v.rebuild(model, options);
    else {
      const c = document.createElement('canvas');
      host.prepend(c);
      v = new FarmView(c, model, options);
      ctl = new OrbitControls(v.cam, c);
      ctl.maxPolarAngle = 1.53;
      ctl.minDistance = 15;
      ctl.zoomToCursor = true;
      ctl.addEventListener('change', draw);
      ctl.addEventListener('start', () => {
        clearTimeout(settle);
        moved = true;
        if (!moving) { moving = true; size(); draw(); }
      });
      ctl.addEventListener('end', () => {
        settle = setTimeout(() => { moving = false; size(); draw(); }, 140);
      });
    }
    made = S.fig;
    size();
    go(steps().includes(step) ? step : 2);
    if (old) {
      const shift = new THREE.Vector3(old[0] - v.cx, 0, v.cy - old[1]);
      v.cam.position.add(shift);
      ctl.target.add(shift);
      ctl.update();
      draw();
    } else fit();
  }
  function go(k) { step = k; S.step3 = k; if (v) v.show(k); $$('#step3d .seg-btn').forEach(b => { const o = +b.dataset.step === k; b.classList.toggle('active', o); b.setAttribute('aria-pressed', o); b.hidden = !steps().includes(+b.dataset.step); }); draw(); emit('step3'); }
  $('#step3d').addEventListener('click', e => { const b = e.target.closest('[data-step]'); if (b) go(+b.dataset.step); }); $('#look3d').addEventListener('click', e => { const b = e.target.closest('[data-look]'); if (!b) return; look = b.dataset.look; $$('#look3d .seg-btn').forEach(q => { q.classList.toggle('active', q === b); q.setAttribute('aria-pressed', q === b); }); fit(); }); $('#lift3d').addEventListener('change', () => { build(false); emit('step3'); }); $('#names3d').addEventListener('change', draw);
  $('#png3d').addEventListener('click', async () => { if (!v) return; const m = await import('./export.js'), c = self.picture(); m.save(await new Promise(r => c.toBlob(r, 'image/png')), m.file(['3d-raw-land', '3d-cut-and-fill', '3d-finished'][step], 'png')); });
  on('fig', debounce(() => { if (S.view === '3d' && S.fig && S.fig !== made) build(true); }, 60)); new ResizeObserver(() => { if (S.view === '3d') { size(); draw(); } }).observe(host);
  const self = { show() { if (!S.fig) return; const fresh = !v || S.fig !== made; if (fresh) build(!!v); else { size(); draw(); } emit('step3'); }, rest() { cancelAnimationFrame(frame); clearTimeout(settle); moving = false; frame = 0; }, theme() { draw(); }, pads(p) { const same = p.join() === pad.join(); pad = p; if (v) { v.pads(...p); if (!same && !moved) fit(); else draw(); } }, fit, zoom(f) { if (!v) return; moved = true; const d = v.cam.position.clone().sub(ctl.target).multiplyScalar(1 / f); v.cam.position.copy(ctl.target).add(d); ctl.update(); draw(); }, get view() { return v; }, get step() { return step; },
    /* What is on the screen, whole, without the panels over it. */
    picture() { const w = host.clientWidth, h = host.clientHeight, p = pad; v.pads(0, 0, 0, 0); v.size(w, h, 2); v.draw(); const c = onto(v.r.domElement, w * 2, h * 2, true), x = c.getContext('2d'); if (step === 2 && $('#names3d').checked) { x.font = '700 22px Arial, sans-serif'; x.textAlign = 'center'; for (const s of S.fig.stations) { const [a, b, ok] = v.spot(s.x, s.y, 6); if (!ok) continue; const q = x.measureText(s.name).width + 16; x.fillStyle = 'rgba(255,255,255,.92)'; x.fillRect(a * 2 - q / 2, b * 2 - 32, q, 30); x.fillStyle = '#14213d'; x.fillText(s.name, a * 2, b * 2 - 10); } } pad = p; size(); draw(); return c; } };
  return self;
}
/* A 3D picture on its sky, as a plain canvas. */
function onto(src, w, h, sky) { const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), x = c.getContext('2d'); if (sky) { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#dbe8f4'); g.addColorStop(0.7, '#f3f7fb'); x.fillStyle = g; } else x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(src, 0, 0, w, h); return c; }

/* ── The three steps as pictures ── the whole farm on the left, close up at one station on the right. */
const NAME = ['Raw land', 'After cut and fill', 'After installation'];
export function pairs(w = 1500, h = 868) {
  const m = solidModel(), f = S.fig, list = steps(), out = list.map(k => ({ k })), st = f.stations.length ? f.stations.reduce((a, s) => { const n = near(s, 130); return !a || n > a.n ? { s, n } : a; }, null).s : null, run = (o, view, tag) => { const c = document.createElement('canvas'), v = new FarmView(c, m, o); v.size(w, h, 1); try { view(v); list.forEach((k, i) => { v.show(k); v.draw(); out[i][tag] = onto(c, w, h, tag === 'close'); out[i][tag + 'At'] = tag === 'whole' ? { grid: m.grid && v.spot(m.grid.x, m.grid.y, 18), edge: v.spot(...edge(m), 0) } : { st: st && v.spot(st.x, st.y, 3) }; }); return { rise: v.R, every: v.every }; } finally { v.dispose(); } };
  function near(s, r) { const T = f.T; let n = 0; for (let j = 0; j < T.n; j++) if (Math.abs(T.x[j] - s.x) < r && Math.abs(T.y[j] - s.y) < r) n++; return n; }
  const a = run({ rise: 3, bold: 2.4, cells: 460, wire: 7, edge: 9 }, v => v.frame(from([-0.62, 0.72, 0.72], m)), 'whole'); let b = null; if (st) { const q = 175; b = run({ rise: 4, win: [st.x - q, st.y - q, st.x + q, st.y + q], every: 0.25, cells: 330, pixels: 2048, wire: 1.2, edge: 1.4 }, v => { const at = v.at(st.x, st.y, v.level(st.x, st.y)); v.cam.fov = 38; v.frame(from([-0.62, 0.42, 0.78], m), at, rect(st.x, st.y, 170, 170).map(p => v.at(p[0], p[1], v.level(p[0], p[1])))); }, 'close'); }
  return { out, whole: a, close: b, st, m, w, h };
}
const edge = m => m.rings[0].reduce((a, p) => p[0] + p[1] > a[0] + a[1] ? p : a);
const says = (k, d) => { const f = S.fig, s = f.soil; return k === 0 ? `${S.h ? S.h.source.key === 'survey' ? 'Ground as the survey gives it.' : `Ground as ${S.h.source.name}, an open map, gives it.` : 'No heights were loaded, so the ground is drawn flat.'}${S.h ? ` Contours every ${fmt(d.whole.every, d.whole.every < 1 ? 1 : 0)} m on the left${d.close ? `, ${fmt(d.close.every, 2)} m on the right` : ''}.` : ''}` : k === 1 ? s ? `${S.job.E.dig ? S.job.E.rule === 'even' ? 'Even blocks, and level pads.' : 'Soil moved only where it pays for itself, and level pads.' : 'The user’s own earthworks, and level pads.'} ${fmt(s.cut)} m³ dug, ${fmt(s.fill)} m³ of compacted fill, ${fmt(s.worked / 1e4, 1)} ha worked.` : '' : `${fmt(f.tables)} ${f.pick.mount === 'track' ? 'trackers at their best heights' : 'tables'}, ${fmt(f.pdc, f.pdc < 100 ? 1 : 0)} MW of panels, ${fmt(f.stations.length)} ${f.pick.inv === 'string' ? 'transformer' : 'inverter'} stations, ${fmt(f.circuits.length)} cable circuits to the grid connection.`; };
/* The corner of the picture nearest to a point, a little away from it, for its words. */
const nook = (p, d, z) => [[40, 34], [d.w / z - 380, 34], [40, d.h / z - 76], [d.w / z - 380, d.h / z - 76]].map(q => [q[0] * z, q[1] * z]).filter(q => Math.hypot(q[0] + 150 * z - p[0], q[1] - p[1]) > 190 * z).sort((a, b) => Math.hypot(a[0] + 150 * z - p[0], a[1] - p[1]) - Math.hypot(b[0] + 150 * z - p[0], b[1] - p[1]))[0];
/* A callout: a dot on the thing, a line, and its words in a box. */
function call(x, p, at, words, z) { if (!p || !p[2]) return; x.font = `${26 * z}px Arial, sans-serif`; const w = x.measureText(words).width + 22 * z, h = 42 * z; x.strokeStyle = '#111'; x.lineWidth = 2 * z; x.beginPath(); x.moveTo(p[0], p[1]); x.lineTo(at[0] + (p[0] > at[0] + w / 2 ? w * 0.8 : w * 0.2), at[1] + h / 2); x.stroke(); x.fillStyle = '#111'; x.beginPath(); x.arc(p[0], p[1], 6 * z, 0, 7); x.fill(); x.fillStyle = '#fff'; x.fillRect(at[0], at[1], w, h); x.strokeStyle = '#c4c8d0'; x.strokeRect(at[0], at[1], w, h); x.fillStyle = '#111'; x.textBaseline = 'middle'; x.fillText(words, at[0] + 11 * z, at[1] + h / 2 + 1); x.textBaseline = 'alphabetic'; }
function row(d, i, gap = 28) {
  const q = d.out[i], two = !!q.close, c = Object.assign(document.createElement('canvas'), { width: two ? 2 * d.w + gap : d.w, height: d.h }), x = c.getContext('2d'), z = d.w / 1500; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(q.whole, 0, 0); if (two) x.drawImage(q.close, d.w + gap, 0); x.strokeStyle = '#cfd4de'; x.lineWidth = 2; x.strokeRect(1, 1, d.w - 2, d.h - 2); if (two) x.strokeRect(d.w + gap + 1, 1, d.w - 2, d.h - 2);
  if (q.k === 0) call(x, q.wholeAt.edge, nook(q.wholeAt.edge, d, z), `Farm boundary, ${fmt(S.fig.land.drawn)} ha`, z); if (q.k === 2 && q.wholeAt.grid) call(x, q.wholeAt.grid, nook(q.wholeAt.grid, d, z), 'Grid connection', z); if (two && q.k && q.closeAt.st) { const p = q.closeAt.st; call(x, [p[0] + d.w + gap, p[1], p[2]], [d.w + gap + d.w * 0.6, 60 * z], q.k === 1 ? 'Level pad for the station' : `${S.fig.pick.inv === 'string' ? 'Transformer' : 'Inverter'} station${d.out.length > 2 ? ' on its level pad' : ''}`, z); } return c;
}
/* For the report: one picture a step, with its name. */
export function forReport() { const d = pairs(1200, 694); return d.out.map((q, i) => { const c = row(d, i, 24); return { name: `${i + 1}  ${NAME[q.k]}`, url: c.toDataURL('image/jpeg', 0.9), w: c.width, h: c.height, rise: d.whole.rise, close: d.close && d.close.rise, words: says(q.k, d) }; }); }
/* One sheet with all three, in the order they happen. */
export function sheet() {
  const d = pairs(), gap = 28, W = (d.close ? 2 * d.w + gap : d.w) + 80, top = 150, each = d.h + 126, H = top + d.out.length * each + (d.out.length > 2 ? 130 : 76), c = Object.assign(document.createElement('canvas'), { width: W, height: H }), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); const t = (s, a, b, z, bold, ink = '#111') => { x.font = `${bold ? 700 : 400} ${z}px Arial, sans-serif`; x.fillStyle = ink; x.fillText(s, a, b); };
  t(`From raw land to finished farm: ${project()}${siteText() && siteText() !== project() ? `, ${siteText()}` : ''}`, 40, 68, 48, true); t(d.close ? `Left: the whole farm, its stations drawn larger. Right: close up at ${S.fig.pick.inv === 'string' ? 'transformer' : 'inverter'} station ${d.st.name}. Ground is drawn at ${d.whole.rise} times its true height on the left, ${d.close.rise} times on the right.` : `Ground is drawn at ${d.whole.rise} times its true height.`, 40, 112, 28, false, '#555'); let y = top; d.out.forEach((q, i) => { t(`${i + 1}  ${NAME[q.k]}`, 40, y + 40, 38, true); t(says(q.k, d), 40, y + 78, 28, false, '#555'); x.drawImage(row(d, i, gap), 40, y + 98); y += each; });
  let a = 40; const dug = d.out.length > 2; if (dug) for (const [col, s] of [['#c24a28', 'Cut: ground dug away'], ['#266ab0', 'Fill: ground built up'], ['#b0a76c', 'Left as it is']]) { x.fillStyle = col; x.fillRect(a, y + 24, 44, 30); t(s, a + 58, y + 49, 28); a += x.measureText(s).width + 120; } t(`${S.pick.mount === 'track' ? `Trackers turn ${S.job.D.slopes ? 'allowing for the slope' : 'as if the ground were flat'}. ` : ''}${dug ? 'Patches are painted wider on the left so they show. ' : ''}${S.h && S.h.source.key !== 'survey' ? `The heights are not a survey${dug ? ', so the volumes are not a quantity to build from' : ''}. ` : ''}Concept only.`, 40, y + (dug ? 96 : 44), 26, false, '#555'); return c;
}
