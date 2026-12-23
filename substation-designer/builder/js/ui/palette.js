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

// The tooltip, where the name needs one, and the other words a search should find a part by.
const DESC = {
  'bay:line': ['Busbar disconnectors, breaker, CTs, line disconnector with earth switch, CVT, arrester and the line gantry.', 'feeder overhead incomer'],
  'bay:cable': ['Busbar disconnector, breaker, CTs, line disconnector, arrester and cable sealing end.', 'feeder underground'],
  'bay:tx': ['Busbar disconnector, breaker, CTs and arrester, and the power transformer it feeds.', 'transformer feeder'],
  'bay:coupler': ['A breaker between two busbars, with a disconnector to each.', 'bus tie section'],
  'bay:spare': ['A column kept free for a bay to come.', 'spare future'],
  bus: ['Goes into the selected switchyard, beside the busbars it has.', 'busbar main reserve transfer'],
  yard: ['A new voltage level, placed beside what is already on the site.', 'switchyard voltage level'],
  cb: ['SF6 live tank breaker, one or two breaks a pole.', 'breaker CB circuit'],
  cbdt: ['Earthed tank with bushings and its own CTs.', 'breaker dead tank'],
  ds: ['Centre break, double break, vertical break or pantograph: the type is set in its properties.', 'isolator disconnector'],
  es: ['On its own support, for a point no disconnector earths.', 'earth ground'],
  ct: ['', 'CT current'],
  vt: ['', 'VT PT potential inductive'],
  cvt: ['Also couples power line carrier to the line.', 'CVT CCVT'],
  sa: ['Metal oxide, with a surge counter.', 'arrester lightning surge'],
  lt: ['Wave trap in series with the line, for power line carrier.', 'wave trap PLC'],
  pi: ['Holds a conductor or tube between pieces of equipment.', 'post insulator support'],
  cse: ['Where a cable meets the overhead connection, on its own structure.', 'cable termination pothead'],
  gantry: ['Lattice portal where the line enters the bay.', 'portal tower'],
  'wire:cond': ['Between terminals, busbars and bushings of one voltage. Pick it, and the points it can join are marked: click the start, then the end.', 'wire connection dropper jumper ACSR AAC strung overhead bare phase'],
  'wire:tube': ['A rigid tube between the same points, on post insulators where it bends.', 'wire connection rigid aluminium pipe busbar phase'],
  'wire:line': ['From a line gantry\'s dead ends to a tower or pole outside the fence, at its voltage.', 'wire slack span transmission external connection landing'],
  'wire:cable': ['Between cable sealing ends, switchboard panels, cable boxes and the riser of a tower outside, at one voltage. It runs in the cable trenches; where none is near, one is laid with it.', 'wire connection XLPE underground HV MV'],
  'wire:lv': ['400 V, from an auxiliary transformer or a generator to a control building, a switchboard or a kiosk. It runs in the cable trenches.', 'wire station service supply 400 V 230 V'],
  'wire:neu': ['From a transformer\'s neutral to the earthing resistor of its voltage. It runs in the cable trenches.', 'wire NER earthing resistor star point'],
  'wire:earth': ['Bonds plant to the earth grid: between the earth stud of one piece and another.', 'wire ground bonding copper'],
  'wire:ew': ['Between two peaks: of line gantries, busbar portals, lightning masts or a tower. None is strung until you run one, and it joins the lightning shielding study.', 'wire shield earthwire overhead ground OPGW lightning'],
  'wire:ctrl': ['From a breaker, a disconnector, a CT, a VT or a marshalling box to a kiosk, a switchboard or the control building. It runs in the cable trenches.', 'wire multicore protection'],
  tower: ['The first tower or pole of a line outside the site, sized for its voltage. Drawing, Transmission lines outside the fence draws one for every line and cable bay.', 'pylon pole monopole lattice transmission overhead'],
  tx: ['With its bund, conservator, radiators and bushings, each sized in its properties.', 'transformer power'],
  reactor: ['', 'reactor shunt'],
  capbank: ['On a frame inside its own fence.', 'capacitor shunt'],
  ner: ['Drop it on a transformer: it earths that transformer\'s neutral.', 'NER resistor earthing'],
  zig: ['Makes a neutral for a delta winding. Drop it on the transformer it earths, or on the end of a bay.', 'zigzag earthing transformer neutral NEC'],
  aux: ['Station service supply.', 'auxiliary station service'],
  bld: ['Relay, control and battery rooms, or switchgear, laid out inside.', 'control building relay'],
  dg: ['Backs up the station supply, in its own enclosure.', 'standby diesel generator genset emergency'],
  duct: ['Takes the cables of a trench under a road.', 'duct bank crossing sleeve'],
  kiosk: ['', 'kiosk cabinet marshalling'],
  fw: ['Between oil-filled plant, or facing a building, closer than the fire separation allows.', 'fire wall barrier'],
  barrier: ['Round equipment whose live parts stand too low to walk under: inside it the height rules give way to the stand-off from the barrier.', 'internal safety fence enclosure screen mesh guard'],
  mast: ['', 'lightning mast shield'],
  trench: ['Drawn on the plan from point to point; it joins the trenches it meets, and goes under a road in ducts.', 'cable trench duct'],
  road: ['Drawn on the plan from point to point; corners bend and junctions open where it meets other roads.', 'road access'],
};

