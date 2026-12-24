// What howto.mjs builds and photographs: the five substations of the how-to guides, each made with
// the Quick Builder (qb), from the single line diagram (sld) and on the plan (plan), then checked,
// turned into 3D and exported (done). The numbers are the ones the pages' words use.

export const PAGES = {
  'zone-substation': {
    title: 'Zone substation',
    qb: { kv: 132, lv: 33, txs: 2, spares: 1, mva: 60, scheme: 'sbb', lvMode: 'outdoor', lines: 2 },
    plan: { land: [130, 140], yard: [45, 88], lines: [[60, 100], [86, 100]], txs: [[47, 76], [73, 76]],
      lv: ['yard', 47, 36], lvBays: [['bay:tx', 49, 44], ['bay:cable', 56, 28], ['bay:cable', 62, 28], ['bay:cable', 68, 28], ['bay:tx', 81, 44], ['bay:cable', 88, 28], ['bay:cable', 94, 28], ['bay:cable', 100, 28]], section: [75, 36],
      bld: [21, 72], road: [[0, 55], [122, 55]] },
  },
  'distribution-substation': {
    title: 'Distribution substation',
    qb: { kv: 66, lv: 11, txs: 2, spares: 0, mva: 30, scheme: 'sbb', lvMode: 'indoor', lines: 2 },
    plan: { land: [100, 95], yard: [47, 54], lines: [[58, 62], [74, 62]], txs: [[50, 44], [66, 44]],
      lv: ['board', 54, 12],
      bld: [20, 68], trench: [[30, 62], [36, 62], [36, 30]], road: [[0, 24], [92, 24]] },
  },
  'sectionalised-busbar-substation': {
    title: 'Sectionalised substation', close: ['yard', [42, 0, 5], [20, -24, 13]],
    qb: { kv: 132, lv: 22, txs: 2, spares: 0, mva: 40, scheme: 'sbbs', lvMode: 'indoor', lines: 4 },
    plan: { land: [170, 110], yard: [47, 60], lines: [[64, 70], [76, 70], [118, 70], [130, 70]], txs: [[53, 48], [106, 48]], cut: [94, 60],
      lv: ['board', 78, 13],
      bld: [22, 72], trench: [[32, 66], [38, 66], [38, 32]], road: [[0, 24], [162, 24]] },
  },
  'main-and-transfer-substation': {
    title: 'Main and transfer substation', close: ['yard', [58, 4, 6], [24, -34, 20]],
    qb: { kv: 220, lv: 66, txs: 2, spares: 0, mva: 160, scheme: 'mtb', lvMode: 'none', lines: 3 },
    plan: { land: [170, 126], yard: [48, 49], lines: [[73, 60], [90, 60], [141, 60]], txs: [[56, 60], [124, 60]], coupler: [107, 60],
      bld: [22, 60], road: [[0, 113], [160, 113]] },
  },
  'breaker-and-a-half-substation': {
    title: 'Breaker and a half substation',
    qb: { kv: 400, lv: 132, txs: 2, spares: 1, mva: 500, scheme: 'bh', lvMode: 'none', lines: 4, sides: ['n', 's'], busType: 'tubular', dsType: 'db' },
    plan: { land: [170, 285], yard: [46, 64], lines: [[59, 70], [85, 70], [111, 70]], seconds: true, bld: [22, 220], road: [[0, 262], [162, 262]] },
  },
};

