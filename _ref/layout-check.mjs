// Lines and edges: site-wide check of the small layout faults a reader sees at once.
//
// The Substation Designer's Add row had a stray line over two of its three fields: a field drew
// its own hairline, right under another field and wrong beside one. The numbers on the diagram
// above it were cut in half by the drawing's edge. No check looked at either. This opens every page
// in headless Chromium, at a desk's width and a phone's, shows its folded panels, and holds what is
// on screen to "Fields on one line" and "The hairline belongs to the stack" in
// _ref/design-reference.md:
//
//   L1. A FIELD NEVER RULES ITSELF. No tool's stylesheet puts a line on a bare .field-row,
//       .field-cols or .slider-block; the stack they are in does (shared.css).
//   L2. NO LINE OVER PART OF A ROW. Nothing with a hairline on top, and no box round it, stands
//       beside a sibling: a row of fields has one line, over all of it.
//   L3. NO DOUBLED LINE. Two hairlines never run one just under the other.
//   L4. NOTHING CUT AT A DRAWING'S EDGE. The words of an inline SVG stay inside it.
//   L5. A BUTTON BESIDE FIELDS ENDS THE ROW, on the line of their boxes.
//   L6. EVERY GROUP OPENS ALIKE. A .field-group's heading has its hairline under it, whatever comes
//       next: a row, a drawing, a table, a note.
//   L7. NO MISSING LINE. Two rows of a group, one under the other, have a line between them.
//   L8. A GROUP CLOSES WITH AIR. Its last words or box stand clear of the group's own edge.
//   L9. ONE LOOK FOR A SHARED PART. In a form, the picked option of a segmented control is the
//       strong accent, a switch is the site's switch, and a slider names both ends.
//
// Each page is read as it opens, with every tab of its card shown, then with its Detailed forms and
// its switches on. A form that only shows after a click (a dialog, an inspector) is opened in STATES
// below: a tool that adds one adds its state there. --every goes on to try each option of each
// control in the form, one at a time (minutes for a tool with many; use it after a change to a
// form's rows).
//
// Run: node _ref/layout-check.mjs [--every] [tool ...]     (or ONLY=<path fragment>)
import pw from '/opt/node22/lib/node_modules/playwright/index.js';
import { readdirSync, statSync, readFileSync, createReadStream, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative, extname, normalize } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const ONLY = process.env.ONLY || '';
const EVERY = process.argv.includes('--every');
const TOOLS = process.argv.slice(2).filter(t => t !== '--every').map(t => t.replace(/\/+$/, ''));
const SKIP = new Set(['node_modules', 'logos', 'assets', 'audit', 'embed', 'legacy']);
const WIDTHS = [[1440, 1000], [412, 915]];

const files = (dir, ok, out = []) => {
  for (const name of readdirSync(dir)) {
    if (/^[._]/.test(name) || SKIP.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) files(p, ok, out);
    else if (ok(name)) out.push(p);
  }
  return out;
};
const rel = f => relative(ROOT, f).split('\\').join('/');
const wanted = r => (!TOOLS.length || TOOLS.some(t => r.startsWith(t + '/'))) && (!ONLY || r.includes(ONLY));

