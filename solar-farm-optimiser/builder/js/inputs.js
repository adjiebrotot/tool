/* Solar Farm Site Optimiser: from the fields on the page to the engine's job, and back.
 * MAP says which field is which figure, and what it is multiplied by. */
import { DEFAULTS, pitchOf, coverOf } from '../../sf-layout.js';
export const el = id => document.getElementById(id);
export function num(id) { const e = el(id); if (!e) return NaN; const v = parseFloat(e.value); return isFinite(v) ? v : parseFloat(e.defaultValue); }
export const txt = id => { const e = el(id); return e ? String(e.value).trim() : ''; };
export const on = id => !!(el(id) && el(id).checked);
/* A choice; one that is no longer offered falls to the first. */
export const pick = id => { const e = el(id); return e.value || (e.querySelector('option[selected]') || e.options[0]).value; };
export function put(id, v) { const e = el(id); if (!e) return; if (e.type === 'checkbox') { if (e.checked !== !!v) { e.checked = !!v; } } else { const s = v == null || (typeof v === 'number' && !isFinite(v)) ? '' : String(typeof v === 'number' ? +v.toFixed(6) : v); if (e.value !== s) e.value = s; } }
const P = 0.01, MAP = [
  ['clearEdge', 'land.clear'], ['steepTrack', 'land.steep.track', P], ['steepTrack', 'land.steep.ew', P], ['steepFixed', 'land.steep.fixed', P],
  ['clrPower', 'land.clears.power'], ['clrRoad', 'land.clears.road'], ['clrRail', 'land.clears.rail'], ['clrWater', 'land.clears.water'], ['clrTrees', 'land.clears.trees'], ['clrReserve', 'land.clears.reserve'], ['clrBuilding', 'land.clears.building'], ['clrBuilt', 'land.clears.built'],
  ['goalLimit', 'D.goal.limit', 1e6], ['batMW', 'D.battery.mw'], ['batH', 'D.battery.h'], ['albedo', 'D.albedo', P], ['turnMax', 'D.limit'],
  ['tabL', 'D.table.L'], ['tabW', 'D.table.W'], ['tabKW', 'D.table.kW'], ['tabRows', 'D.table.rows'], ['rowGap', 'roads.gap'], ['rowRoad', 'roads.road'], ['rowBlock', 'roads.block'], ['blockRoad', 'roads.blockRoad'],
  ['postN', 'P.n'], ['postGap', 'P.gap'], ['postLo', 'P.lo'], ['postUsual', 'P.usual'], ['postHi', 'P.hi'], ['climbMax', 'P.climb', P], ['postPrice', 'P.price'], ['leave', 'E.leave'],
  ['stMW', 'K.stationMW'], ['circuitMW', 'K.circuitMW'], ['padL', 'K.padL'], ['padW', 'K.padW'], ['mvKV', 'K.kv'], ['stringKW', 'K.stringKW'], ['cab1MW', 'K.cables.0.mw'], ['cab1P', 'K.cables.0.price'], ['cab2MW', 'K.cables.1.mw'], ['cab2P', 'K.cables.1.price'], ['cab3MW', 'K.cables.2.mw'], ['cab3P', 'K.cables.2.price'], ['feederP', 'K.feeder'],
  ['effCentral', 'D.inverters.central.eff', P], ['effString', 'D.inverters.string.eff', P], ['unCentral', 'D.inverters.central.unlike', P], ['unString', 'D.inverters.string.unlike', P], ['priceCentral', 'C.inverter.central'], ['priceString', 'C.inverter.string'],
  ['lDirt', 'L.dirt', P], ['lUnlike', 'L.unlike', P], ['lWiring', 'L.wiring', P], ['lJoints', 'L.joints', P], ['lFirst', 'L.first', P], ['lLabel', 'L.label', P], ['lStation', 'L.station', P], ['lStops', 'L.stops', P], ['lReal', 'L.real', P], ['lGlass', 'L.skyGlass', P], ['lSun', 'L.reflect'], ['in12', 'L.inside.1.1', P], ['in13', 'L.inside.2.1', P], ['in15', 'L.inside.3.1', P], ['in20', 'L.inside.4.1', P],
  ['eveFrom', 'D.price.from'], ['eveTo', 'D.price.to'], ['cFrameTrack', 'C.frame.track'], ['cFrameFixed', 'C.frame.fixed'], ['cFrameEw', 'C.frame.ew'], ['cLabour', 'C.labour'], ['cLand', 'C.land'], ['cCableA', 'C.cableA'], ['cCableB', 'C.cableB'], ['cCableMV', 'C.cableMV'], ['cGrid', 'C.connection'], ['cOther', 'C.other'], ['postPrice', 'C.post'],
  ['bEnergy', 'battery.energy'], ['bPower', 'battery.power'], ['bUpkeep', 'battery.upkeep', P], ['bSwapYear', 'battery.swapYear'], ['bSwapShare', 'battery.swapShare', P], ['bRoundInv', 'D.eff.inv', P], ['bRoundGrid', 'D.eff.grid', P],
  ['upkeep', 'M.runMW'], ['life', 'M.life'], ['rate', 'M.rate', P], ['fade', 'M.fade', P], ['firstYear', 'M.first'], ['rent', 'M.rent'], ['swapYear', 'M.swapYear'], ['swapShare', 'M.swapShare', P], ['closing', 'M.close'],
  ['sCut', 'S.cut'], ['sTop', 'S.top'], ['sBring', 'S.bring'], ['sAway', 'S.away'], ['sStrip', 'S.strip'], ['sPack', 'S.pack'], ['sBatter', 'S.batter']
];
const PANEL = { one: 'One', two: 'Two', thin: 'Thin', own: 'Own' };
export function set(o, path, v) { const k = path.split('.'), z = k.pop(); let q = o; for (const s of k) q = q[s] || (q[s] = {}); q[z] = v; }
const tidy = v => +v.toPrecision(12);