/* ---- The Quick Builder ---- */
async function qb(S) {
  const { ev, shot, spec } = S, q = spec.qb;
  const put = (k, v) => v == null ? null : ev(async ([k, v]) => {
    const e = document.querySelector('#sdbStart [data-k="' + k + '"] input, #sdbStart [data-k="' + k + '"] select');
    if (!e) throw new Error('no ' + k);
    if (e.type === 'checkbox' ? e.checked === v : String(e.value) === String(v)) return;
    if (e.type === 'checkbox') e.click(); else { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }
    document.activeElement && document.activeElement.blur(); await G.nap(120);
  }, [k, v]);
  // The group that holds a field, at the top of the form
  const top = sel => ev(async sel => { const e = document.querySelector('#sdbStart ' + sel); let g = e; while (g.parentElement && !g.parentElement.classList.contains('sdb-start-left')) g = g.parentElement; g.scrollIntoView({ block: 'start' }); await G.nap(150); }, sel);
  const settled = async () => { await ev(async () => { for (let i = 0, ok = 0; i < 1200 && ok < 5; i++) { await G.nap(50); ok = /Laying/.test(document.querySelector('.sdb-pv-note').textContent) ? 0 : ok + 1; } }); await S.page.waitForTimeout(400); };
  const k = (...ks) => S.union(ks.map(k => `#sdbStart [data-k="${k}"]`));
  await S.size(920, 640);
  await S.click('#sdbStartMode [data-val="qb"]');
  const crop = await ev(() => G.rect(document.querySelector('#sdbStart .sdb-dlg')));
  await put('title', spec.title); await put('kv', q.kv); await put('lv', q.lv); await put('txs', q.txs); await put('spares', q.spares);
  await settled();
  await shot({ crop, say: 'voltages', marks: [{ n: 1, sel: '#sdbStartMode [data-val="qb"]' }, { n: 2, rect: await k('kv', 'lv') }, { n: 3, rect: await k('txs', 'spares') }] });
  // Lines: a click on the side of the land each comes from
  for (let i = 2; i < q.lines; i++) await ev(async s => { document.querySelector('.sdb-cir-hit[data-side="' + s + '"]').dispatchEvent(new MouseEvent('click', { bubbles: true })); await G.nap(250); }, (q.sides || [])[i - 2] || 'n');
  await top('.sdb-cir-fig'); await settled();
  await shot({ crop, say: 'lines', marks: [{ n: 1, sel: '.sdb-cir-hit[data-side="n"]' }, { n: 2, sel: '.sdb-pv-plan' }] });
  await put('scheme', q.scheme); await put('busType', q.busType); await put('dsType', q.dsType); await put('mva', q.mva); await put('lvMode', q.lvMode);
  await top('[data-k="scheme"]'); await settled();
  await shot({ crop, say: 'switchgear', marks: [{ n: 1, rect: await k('scheme') }, { n: 2, rect: await k('mva') }, { n: 3, rect: await k('lvMode') }] });
  await put('masts', true);
  await top('[data-k="building"]'); await settled();
  await shot({ crop, say: 'site works', marks: [{ n: 1, rect: await k('building', 'masts', 'roads', 'trenches') }, { n: 2, btn: 'Build the substation', in: '#sdbStart' }] });
  await S.click('#sdbStart .sdb-qb-go .btn-primary');
  await S.page.waitForFunction(() => document.querySelector('#sdbStart').hidden && SDB.S && SDB.S.bays.length, null, { timeout: 60000 });
  await S.result(false);
}

