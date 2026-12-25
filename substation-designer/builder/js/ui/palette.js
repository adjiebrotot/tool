/* The Components panel: whole bays first (one click adds a bay with all its equipment), then
   the equipment and plant by group, one name per row. What a bay holds, and anything the name
   alone does not say, is its tooltip. Click adds to what is selected; drag drops it where it
   falls on the drawing. Search narrows the list by name and by what a part is also called.

   On the single line diagram the panel holds the electrical parts only, the way a diagram is
   drawn: voltage levels and busbars, bays, switching devices, instrument transformers,
   protection, circuit ends and the transformers and reactive plant. Roads, buildings, kiosks,
   masts and the rest of the site belong to the plan, and come back with it. */

import { DEFS, BAY_KINDS } from '../library.js';
import { glyph, catOf } from './icons.js';
import { PART_MIME, dragging } from './stage.js';
import { fitsWhere } from '../rules.js';
import { CONN_KINDS, CONN_GROUPS, onSld } from '../parts/connection.js';

// [tooltip, other words a search should find a part by]. The tooltip is left empty where the name says it all.
const DESC = {
  'bay:line': ['Disconnectors, breaker, CTs, CVT, arrester and line gantry.', 'feeder overhead incomer earth switch'],
  'bay:cable': ['Disconnectors, breaker, CTs, arrester and cable sealing end.', 'feeder underground'],
  'bay:tx': ['Disconnector, breaker, CTs, arrester and the transformer it feeds.', 'power feeder'],
  'bay:coupler': ['', 'bus tie section breaker disconnector'],
  'bay:spare': ['', 'spare future column'],
  bus: ['', 'busbar main reserve transfer'],
  yard: ['', 'switchyard voltage level'],
  cb: ['', 'breaker CB circuit SF6 pole'],
  cbdt: ['Carries its own CTs.', 'breaker dead tank bushings earthed'],
  hyb: ['Breaker, disconnectors, earthing switches and CTs in one unit, for a tight site.', 'PASS MTS mixed technology compact combined GIS dead tank isolator'],
  ds: ['', 'isolator disconnector centre double vertical break pantograph knee'],
  es: ['Freestanding, for a point no disconnector earths.', 'earth ground support'],
  ct: ['', 'CT current'],
  vt: ['', 'VT PT potential inductive'],
  cvt: ['Also couples PLC to the line.', 'CVT CCVT power line carrier'],
  sa: ['', 'arrester lightning surge metal oxide counter'],
  lt: ['', 'wave trap PLC power line carrier'],
  pi: ['', 'post insulator support conductor tube'],
  cse: ['', 'cable termination pothead overhead'],
  gantry: ['', 'portal tower lattice'],
  'wire:cond': ['', 'wire connection dropper jumper ACSR AAC strung overhead bare phase terminal busbar bushing'],
  'wire:tube': ['', 'wire connection rigid aluminium pipe busbar phase post insulator'],
  'wire:line': ['From a line gantry to a tower or pole, or from one tower to the next.', 'wire slack transmission external connection landing dead end'],
  'wire:cable': ['Runs in the cable trenches. One is laid with it where none is near.', 'wire connection XLPE underground HV MV sealing end switchboard panel box riser'],
  'wire:lv': ['400 V, from an auxiliary transformer or a generator.', 'wire station service supply 230 V control building switchboard kiosk'],
  'wire:neu': ['From a transformer neutral to its earthing resistor.', 'wire NER star point'],
  'wire:earth': ['', 'wire ground bonding copper stud grid bonds'],
  'wire:ew': ['Counted in the lightning shielding study.', 'wire shield earthwire overhead ground OPGW peak gantry portal mast tower'],
  'wire:ctrl': ['From equipment to a kiosk, a switchboard or the control building.', 'wire multicore protection breaker disconnector CT VT marshalling box'],
  tower: ['Stands outside the fence, or inside it to support a long span.', 'support mid span pylon pole monopole lattice transmission overhead line'],
  tx: ['', 'transformer power bund conservator radiators bushings'],
  pst: ['Steers the power in a line by turning its voltage angle.', 'PST phase shifter shifting transformer quadrature booster angle regulating power flow'],
  tx3: ['', 'transformer three winding tertiary power bund conservator radiators bushings HV MV LV autotransformer'],
  reactor: ['', 'reactor shunt'],
  capbank: ['Includes its own fence.', 'capacitor shunt frame'],
  syncon: ['Includes its step-up transformer and machine hall.', 'syncon condenser rotating machine flywheel inertia short-circuit strength Mvar reactive'],
  hfilter: ['Includes its own fence.', 'filter harmonics tuned detuned high pass C-type MSCDN capacitor air core reactor resistor'],
  statcom: ['', 'static synchronous compensator SVC FACTS VSC converter Mvar reactive voltage control'],
  ner: ['Earths the transformer it is dropped on.', 'NER resistor earthing neutral'],
  zig: ['Earths the transformer it is dropped on.', 'zigzag earthing transformer neutral NEC delta winding'],
  aux: ['', 'auxiliary station service supply'],
  gab: ['Takes a GIS panel\u2019s circuit out to a line.', 'SF6 air bushing GIS GIB busduct outdoor termination line entry'],
  bld: ['Relay, control and battery rooms, or switchgear.', 'control building relay'],
  dg: ['', 'standby diesel generator genset emergency station supply enclosure'],
  duct: ['Takes a trench\u2019s cables under a road.', 'duct bank crossing sleeve'],
  kiosk: ['', 'kiosk cabinet marshalling'],
  fw: ['Where plant stands closer than the fire separation allows.', 'fire wall barrier oil building'],
  nwall: ['Sizes itself to the transformer or reactor it stands round.', 'sound acoustic barrier enclosure hum panel louvre absorb'],
  barrier: ['Round live parts too low to walk under.', 'internal safety fence enclosure screen mesh guard'],
  mast: ['', 'lightning mast shield'],
  fence: ['', 'perimeter security fence boundary chain link palisade weld mesh wall barbed wire'],
  gate: ['Opens the fence it is put in.', 'entrance access swing sliding pedestrian vehicle gate'],
  light: ['', 'lighting pole floodlight luminaire lamp yard security'],
  cctv: ['', 'camera CCTV surveillance security video dome'],
  trench: ['Goes under a road in ducts.', 'cable trench duct'],
  road: ['', 'road access'],
};

