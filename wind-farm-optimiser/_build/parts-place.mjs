/* Two small pictures of every part, for its page: where it stands in a farm, with the part in green, and its
   mark on the plan. The turbines of the first are to scale (1 px a metre); what stands on the ground is drawn
   larger. Colours come from components.css. */
const f = v => (Math.round(v * 10) / 10).toString(), G = 232;
const blade = (x, y, R, a) => { const s = Math.sin(a), c = Math.cos(a), at = (u, v) => `${f(x + s * u + c * v)} ${f(y - c * u + s * v)}`; return `<path d="M${at(1, -1.6)}L${at(R * 0.22, -2.4)}L${at(R, -0.2)}L${at(R, 0.4)}L${at(R * 0.22, 1.6)}L${at(1, 1.6)}Z"/>`; };
const turbine = (x, H, a = 0.35) => `<path d="M${x - 2.8} ${G}L${x - 1.8} ${G - H}h3.6L${x + 2.8} ${G}Z"/>` + [0, 1, 2].map(i => blade(x, G - H, 88, a + i * 2 * Math.PI / 3)).join('') + `<circle cx="${x}" cy="${G - H}" r="3.4"/>`;
const T1 = 210, T2 = 470, rect = (x, y, w, h, c = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}"${c ? ` class="${c}"` : ''}/>`;
const boxes = (x, n, w, h, gap) => Array.from({ length: n }, (_, i) => rect(x + i * (w + gap), G - h, w, h)).join('');
const posts = (a, b, h) => { let s = `<path class="ln" d="M${a} ${G - h}H${b}`; for (let x = a; x <= b; x += 13) s += `M${x} ${G}V${G - h - 2}`; return s + '"/>'; };

// Each piece: what it draws, its label, and where the label goes
const SCENE = {
  mast: ['Wind mast', 62, G - 118, `<path class="ln" d="M62 ${G}V${G - 105}M54 ${G - 52}h16M54 ${G - 78}h16M54 ${G - 105}h16"/><path class="ln thin" d="M62 ${G - 37}L15 ${G}M62 ${G - 71}L15 ${G}M62 ${G - 103}L15 ${G}M62 ${G - 37}L109 ${G}M62 ${G - 71}L109 ${G}M62 ${G - 103}L109 ${G}"/>`],
  t1: ['Turbine', T1, 0, turbine(T1, 140)], t2: ['Turbine', T2, 0, turbine(T2, 140, 0.9)], tall: ['Turbine', T2, 0, turbine(T2, 178, 0.9)],
  base: ['Foundation', T2, G + 44, `<path d="M${T2 - 20} ${G + 14}v-3L${T2 - 5} ${G + 4}V${G}h10v4l15 7v3Z"/>`], base1: ['', T1, 0, `<path d="M${T1 - 20} ${G + 14}v-3L${T1 - 5} ${G + 4}V${G}h10v4l15 7v3Z"/>`],
  pad: ['Crane pad', T2 - 58, G - 13, `<path d="M${T2 - 96} ${G}v-5h72v5Z"/>`], pad1: ['', 0, 0, `<path d="M${T1 - 96} ${G}v-5h72v5Z"/>`],
  tx: ['Turbine transformer', T2 + 26, G - 24, rect(T2 + 15, G - 14, 20, 14) + `<path class="ln thin" d="M${T2 + 25} ${G}v-14"/>`],
  road: ['Access road', 340, G - 12, `<path class="ln thick" d="M${T1 + 8} ${G - 1}H${T2 - 98}M${T2 + 40} ${G - 1}H640"/>`],
  mv: ['Medium voltage cable', 340, G + 42, `<path class="ln dash" d="M${T1 + 24} ${G + 22}H702"/>`],
  sw: ['Switching station', 706, G - 40, rect(676, G - 22, 60, 22) + rect(673, G - 25, 66, 3)],
  bat: ['Battery yard', 820, G - 40, boxes(772, 5, 17, 14, 3)], inv: ['Battery inverter', 878, G - 24, rect(874, G - 13, 14, 13)],
  fence: ['Fence and gate', 906, G + 24, posts(660, 906, 17)],
  hub: ['Grid connection', 985, G - 92, `<path class="ln" d="M948 ${G}l6-74M966 ${G}l-6-74M1006 ${G}l6-74M1024 ${G}l-6-74M950 ${G - 74}h72M950 ${G - 67}h72M950 ${G - 20}l15-16M964 ${G - 20}l-12-16M1008 ${G - 20}l14-16M1022 ${G - 20}l-12-16"/>` + rect(974, G - 20, 24, 20) + `<path class="ln thin" d="M986 ${G - 20}V${G - 70}M960 ${G - 71}Q1050 ${G - 60} 1100 ${G - 96}M1010 ${G - 71}Q1070 ${G - 62} 1100 ${G - 78}"/>`],
};
const FOR = { 'wind-turbine': ['t2'], 'row-of-turbines': ['t1', 't2'], 'turbine-own-hub-height': ['tall'], 'turbine-transformer': ['tx'], 'switching-station': ['sw'], 'grid-connection': ['hub'], 'battery-yard': ['bat'], 'battery-inverter': ['inv'], 'crane-pad': ['pad', 'pad1'], foundation: ['base', 'base1'], 'access-road': ['road'], 'medium-voltage-cable': ['mv'], 'wind-mast': ['mast'], 'fence-and-gate': ['fence'] };
export function place(id, name) {
  const on = FOR[id], tall = id === 'turbine-own-hub-height', order = ['fence', 'mast', 'base1', 'base', 'mv', 'road', 'pad1', 'pad', 't1', tall ? 'tall' : 't2', 'tx', 'sw', 'bat', 'inv', 'hub'];
  const draw = order.map(k => `<g class="pl${on.includes(k) ? ' is-on' : ''}">${SCENE[k][3]}</g>`).join(''), tag = (x, y, s, c, a = 'middle') => `<text x="${x}" y="${y}" text-anchor="${a}" class="${c}">${s}</text>`;
  // The part's own name in green, then the neighbours a reader finds their way by
  const mine = ['wind-turbine', 'turbine-own-hub-height'].includes(id) ? tag(T2 + 78, G - (tall ? 200 : 162), name, 'is-on', 'start') : id === 'row-of-turbines' ? tag(314, G - 168, name, 'is-on') : id === 'turbine-transformer' ? tag(T2 + 15, G - 23, name, 'is-on', 'start') : tag(SCENE[on[0]][1], SCENE[on[0]][2], name, 'is-on');
  const rest = [['hub', 985, G - 92, 'Grid connection'], ['sw', 706, G - 40, 'Switching station'], ['bat', 820, G - 40, 'Battery yard']].filter(q => !on.includes(q[0]) && !(id === 'battery-inverter' && q[0] === 'bat')).map(q => tag(q[1], q[2], q[3], '')).join('');
  return `<svg class="wp-place" viewBox="0 0 1110 292" role="img" aria-label="${name}, in green, in a wind farm seen from the side"><path class="gr" d="M8 ${G}H1102"/>${draw}${rest}${mine}</svg>`;
}

