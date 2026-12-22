// Every template drawn by hand on the single line diagram, from an empty site, the way a designer
// would draw it (builder/js/sldedit.js, arrange.js). No browser.
//
// Each step is one a reader can take: a part dropped from the diagram's Components list, a wire
// drawn from a free winding, a field in Properties (a voltage, a scheme, a name, a parameter,
// "Restore defaults", a busbar tie, a span), a delete. A step the tool offers no way to take is a
// GAP, and fails the audit. When the diagram is drawn, Arrange lays the plan out, and the result
// is held against the template: the circuit (voltage levels, busbars and their sections, bays in
// order, their equipment, what each bay connects to, the plant and its ratings) must be the
// template's, and the plan must have no error finding.
//
// What the builder lays out its own way (the columns a bay takes, equipment positions, sides) is
// listed with --verbose and does not fail.
//
//   node substation-designer/_audit/handbuilt.mjs [template ...] [--verbose] [--plan]
//
// --plan (or planbuilt.mjs) draws each one plan-first instead: every part from the plan's own
// Components list and dropped as the plan drops it (app.js dropTarget), a bay at the next column
// of its yard, a diameter's second circuit dropped on the diameter, plant dropped on the bay it
// goes on the end of, an earthing resistor on its transformer, what a bay connects to set in
// Properties. A step only the diagram offers is a GAP.
//   (HB_DUMP=<folder> writes each design drawn by hand there, as <template>.json)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const B = join(ROOT, 'builder', 'js') + '/';
const { blankDesign, normalise, findAny, SCHEMES } = await import(B + 'model.js');
const { layout } = await import(B + 'layout.js');
const { sldScene } = await import(B + 'sld.js');
const SL = await import(B + 'sldedit.js');
const E = await import(B + 'edit.js');
const { arrange } = await import(B + 'arrange.js');
const { refit, keepDiagonal } = await import(B + 'refit.js');
const { runChecks } = await import(B + 'checks.js');
const { ruleIssues } = await import(B + 'rules.js');
const { CLASSES, MV_CLASSES, classOf, mvClass, levelsFor } = await import(B + 'classes.js');
const { DEFS } = await import(B + 'library.js');
const { isIndoor } = await import(B + 'indoor.js');
const { sldEntries, entries } = await import(B + 'ui/palette.js');
const { layoutPlant, plantBounds } = await import(B + 'generator.js');
const { layoutItem } = await import(B + 'layout.js');
const { itemFoot } = await import(B + 'rules.js');

const args = process.argv.slice(2), verbose = args.includes('--verbose'), PLANMODE = args.includes('--plan');
const only = args.filter(a => !a.startsWith('--'));
const T = JSON.parse(readFileSync(join(ROOT, 'builder', 'templates.json'), 'utf8'));
const PAL = sldEntries(), PLAN = entries();
const PLANT = ['tx', 'reactor', 'capbank', 'aux'];
// The fields Properties shows (ui/inspector.js)
const DS_TYPES = ['cb', 'db', 'vb', 'pg'];
const ROTS = [0, 90, 180, 270];
const BOARD_KV = MV_CLASSES.concat(CLASSES.filter(k => k.kv > 33 && k.Um <= 170)).map(k => k.kv);
const sortX = eq => eq.slice().sort((a, b) => a.x - b.x);
const R2 = v => Math.round(v * 100) / 100;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

let totalGaps = 0, totalDiffs = 0, totalErr = 0;

// The nearest ground to the control building where an item of the template's kind stands clear
// of everything on the plan (bays, plant, roads, trenches, buildings) and inside the fence
function freeGround(d, ti) {
  const S = layoutPlant(d), boxes = [];
  for (const Bq of S.bays) boxes.push(box(Bq.strip));
  for (const [, b] of plantBounds(S)) if (isFinite(b.x0)) boxes.push(b);
  for (const yi of S.yards) if (yi.house) boxes.push(box(yi.house));
  const probe = layoutItem(d, Object.assign({}, ti, { id: '_probe', x: 0, y: 0 })).items._probe;
  const f = box(itemFoot(probe)), bld = d.items.find(i => i.type === 'bld');
  const [ax, ay] = bld ? [bld.x, bld.y] : [d.site.W / 2, d.site.D / 2], m = 1.5, pad = d.site.fence + 3;
  for (let r = 0; r <= 120; r += 1) for (let k = 0, n = Math.max(1, r * 8); k < n; k++) {
    const t = 2 * Math.PI * k / n, x = Math.round(ax + r * Math.cos(t)), y = Math.round(ay + r * Math.sin(t));
    const q = { x0: x + f.x0 - m, y0: y + f.y0 - m, x1: x + f.x1 + m, y1: y + f.y1 + m };
    if (q.x0 < pad || q.y0 < pad || q.x1 > d.site.W - pad || q.y1 > d.site.D - pad) continue;
    if (!boxes.some(b => q.x0 < b.x1 && q.x1 > b.x0 && q.y0 < b.y1 && q.y1 > b.y0)) return [x, y];
  }
  return null;
}
const box = pts => ({ x0: Math.min(...pts.map(p => p[0])), y0: Math.min(...pts.map(p => p[1])), x1: Math.max(...pts.map(p => p[0])), y1: Math.max(...pts.map(p => p[1])) });

