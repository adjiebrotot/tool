/* The Components panel: whole bays first (one click adds a bay with all its equipment), then
   the equipment and plant by group. Click adds to what is selected; drag drops it where it
   falls on the drawing. Search narrows the list by name and by what a part is also called. */

import { DEFS, GROUPS, BAY_KINDS } from '../library.js';
import { glyph, catOf } from './icons.js';
import { PART_MIME } from './stage.js';

// One line under each name, and the other words a search should find it by.
const DESC = {
  'bay:line': ['Disconnectors, breaker, CTs, line disconnector with earth switch, CVT, arrester and gantry', 'feeder overhead incomer'],
  'bay:cable': ['Breaker, CTs, line disconnector, arrester and cable sealing end', 'feeder underground'],
  'bay:tx': ['Breaker, CTs and arrester, with its power transformer', 'transformer feeder'],
  'bay:coupler': ['Ties two busbars through a breaker', 'bus tie section'],
  'bay:spare': ['A column kept empty for a later bay', 'spare future'],
  bus: ['Another busbar in the selected switchyard', 'busbar main reserve transfer'],
  yard: ['Another voltage level on the site', 'switchyard voltage level'],
  cb: ['SF6 live tank, one or two breaks', 'breaker CB circuit'],
  cbdt: ['Earthed tank with bushings and CTs', 'breaker dead tank'],
  ds: ['Centre break, double break, vertical break or pantograph', 'isolator disconnector'],
  es: ['Earthing switch on its own support', 'earth ground'],
  ct: ['Current transformer, oil or SF6', 'CT current'],
  vt: ['Inductive voltage transformer', 'VT PT potential'],
  cvt: ['Capacitor voltage transformer, also for PLC', 'CVT CCVT'],
  sa: ['Metal oxide surge arrester with counter', 'arrester lightning surge'],
  lt: ['Line trap (wave trap) for power line carrier', 'wave trap PLC'],
  pi: ['Station post insulator on a pedestal', 'post insulator support'],
  cse: ['Cable sealing end (termination) on a structure', 'cable termination pothead'],
  gantry: ['Line entry gantry, lattice', 'portal tower'],
  tx: ['Power transformer with bund, conservator and radiators', 'transformer power'],
  reactor: ['Shunt reactor, oil filled', 'reactor shunt'],
  capbank: ['Capacitor bank on a frame, fenced', 'capacitor shunt'],
  ner: ['Neutral earthing resistor', 'NER resistor earthing'],
  aux: ['Auxiliary (station service) transformer', 'auxiliary station service'],
  bld: ['Control and relay building', 'control building relay'],
  kiosk: ['Marshalling kiosk', 'kiosk cabinet'],
  fw: ['Fire wall between oil-filled plant', 'fire wall barrier'],
  mast: ['Lightning mast for shielding', 'lightning mast shield'],
  trench: ['Cable trench with covers', 'cable trench duct'],
  road: ['Access road', 'road access'],
};

export function entries() {
  const out = [];
  for (const k of Object.keys(BAY_KINDS)) out.push({ key: 'bay:' + k, part: { kind: 'bay', type: k }, name: BAY_KINDS[k].name, group: 'bays' });
  out.push({ key: 'bus', part: { kind: 'bus' }, name: 'Busbar', group: 'bays' });
  out.push({ key: 'yard', part: { kind: 'yard' }, name: 'Switchyard', group: 'bays' });
  for (const t of Object.keys(DEFS)) {
    const d = DEFS[t];
    out.push({ key: t, part: { kind: d.kind === 'bay' ? 'eq' : 'item', type: t }, name: d.name, group: d.group || 'site' });
  }
  return out;
}

export function createPalette(app, list, search) {
  const all = entries();
  const open = new Set(GROUPS.map(g => g.id));
  function render() {
    const q = (search.value || '').trim().toLowerCase();
    list.innerHTML = '';
    let shown = 0;
    for (const g of GROUPS) {
      const items = all.filter(e => e.group === g.id && (!q || (e.name + ' ' + (DESC[e.key] || []).join(' ')).toLowerCase().includes(q)));
      if (!items.length) continue;
      shown += items.length;
      const cat = document.createElement('div');
      cat.className = 'sdb-cat';
      cat.style.setProperty('--cat', catOf(g.id));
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
        for (const e of items) box.appendChild(item(e));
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
    b.title = 'Click to add, or drag onto the drawing';
    b.innerHTML = '<span class="sdb-pal-glyph">' + glyph(e.key) + '</span><span class="sdb-pal-text"><span class="sdb-pal-title"></span><span class="sdb-pal-desc"></span></span>';
    b.querySelector('.sdb-pal-title').textContent = e.name;
    b.querySelector('.sdb-pal-desc').textContent = (DESC[e.key] || [''])[0];
    b.addEventListener('click', () => app.addPart(e.part));
    b.addEventListener('dragstart', ev => {
      ev.dataTransfer.setData(PART_MIME, JSON.stringify(e.part));
      ev.dataTransfer.setData('text/plain', e.name);
      ev.dataTransfer.effectAllowed = 'copy';
    });
    return b;
  }
  search.addEventListener('input', render);
  render();
  return { render };
}