// On the single line diagram: what the tooltip says, and where a drop goes
const SLD_DESC = {
  yard: ['A new voltage level with its main busbar, below the lowest one drawn. Its voltage and scheme are in Properties.', 'switchyard voltage level outdoor'],
  board: ['Metal-clad or gas-insulated switchgear of a medium voltage, a panel for each bay.', 'switchboard switchgear indoor panel MV medium'],
  bus: ['Drop it on a voltage level: a second busbar beside its first.', 'busbar main reserve transfer'],
  tx: ['Drop it on the end of a bay to connect it, on a busbar to give it a bay of its own, or anywhere to place it unconnected. Drag from its free winding to the busbar it feeds.', 'transformer power'],
  reactor: ['Drop it on the end of a bay, on a busbar, or anywhere to place it unconnected.', 'reactor shunt'],
  capbank: ['Drop it on the end of a bay, on a busbar, or anywhere to place it unconnected.', 'capacitor shunt'],
  aux: ['Station service supply. Drop it on the end of a bay, on a busbar, or anywhere.', 'auxiliary station service'],
  ner: ['Drop it on a transformer: it earths that transformer\'s neutral.', 'NER resistor earthing neutral'],
  zig: ['Makes a neutral for a delta winding. Drop it on the transformer it earths, on the end of a bay or on a busbar.', 'zigzag earthing transformer neutral NEC'],
  gantry: ['Where an overhead line leaves the bay. Drop it on the bay.', 'portal line entry overhead'],
  cse: ['Where a cable leaves the bay. Drop it on the bay.', 'cable termination pothead'],
  cb: ['Drop it on a bay, where it goes in the circuit. A bay takes the breaker type its switchyard uses.', 'breaker CB circuit'],
  'bay:coupler': ['A breaker between two busbars, with a disconnector to each. Dropped on a single busbar it is a bus section.', 'bus tie coupler transfer'],
  'bay:section': ['A breaker in line with a single busbar, a disconnector each side. Drop it between two bays: the busbar is cut there into two sections.', 'bus section sectionaliser sectionalizer tie'],
  'bay:vt': ['A switchboard panel with a voltage transformer on its busbar section, to measure the busbar voltage.', 'busbar VT voltage transformer metering panel'],
  'wire:cond': ['Joins two points of one voltage: a bay end, a busbar, a side of a piece of equipment or a winding. The points it can join are marked: click the two.', 'wire connection join jumper dropper'],
  'wire:tube': ['A rigid tube between two of the same points. Click the two.', 'wire connection join rigid aluminium pipe'],
  'wire:cable': ['Between cable sealing ends, switchboard panels and cable boxes of one voltage. Click the two.', 'wire connection join XLPE underground'],
};
// The plan's list, in the order a substation is put together: the switchyard, its bays and what goes
// in them, what joins them, then the plant and the site round them
const GROUPS = [
  { id: 'levels', name: 'Switchyards and busbars', cat: 'bus', keys: ['yard', 'board', 'bus', 'pi'] },
  { id: 'bays', name: 'Whole bays', cat: 'bays', keys: ['bay:line', 'bay:cable', 'bay:tx', 'bay:coupler', 'bay:section', 'bay:vt', 'bay:spare'] },
  { id: 'switch', name: 'Switchgear', cat: 'switch', keys: ['cb', 'cbdt', 'ds', 'es'] },
  { id: 'instr', name: 'Instrument transformers', cat: 'instr', keys: ['ct', 'vt', 'cvt'] },
  { id: 'line', name: 'Arresters and line ends', cat: 'line', keys: ['sa', 'lt', 'gantry', 'cse', 'tower'] },
  { id: 'wire', name: 'Conductors and cables', cat: 'wire', keys: CONN_GROUPS.flatMap(([, l]) => l.map(k => 'wire:' + k)), subs: CONN_GROUPS },
  { id: 'tx', name: 'Transformers and reactive plant', cat: 'tx', keys: ['tx', 'reactor', 'capbank', 'zig', 'ner', 'aux'] },
  { id: 'build', name: 'Buildings and kiosks', cat: 'site', keys: ['bld', 'kiosk', 'dg'] },
  { id: 'ways', name: 'Roads and trenches', cat: 'site', keys: ['road', 'trench', 'duct'] },
  { id: 'guard', name: 'Barriers and lightning masts', cat: 'site', keys: ['barrier', 'fw', 'mast'] },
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
  switch: [['cb', 'Circuit breaker'], ['ds', 'Disconnector'], ['es', 'Earthing switch']],
  instr: [['ct', 'Current transformer'], ['vt', 'Voltage transformer'], ['cvt', 'Capacitor voltage transformer']],
  protect: [['sa', 'Surge arrester'], ['lt', 'Line trap']],
  line: [['gantry', 'Overhead line entry'], ['cse', 'Cable sealing end']],
  tx: [['tx', 'Power transformer'], ['reactor', 'Shunt reactor'], ['capbank', 'Capacitor bank'], ['aux', 'Auxiliary transformer'], ['zig', 'Earthing transformer'], ['ner', 'Neutral earthing resistor']],
};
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
  return GROUPS.flatMap(g => g.keys.map(k => Object.assign({ group: g.id }, all.get(k))));
}

