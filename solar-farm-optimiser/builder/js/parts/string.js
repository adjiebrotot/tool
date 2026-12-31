import { fmt, WHITE } from './common.js';
export default { kind: 'string', page: 'string-inverter', group: 'inv', name: 'String inverter', words: 'string inverter small wall box',
  about: 'A small inverter for a few neighbouring tables, on a post at the end of a row.',
  shape: (p, [w, l]) => [['r', -w / 2, -l / 2, w, l, 'body'], ['l', [[-w / 2, -l / 2], [w / 2, l / 2]], 'thin']],
  solid: () => [{ post: [0.05, 1.4], at: [0, 0, 0], c: '#c9ced6' }, { box: [1, 0.36, 0.7], at: [0, 0.1, 0.7], c: WHITE }],
  kit: () => [{ piece: 'strings', at: [0, 0] }],
  groups: [], facts: (p, S) => { const s = S.fig && S.fig.strings; return s ? [['Rating', fmt(s.kw) + ' kW'], ['Inverters on the farm', fmt(s.list.length)], ['Tables on each', fmt(s.per, 1)]] : []; }, farm: 'The tool spreads string inverters evenly. Their size is under Design, Stations and cable.' };