/* ── Its mark on the plan, 120 by 120 ── */
const hub = (x, y, r = 5) => `<circle class="hub" cx="${x}" cy="${y}" r="${r}"/>`, rotor = (x, y, r) => `<circle class="rot" cx="${x}" cy="${y}" r="${r}"/>`, way = d => `<path class="rd" d="${d}"/><path class="cb" d="${d}"/>`;
const MARK = {
  'wind-turbine': way('M60 60L118 110') + rotor(60, 60, 46) + hub(60, 60), 'row-of-turbines': way('M4 78H116') + [18, 60, 102].map(x => rotor(x, 60, 15) + hub(x, 60, 3.6)).join(''),
  'turbine-own-hub-height': rotor(52, 66, 40) + hub(52, 66) + '<text x="62" y="62" class="t">T07</text><text x="62" y="76" class="t s">160 m</text>', 'turbine-transformer': rotor(60, 60, 46) + hub(60, 60) + '<rect class="grid" x="72" y="66" width="14" height="10"/>',
  'switching-station': way('M2 30L46 52') + way('M2 96L46 70') + way('M60 4V46') + '<rect class="grid" x="40" y="44" width="50" height="32"/>', 'grid-connection': way('M2 40L52 58') + way('M20 116L56 64') + '<rect class="grid" x="50" y="50" width="20" height="20"/><path class="out" d="M70 60H118"/>',
  'battery-yard': '<rect class="batt" x="22" y="34" width="76" height="52"/>', 'battery-inverter': '<rect class="batt" x="8" y="34" width="70" height="52"/><rect class="batt is-full" x="86" y="54" width="20" height="10"/>',
  'crane-pad': way('M0 104L34 84') + '<path class="pad" d="M30 58L78 30L98 66L50 94Z"/><circle class="fdn" cx="40" cy="36" r="17"/>' + hub(40, 36), foundation: rotor(60, 60, 54) + '<circle class="fdn" cx="60" cy="60" r="26"/>' + hub(60, 60),
  'access-road': way('M4 100C34 96 40 60 62 52S104 34 116 14').replace(/<path class="cb".*$/, '') + '<path class="mid" d="M4 100C34 96 40 60 62 52S104 34 116 14"/>', 'medium-voltage-cable': way('M4 92L44 70L70 74L116 22') + hub(44, 70) + hub(70, 74), 'wind-mast': '<path class="mast" d="M60 40L78 74H42Z"/>', 'fence-and-gate': '<path class="fen" d="M44 26H100V94H20V26H26"/>' + [[70, 26], [100, 50], [100, 76], [74, 94], [46, 94], [20, 72], [20, 46]].map(p => `<path class="fen" d="M${p[0] - 4} ${p[1] - 4}l8 8M${p[0] + 4} ${p[1] - 4}l-8 8"/>`).join(''),
};
export const mark = id => `<svg class="wp-mark" viewBox="0 0 120 120" aria-hidden="true" focusable="false">${MARK[id]}</svg>`;
