/* What the part files share. A part's plan is a list of plain shapes in its own metres, x
 * across and y along, before it is turned:
 *   ['r', x, y, w, h, style]  ['p', points, style]  ['l', points, style]  ['c', x, y, r, style]
 * style: 'body' the part's own colour, 'pad' its ground, 'thin' a fine line, 'solid' filled.
 * Its 3D shape is boxes and posts in metres above its pad:
 *   { box: [w, l, h], at: [x, y, z], c }  { post: [radius, height], at, c } */
export const GROUPS = [
  { key: 'panel', name: 'Panels', c: '--sf-panel', ink: '#2f63b8' }, { key: 'inv', name: 'Inverters', c: '--sf-inv', ink: '#7a4bb8' }, { key: 'bat', name: 'Batteries', c: '--sf-bat', ink: '#1f7f5c' }, { key: 'grid', name: 'Grid and cables', c: '--sf-grid', ink: '#b4500f' }, { key: 'site', name: 'Site', c: '--sf-site', ink: '#5b6680' }
];
export const num = (k, label, unit, min, max, o = {}) => ({ k, label, unit, min, max, ...o });
export const seg = (k, label, opts, o = {}) => ({ k, label, opts, ...o });
export const panelField = { k: 'panel', label: 'Panel', opts: S => Object.entries(S.job.D.panels).map(([k, v]) => [k, v.name]), get: (p, S) => p.panel || S.pick.panel };
/* Rows of panels across a table's outline. */
export function tableLines(w, l, along) { const out = [], n = along ? Math.max(4, Math.round(w / 2.3)) : Math.max(4, Math.round(l / 2.3)); for (let i = 1; i < n; i++) { const t = -0.5 + i / n; out.push(['l', along ? [[t * w, -l / 2], [t * w, l / 2]] : [[-w / 2, t * l], [w / 2, t * l]], 'thin']); } return out; }
export const GREY = '#c9ced6', DARK = '#59616e', WHITE = '#eef0f3', CONCRETE = '#c6c2b8';
export const fmt = (v, d = 0) => !isFinite(v) ? '–' : (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toLocaleString('en-AU', { minimumFractionDigits: d, maximumFractionDigits: d }).replace(/^-/, '−');
/* The figures of one table that stands, from the last answer. */
export function tableFacts(p, S) {
  const T = S.fig && S.fig.T, i = p.i; if (!T || i == null) return []; const s = S.fig.stations[T.own[i]], out = [['Power', fmt(T.kw[i], 1) + ' kW']]; if (s) out.push(['Station', s.name]);
  if (S.h) { const np = T.np, P = S.job.P; let lo = 99, hi = -99; for (let q = 0; q < np; q++) { const v = T.c[i] + T.a[i] * (q - (np - 1) / 2) * P.gap - T.g1[i * np + q]; lo = Math.min(lo, v); hi = Math.max(hi, v); } out.push(['Tube level, middle', fmt(T.c[i], 2) + ' m'], ['Climb', fmt(100 * T.a[i], 1) + '%'], ['Posts', `${fmt(lo, 2)} to ${fmt(hi, 2)} m`], ['Energy against flat ground', (T.e[i] > 0 ? '+' : '') + fmt(100 * T.e[i], 1) + '%', T.e[i] < -0.02 ? 'is-more' : '']); }
  return out;
}
export const batteryFields = [[num('mw', 'Power', 'MW', 0.1, 5000), num('mwh', 'Energy', 'MWh', 0.1, 50000)]];
export function batteryFacts(p, S) { const B = S.job.battery, c = (p.mwh || 0) * 1000 * B.energy + (p.mw || 0) * 1000 * B.power, f = S.fig && S.fig.battery, out = [['Hours', fmt((p.mwh || 0) / (p.mw || 1), 1) + ' h'], ['Build cost', 'US$' + fmt(c / 1e6, 2) + 'M']]; if (f) out.push(['Sent out by all batteries', fmt((f.stored - f.lost) / 1000, 1) + ' GWh a year'], ['Daytime power kept for the evening', fmt(f.moved / 1000, 1) + ' GWh']); return out; }

// Louvres, service doors and the radiator bank on station skids.
export function skidDetails(y, length, tankY) {
  const shapes = [];
  for (const side of [-1, 1]) {
    const x = side * 1.25;
    const door = y - length * 0.25, vent = y + length * 0.23;
    shapes.push({ box: [0.06, 0.96, 2.15], at: [x, door, 0.2], c: GREY },
      { box: [0.1, 0.08, 0.32], at: [x, door + 0.34, 1.1], c: DARK },
      { box: [0.06, length * 0.4, 1.4], at: [x, vent, 0.84], c: DARK });
    for (let i = 0; i < 6; i++) shapes.push({ box: [0.1, length * 0.4, 0.055], at: [x, vent, 1 + 0.21 * i], c: GREY });
    for (let i = -4; i <= 4; i++) shapes.push({ box: [0.36, 0.09, 1.7], at: [x, tankY + 0.29 * i, 0.38], c: '#818d96' });
  }
  for (let i = -1; i <= 1; i++) {
    shapes.push({ post: [0.12, 0.62], at: [0.65 * i, tankY, 2.42], c: '#794e37' },
      { post: [0.16, 0.1], at: [0.65 * i, tankY, 2.89], c: GREY });
  }
  return shapes;
}
