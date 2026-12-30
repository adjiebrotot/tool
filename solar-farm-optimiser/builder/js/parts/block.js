import { panelField, num, seg, fmt } from './common.js';
import { across } from '../../../sf-layout.js';
export default { kind: 'block', page: 'block-of-tables', group: 'panel', name: 'Block of tables', words: 'array rows many group panel module', many: true,
  about: 'Many tables at once, in rows at one spacing.',
  make: S => ({ mount: S.pick.mount, rows: 10, per: 2, pitch: +(S.pick.pitch || 8.5).toFixed(2) || 8.5 }),
  shape: (p, [w, l], j) => { const m = p.mount || 'track', t = p.pitch || 8.5, n = p.rows || 10, s = p.per || 2, L = j.D.table.L, a = across(j.D, m, p.tilt || 20), out = []; for (let i = 0; i < n; i++) for (let k = 0; k < s; k++) { const u = (i - (n - 1) / 2) * t, v = (k - (s - 1) / 2) * (L + j.roads.gap); out.push(m === 'fixed' ? ['r', v - L / 2, u - a / 2, L, a, 'body'] : ['r', u - a / 2, v - L / 2, a, L, 'body']); } return out; },
  solid: () => [],
  groups: [{ title: 'Block', rows: [seg('mount', 'Mounting', [['track', 'Tracker'], ['fixed', 'Fixed'], ['ew', 'East-west']], { def: 'track' }), [num('rows', 'Rows', '', 1, 200, { int: true, def: 10 }), num('per', 'Tables a row', '', 1, 20, { int: true, def: 2 })], num('pitch', 'Row spacing', 'm', 1, 60, { def: 8.5 }), panelField] }],
  facts: (p, S) => { const n = (p.rows || 10) * (p.per || 2), D = S.job.D, m = p.mount || 'track'; return [['Tables', fmt(n)], ['Power', fmt(n * D.table.kW * (m === 'ew' ? 2 : m === 'fixed' ? D.table.rows : 1) * D.panels[p.panel || S.pick.panel].wm2 / 215 / 1000, 2) + ' MW']]; } };