/* ---- From the single line diagram ---- */
const L = [264, 84, 524, 462], R = [412, 84, 394, 462], LP = [264, 152, 524, 396], RP = [412, 152, 394, 396];   // where the drawing shows in the left and the right picture
// The first voltage level: 132 kV is dragged in (the builder's own first), another is typed
async function firstLevel(S, view) {
  const { ev, shot, spec } = S, q = spec.qb;
  await S.click('.sdb-blank button'); await S.page.waitForTimeout(300);
  if (view === 'plan') { await S.view('plan'); await ev(async ([w, d]) => { await G.set('Land width', w); await G.set('Land depth', d); }, spec.plan.land); }
}
const tubes = S => S.spec.qb.busType ? S.ev(async q => { await G.set('Busbars', q.busType); await G.set('Disconnectors', q.dsType); }, S.spec.qb) : null;
async function sld(S) {
  const { ev, shot, spec } = S, q = spec.qb, bh = q.scheme === 'bh', see = l => ev(l => G.see(l), l);
  await firstLevel(S, 'sld');
  if (q.kv === 132) {
    const p = { x: 500, y: 238 };
    await S.ghost('yard', p, { say: 'level' }); S.log(await S.dropAt('yard', p));
  } else {
    await ev(kv => G.set('Voltage of a new switchyard', kv), q.kv);
    await shot({ crop: [400, 60], say: 'level', marks: [{ n: 1, field: 'Voltage of a new switchyard' }, { n: 2, btn: 'Add switchyard' }] });
    await ev(async () => { G.button(/Add switchyard/).click(); await G.idle(); await G.nap(200); });
  }
  if (['mtb', 'bh'].includes(q.scheme)) {
    await ev(s => G.set('Busbar scheme', s), q.scheme); await tubes(S); await see('Busbar scheme');
    await ev(async a => G.fsld(a, [20, 10, 20, 10]), R);
    await shot({ crop: [400, 60], say: 'scheme', marks: [{ n: 1, field: 'Busbar scheme' }, { n: 2, at: await ev(() => { const b = G.band(0); return G.scr((b.x0 + b.x1) / 2, b.rows[1].y); }) }] });
  }
  // The circuits: the last of each kind is the one pictured on its way
  const bays = [], tx = [], hv = () => ev(() => G.bus(0)), lv = () => ev(() => G.bus(1));
  const lines = bh ? 3 : q.scheme === 'sbbs' ? 2 : q.lines;
  for (let i = 0; i < lines; i++) bays.push(await S.place('bay:line', hv, L, i === lines - 1 ? { say: 'lines' } : null));
  // The first transformer, its ratings, then the second, which takes them from it
  const open = i => () => ev(b => { const e = G.hit().ends.filter(e => e.bay === b && e.open)[0]; return G.scr(e.x, e.y); }, bays[i]);
  const rate = async () => {
    await ev(async q => { await G.set('Rating', q.mva); await G.set('LV winding', q.lv); if (q.lvConn) await G.set('LV connection', q.lvConn); await G.see('Rating'); }, q);
    await ev(async a => G.fsld(a, [6, 4, 10, 10]), R);
    await shot({ crop: [400, 60], say: 'ratings', marks: [{ n: 1, field: 'Rating' }, { n: 2, field: 'LV winding' }] });
  };
  // (dropped on the busbar just past the line whose column it takes, clear of that line's own tap)
  const under = k => () => ev(([k, m]) => { const b = G.band(0), v = b.bays.filter(v => v.dir === -1).sort((p, q) => p.x - q.x), w = v[1].x - v[0].x; return G.scr(v[k].x + w * .15, b.rows[m].y); }, [k, q.scheme === 'mtb' ? 1 : 0]);
  tx.push(await S.place('tx', bh ? open(0) : under(0), L, { say: 'transformer' }));
  await rate();
  // The middle of the gap after the k-th bay above (dir -1) or below (1) busbar i, where a bus section goes
  const gap = (i, dir, k) => () => ev(([i, dir, k]) => { const b = G.band(i), v = b.bays.filter(v => v.dir === dir).sort((p, q) => p.x - q.x); return G.scr((v[k].x + v[k + 1].x) / 2, b.rows[0].y); }, [i, dir, k]);
  // A sectionalised busbar: the section goes in before its second half is filled, so that half gets its own transformer
  if (q.scheme === 'sbbs') {
    bays.push(await S.place('bay:line', hv, L, null));
    await S.place('bay:section', gap(0, -1, 1), L, { say: 'bus section' });
    bays.push(await S.place('bay:line', hv, L, null));
  }
  tx.push(await S.place('tx', bh ? open(1) : q.scheme === 'sbbs' ? under(2) : () => ev(m => G.bus(0, -3, 0, m), q.scheme === 'mtb' ? 1 : 0), L, q.scheme === 'sbbs' ? { say: 'second half' } : null));
  if (bh) await S.place('bay:line', open(2), L, { say: 'last line' });
  if (q.scheme === 'mtb') await S.place('bay:coupler', hv, L, { say: 'coupler' });
  if (q.lvMode !== 'none') {
    const board = q.lvMode === 'indoor' ? 'board' : 'yard';
    const below = () => ev(() => { const b = G.band(0); return G.scr((b.x0 + b.x1) / 2, b.bottom + 20); });
    await S.place(board, below, L, { say: 'lower level' });
    // A transformer's LV winding wired to the end of the LV busbar
    const wire = async (t, say) => {
      await ev(async ([it, a]) => { const t = G.term(it, 'lv'), b = G.band(1); await G.frame(Math.min(b.x0, t.x) - 30, t.y - 42, Math.max(b.x1, t.x) + 14, b.rows[0].y + 8, a); }, [tx[t], L]);
      const p = await ev(it => { const t = G.term(it, 'lv'), b = G.band(1); return [G.scr(t.x, t.y), G.scr(b.x1 - 8, b.rows[0].y)]; }, tx[t]);
      await shot({ say, marks: [{ n: 1, at: p[0] }, { n: 2, at: p[1] }], arrows: [[1, 2]] });
      await S.drag(p[0], p[1]); S.log(await ev(() => G.toast()));
    };
    // The first transformer and three feeders on one section, the rest on the other
    await wire(0, 'wire');
    for (let i = 0; i < 4; i++) await S.place('bay:cable', lv, L, i === 3 ? { say: 'feeders' } : null);
    await S.place('bay:section', gap(1, 1, 2), L, { say: 'LV bus section' });
    await wire(1, 'second wire');
    for (let i = 0; i < 2; i++) await S.place('bay:cable', lv, L, null);
  }
  await arranged(S);
}
// Arrange lays the plan out from the diagram; Checks then says what is left
async function arranged(S) {
  const { ev, shot, spec } = S;
  await S.view('plan');
  await S.click('#sdbPlanbar [data-arrange]'); await S.page.waitForTimeout(2500); await ev(() => G.idle());
  S.log(await ev(() => G.toast()));
  await ev(async () => { SDB.select(null); await G.idle(); const s = SDB.d.site; await G.frame(0, 0, s.W, s.D, [260, 128, 610, 420]); });
  await shot({ crop: [250, 0], say: 'arranged', marks: [{ n: 1, sel: '#sdbViews [data-view="plan"]' }, { n: 2, sel: '#sdbPlanbar [data-arrange]' }] });
  await S.result(true);
}
/* ---- On the plan ---- */
async function plan(S) {
  const { ev, shot, spec } = S, q = spec.qb, P = spec.plan, scr = p => () => ev(([x, y]) => G.scr(x, y), p);
  await firstLevel(S, 'plan');
  const land = (a, k = 0) => ev(async ([a, k]) => { const s = SDB.d.site; await G.frame(-k, -k, s.W + k, s.D + k, a); }, [a, k]);
  await land(RP);
  await shot({ crop: [400, 60], say: 'land', marks: [{ n: 1, field: 'Land width' }, { n: 2, field: 'Land depth' }] });
  const put = async (key, p, o) => { if (o) { await land(LP); await S.ghost(key, await scr(p)(), o); } const r = await S.dropAt(key, await scr(p)()); S.log(key, r); return r[0]; };
  const y0 = await put('yard', P.yard, { say: 'switchyard' });
  if (q.kv !== 132 || q.scheme !== 'sbb' && q.scheme !== 'sbbs') {
    const two = q.scheme !== 'sbb';
    await ev(async q => { await G.set('Name', q.kv + ' kV switchyard'); if (q.kv !== 132) await G.set('Nominal voltage', q.kv); if (q.scheme !== 'sbb') await G.set('Busbar scheme', q.scheme); }, q); await tubes(S);
    // Both fields in one picture where the scheme changes too, a taller cut of the window
    await ev(async two => { if (!two) return G.see('Nominal voltage'); const e = G.field('Busbar scheme'), row = e.closest('.field-row, .field') || e; row.scrollIntoView({ block: 'start' }); await G.nap(150); }, two);
    await land(RP);
    await shot({ crop: two ? [240, 60, 960, 600] : [400, 60], px: 1200, say: 'voltage and scheme', marks: two ? [{ n: 1, field: 'Busbar scheme' }, { n: 2, field: 'Nominal voltage' }] : [{ n: 1, field: 'Nominal voltage' }] });
  }
  void y0;
  const n = P.lines.length, bays = [];
  for (let i = 0; i < n; i++) bays.push(await put('bay:line', P.lines[i], i === n - 1 ? { say: 'lines' } : null));
  // The transformers: the first is given its ratings where the builder's own are others, and the next takes them
  const rate = async () => {
    const ids = await ev(() => SDB.d.items.filter(i => i.type === 'tx').map(i => i.id));
    for (const [k, id] of ids.entries()) {
      const was = await ev(id => { SDB.select(id); return new Promise(r => setTimeout(() => r([G.field('Rating').value, G.field('LV winding').value]), 150)); }, id);
      S.log('rated', was); if (+was[0] === q.mva && +was[1] === q.lv) continue;
      await ev(async q => { await G.set('Rating', q.mva); await G.set('LV winding', q.lv); await G.see('Rating'); }, q);
      if (!k) { await land(RP); await shot({ crop: [400, 60], say: 'ratings', marks: [{ n: 1, field: 'Rating' }, { n: 2, field: 'LV winding' }] }); }
    }
  };
  if (P.txs) { for (const [i, p] of P.txs.entries()) await put('bay:tx', p, i ? { say: 'transformers' } : null); await rate(); }
  if (P.seconds) {
    // The other half of each diameter: the diameter selected, then the circuit clicked in Components
    for (const [i, k] of ['bay:tx', 'bay:tx', 'bay:line'].entries()) {
      await ev(async b => { SDB.select(b); await G.nap(150); }, bays[i]);
      if (!i) { await S.pal(k); await land(LP); await shot({ say: 'second circuit', marks: [{ n: 1, at: await scr([P.lines[0][0], P.yard[1] + 65])() }, { n: 2, part: k }] }); }
      S.log(k, await ev(async k => { document.querySelector('#sdbPalList [data-part="' + k + '"]').click(); await G.idle(); await G.nap(150); return G.toast(); }, k));
    }
  }
  if (P.seconds) await rate();
  S.log('transformers', await ev(() => SDB.d.items.filter(i => i.type === 'tx').map(i => [i.desig, i.P])));
  if (P.cut) await put('bay:section', P.cut, { say: 'bus section' });
  if (P.coupler) await put('bay:coupler', P.coupler, { say: 'coupler' });
  if (P.lv) {
    await put(P.lv[0], [P.lv[1], P.lv[2]], { say: 'lower level' });
    if (P.lv[0] === 'yard') { for (const [k, x, y] of P.lvBays) await put(k, [x, y], k === 'bay:cable' && x === 100 ? { say: 'feeders' } : null); await put('bay:section', P.section, { say: 'LV bus section' }); }
    else {
      // On a board the panels stand one beside another, added from its Properties
      const adds = () => ev(async () => { SDB.select(SDB.d.yards[1].id); await G.nap(150); const e = [...document.querySelectorAll('#sdbInspector .sdb-adds')].pop(); e.scrollIntoView({ block: 'center' }); await G.nap(100); });
      for (const t of ['Feeder', 'Feeder', 'Feeder', 'Incomer', 'Bus section', 'Incomer', 'Feeder', 'Feeder', 'Feeder']) { await adds(); S.log(t, await ev(async t => { const b = [...document.querySelectorAll('#sdbInspector .sdb-adds button')].find(b => b.textContent.includes(t)); if (!b) return [...document.querySelectorAll('#sdbInspector .sdb-adds button')].map(b => b.textContent); b.click(); await G.idle(); await G.nap(150); return G.toast(); }, t)); }
      await adds(); await ev(async ([x, y, a]) => G.frame(x - 20, y - 8, x + 26, y + 40, a), [P.lv[1], P.lv[2], RP]);
      await shot({ crop: [400, 60], say: 'panels', marks: [{ n: 1, sel: '#sdbInspector .sdb-adds' }, { n: 2, at: await scr([P.lv[1], P.lv[2]])() }] });
    }
  }
  await put('bld', P.bld, { say: 'building' });
  // Roads and trenches are drawn point by point; Esc ends one
  const route = async (key, pts) => {
    await S.pal(key); await S.click('#sdbPalList [data-part="' + key + '"]'); await land(LP);
    for (const p of pts) { const c = await scr(p)(); await S.page.mouse.move(c.x - 3, c.y - 3); await S.page.mouse.move(c.x, c.y); await S.page.waitForTimeout(120); await S.page.mouse.click(c.x, c.y); await ev(() => G.idle()); await S.page.waitForTimeout(200); }
    for (let i = 0; i < 2; i++) { await S.page.keyboard.press('Escape'); await S.page.waitForTimeout(200); }
    S.log(key, await ev(() => [G.toast(), SDB.d.items.filter(i => i.type === 'gate').length + ' gates']));
  };
  if (P.trench) await route('trench', P.trench);
  await route('road', P.road);
  await S.pal('road'); await land(LP);
  await shot({ say: 'road', marks: [{ n: 1, part: 'road' }, { n: 2, at: await scr(P.road[0])() }, { n: 3, at: await scr(P.road[1])() }], arrows: [[2, 3]] });
  await S.result(true);
}
/* ---- The finished substation: in 3D, and in section through the bay the page is about ---- */
async function done(S) {
  const { ev, shot, spec } = S;
  S.mute = true; await qb(S); S.mute = false;
  await S.size(1280, 800);
  await S.view('3d');
  await S.page.addStyleTag({ content: '#sdbToolbar,#sdbPalette,#sdbSide,#sdbPlanbar,.sdb-brand,#sdbBrand,.sdb-top,.sdb-corner,#themeToggle,.back-link,.sdb-scale,#sdbScale{visibility:hidden!important} #sdbStageTop,.sdb-viewbar,.sdb-cambar,#sdbCambar,#sdb3dbar{visibility:hidden!important} html{scrollbar-width:none}' });
  await S.page.waitForFunction(() => document.querySelector('#sdbThree canvas'), null, { timeout: 60000 }); await S.page.waitForTimeout(6000);
  // The whole site from the south-west, then the part the page is about, each by where the eye looks
  // and stands: [target, from] as metres from the pieces named
  const cams = await ev(() => {
    SDB.select(null); const s = SDB.d.site, y = SDB.d.yards[0], t = SDB.d.items.filter(i => i.type === 'tx');
    return { W: s.W, D: s.D, yard: [y.x, y.y], tx: [0, 1].map(k => t.reduce((a, i) => a + [i.x, i.y][k] / t.length, 0)) };
  });
  const look = async (t, f, say) => { await ev(([t, f]) => SDB.view3d.look(t, f), [t, f]); await S.page.waitForTimeout(3500); await shot({ crop: [0, 0, 1280, 800], px: 1280, say }); };
  const { W, D } = cams, r = Math.hypot(W, D);
  await look([W * .5, D * .47, 0], [W * .5 - r * .42, D * .47 - r * .56, r * .34], 'the site');
  const [at, t, f] = spec.close || ['tx', [0, 0, 3], [-38, -30, 17]], o = cams[at], to = p => [o[0] + p[0], o[1] + p[1], p[2]];
  await look(to(t), to(f), 'close');
}
export const FLOWS = { qb, sld, plan, done };
