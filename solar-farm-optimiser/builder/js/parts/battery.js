import { batteryFields, batteryFacts, WHITE, CONCRETE } from './common.js';
export default { kind: 'battery', page: 'battery-at-a-station', group: 'bat', name: 'Battery at a station', words: 'battery bess storage container dc coupled', battery: true,
  about: 'Shares a station’s inverters, and stores power they would waste.',
  make: () => ({ mw: 5, mwh: 20 }),
  shape: (p, [w, l]) => { const n = Math.max(1, Math.round(w / 3.4)), out = [['r', -w / 2, -l / 2, w, l, 'pad']]; for (let i = 0; i < n; i++) { const x = -w / 2 + (i + 0.5) * w / n; out.push(['r', x - 1.2, -6.1, 2.4, 12.2, 'body']); } return out; },
  solid: (p, [w, l]) => { const n = Math.max(1, Math.round(w / 3.4)), out = [{ box: [w, l, 0.12], at: [0, 0, 0], c: CONCRETE }]; for (let i = 0; i < n; i++) out.push({ box: [2.4, 12.2, 2.9], at: [-w / 2 + (i + 0.5) * w / n, 0, 0.12], c: WHITE }); return out; },
  kit: (p, [w]) => { const n = Math.max(1, Math.round(w / 3.4)); return Array.from({ length: n }, (_, i) => ({ piece: 'bat12', at: [-w / 2 + (i + 0.5) * w / n, 0], turn: 90 })); },
  groups: [{ title: 'Battery', rows: batteryFields }], facts: batteryFacts };