// On the single line diagram, where a part is another thing or goes in another place
const SLD_DESC = {
  yard: ['', 'switchyard voltage level outdoor busbar'],
  board: ['Metal-clad or gas-insulated.', 'switchboard switchgear indoor panel MV medium voltage'],
  bus: ['', 'busbar main reserve transfer second'],
  capbank: ['', 'capacitor shunt'],
  hfilter: ['', 'filter harmonics tuned high pass C-type capacitor reactor'],
  cb: ['Live or dead tank, as its switchyard.', 'breaker CB circuit'],
  'bay:section': ['Cuts a single busbar into two sections.', 'bus section sectionaliser sectionalizer tie breaker'],
  'bay:vt': ['', 'busbar VT voltage transformer metering panel switchboard'],
  'wire:cond': ['', 'wire connection join jumper dropper'],
  'wire:cable': ['', 'wire connection join XLPE underground'],
};
// The plan's list, in the order a substation is put together: the switchyard, its bays and what goes
// in them, what joins them, then the plant and the site round them
const GROUPS = [
  { id: 'levels', name: 'Switchyards and busbars', cat: 'bus', keys: ['yard', 'board', 'bus', 'pi'] },
  { id: 'bays', name: 'Whole bays', cat: 'bays', keys: ['bay:line', 'bay:cable', 'bay:tx', 'bay:coupler', 'bay:section', 'bay:vt', 'bay:spare'] },
  { id: 'switch', name: 'Switchgear', cat: 'switch', keys: ['cb', 'cbdt', 'hyb', 'ds', 'es'] },
  { id: 'instr', name: 'Instrument transformers', cat: 'instr', keys: ['ct', 'vt', 'cvt'] },
  { id: 'line', name: 'Arresters and line ends', cat: 'line', keys: ['sa', 'lt', 'gantry', 'cse', 'gab', 'tower'] },
  { id: 'wire', name: 'Conductors and cables', cat: 'wire', keys: CONN_GROUPS.flatMap(([, l]) => l.map(k => 'wire:' + k)), subs: CONN_GROUPS },
  { id: 'tx', name: 'Transformers and reactive plant', cat: 'tx', keys: ['tx', 'tx3', 'pst', 'reactor', 'capbank', 'hfilter', 'statcom', 'syncon', 'zig', 'ner', 'aux'] },
  { id: 'build', name: 'Buildings and kiosks', cat: 'site', keys: ['bld', 'kiosk', 'dg'] },
  { id: 'ways', name: 'Roads and trenches', cat: 'site', keys: ['road', 'trench', 'duct'] },
  { id: 'guard', name: 'Barriers and lightning masts', cat: 'site', keys: ['barrier', 'fw', 'nwall', 'mast'] },
  { id: 'secure', name: 'Fence, lighting and cameras', cat: 'site', keys: ['fence', 'gate', 'light', 'cctv'] },
];
const SLD_GROUPS = [
  { id: 'levels', name: 'Voltage levels', cat: 'bus' },
  { id: 'bays', name: 'Whole bays', cat: 'bays' },
  { id: 'switch', name: 'Switching devices', cat: 'switch' },
  { id: 'instr', name: 'Instrument transformers', cat: 'instr' },
  { id: 'protect', name: 'Protection and carrier', cat: 'protect' },
  { id: 'line', name: 'Circuit ends', cat: 'line' },
  { id: 'tx', name: 'Transformers and reactive plant', cat: 'tx' },
  { id: 'wire', name: 'Conductors', cat: 'wire' },
];
const SLD_PARTS = {
  switch: [['cb', 'Circuit breaker'], ['ds', 'Disconnector'], ['es', 'Earthing switch'], ['hyb', 'Hybrid switchgear module']],
  instr: [['ct', 'Current transformer'], ['vt', 'Voltage transformer'], ['cvt', 'Capacitor voltage transformer']],
  protect: [['sa', 'Surge arrester'], ['lt', 'Line trap']],
  line: [['gantry', 'Overhead line entry'], ['cse', 'Cable sealing end'], ['gab', 'Gas-to-air bushings']],
  tx: [['tx', 'Power transformer'], ['tx3', 'Three-winding transformer'], ['pst', 'Phase-shifting transformer'], ['reactor', 'Shunt reactor'], ['capbank', 'Capacitor bank'], ['hfilter', 'Harmonic filter bank'], ['aux', 'Auxiliary transformer'], ['zig', 'Earthing transformer'], ['ner', 'Neutral earthing resistor'], ['syncon', 'Synchronous condenser']],
};
SLD_PARTS.tx.splice(4, 0, ['statcom', 'STATCOM']);
// The single line diagram's list: electrical parts only
export function sldEntries() {
  const out = [
    { key: 'yard', part: { kind: 'yard' }, name: 'Voltage level', group: 'levels' },
    { key: 'board', part: { kind: 'board' }, name: 'Indoor switchboard', group: 'levels' },
    { key: 'bus', part: { kind: 'bus' }, name: 'Busbar', group: 'levels' },
  ];
  for (const k of Object.keys(BAY_KINDS)) {
    if (k === 'spare') continue;
    out.push({ key: 'bay:' + k, part: { kind: 'bay', type: k }, name: BAY_KINDS[k].name, group: 'bays' });
  }
  // (a bus section and a switchboard's busbar VT panel)
  out.push({ key: 'bay:section', part: { kind: 'bay', type: 'coupler', section: true }, name: 'Bus section', group: 'bays' });
  out.push({ key: 'bay:vt', part: { kind: 'bay', type: 'vt' }, name: 'Busbar VT panel', group: 'bays' });
  out.push({ key: 'bay:spare', part: { kind: 'bay', type: 'spare' }, name: BAY_KINDS.spare.name, group: 'bays' });
  for (const g of Object.keys(SLD_PARTS)) for (const [t, name] of SLD_PARTS[g]) if (DEFS[t]) {
    const part = { kind: DEFS[t].kind === 'bay' ? 'eq' : 'item', type: t };
    if (t === 'cb') part.brk = true;
    out.push({ key: t, part, name, group: g });
  }
  for (const [k, name] of CONN_KINDS) if (onSld(k)) out.push({ key: 'wire:' + k, part: { kind: 'wire', type: k }, name, group: 'wire' });
  return out;
}