// What the drag card says about where a part can go
const WHERE = { eq: 'Drop it on a bay', item: 'Drop it on the plan', yard: 'Drop it on the plan', bus: 'Drop it on a switchyard', bay: 'Drop it at a switchyard column, or on a diameter for its second circuit', board: 'Drop it on the plan', 'bay:section': 'Drop it between two bays of a single busbar', 'bay:vt': 'Drop it on a switchboard' };
const SLD_WHERE = { wire: 'Drop it on a marked point, where it starts', 'bay:section': 'Drop it on a busbar, between two bays', 'bay:vt': 'Drop it on a switchboard', eq: 'Drop it on a bay, where it goes', item: 'Drop it on a bay end, a busbar or anywhere', yard: 'Drop it anywhere on the diagram', board: 'Drop it anywhere on the diagram', bus: 'Drop it on a voltage level', bay: 'Drop it on a busbar, between two bays', ner: 'Drop it on a transformer' };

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
  card.querySelector('small').textContent = sld ? (SLD_WHERE[e.key] || SLD_WHERE[e.part.kind] || '') : e.part.kind === 'wire' ? 'Drop it on a marked point, where it starts' : DEFS[e.key]?.route ? 'Drop it where the line starts' : kinds ? 'Drop it on ' + kinds : (WHERE[e.key] || WHERE[e.part.kind] || '');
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