function build(k, tpl) {
  const want = normalise(JSON.parse(JSON.stringify(tpl.design)));
  const d = normalise(Object.assign(blankDesign(), { arr: { fresh: true } }));
  const gaps = [], diffs = [], notes = [], steps = { diagram: 0, wire: 0, props: 0, plan: 0 };
  const gap = s => { if (!gaps.includes(s)) gaps.push(s); };
  const H = () => sldScene(layout(d), d).hit;
  // (a change made on the plan puts right what it leaves round it, as the app does: app.js commit)
  const commit = (route, fn) => {
    const sig = SL.sigOf(d), was = PLANMODE ? JSON.parse(JSON.stringify(d)) : null, r = fn();
    SL.track(d, sig, route !== 'plan'); steps[route]++;
    if (was && JSON.stringify(was) !== JSON.stringify(d)) { const S0 = layoutPlant(was); refit(d, was, S0, route === 'plan'); if (keepDiagonal(d, S0, layoutPlant(d))) notes.push('a bus disconnector kept on the diagonal'); }
    return r;
  };
  const props = fn => commit('props', fn);

  /* ---- The diagram's own steps ---- */
  const drop = (key, m, o) => {
    if (PLANMODE) return planDrop(key, o);
    const e = PAL.find(p => p.key === key);
    if (!e) { gap('the diagram\'s Components list has no ' + key); return null; }
    const t = SL.dropTarget(d, H(), e.part, { m, o, kind: 'sld' });
    if (t.warn) return { warn: t.warn };
    try { return commit('diagram', () => SL.applyDrop(d, e.part, t)); } catch (err) { return { warn: err.message }; }
  };
  const wire = (from, m, o) => {
    const t = SL.wireTarget(d, H(), from, { m, o, kind: 'sld' });
    if (t.warn != null) return { warn: t.warn || 'refused' };
    return commit('wire', () => SL.applyWire(d, t));
  };
  /* ---- The plan's own steps (--plan): what the plan does with a part dropped on o ---- */
  const yardHas = o => d.yards.find(y => y.id === o || y.buses.some(b => b.id === o) || y.bays.some(b => b.id === o));
  const planDrop = (key, o) => {
    const e = PLAN.find(p => p.key === key);
    if (!e) { gap('the plan\'s Components list has no ' + key); return null; }
    const part = e.part, f = o ? findAny(d, o) : null, y = o ? yardHas(o) : null;
    try {
      if (part.kind === 'yard') return commit('plan', () => SL.applyDrop(d, part, { kind: 'yard' }));
      if (part.kind === 'board') return commit('plan', () => ({ id: E.addBoard(d, SL.boardKv(d), null) }));
      if (part.kind === 'bus') return y ? commit('plan', () => ({ id: E.addBus(d, y.id) })) : { warn: 'no switchyard' };
      if (part.kind === 'bay') {
        if (!y) return { warn: 'no switchyard' };
        if (f && f.kind === 'bay' && y.scheme === 'bh' && !isIndoor(y) && ['line', 'cable', 'tx'].includes(part.type)) {
          const s = E.diameterSides(f.bay), side = part.type === 'tx' ? (s.B ? null : 'B') : !s.A ? 'A' : !s.B ? 'B' : null;
          if (!side) return { warn: 'the diameter has no free side' };
          return commit('plan', () => SL.applyDrop(d, part, { kind: 'circuit', bay: f.bay.id, type: part.type, side }));
        }
        if (part.type === 'vt' && !isIndoor(y)) return { warn: 'a busbar VT panel goes on a switchboard' };
        if ((part.type === 'coupler' || part.section) && E.singleBus(y)) {
          const col = Math.max(-1, ...y.bays.map(b => b.col + (b.inline ? (b.span || 1) - 1 : 0))) + 1;
          return commit('plan', () => ({ id: E.addBay(d, y.id, 'coupler', { insert: col }) }));
        }
        if (part.section) return { warn: 'a bus section cuts a single busbar' };
        return commit('plan', () => ({ id: E.addBay(d, y.id, part.type, {}) }));
      }
      if (part.kind === 'item' && part.type === 'ner') {
        if (!f || f.kind !== 'item' || f.item.type !== 'tx') return { warn: 'not on a transformer' };
        return commit('plan', () => SL.applyDrop(d, part, { kind: 'ner', tx: f.item.id }));
      }
      if (part.kind === 'item' && PLANT.includes(part.type)) {
        let bay = f && f.kind === 'bay' ? f.bay : null;
        // On a busbar: a transformer bay at the next column, then the plant dropped on its end
        // (on a switchboard, plant other than a transformer has a feeder panel, a cable bay)
        if (!bay && f && f.kind === 'bus') { const id = commit('plan', () => E.addBay(d, y.id, isIndoor(y) && part.type !== 'tx' ? 'cable' : 'tx', {})); bay = id && findAny(d, id).bay; }
        // (an outdoor transformer bay comes with its transformer: its ratings are set in Properties)
        const had = bay && bay.feeds && d.items.find(i => i.id === bay.feeds.item);
        if (had && had.type === part.type) return { id: had.id };
        if (bay) return commit('plan', () => SL.applyDrop(d, part, { kind: 'feed', type: part.type, bay: bay.id }));
        // (else on free ground, where the designer would drop it)
        const at = freeGround(d, { type: part.type, P: {} }) || [d.site.W / 2, d.site.D / 2];
        return commit('plan', () => ({ id: E.addItem(d, part.type, at[0], at[1]) }));
      }
    } catch (err) { return { warn: err.message }; }
    return { warn: 'the plan has no drop for ' + key };
  };
  // An incomer on the plan: its bay at the next column, then Properties, Connects to and Winding
  const planIncomer = (kind, item, w, o) => {
    const y = yardHas(o), r = planDrop('bay:' + kind, o);
    if (!y || !r || r.warn || !r.id) return r || { warn: 'nothing made' };
    const bay = findAny(d, r.id).bay;
    props(() => { bay.feeds = { item, w }; });
    return { id: r.id };
  };
  const band = yid => H().bands.find(b => b.yard === yid);
  const rowY = (yid, uid) => { const b = band(yid); const r = b && b.rows.find(r => r.buses.includes(uid)); return r ? r.y : b ? b.rows[0].y : 0; };
  const farRight = yid => { const b = band(yid); return b ? b.x1 + 60 : 1e4; };
  const below = () => { const h = H(); return Math.max(0, ...h.bands.map(b => b.bottom)) + 200; };

  const yMap = new Map(), uMap = new Map(), bMap = new Map(), eMap = new Map(), iMap = new Map();
  const yardOf = ty => d.yards.find(y => y.id === yMap.get(ty.id));

  /* ---- 1. Voltage levels, set in Properties ---- */
  const levels = want.yards.slice().sort((a, b) => (isIndoor(a) ? 1 : 0) - (isIndoor(b) ? 1 : 0) || b.kv - a.kv);
  for (const ty of levels) {
    const r = drop(isIndoor(ty) ? 'board' : 'yard', [0, below()], null);
    if (!r || r.warn) { gap('drop a ' + (isIndoor(ty) ? 'switchboard' : 'voltage level') + ': ' + (r && r.warn)); continue; }
    yMap.set(ty.id, r.id);
    const y = d.yards.find(v => v.id === r.id);
    // Nominal voltage, insulation level
    if (y.kv !== ty.kv) {
      const okKv = isIndoor(ty) ? BOARD_KV.includes(ty.kv) : CLASSES.some(c => c.kv === ty.kv);
      if (!okKv) gap(ty.name + ': ' + ty.kv + ' kV is not in the Nominal voltage list');
      else props(() => { const c = isIndoor(y) ? (ty.kv < 30 ? mvClass(ty.kv) : classOf(ty.kv)) : classOf(ty.kv); y.kv = c.kv; y.Um = c.Um; const l = levelsFor(c.Um); y.LI = l[l.length - 1].LI; y.SI = l[l.length - 1].SI || 0; if (isIndoor(y) && c.Um > 40.5) y.indoor = 'gis'; });
    }
    if (y.LI !== ty.LI || (y.SI || 0) !== (ty.SI || 0)) {
      if (!levelsFor(y.Um).some(l => l.LI === ty.LI && (l.SI || 0) === (ty.SI || 0))) gap(ty.name + ': insulation level ' + ty.LI + '/' + ty.SI + ' is not offered');
      else props(() => { y.LI = ty.LI; y.SI = ty.SI; });
    }
    if (isIndoor(ty) && y.indoor !== ty.indoor) {
      if (ty.indoor === 'mc' && y.Um > 40.5) gap(ty.name + ': metal-clad is not offered at ' + y.kv + ' kV');
      else props(() => { y.indoor = ty.indoor; });
    }
    // The scheme: a sectioned busbar is drawn with a bus section, not chosen
    const scheme = ty.scheme === 'sbbs' ? 'sbb' : ty.scheme;
    if (!isIndoor(ty) && y.scheme !== scheme) { if (!SCHEMES[scheme]) gap(ty.name + ': scheme ' + scheme + ' is not offered'); else props(() => { y.scheme = scheme; }); }
    if (!isIndoor(ty) && y.busType !== ty.busType) props(() => { y.busType = ty.busType; });
    if (!isIndoor(ty) && y.dsType !== ty.dsType) { if (!DS_TYPES.includes(ty.dsType)) gap(ty.name + ': disconnector type ' + ty.dsType); else props(() => { y.dsType = ty.dsType; }); }
    // Breakers: the yard's field, before its bays are drawn
    if (!isIndoor(ty) && E.yardBreaker(ty) !== E.yardBreaker(y)) props(() => E.setBreakers(d, y, E.yardBreaker(ty)));
    if (y.rot !== ty.rot) { if (!ROTS.includes(ty.rot)) gap(ty.name + ': turned ' + ty.rot); else props(() => { y.rot = ty.rot; }); }
    if (y.name !== ty.name) props(() => { y.name = ty.name; });
    // (its layout figures are not typed: Arrange sizes the yard as the builder sizes its own, and
    // they are held against the template's after it)
    if (!same(y.clr || {}, ty.clr || {})) props(() => { y.clr = Object.assign({}, ty.clr); });
    // Its busbars: the first came with it; a second one dropped from Components (a section is drawn later)
    const rows = [];
    for (const u of ty.buses) if (!rows.some(r => Math.abs(r.s - u.s) < 0.01)) rows.push(u);
    rows.forEach((u, i) => {
      let id = i === 0 ? y.buses[0] && y.buses[0].id : null;
      if (i > 0) {
        const r2 = drop('bus', [0, rowY(y.id, y.buses[0].id)], y.buses[0].id);
        if (!r2 || r2.warn) { gap(ty.name + ': a second busbar: ' + (r2 && r2.warn)); return; }
        id = r2.id;
      }
      uMap.set(u.id, id);
      const yb = y.buses.find(b => b.id === id);
      if (!yb) return;
      if (yb.name !== u.name) props(() => { yb.name = u.name; });
      // (its offset is not typed either: the second busbar is dropped at the scheme's spacing)
      if ((u.type || '') !== (yb.type || '')) props(() => { if (u.type) yb.type = u.type; else delete yb.type; });
      if (u.z != null && yb.z !== u.z) props(() => { yb.z = u.z; });
    });
  }

  /* ---- 2. Bays, in their order along the busbars ---- */
  const tplItem = id => want.items.find(i => i.id === id);
  const madeFor = (ti, id) => { if (ti && id && !iMap.has(ti.id)) iMap.set(ti.id, id); };
  for (const ty of levels) {
    const y = yardOf(ty);
    if (!y) continue;
    for (const tb of ty.bays.slice().sort((a, b) => a.col - b.col)) {
      const busT = (sortX(tb.eq).find(e => e.bus) || {}).bus || ty.buses[0].id;
      // the busbar the bay hangs on, as built so far (a section not drawn yet: the last of its row)
      const uid = uMap.get(busT) || (y.buses[y.buses.length - 1] || {}).id;
      const at = [farRight(y.id), rowY(y.id, uid)];
      const ti = tb.feeds && tplItem(tb.feeds.item);
      let r = null, how = '';
      if (tb.inline) {
        how = 'a bus section';
        r = drop('bay:section', at, uid);
      } else if (ti && tb.feeds.w === 'lv' && iMap.has(ti.id)) {
        // An incomer: wired from its transformer's LV winding to the busbar
        how = 'a wire from ' + ti.desig + '’s LV winding';
        const it = iMap.get(ti.id);
        r = PLANMODE ? planIncomer(tb.kind, it, 'lv', uid) : wire({ kind: 'term', item: it, w: 'lv' }, at, uid);
        if (r && !r.warn) { r = { id: r.id }; }
      } else if (ti && !iMap.has(ti.id) && !(ty.scheme === 'bh')) {
        // Plant with its own bay: dropped on the busbar
        how = DEFS[ti.type].name + ' on the busbar';
        r = drop(ti.type, at, uid);
        if (r && !r.warn) { madeFor(ti, r.id); const bay = d.yards.flatMap(v => v.bays).find(b => b.feeds && b.feeds.item === r.id); r = { id: bay && bay.id }; }
      } else {
        how = 'a ' + tb.kind + ' bay';
        r = drop('bay:' + tb.kind, at, uid);
        // then its plant, dropped on the bay's free end
        if (r && !r.warn && ti && !iMap.has(ti.id)) {
          const r2 = drop(ti.type, [at[0], at[1] + 30], r.id);
          if (!r2 || r2.warn) gap(tb.name + ': ' + ti.desig + ' on the end of the bay: ' + (r2 && r2.warn));
          else madeFor(ti, r2.id);
        } else if (r && !r.warn && ti && iMap.has(ti.id)) {
          const bay = findAny(d, r.id).bay;
          if (!bay.feeds) props(() => { bay.feeds = { item: iMap.get(ti.id), w: tb.feeds.w }; });
        }
      }
      if (!r || r.warn || !r.id) { gap(ty.name + ', ' + tb.name + ': ' + how + ': ' + ((r && r.warn) || 'nothing made')); continue; }
      const f = findAny(d, r.id);
      if (!f || f.kind !== 'bay') { gap(tb.name + ': ' + how + ' made no bay'); continue; }
      const bay = f.bay;
      bMap.set(tb.id, bay.id);
      if (!!bay.inline !== !!tb.inline) { gap(ty.name + ', ' + tb.name + ': ' + how + ' made ' + (bay.inline ? 'a bus section' : 'a ' + bay.kind + ' bay') + ', not ' + (tb.inline ? 'a bus section across the busbar' : 'a ' + tb.kind + ' bay')); }
      if (bay.kind !== tb.kind) diffs.push(tb.name + ': made a ' + bay.kind + ' bay, the template has a ' + tb.kind + ' bay');
      // (a diameter is named once its circuits are drawn)
      if (bay.name !== tb.name && ty.scheme !== 'bh') { notes.push(tb.name + ': named ' + JSON.stringify(bay.name) + ', renamed'); props(() => { bay.name = tb.name; }); }
      // A section's far busbar is the template's next section
      if (tb.inline && bay.inline) {
        const q2 = sortX(tb.eq).filter(e => e.bus).pop(), n2 = sortX(bay.eq).filter(e => e.bus).pop();
        if (q2 && n2 && !uMap.has(q2.bus)) uMap.set(q2.bus, n2.bus);
        const u1 = sortX(tb.eq).find(e => e.bus), n1 = sortX(bay.eq).find(e => e.bus);
        if (u1 && n1 && !uMap.has(u1.bus)) uMap.set(u1.bus, n1.bus);
        for (const [tu, nu] of [[q2 && q2.bus, n2 && n2.bus]]) {
          const a = ty.buses.find(u => u.id === tu), b = nu && y.buses.find(u => u.id === nu);
          if (a && b && b.name !== a.name) props(() => { b.name = a.name; });
        }
        for (const u of ty.buses) { const b = y.buses.find(v => v.id === uMap.get(u.id)); if (b && b.name !== u.name) props(() => { b.name = u.name; }); }
      }
      if (tb.feeds && !bay.feeds) {
        const it = iMap.get(tb.feeds.item);
        if (it) props(() => { bay.feeds = { item: it, w: tb.feeds.w }; });
      }
      // A diameter's second circuit: a line or cable bay dropped on its open end
      if (ty.scheme === 'bh' && !tb.inline && tb.kind !== 'spare') {
        const want2 = E.diameterSides(tb), have = E.diameterSides(bay);
        for (const side of ['A', 'B']) {
          if (!want2[side] || have[side]) continue;
          const tie = sortX(tb.eq).filter(e => e.bus), lim = side === 'A' ? tie[0].x : tie[tie.length - 1].x;
          const run = tb.eq.filter(e => !e.bus && (side === 'A' ? e.x < lim : e.x > lim));
          const k2 = run.some(e => e.type === 'cse') ? 'cable' : 'line';
          const end = H().ends.find(e => e.bay === bay.id && e.open && e.side === side);
          if (!end) { gap(tb.name + ': no open end to draw its ' + k2 + ' on (side ' + side + ')'); continue; }
          const r3 = drop('bay:' + k2, [end.x, end.y], bay.id);
          if (!r3 || r3.warn) gap(tb.name + ': a ' + k2 + ' on its open end: ' + (r3 && r3.warn));
        }
        if (bay.name !== tb.name) { notes.push(tb.name + ': named ' + JSON.stringify(bay.name) + ', renamed'); props(() => { bay.name = tb.name; }); }
      }
    }
  }

  /* ---- 3. Equipment: what differs from the template's run, put right ---- */
  const key = e => e.type + (e.bus ? '@' : '') + (e.link ? '~' : '');
  for (const ty of levels) {
    const y = yardOf(ty);
    if (!y) continue;
    for (const tb of ty.bays) {
      const bay = y.bays.find(b => b.id === bMap.get(tb.id));
      if (!bay) continue;
      const A = sortX(tb.eq), Bq = sortX(bay.eq);
      // Line them up (longest common run by type, busbar tie and span)
      const L = Array.from({ length: A.length + 1 }, () => new Array(Bq.length + 1).fill(0));
      for (let i = A.length - 1; i >= 0; i--) for (let j = Bq.length - 1; j >= 0; j--) L[i][j] = key(A[i]) === key(Bq[j]) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
      const pairs = [];
      let i = 0, j = 0;
      while (i < A.length && j < Bq.length) {
        if (key(A[i]) === key(Bq[j])) { pairs.push([A[i], Bq[j]]); i++; j++; }
        else if (L[i + 1][j] >= L[i][j + 1]) { pairs.push([A[i], null]); i++; }
        else { pairs.push([null, Bq[j]]); j++; }
      }
      for (; i < A.length; i++) pairs.push([A[i], null]);
      for (; j < Bq.length; j++) pairs.push([null, Bq[j]]);
      // Taken out: a delete
      for (const [a, b] of pairs) if (!a && b) { notes.push(tb.name + ': deleted ' + (b.desig || b.type)); props(() => E.removeAny(d, b.id)); }
      // Put in: dropped where it goes in the run (after the one before it), else from Properties
      let prev = null;
      for (const pr of pairs) {
        const [a, b] = pr;
        if (!a) continue;
        if (b) { eMap.set(a.id, b.id); prev = b.id; continue; }
        const pal = PAL.find(p => p.key === a.type);
        let id = null;
        if (pal && !PLANMODE) {
          const h = H(), st = prev && h.st[prev];
          const m = st ? [st.x, (st.y0 + st.y1) / 2 + st.dir * 0.5] : [farRight(y.id), 0];
          const t = SL.dropTarget(d, h, Object.assign({}, pal.part, { brk: false }), { m, o: prev || bay.id, kind: 'sld' });
          if (!t.warn) { try { id = commit('diagram', () => SL.applyDrop(d, Object.assign({}, pal.part, { brk: false }), t)).id; } catch (err) { /* below */ } }
        }
        if (!id) {
          // Properties: "+ Add" with the bay's equipment list
          try { id = commit(PLANMODE ? 'plan' : 'props', () => E.addEquipment(d, bay.id, a.type, prev ? { after: prev } : {})); notes.push(tb.name + ': ' + a.type + (PLANMODE ? ' dropped on the bay after the one before it' : ' added from Properties')); }
          catch (err) { gap(tb.name + ': ' + (a.desig || a.type) + ' cannot go in: ' + err.message); }
        }
        if (id) { eMap.set(a.id, id); prev = id; pr[1] = d.yards.flatMap(v => v.bays).find(v => v.id === bay.id).eq.find(e => e.id === id); }
      }
      // Its fields: designation, busbar tie, span, parameters (Restore defaults, then each)
      for (const [a, b0] of pairs) {
        if (!a) continue;
        const b = bay.eq.find(e => e.id === eMap.get(a.id));
        if (!b) continue;
        if ((b.desig || '') !== (a.desig || '')) props(() => { b.desig = a.desig; });
        const bus = a.bus ? uMap.get(a.bus) : undefined;
        if (a.bus && !bus) gap(tb.name + ' ' + a.desig + ': its busbar ' + a.bus + ' was never drawn');
        if ((b.bus || undefined) !== bus) props(() => { if (bus) b.bus = bus; else delete b.bus; });
        const link = a.link ? eMap.get(a.link.from) : undefined;
        if ((b.link ? b.link.from : undefined) !== link) props(() => { if (link) b.link = { from: link }; else delete b.link; });
        if (!same(b.P || {}, a.P || {})) {
          for (const kk of Object.keys(a.P || {})) if (!(DEFS[a.type].params || []).some(p => p.k === kk && !p.hide)) gap(tb.name + ' ' + a.desig + ': parameter ' + kk + ' has no field');
          props(() => { b.P = Object.assign({}, a.P); });
        }
        if ((b.rot || 0) !== (a.rot || 0)) props(() => { b.rot = a.rot || 0; });
      }
    }
  }

  /* ---- 4. Plant: ratings in Properties; plant no bay connects to placed on its own; earthing
     resistors dropped on their transformers ---- */
  for (const ti of want.items) {
    if (!PLANT.includes(ti.type) || iMap.has(ti.id)) continue;
    const r = drop(ti.type, [0, below()], null);
    if (!r || r.warn) { gap(ti.desig + ': ' + (r && r.warn)); continue; }
    iMap.set(ti.id, r.id);
  }
  for (const ti of want.items) {
    if (ti.type !== 'ner') continue;
    const tx = want.items.find(i => i.ner === ti.id), it = tx && iMap.get(tx.id);
    if (!it) { gap(ti.desig + ': no transformer to drop it on'); continue; }
    // (its vector group first: on a delta winding the drop would make an earthing transformer too)
    props(() => { const t = d.items.find(i => i.id === it); t.P = Object.assign({}, tx.P, t.P, { vector: tx.P.vector }); });
    const r = drop('ner', [0, 0], it);
    if (!r || r.warn) { gap(ti.desig + ': ' + (r && r.warn)); continue; }
    iMap.set(ti.id, r.id);
  }
  for (const ti of want.items) {
    const it = d.items.find(i => i.id === iMap.get(ti.id));
    if (!it) continue;
    if (it.desig !== ti.desig) props(() => { it.desig = ti.desig; });
    if (!same(it.P || {}, ti.P || {})) {
      for (const kk of Object.keys(ti.P || {})) if (!(DEFS[ti.type].params || []).some(p => p.k === kk && !p.hide)) gap(ti.desig + ': parameter ' + kk + ' has no field');
      props(() => { it.P = Object.assign({}, ti.P); });
    }
    const ty = ti.yard && yMap.get(ti.yard);
    if (ty && it.yard !== ty) props(() => { it.yard = ty; });
  }
  // What a bay connects to, as the template has it (Properties: Connects to, Winding)
  for (const ty of levels) for (const tb of ty.bays) {
    const bay = d.yards.flatMap(v => v.bays).find(b => b.id === bMap.get(tb.id));
    if (!bay) continue;
    const it = tb.feeds ? iMap.get(tb.feeds.item) : undefined;
    const now = bay.feeds ? bay.feeds.item + ':' + bay.feeds.w : '', was = it ? it + ':' + tb.feeds.w : '';
    if (now !== was) { diffs.push(tb.name + ': connected to ' + (now || 'nothing') + ', put right in Properties'); props(() => { if (it) bay.feeds = { item: it, w: tb.feeds.w }; else delete bay.feeds; }); }
  }

  /* ---- 5. Arrange ---- */
  const t0 = Date.now(), rep = arrange(d), ms = Date.now() - t0;
  // Site parts the diagram does not draw: from the plan's Components list
  for (const ti of want.items) {
    if (PLANT.includes(ti.type) || ti.type === 'ner' || ['road', 'kiosk', 'trench', 'bld', 'duct', 'mast', 'fence', 'gate', 'light', 'wall'].includes(ti.type)) continue;
    if (!PLANMODE && PAL.some(p => p.key === ti.type)) continue;
    if (!PLAN.some(p => p.key === ti.type)) { gap(ti.desig + ': ' + ti.type + ' is on neither Components list'); continue; }
    // (dropped on free ground beside the control building, as a designer would put it)
    const at = freeGround(d, ti);
    if (!at) { gap(ti.desig + ': no free ground on the plan for it'); continue; }
    try { const id = commit('plan', () => E.addItem(d, ti.type, at[0], at[1], { P: Object.assign({}, ti.P) })); iMap.set(ti.id, id); notes.push(ti.desig + ': ' + ti.type + ' added on the plan at ' + at.join(', ')); }
    catch (err) { gap(ti.desig + ': on the plan: ' + err.message); }
  }

  /* ---- 6. Held against the template ---- */
  for (const ty of want.yards) {
    const y = yardOf(ty);
    if (!y) { diffs.push(ty.name + ': not drawn'); continue; }
    for (const f of ['kv', 'scheme', 'indoor', 'busType', 'dsType', 'rot']) if ((y[f] || '') !== (ty[f] || '')) diffs.push(ty.name + ': ' + f + ' ' + y[f] + ', the template ' + ty[f]);
    for (const f of new Set([...Object.keys(ty.fig || {}), ...Object.keys(y.fig || {})])) {
      const a = (y.fig || {})[f], b = (ty.fig || {})[f];
      if (a !== b) diffs.push(ty.name + ': layout figure ' + f + ' ' + a + ', the template ' + b);
    }
    if (y.buses.length !== ty.buses.length) diffs.push(ty.name + ': ' + y.buses.length + ' busbars, the template ' + ty.buses.length);
    for (const u of ty.buses) {
      const b = y.buses.find(v => v.id === uMap.get(u.id));
      if (!b) { diffs.push(ty.name + ': no ' + u.name); continue; }
      if (b.name !== u.name) diffs.push(u.name + ': named ' + b.name);
      if (Math.abs(b.s - u.s) > 0.01) diffs.push(u.name + ': offset ' + b.s + ', the template ' + u.s);
    }
    const order = v => v.bays.slice().sort((a, b) => a.col - b.col);
    const got = order(y).map(b => b.name).join(' | '), exp = order(ty).map(b => b.name).join(' | ');
    if (got !== exp) diffs.push(ty.name + ': bays in the order ' + got + '\n        the template  ' + exp);
    for (const tb of ty.bays) {
      const bay = y.bays.find(b => b.id === bMap.get(tb.id));
      if (!bay) { diffs.push(tb.name + ': not drawn'); continue; }
      if ((bay.span || 1) !== (tb.span || 1)) notes.push(tb.name + ': spans ' + (bay.span || 1) + ' columns, the template ' + (tb.span || 1));
      if (bay.side !== tb.side) notes.push(tb.name + ': on side ' + bay.side + ', the template ' + tb.side);
      const sig = (e, map) => e.type + '/' + (e.desig || '') + (e.bus ? '[' + (map ? map(e.bus) : e.bus) + ']' : '') + (e.link ? '~' : '') + (e.P && Object.keys(e.P).length ? JSON.stringify(e.P) : '');
      const gs = sortX(bay.eq).map(e => sig(e)).join(' '), es = sortX(tb.eq).map(e => sig(e, u => uMap.get(u))).join(' ');
      if (gs !== es) diffs.push(tb.name + ': equipment\n        drawn     ' + gs + '\n        template  ' + es);
      const off = sortX(tb.eq).map(a => { const b = bay.eq.find(e => e.id === eMap.get(a.id)); return b && Math.abs(b.x - a.x) > 0.05 ? (a.desig || a.type) + ' ' + R2(b.x) + '/' + a.x : null; }).filter(Boolean);
      if (off.length) notes.push(tb.name + ': along the bay (drawn/template) ' + off.join(', '));
    }
  }
  for (const ti of want.items) {
    if (!PLANT.includes(ti.type) && ti.type !== 'ner' && ti.type !== 'dg') continue;
    const it = d.items.find(i => i.id === iMap.get(ti.id));
    if (!it) { diffs.push(ti.desig + ': not made'); continue; }
    if (!same(it.P, ti.P)) diffs.push(ti.desig + ': ' + JSON.stringify(it.P) + ', the template ' + JSON.stringify(ti.P));
  }
  const S = layout(normalise(d));
  const errs = runChecks(S, d, ruleIssues(d, S)).filter(c => c.sev === 'error').map(c => c.code + ' ' + c.title);
  const civil = ['kiosk', 'road', 'bld', 'trench'].filter(t => want.items.some(i => i.type === t) && !d.items.some(i => i.type === t));
  return { d, gaps, diffs, notes, errs, steps, ms, rep, civil, size: d.site.W + 'x' + d.site.D, tsize: want.site.W + 'x' + want.site.D };
}