/* What a page shows only after a click: [name, async page => …], run in order on one page */
const pickOption = (page, k, v) => page.evaluate(([k, v]) => {
  const s = document.querySelector('.sdb-start-left [data-k="' + k + '"] select');
  s.value = v; s.dispatchEvent(new Event('change', { bubbles: true }));
}, [k, v]);
const PLOT = [[51.4588375, 6.7310152], [51.4604398, 6.7315542], [51.4602448, 6.7330831], [51.4593129, 6.7327542], [51.459248, 6.7333045], [51.4584534, 6.7334636]];
const openSample = async p => { await p.evaluate(() => document.getElementById('sampleBtn').click()); await p.waitForFunction(() => document.getElementById('workspace').offsetHeight > 0); };
const openOptimise = async p => { await p.evaluate(() => document.querySelector('.ctrl-panel [data-opt]').click()); await p.waitForFunction(() => document.querySelector('.opt-modal').offsetHeight > 0); };
const STATES = {
  'cable-designer-simulator/builder/': [
    ['Cable editor', async p => { await p.waitForFunction(() => window.CDS?.ready); await p.evaluate(() => { const c = window.CDS; document.getElementById('cdsStartClose').click(); c.quick('flat132'); c.editCable('k1'); }); }],
    ['Circuit selected', p => p.evaluate(() => { document.querySelector('.cds-dlg-close:not(#cdsStartClose)')?.click(); const c = window.CDS; c.select({ kind: 'circuit', id: 'c1' }); c.setTab('props'); })],
    ['Scene', p => p.evaluate(() => window.CDS.setTab('scene'))],
    ['Simulation', p => p.evaluate(() => window.CDS.setTab('sim'))],
  ],
  'substation-designer/builder/': [
    ['Quick Builder', async p => { await p.waitForFunction(() => window.SDB?.S); await p.evaluate(() => document.querySelector('#sdbStartMode [data-val="qb"]').click()); }],
    ['Quick Builder, a plot by its size', p => pickOption(p, 'siteMode', 'fixed')],
    ['Quick Builder, indoor', p => pickOption(p, 'hvMode', 'indoor')],
    ['Quick Builder, a traced plot', p => p.evaluate(ll => {
      document.getElementById('sdbStartClose').click();
      window.SDB.qb = { siteMode: 'fixed', plot: { ll, access: 0, name: 'Plot' }, circuits: [0, 1, 2, 3, 4, 5].map(edge => ({ v: edge % 2 ? 'lv' : 'hv', type: edge % 2 ? 'cable' : 'ohl', edge, at: 0.5 })) };
      document.getElementById('sdbQsBtn').click();
    }, PLOT)],
    ['Arrange', p => p.evaluate(async () => {
      document.getElementById('sdbStartClose').click();
      (await import('./js/ui/works.js')).askWorks({ keys: ['building', 'masts', 'roads', 'trenches', 'kiosks', 'lights', 'cameras'] }, {}, () => {});
    })],
    ['Arrange, one site work', p => p.evaluate(async () => { (await import('./js/ui/works.js')).askWorks({ keys: ['kiosks'], bays: true }, {}, () => {}); })],
    // One of every component in a design, then each selected in turn, its folds open
    ['Properties', async p => {
      await p.keyboard.press('Escape');
      const ids = await p.evaluate(async () => {
        const { blankDesign, newYard, newEl } = await import('./js/model.js'), { DEFS } = await import('./js/library.js');
        const app = window.SDB, d = blankDesign(), y = newYard(d, 132), bay = { id: 'b1', name: 'Line', kind: 'line', side: 1, col: 0, eq: [] };
        d.yards.push(y); y.bays.push(bay);
        for (const def of Object.values(DEFS)) {
          if (def.kind === 'bay') bay.eq.push(newEl(d, def.type, 5 * (bay.eq.length + 1)));
          else if (def.type !== 'wire') d.items.push({ id: 'i' + def.type, type: def.type, x: 60 + d.items.length % 3 * 20, y: 8 + Math.floor(d.items.length / 3) * 15, P: {} });
        }
        app.load(d, 'Layout');
        document.getElementById('sdbStart').hidden = true;
        document.body.classList.remove('sdb-modal-open');
        document.querySelector('.sdb-side')?.classList.remove('is-folded');
        return [null, y.id, 'b1', ...[...Object.values(app.S.items), ...Object.values(app.S.els)].map(R => (R.item || R.el).id)];
      });
      return ids.map(id => ['Properties of ' + (id || 'the site'), q => q.evaluate(id => window.SDB.select(id), id), 0]);
    }],
    ['Sheets', p => p.evaluate(() => { window.SDB.select(null); document.querySelector('.ctrl-tab[data-tab="sheets"]').click(); })],
    ['Drawing style', p => p.evaluate(() => window.SDB.openDrawStyle())]
  ],
  'solar-farm-optimiser/builder/': [
    ['Merredin', async p => { await p.waitForFunction(() => window.SFApp); await p.evaluate(async () => { document.querySelector('#fkStart .fk-dlg-close')?.click(); await window.SFApp.quick('merredin'); }); await p.waitForFunction(() => window.SFApp.S.fig?.pdc && !window.SFApp.S.busy); }],
    ...['money', 'checks', 'sheets', 'design'].map(t => ['Tab ' + t, p => p.evaluate(t => document.querySelector('.ctrl-tab[data-tab="' + t + '"]').click(), t)]),
    ['A revenue line', p => p.evaluate(() => document.getElementById('lineAdd').click())],
    ['The price by hour and month', p => p.evaluate(() => { document.querySelector('#fkAsk .fk-dlg-close').click(); document.getElementById('shapeBtn').click(); })],
    // One of every part and every piece of earthworks, each selected in turn
    ['Selected', async p => {
      const ids = await p.evaluate(async () => {
        document.querySelector('#fkAsk .fk-dlg-close').click();
        const { PARTS } = await import('./js/parts/index.js'), S = window.SFApp.S; let x = 0;
        for (const q of PARTS) if (q.kind !== 'grid') { x += 60; S.doc.parts.push({ id: 'z' + q.kind, kind: q.kind, ...(q.make ? q.make(S) : {}), ...(['road', 'cable', 'fence'].includes(q.kind) ? { line: [[x, 0], [x, 80]] } : { x, y: 0 }) }); }
        const r = [[-600, 0], [-500, 0], [-500, 80], [-600, 80]];
        for (const [k, o] of Object.entries({ level: { r, auto: true }, slope: { r, fall: 2, dir: 0 }, shift: { r, by: 0.5 }, road: { line: [[-600, 0], [-500, 0]], width: 5, steepest: 8 }, drain: { r, depth: 1 }, lock: { r } })) S.doc.works.push({ id: 'y' + k, kind: k, ...o });
        S.doc.next = 900; (await import('./js/state.js')).changed('check');
        return [...S.doc.parts.filter(q => q.id[0] === 'z'), ...S.doc.works].map(q => q.id).concat('g');
      });
      await p.waitForTimeout(1500); await p.evaluate(() => { const d = document.querySelector('.fk-side'); if (d) d.classList.remove('is-folded'); });
      return ids.map(id => ['Selected ' + id, q => q.evaluate(async id => (await import('./js/state.js')).choose(id), id), 0]);
    }]
  ],
  'wind-farm-optimiser/builder/': [
    ['Design', async p => { await p.waitForFunction(() => window.WindFarm?.started); await p.evaluate(async () => { const W = window.WindFarm; W.closeDialog(); await W.openQuick('collgar', true); W.d.battery.mode = 'set'; W.changed(); }); await p.waitForFunction(() => window.WindFarm.E.R && !window.WindFarm.E.busy); }],
    ['Design, two hub heights, a typed goal', p => p.evaluate(() => { const W = window.WindFarm; W.d.hubs.two = true; W.d.goal.kind = 'most'; W.changed(); })],
    ...['money', 'checks', 'sheets'].map(t => ['The ' + t + ' tab', p => p.evaluate(t => window.WindFarm.docks.tab.pick(t), t)]),
    ['Money, a revenue line', p => p.evaluate(() => { const W = window.WindFarm; W.docks.tab.pick('money'); W.act('addline'); })],
    ['A turbine selected', p => p.evaluate(() => { const W = window.WindFarm; W.sel = { id: W.d.items.find(q => q.k === 'wt').id }; W.onSel(); })],
    ['A row of turbines', p => p.evaluate(() => { const W = window.WindFarm, t = W.d.items.find(q => q.k === 'wt'); W.rowFrom([t.x, t.y], [t.x + 1500, t.y]); })],
    ['Earthworks', p => p.evaluate(() => { const W = window.WindFarm; W.act('droprow'); W.sel = null; W.show('earth'); W.docks.tab.pick('design'); })],
    ['Results', p => p.evaluate(() => window.WindFarm.windows.results())],
    ['Wind by direction', p => p.evaluate(() => { window.WindFarm.closeDialog(); window.WindFarm.act('windtable'); })],
    ['Turbine curves', p => p.evaluate(() => { window.WindFarm.closeDialog(); window.WindFarm.act('turbines'); })],
    ['Scheme rates', p => p.evaluate(() => { window.WindFarm.closeDialog(); window.WindFarm.act('schemes'); })],
    ['Still needed', p => p.evaluate(() => { const W = window.WindFarm; W.closeDialog(); W.d.money.price = null; W.d.money.lines = []; W.d.land.home = null; W.windows.optimise(); })],
  ],
  // The form shows once a video is open: the tool's own sample
  'videotogif/': [['a video open', openSample]],
  'video-trimmer-captioner/': [['a video open', openSample], ...['captions', 'audio', 'export'].map(t => ['a video open, ' + t, p => p.evaluate(t => document.querySelector('.ctrl-tab[data-tab="' + t + '"]').click(), t)])],
  'dcasimulator/': [['Optimise', openOptimise]],
  'dcasimulator/portfolio/': [['Optimise', openOptimise]],
  'capacity-expansion-planner/': [['Technologies open', p => p.evaluate(() => { document.querySelector('.ctrl-tab[data-tab="tech"]').click(); for (const b of document.querySelectorAll('.tech-toggle')) b.click(); })]]
};
// A drawing the reader pans and zooms is a window on it: what runs past its edge is not cut
const WINDOWS = '.fk-stage, .sdb-stage, .sdb-ds-whole, .sdb-ds-detail, [data-pan]';