/* The job for the engine, from the fields and what the reader drew. lat: the land's own. */
export function readJob(doc, lat) {
  const j = DEFAULTS(), { D } = j; for (const [id, path, k] of MAP) { const q = num(id), v = el(id).step === '1' ? Math.round(q) : q; if (isFinite(v)) set(j, path, k ? tidy(v * k) : v); }
  for (const [k, K] of Object.entries(PANEL)) { if (k === 'own' && !on('ownOn')) { delete D.panels.own; continue; } D.panels[k] = { ...(D.panels[k] || {}), name: k === 'own' ? txt('nameOwn') || 'My panel' : D.panels[k].name, wm2: num('wm2' + K), price: num('price' + K), gamma: tidy(-num('heat' + K) / 100), back: tidy(num('back' + K) / 100), shade: k === 'own' ? pick('shadeOwn') : D.panels[k].shade }; j.C.panel[k] = num('price' + K); }
  const day = parseFloat(el('priceDay').value), eve = parseFloat(el('priceEve').value), px = doc.price || {}; D.price = { ...D.price, day: isFinite(day) ? day : 0, eve: isFinite(eve) ? eve : isFinite(day) ? day : 0, ...(px.hours ? { hours: px.hours } : {}), ...(px.months ? { months: px.months } : {}), ...(px.stop ? { stop: px.stop } : {}) };
  D.gridMW = num('gridMW'); const most = pick('goal') === 'most', dc = pick('count') === 'dc'; D.goal = { ...D.goal, kind: most ? 'most' : 'set', count: !most && dc ? 'dc' : 'ac', mw: !most && dc ? num('panelMW') : D.gridMW }; if (most && !on('capOn')) D.gridMW = 0;
  D.panel = pick('panel'); if (D.panel !== 'all' && !D.panels[D.panel]) D.panel = 'one'; D.mount = pick('mount'); D.inv = pick('inv'); D.battery = { ...D.battery, mode: pick('battery'), place: pick('batPlace') }; D.slopes = pick('slopes') === 'slope';
  D.cover = on('lockCover') ? num('cover') : 0; D.ratio = on('lockRatio') && num('gridMW') > 0 ? tidy(num('panelMW') / num('gridMW')) : 0; D.tilt = on('lockTilt') ? num('tilt') : 0;
  j.E = { ...j.E, dig: on('dig'), rule: pick('digRule') }; j.P.price = num('postPrice'); j.K.gridL = 60; j.K.gridW = 40; if (j.P.usual > j.P.hi) j.P.hi = j.P.usual; if (j.P.usual < j.P.lo) j.P.lo = j.P.usual;
  Object.assign(j.land, { rings: doc.rings, grid: doc.grid, lat, keep: doc.keep.filter(k => k.on !== false).map(k => ({ id: k.id, r: [k.r] })), found: doc.found.map(f => ({ ...f, on: !doc.off.includes(f.id) && !doc.offKinds.includes(f.k) })) });
  j.M.lines = doc.lines; j.parts = doc.parts; j.gone = doc.gone; j.works = doc.works; return j;
}
/* The design on the page: the fields, and for a choice left open what the search found. */
export function readPick(doc, j) {
  const f = doc.pick, D = j.D; if (!f) return { mount: D.mount === 'all' ? 'track' : D.mount, panel: D.panel === 'all' ? 'one' : D.panel, inv: D.inv === 'all' ? 'central' : D.inv, tilt: D.mount === 'fixed' || D.mount === 'ew' ? num('tilt') : 0, cover: num('cover') || 28, pac: num('gridMW'), pdc: 0, battery: null };
  const mount = D.mount === 'all' ? f.mount || 'track' : D.mount, own = D.panel === 'all' ? f.panel || 'one' : D.panel, mode = D.battery.mode, b = f.battery || null;
  const pac = D.goal.kind === 'set' && D.goal.count === 'ac' ? D.goal.mw : Math.min(f.pac || num('gridMW'), D.gridMW || Infinity);
  return { mount, panel: D.panels[own] ? own : 'one', inv: D.inv === 'all' ? f.inv || 'central' : D.inv, tilt: mount === 'track' ? 0 : num('tilt'), cover: num('cover'), pac, pdc: num('panelMW'),
    battery: mode === 'none' ? null : mode === 'best' ? b : { mw: D.battery.mw, mwh: tidy(D.battery.mw * D.battery.h), place: D.battery.place === 'best' ? (b && b.place) || 'inv' : D.battery.place } };
}
/* The fields, set to a design the search found. */
export function putPick(p) { put('cover', +p.cover.toFixed(2)); put('panelMW', +p.pdc.toFixed(2)); if (p.mount !== 'track') put('tilt', p.tilt); }
export { pitchOf, coverOf };
/* A sensible tilt to start from: about four fifths of the latitude, 10° for east-west. */
export const startTilt = (mount, lat) => mount === 'ew' ? 10 : Math.max(10, Math.min(35, Math.round(Math.abs(lat || 25) * 0.8 / 5) * 5));