export function entries() {
  const all = new Map();
  const add = (key, part, name) => all.set(key, { key, part, name });
  for (const k of Object.keys(BAY_KINDS)) add('bay:' + k, { kind: 'bay', type: k }, BAY_KINDS[k].name);
  add('bay:section', { kind: 'bay', type: 'coupler', section: true }, 'Bus section');
  add('bay:vt', { kind: 'bay', type: 'vt' }, 'Busbar VT panel');
  add('bus', { kind: 'bus' }, 'Busbar'); add('yard', { kind: 'yard' }, 'Switchyard'); add('board', { kind: 'board' }, 'Indoor switchboard');
  for (const [k, name] of CONN_KINDS) add('wire:' + k, { kind: 'wire', type: k }, name);
  for (const t of Object.keys(DEFS)) if (DEFS[t].kind !== 'wire') add(t, { kind: DEFS[t].kind === 'bay' ? 'eq' : 'item', type: t }, DEFS[t].name);
  return GROUPS.flatMap(g => g.keys.filter(k => all.has(k)).map(k => Object.assign({ group: g.id }, all.get(k))));
}

// What the drag card says about where a part can go
const WHERE = { eq: 'On a bay', bus: 'On a switchyard', bay: 'At a switchyard column, or on a diameter for its second circuit', 'bay:section': 'Between two bays of a single busbar', 'bay:vt': 'On a switchboard', gate: 'On a fence' };
const SLD_WHERE = { wire: 'From a marked point', 'bay:section': 'On a busbar, between two bays', 'bay:vt': 'On a switchboard', eq: 'On a bay', item: 'On a bay end, a busbar or anywhere', bus: 'On a voltage level', bay: 'On a busbar, between two bays', ner: 'On a transformer' };