let pass = 0;
const bad = new Map();
const fault = (what, where) => { if (!bad.has(what)) bad.set(what, []); bad.get(what).push(where); };

/* L1, from the stylesheets */
for (const f of files(ROOT, n => n.endsWith('.css'))) {
  const r = rel(f);
  if (r === 'shared.css' || !wanted(r)) continue;
  const css = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  let clean = true;
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!/border(-top|-bottom)?\s*:\s*(?!0|none)/.test(m[2])) continue;
    const s = m[1].split(',').map(x => x.trim()).find(x => /^\.(field-row|field-cols|slider-block)(:[\w-]+)?$/.test(x));
    if (s) { clean = false; fault('L1 ' + s + ' rules itself: put the line on the stack it is in', r); }
  }
  if (clean) pass++;
}

/* L2 to L9, on screen */
const MEASURE = WINDOWS => {
  for (const d of document.querySelectorAll('details:not([open])')) d.open = true;
  const out = [], box = e => e.getBoundingClientRect();
  const seen = c => { const m = /rgba?\(([^)]+)\)/.exec(c); if (!m) return true; const v = m[1].split(/[,/]/); return v.length < 4 || +v[3] > 0.02; };
  const line = (s, side) => parseFloat(s['border' + side + 'Width']) > 0 && !/none|hidden/.test(s['border' + side + 'Style']) && seen(s['border' + side + 'Color']);
  const name = e => (e.tagName.toLowerCase() + '.' + [...e.classList].slice(0, 3).join('.')).replace(/\.$/, '') + (e.id && !/\d/.test(e.id) ? '#' + e.id : '');
  // The surface a line is on: a dialog, a dock, a scrolling panel. One over another is no doubled line
  const layer = e => { for (let x = e; x && x !== document.body; x = x.parentElement) { const s = getComputedStyle(x); if (/fixed|absolute|sticky/.test(s.position) || (x !== e && /auto|scroll/.test(s.overflowY))) return x; } return null; };
  const lines = [];
  for (const e of document.body.querySelectorAll('*')) {
    if (e.closest('table, svg, .katex')) continue;
    const s = getComputedStyle(e), top = line(s, 'Top'), foot = line(s, 'Bottom');
    if ((!top && !foot) || line(s, 'Left') || line(s, 'Right') || s.visibility === 'hidden') continue;
    const r = box(e);
    if (r.width < 24 || r.height < 8) continue;
    if (top) lines.push([e, r.top, r.left, r.right]);
    if (foot) lines.push([e, r.bottom, r.left, r.right]);
    if (!top) continue;
    const beside = [...e.parentElement.children].find(x => {
      if (x === e) return false;
      const q = box(x);
      return q.width > 8 && q.height > 8 && (q.left >= r.right - 1 || q.right <= r.left + 1) &&
        Math.min(q.bottom, r.bottom) - Math.max(q.top, r.top) > Math.min(q.height, r.height) / 2;
    });
    if (beside) out.push('L2 a line over part of a row: ' + name(e) + ' in ' + name(e.parentElement));
  }
  lines.sort((a, b) => a[1] - b[1]);
  for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length && lines[j][1] - lines[i][1] <= 8; j++) {
    const [a, ya, al, ar] = lines[i], [b, yb, bl, br] = lines[j], over = Math.min(ar, br) - Math.max(al, bl);
    if (yb - ya > 1.5 && over > Math.min(ar - al, br - bl) / 2 && layer(a) === layer(b)) out.push('L3 a doubled line: ' + name(a) + ' and ' + name(b));
  }
  for (const t of document.querySelectorAll('svg text')) {
    let v = t.ownerSVGElement;
    while (v && v.parentElement && v.parentElement.closest('svg')) v = v.parentElement.closest('svg');
    if (!v || getComputedStyle(v).overflow === 'visible' || v.closest(WINDOWS)) continue;
    const r = box(t), q = box(v);
    if (r.width < 2 || q.width < 24) continue;
    // (a line of text stands taller than its letters: about a fifth of it, top and bottom, is air)
    if (Math.max(q.top - r.top, r.bottom - q.bottom) > r.height * 0.22 || Math.max(q.left - r.left, r.right - q.right) > 1.5)
      out.push('L4 "' + t.textContent.trim().slice(0, 24) + '" is cut at the edge of ' + name(v));
  }
  for (const b of document.querySelectorAll('.field-cols > button')) {
    const r = box(b), F = [...b.parentElement.querySelectorAll(':scope > .field-row')];
    if (!r.width || !F.length) continue;
    const c = F.map(f => box(f.children[1] || f)), beside = c.some(q => Math.min(q.bottom, r.bottom) - Math.max(q.top, r.top) > r.height / 2);
    const under = r.top >= Math.max(...c.map(q => q.bottom)) - 1;
    if (!under && !(beside && r.left >= Math.max(...c.map(q => q.right)) - 1)) out.push('L5 the button is not at the end of its row: ' + name(b.parentElement));
  }
  const ROW = '.field-row, .field-cols, .toggle-row, .slider-block', shown = e => { const r = box(e); return r.width > 1 && r.height > 1; };
  const ruled = (g, from, to) => { const G = box(g); return lines.some(([e, y, l, r]) => g.contains(e) && y >= from && y <= to && r - l > G.width * 0.7); };
  const title = g => { const t = g.querySelector(':scope > .group-title'); return t ? t.textContent.trim().replace(/\s+/g, ' ').slice(0, 40) : g.id ? '#' + g.id : 'a group with no title'; };
  for (const g of document.querySelectorAll('.field-group')) {
    if (!shown(g)) continue;
    const G = box(g), t = g.querySelector(':scope > .group-title');
    if (t && shown(t) && !ruled(g, box(t).bottom - 3, box(t).bottom + 8)) out.push('L6 no line under the heading "' + title(g) + '"');
    // (a row drawn as a card of its own needs no line; the Drawing style's headed parts rule off the parts)
    const rows = [...g.querySelectorAll(':scope > *, :scope > .fg-sub:not(.sdb-part) > *')].filter(e => shown(e) && !e.matches('.fg-sub, .group-title'));
    for (let i = 1; i < rows.length; i++) {
      const p = rows[i - 1], n = rows[i];
      if (p.matches(ROW) && n.matches(ROW) && !line(getComputedStyle(p), 'Left') && !line(getComputedStyle(n), 'Left') && box(n).top >= box(p).bottom - 2 && !ruled(g, box(p).bottom - 2, box(n).top + 2)) out.push('L7 no line between two rows of "' + title(g) + '": ' + name(p) + ' and ' + name(n));
    }
    // The last thing a reader sees in the group: a word, a box, a drawing (what scrolls is its scroller)
    let low = G.top;
    const walk = document.createTreeWalker(g, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, { acceptNode: n => {
      if (n.nodeType === 3) return n.textContent.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
      const s = getComputedStyle(n);
      if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0 || /fixed|absolute/.test(s.position)) return NodeFilter.FILTER_REJECT;
      if (/auto|scroll|hidden|clip/.test(s.overflowY) && n.clientHeight) { low = Math.max(low, box(n).bottom); return NodeFilter.FILTER_REJECT; }
      return (line(s, 'Bottom') && line(s, 'Left')) || /^(input|select|textarea|button|svg|canvas|img)$/i.test(n.tagName) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
    } });
    while (walk.nextNode()) {
      const n = walk.currentNode;
      let r = n.nodeType === 1 ? box(n) : null;
      if (!r) { const R = document.createRange(); R.selectNodeContents(n); r = R.getBoundingClientRect(); }
      if (r.width > 1 && r.height > 1) low = Math.max(low, r.bottom);
    }
    if (G.bottom - low < 8.5 && low > G.top) out.push('L8 "' + title(g) + '" ends ' + Math.round(G.bottom - low) + ' px from its own edge');
  }
  const probe = document.body.appendChild(Object.assign(document.createElement('i'), { style: 'color:var(--accent-strong)' })), strong = getComputedStyle(probe).color;
  probe.remove();
  for (const e of document.querySelectorAll(':is(.ctrl-panel, .field-group, .sidebar) :is(.seg-group, .seg-toggle, .sub-tabs) > .active'))
    if (shown(e) && getComputedStyle(e).backgroundColor !== strong) out.push('L9 the picked option is not the strong accent: ' + name(e) + ' in ' + name(e.parentElement));
  for (const e of document.querySelectorAll('.toggle-row input[type=checkbox], .toggle-switch input')) {
    const w = e.closest('.toggle-switch'), k = w && w.querySelector('.toggle-knob'), at = w || e.closest('.toggle-row');
    if (!shown(at)) continue;
    const knob = k && getComputedStyle(k).backgroundColor;
    if (knob !== 'rgb(255, 255, 255)') out.push('L9 a switch that is not the site\u2019s: ' + name(e));
    else if (getComputedStyle(k.parentElement).backgroundColor === knob) out.push('L9 a switch whose knob cannot be seen: ' + name(e));
  }
  for (const e of document.querySelectorAll('.slider-block input[type=range]'))
    if (shown(e) && !e.hasAttribute('data-no-ends') && !/range-ends|slider-scale/.test(e.nextElementSibling?.className || '')) out.push('L9 a slider that does not name its ends: ' + name(e));
  return [...new Set(out)];
};

