import { num, GREY } from './common.js';
export default { kind: 'weather', page: 'weather-station', group: 'site', name: 'Weather station', words: 'weather station met mast pyranometer sensor', resize: ['w', 'l'],
  about: 'Measures sunlight, wind and heat, so the farm’s output can be judged.',
  shape: (p, [w, l]) => [['r', -w / 2, -l / 2, w, l, 'pad'], ['c', 0, 0, 0.7, 'body'], ['l', [[-2.4, 0], [2.4, 0]], 'body'], ['l', [[0, -2.4], [0, 2.4]], 'body']],
  solid: () => [{ post: [0.06, 10], at: [0, 0, 0], c: GREY }, { box: [2.4, 0.08, 0.08], at: [0, 0, 9.6], c: GREY }, { box: [0.5, 0.4, 0.6], at: [0.3, 0, 1.4], c: '#eef0f3' }],
  kit: () => [{ piece: 'weather', at: [0, 0] }],
  groups: [{ title: 'Plot', rows: [[num('w', 'Width', 'm', 2, 100, { def: 10 }), num('l', 'Length', 'm', 2, 100, { def: 10 })], num('cost', 'Cost', 'US$', 0, 1e9, { def: 0 })] }], facts: () => [] };