for (const [k, tpl] of Object.entries(T)) {
  if (only.length && !only.includes(k)) continue;
  let r;
  try { r = build(k, tpl); } catch (err) { console.log(k.padEnd(8) + ' THREW ' + err.stack.split('\n').slice(0, 4).join(' | ')); totalGaps++; continue; }
  if (process.env.HB_DUMP) writeFileSync(join(process.env.HB_DUMP, k + '.json'), JSON.stringify(r.d));
  const st = r.steps;
  console.log(k.padEnd(8) + ' ' + String(r.ms).padStart(5) + ' ms Arrange  steps: ' + st.diagram + ' drops, ' + st.wire + ' wires, ' + st.props + ' in Properties, ' + st.plan + ' on the plan  | land ' + r.size + ' (template ' + r.tsize + ')  errors ' + r.errs.length);
  for (const g of r.gaps) console.log('  GAP  ' + g);
  for (const x of r.diffs) console.log('  DIFF ' + x);
  for (const x of r.errs) console.log('  ERR  ' + x);
  if (r.civil.length) console.log('  DIFF no ' + r.civil.join(', ') + ' laid out');
  if (verbose) { for (const x of r.notes) console.log('  note ' + x); console.log('  ' + r.rep.text); }
  totalGaps += r.gaps.length; totalDiffs += r.diffs.length + (r.civil.length ? 1 : 0); totalErr += r.errs.length;
}
console.log(totalGaps || totalDiffs || totalErr ? 'FAILED: ' + totalGaps + ' gaps, ' + totalDiffs + ' differences, ' + totalErr + ' error findings' : (PLANMODE ? 'All templates drawn plan-first.' : 'All templates drawn by hand.'));
process.exit(totalGaps || totalDiffs || totalErr ? 1 : 0);