/* --every: the form's nth option (a select's, a segmented control's), picked; __back() picks what was there */
const TRY = i => {
  const all = [];
  for (const s of document.querySelectorAll('.ctrl-panel select:not(:disabled)')) {
    if (s.closest('.seg-host')) continue;                        // its buttons are the control
    // A long list (countries, currencies, templates) is one kind of answer: its ends stand for it
    const o = [...s.options].filter(o => !o.disabled), few = o.length > 12 ? [o[0], o[1], o[o.length - 1]] : o;
    for (const x of few) all.push([(s.id || s.name || 'select') + ' = ' + x.value, () => { const was = s.value; if (was === x.value) return null; const set = v => { s.value = v; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); }; set(x.value); return () => set(was); }]);
  }
  const at = [...document.querySelectorAll('.ctrl-panel .seg-group, .ctrl-panel .seg-toggle, .ctrl-panel .sub-tabs')];
  at.forEach((g, k) => [...g.children].forEach((b, j) => all.push([(g.id || 'segment ' + (k + 1)) + ' = ' + b.textContent.trim(), () => {
    const was = [...g.children].findIndex(x => x.classList.contains('active'));
    if (was === j || was < 0 || b.disabled || !b.offsetWidth) return null;
    b.click();
    return () => { const h = document.getElementById(g.id) || (g.isConnected ? g : null); if (h && h.children[was]) h.children[was].click(); };
  }])));
  if (!all[i]) return [all.length, null];
  window.__back = all[i][1]();
  return [all.length, window.__back ? all[i][0] : null];
};

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm',
               '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };
