/* Solar Farm Site Optimiser: the left panel. Components holds the parts to place, Draw the land
 * and the earthworks tools. A press picks a thing up, and a drag carries it onto the drawing. */

import { PARTS, PART, GROUPS } from './parts/index.js';
import { TOOLS } from '../../../farm-kit/earthworks.js';
import { icon } from '../../../farm-kit/icons.js';
import { $, $$, esc, make } from '../../../farm-kit/builder-shell.js';
import { map, live } from './stage.js';
import { start, place, stop, ghost, now, tip } from './tools.js';
import { addPart } from './items.js';

const DRAW = [
  { name: 'Land', c: '--fk-site-c', items: [['boundary', 'Boundary', 'land edge site outline'], ['grid', 'Grid connection', 'substation'], ['keep', 'Keep-clear area', 'exclusion no-go'], ['import', 'Import KML or GeoJSON', 'google earth file'], ['survey', 'Load survey heights', 'csv points ground'], ['measure', 'Measure', 'distance length']] },
  { name: 'Earthworks', c: '--fk-earth-c', items: [['level', TOOLS.level.name, 'pad flat platform'], ['slope', TOOLS.slope.name, 'grade plane'], ['shift', TOOLS.shift.name, 'height up down'], ['strip', TOOLS.road.name, 'grade access'], ['drain', TOOLS.drain.name, 'channel pond water']] },
  { name: 'Who decides', c: '--fk-good', items: [['decide', TOOLS.decide.name, 'zone optimise dig'], ['lock', TOOLS.lock.name, 'keep ground']] }
];
const cat = (name, c, items, attr) => `<div class="fk-cat" style="--cat:var(${c})"><button type="button" class="fk-cat-head" aria-expanded="true"><i class="fk-cat-dot"></i><span class="fk-cat-title">${name}</span><span class="fk-cat-n">${items.length}</span><span class="fk-cat-chev" aria-hidden="true">▾</span></button><div class="fk-cat-items">${items.map(([k, n, w]) => `<button type="button" class="fk-pal-item" data-${attr}="${k}" data-words="${esc((n + ' ' + name + ' ' + w).toLowerCase())}"><span class="fk-glyph">${icon(k)}</span><span class="fk-pal-title">${esc(n)}</span></button>`).join('')}</div></div>`;

export function palette(act) {
  $('#palParts .fk-pal-list').innerHTML = GROUPS.map(g => { const l = PARTS.filter(p => p.group === g.key); return cat(g.name, g.c, l.map(p => [p.kind, p.name, p.words]), 'part'); }).join('') + '<p class="fk-pal-empty" hidden>No part by that name.</p>';
  $('#palDraw .fk-pal-list').innerHTML = DRAW.map(g => cat(g.name, g.c, g.items, 'draw')).join('') + '<p class="fk-pal-empty" hidden>No tool by that name.</p>';
  for (const side of ['palParts', 'palDraw']) {
    const root = $('#' + side), q = $('.fk-pal-search', root), shut = $$('.fk-cat', root); q.addEventListener('input', () => { const v = q.value.trim().toLowerCase().split(/\s+/); let any = 0; for (const c of shut) { let n = 0; for (const b of $$('.fk-pal-item', c)) { b.hidden = !v.every(w => b.dataset.words.includes(w)); if (!b.hidden) n++; } c.hidden = !n; if (q.value) c.classList.remove('is-shut'); any += n; } $('.fk-pal-empty', root).hidden = any > 0; });
    root.addEventListener('click', e => { const h = e.target.closest('.fk-cat-head'); if (h) { const c = h.closest('.fk-cat'), s = c.classList.toggle('is-shut'); h.setAttribute('aria-expanded', String(!s)); return; } const b = e.target.closest('.fk-pal-item'); if (!b || b.dataset.moved) { if (b) delete b.dataset.moved; return; } const { part, draw } = b.dataset; if (part) { if (now().part && now().kind === part) return stop(); act.see(part === 'grid' ? ['map', 'plan', 'earth'] : ['plan', 'earth'], 'plan'); place(part); } else if (draw === 'import') act.open(); else if (draw === 'survey') act.survey(); else { if (now().kind === draw && !now().part) return stop(); act.see(draw === 'boundary' ? ['map'] : draw === 'grid' || draw === 'keep' || draw === 'measure' ? ['map', 'plan', 'earth'] : ['earth'], ['level', 'slope', 'shift', 'strip', 'drain', 'decide', 'lock'].includes(draw) ? 'earth' : 'map'); start(draw); } });
  }
  drag(act);
}
/* A part carried onto the drawing with the mouse. */
function drag(act) {
  let g = null; const list = $('#palParts .fk-pal-list'), over = e => { const r = map.host.getBoundingClientRect(), t = document.elementFromPoint(e.clientX, e.clientY); return t && map.host.contains(t) ? [e.clientX - r.left, e.clientY - r.top] : null; };
  list.addEventListener('pointerdown', e => { const b = e.target.closest('.fk-pal-item'); if (!b || e.pointerType === 'touch' || e.button) return; g = { b, kind: b.dataset.part, x: e.clientX, y: e.clientY, on: false }; });
  addEventListener('pointermove', e => {
    if (!g) return; if (!g.on) { if (Math.hypot(e.clientX - g.x, e.clientY - g.y) < 6) return; if (PART[g.kind].line) { g = null; return; } g.on = true; g.b.dataset.moved = '1'; stop(true); act.see(['plan', 'earth', 'map'], 'plan'); g.chip = make(`<div class="fk-tip fk-card" style="position:fixed;z-index:9400"><b>${esc(PART[g.kind].name)}</b></div>`); document.body.append(g.chip); document.body.style.cursor = 'grabbing'; }
    const q = over(e); map.host.classList.toggle('is-drop', !!q); g.chip.hidden = !!q; g.chip.style.left = e.clientX + 14 + 'px'; g.chip.style.top = e.clientY + 14 + 'px'; if (q) g.at = ghost(g.kind, q, map.at(...q), e); else { g.at = null; live.paint = null; tip(''); map.paint(); } e.preventDefault();
  });
  const end = e => { if (!g) return; const h = g; g = null; if (!h.on) return; h.chip.remove(); document.body.style.cursor = ''; map.host.classList.remove('is-drop'); live.paint = null; tip(''); map.paint(); setTimeout(() => delete h.b.dataset.moved, 0); if (e.type === 'pointerup' && h.at) addPart(h.kind, h.at[0], h.at[1]); };
  addEventListener('pointerup', end); addEventListener('pointercancel', end);
}

