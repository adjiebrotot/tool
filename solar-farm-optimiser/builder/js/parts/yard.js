import { batteryFields, batteryFacts, WHITE, CONCRETE, DARK } from './common.js';
const grid = (w, l) => { const out = [], nx = Math.max(1, Math.floor((w - 4) / 8)), ny = Math.max(1, Math.floor((l - 4) / 5)); for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) out.push([-w / 2 + 2 + (i + 0.5) * (w - 4) / nx, -l / 2 + 2 + (j + 0.5) * (l - 4) / ny]); return out; };
export default { kind: 'yard', page: 'battery-yard', group: 'bat', name: 'Battery yard at the grid', words: 'battery bess storage yard ac coupled', battery: true,
  about: 'Its own inverters and pad, beside the grid connection.',
  make: () => ({ mw: 25, mwh: 100 }),
  shape: (p, [w, l]) => [['r', -w / 2, -l / 2, w, l, 'pad'], ...grid(w, l).map(([x, y]) => ['r', x - 3, y - 1.2, 6, 2.4, 'body'])],
  solid: (p, [w, l]) => [{ box: [w, l, 0.15], at: [0, 0, 0], c: CONCRETE }, ...grid(w, l).map(([x, y], i) => ({ box: [6, 2.4, i % 6 === 5 ? 2.2 : 2.8], at: [x, y, 0.15], c: i % 6 === 5 ? DARK : WHITE }))],
  kit: (p, [w, l]) => [{ yard: 'fenced' }, ...grid(w, l).map(([x, y], i) => ({ piece: i % 6 === 5 ? 'inverter' : 'bat6', at: [x, y] }))],
  groups: [{ title: 'Battery', rows: batteryFields }], facts: batteryFacts };