/* The card that follows the pointer while a part is dragged: its symbol, its name and where it
   can go. It sits right of and below the pointer, so the drop point and the preview drawn there
   stay in sight. The browser takes a picture of it as the drag starts. */
let card = null;
function dragCard(e, g, sld) {
  if (!card) {
    card = document.createElement('div');
    card.className = 'sdb-drag-img';
    card.setAttribute('aria-hidden', 'true');
    document.body.appendChild(card);
  }
  card.innerHTML = '<div class="sdb-drag-card"><span class="sdb-pal-glyph">' + glyph(e.key) + '</span><span class="sdb-drag-txt"><b></b><small></small></span></div>';
  card.firstChild.style.setProperty('--cat', catOf(g));
  card.querySelector('b').textContent = e.name;
  const kinds = e.part.kind === 'eq' ? fitsWhere(e.part.type) : null;
  card.querySelector('small').textContent = sld ? (SLD_WHERE[e.key] || SLD_WHERE[e.part.kind] || '') : e.part.kind === 'wire' ? 'From a marked point' : DEFS[e.key]?.route ? '' : kinds ? 'On ' + kinds : (WHERE[e.key] || WHERE[e.part.kind] || '');
  return card;
}

export function createPalette(app, list, search) {
  const cad = entries(), sldList = sldEntries();
  const open = new Set(GROUPS.map(g => g.id).concat(SLD_GROUPS.map(g => g.id)));
  // The list follows the view: the single line diagram's electrical parts, or every part
  let sld = false, drawn = null;
  // (a part only the diagram's list had, a switchboard or a bus section, says the same on the plan)
  const PLAN_TOO = ['board', 'bay:section', 'bay:vt'];
  const descOf = k => (sld && SLD_DESC[k]) || DESC[k] || (PLAN_TOO.includes(k) && SLD_DESC[k]) || [];
  function render() {
    sld = app.view === 'sld';
    const all = sld ? sldList : cad, groups = sld ? SLD_GROUPS : GROUPS;
    const q = (search.value || '').trim().toLowerCase();
    list.innerHTML = '';
    list.dataset.mode = sld ? 'sld' : 'cad';
    drawn = sld;
    let shown = 0;
    for (const g of groups) {
      const items = all.filter(e => e.group === g.id && (!q || (e.name + ' ' + descOf(e.key).join(' ')).toLowerCase().includes(q)));
      if (!items.length) continue;
      shown += items.length;
      const cat = document.createElement('div');
      cat.className = 'sdb-cat';
      cat.style.setProperty('--cat', catOf(g.cat || g.id));
      const isOpen = q || open.has(g.id);
      const head = document.createElement('button');
      head.type = 'button'; head.className = 'sdb-cat-head'; head.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
      head.innerHTML = '<span class="sdb-cat-dot"></span><span class="sdb-cat-title"></span><span class="sdb-cat-n">' + items.length + '</span><span class="sdb-cat-chev" aria-hidden="true">' + (isOpen ? '▾' : '▸') + '</span>';
      head.querySelector('.sdb-cat-title').textContent = g.name;
      head.addEventListener('click', () => { if (open.has(g.id)) open.delete(g.id); else open.add(g.id); render(); });
      cat.appendChild(head);
      if (isOpen) {
        const box = document.createElement('div');
        box.className = 'sdb-cat-items';
        // (a group with sorts within it: a line of its own over each)
        let sort = null;
        for (const e of items) {
          const s = g.subs && g.subs.find(([, l]) => l.includes(e.part.type));
          if (s && s !== sort) { sort = s; const t = document.createElement('div'); t.className = 'sdb-cat-sub'; t.textContent = s[0]; box.appendChild(t); }
          box.appendChild(item(e));
        }
        cat.appendChild(box);
      }
      list.appendChild(cat);
    }
    if (!shown) { const p = document.createElement('div'); p.className = 'sdb-pal-empty'; p.textContent = 'Nothing by that name.'; list.appendChild(p); }
  }
  function item(e) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'sdb-pal-item'; b.draggable = true;
    b.dataset.part = e.key;
    b.innerHTML = '<span class="sdb-pal-glyph">' + glyph(e.key) + '</span><span class="sdb-pal-title"></span>';
    b.classList.toggle('is-on', e.part.kind === 'wire' && !!app.stage && app.stage.wiring.kind === e.part.type);
    b.querySelector('.sdb-pal-title').textContent = DEFS[e.key]?.route ? 'Draw ' + e.name.toLowerCase() : e.name;
    const where = e.part.kind === 'eq' ? fitsWhere(e.key) : null;
    const tip = [descOf(e.key)[0] || '', where ? 'Goes in ' + where + '.' : ''].filter(Boolean).join(' ');
    if (tip) { b.dataset.tip = tip; b.setAttribute('aria-label', e.name + '. ' + tip); }
    b.addEventListener('click', () => app.addPart(e.part));
    b.addEventListener('dragstart', ev => {
      ev.dataTransfer.setData(PART_MIME, JSON.stringify(e.part));
      ev.dataTransfer.setData('text/plain', e.name);
      ev.dataTransfer.effectAllowed = 'copy';
      dragging.part = e.part;
      b.classList.add('is-dragged');
      // (the empty sheet's words let a drop on them through to the drawing)
      document.body.classList.add('is-part-drag');
      // A drag sends no mouseout, so the row's tooltip is put away here
      b.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: null }));
      const g = (sld ? SLD_GROUPS : GROUPS).find(v => v.id === e.group);
      try { ev.dataTransfer.setDragImage(dragCard(e, g ? g.cat || g.id : e.group, sld), 2, 2); } catch (_) { /* the browser's own picture of the row */ }
    });
    b.addEventListener('dragend', () => { dragging.part = null; b.classList.remove('is-dragged'); document.body.classList.remove('is-part-drag'); });
    return b;
  }
  search.addEventListener('input', render);
  render();
  // (drawn again only when the view's list is not the one on show)
  return { render, sync: () => {
    if (drawn !== (app.view === 'sld')) { render(); return; }
    const k = app.stage && app.stage.wiring.kind;
    for (const b of list.querySelectorAll('[data-part^="wire:"]')) b.classList.toggle('is-on', b.dataset.part === 'wire:' + k);
  } };
}