const server = createServer((req, res) => {
  const r = normalize(decodeURIComponent(req.url.split('?')[0].split('#')[0])).replace(/^(\.\.[/\\])+/, '');
  let file = join(ROOT, r);
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!file.startsWith(ROOT) || !existsSync(file)) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
  createReadStream(file).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const ORIGIN = 'http://127.0.0.1:' + server.address().port;
const browser = await pw.chromium.launch();

async function one(file, [width, height]) {
  const page = '/' + rel(file).replace(/index\.html$/, ''), at = page + ' (' + width + ' px)';
  const ctx = await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block' });
  ctx.setDefaultTimeout(15000);
  ctx.on('dialog', d => d.dismiss().catch(() => {}));
  await ctx.route('**', r => r.request().url().startsWith(ORIGIN) ? r.continue() : r.abort());
  await ctx.addInitScript(() => {
    // No tour and no consent banner over the page; the control card open
    const get = Storage.prototype.getItem;
    Storage.prototype.getItem = function (k) { return /-seen$/.test(k) ? '1' : get.call(this, k); };
    try { localStorage.setItem('abt-consent', 'denied'); localStorage.setItem('abt:ctrl:' + location.pathname.replace(/index\.html?$/, ''), '1'); } catch (e) {}
  });
  const p = await ctx.newPage();
  const look = async name => {
    const found = await p.evaluate(MEASURE, WINDOWS);
    if (!found.length) pass++;
    for (const f of found) fault(f, at + (name ? ', ' + name : ''));
  };
  try {
    await p.goto(ORIGIN + page, { waitUntil: 'load' });
    await p.waitForTimeout(350);
    await look('');
    // Every tab of a control card, not only the one it opens on
    if (await p.evaluate(() => {
      const n = document.querySelectorAll('.ctrl-panel').length;
      if (n) document.head.appendChild(Object.assign(document.createElement('style'), { id: 'allTabs', textContent: '.ctrl-panel { display: block !important; } * { transition: none !important; }' }));
      return n;
    })) {
      await look('every tab');
      // ... one option at a time, each put back before the next
      if (EVERY && width > 1000) for (let i = 0, of = 1; i < of; i++) {
        const [n, what] = await p.evaluate(TRY, i);
        of = n;
        if (!what) continue;
        await p.waitForTimeout(60);
        await look(what);
        await p.evaluate(() => window.__back());
      }
      // ... and with the Detailed forms and the switches on
      if (await p.evaluate(() => {
        const pick = [...document.querySelectorAll('.ctrl-panel .seg-btn:not(.active)')].filter(b => /^(Detailed|Schedule|Rinci)$/.test(b.textContent.trim()));
        const on = [...document.querySelectorAll('.ctrl-panel :is(.toggle-switch, .chk-row) input:not(:checked):not(:disabled)')];
        for (const x of [...pick, ...on]) if (x.isConnected) x.click();
        return pick.length + on.length;
      })) { await p.waitForTimeout(200); await look('Detailed and switched on'); }
      await p.evaluate(() => document.getElementById('allTabs').remove());
    }
    const run = async (name, go, wait = 250) => {
      const more = await go(p);
      if (wait) await p.waitForTimeout(wait);
      if (Array.isArray(more)) for (const m of more) await run(...m); else await look(name);
    };
    for (const s of STATES[page.slice(1)] || []) await run(...s);
  } catch (e) { fault('the page did not open: ' + e.message.split('\n')[0], at); }
  await ctx.close();
}

const queue = files(ROOT, n => n === 'index.html').filter(f => wanted(rel(f)) && /shared\.css/.test(readFileSync(f, 'utf8')))
  .flatMap(f => WIDTHS.map(w => [f, w])).sort((a, b) => !!STATES[rel(b[0]).replace(/index\.html$/, '')] - !!STATES[rel(a[0]).replace(/index\.html$/, '')]);
await Promise.all([...Array(6)].map(async () => { while (queue.length) await one(...queue.shift()); }));
await browser.close();
server.close();

for (const [what, where] of bad) console.log('✗ FAIL  ' + what + '\n          ' + where.slice(0, 4).join('\n          ') + (where.length > 4 ? '\n          and ' + (where.length - 4) + ' more' : ''));
console.log((bad.size ? '\n' : '') + pass + ' passed, ' + bad.size + ' failed');
process.exit(bad.size ? 1 : 0);
