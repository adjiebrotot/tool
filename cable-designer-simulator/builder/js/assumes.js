/* What the result on screen rests on: a line only where this design makes it matter. */
import { h } from './dom.js';
import { laid } from './engine/build.js';
import { waterFilm } from './engine/thermal.js';
import { HOLES } from './engine/support.js';

const g = v => String(+(+v).toPrecision(4)), f1 = v => (+v).toFixed(1);
export function assumes(d, o, ci) {
  const s = d.scene, L = [], add = (b, t) => L.push(h('li', null, h('b', { text: b }), ' ' + t)), C = d.circuits[ci], cab = d.cables.find(c => c.id === C.cable), under = o.rep.cables.filter(k => k.d > 0), hot = under.length ? Math.max(...under.map(k => k.Tj)) : 0, on = o.rep.circuits.filter(c => c && c.on);
  if (cab && cab.tpl) add(`${cab.name} is a typical design,`, 'not one maker\'s. The data sheet decides a real rating.');
  if (on.length > 1 && on.filter((c, i) => o.find[o.rep.circuits.indexOf(c)]).length > 1) add('Every circuit runs at its rating at once.', 'With one lightly loaded, the others carry more.');
  if (s.type === 'buried') { if (!s.dry && hot > 50) add(`The soil stays at ${g(s.rho)} K·m/W,`, `though the jacket reaches ${f1(hot)} °C. Soil beside a hot cable can dry out.`); if (s.surf === 'iso' && under.length) add(`The ground surface stays at ${g(s.tSoil)} °C,`, 'as in IEC 60287.'); }
  if (s.type === 'subsea') {
    const wet = o.rep.cables.find(k => k.ci === ci && !k.duct && laid(k.d, k.De / 2) !== 'in'); add(`The water holds the seabed at ${g(s.tSea)} °C.`, '');
    if (wet) { const f = v => waterFilm(wet.De, v, wet.Tj - s.tSea), now = f(s.water), still = f(0) >= now; add(still ? 'The sea is still,' : `The sea crosses the cables at ${g(s.water)} m/s,`, `so it takes ${Math.round(now)} W/m²K from them${still ? ', by the flow their own warmth sets up' : ''}.`); }
  }
  if (s.type === 'tunnel') { const a = o.rep.air.find(q => /tunnel/i.test(q.name)); if (a) add(`The tunnel air is at ${f1(a.T)} °C,`, `warmed from ${g(s.tun.tin)} °C over ${g(s.tun.L)} m. This is the outlet end.`); }
  if (s.type === 'air' || s.type !== 'subsea' && o.rep.cables.some(k => k.d < 0)) add(s.wind > 0 ? `The wind is ${g(s.wind)} m/s across the cables,` : 'The air is still,', s.solar > 0 ? `with ${g(s.solar)} W/m² of sun.` : 'with no sun on the cables.');
  if (o.support) {
    const { mount, mat, shut } = o.support, it = { free: 'ladder', perf: 'tray', tray: 'tray', bracket: 'bracket', pole: 'cross-arm', tower: 'cross-arm' }[mount];
    if (mount === 'tray' || mount === 'wall') add(mount === 'tray' ? 'No air rises through the tray,' : 'The wall keeps the air from one side,', mount === 'tray' ? 'so the cables cool as they do on a wall.' : 'and takes none of the heat itself.'); if (mount === 'perf') add(`The tray is ${HOLES * 100}% open,`, 'enough for the cables to cool as on a ladder.');
    if (mat === 'grp') add(`The ${it} has no metal in it,`, 'so the field heats nothing there.'); else if (mount === 'free' && !shut) add('The rails of the ladder are joined at both ends,', 'so current circulates in them.');
    if (mat === 'steel') add(`The steel has a relative permeability of ${g(s.sup.mu)},`, 'however strong the field.');
  }
  if (cab && cab.cores > 1 && cab.sys !== 'dc' && ['steel', 'tape'].includes(cab.arm.type)) add(cab.arm.loss === 'fem' ? 'The armour loss is the field\'s,' : 'The armour loss is IEC 60287\'s,', cab.arm.loss === 'fem' ? 'which counts untwisted wires and can come out high.' : 'since a flat section cannot show the twist of the wires.');
  if (o.day) add('Every day repeats the last,', 'so the soil has warmed all it will.');
  if (o.cross && (s.layers.length || d.parts.some(p => p.type === 'fill' || p.type === 'bank'))) add(`The crossing is in soil of ${g(s.rho)} K·m/W throughout,`, 'without the layers, backfill or bank.');
  return L.length ? h('ul', { class: 'cds-assumes' }, L) : null;
}
