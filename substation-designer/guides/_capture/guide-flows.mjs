// The basic guide's own pictures (guides/index.html), taken by howto.mjs beside the how-to guides':
//   node substation-designer/guides/_capture/howto.mjs guide [--path move,standard,...]
// Each is one numbered picture of the 132/33 kV zone substation template, guides/media/guide/<name>-1-<theme>.webp;
// node substation-designer/_build/guide-pages.mjs then puts the numbers on the page.
const LEFT = [264, 132, 524, 414], RIGHT = [412, 132, 394, 414], MID = [262, 132, 546, 414];

const open = async S => {
  const { page, ev } = S;
  await S.click('.sdb-tpl'); await page.waitForFunction(() => document.querySelector('#sdbStart').hidden && SDB.S && SDB.S.bays.length, null, { timeout: 60000 });
  await S.view('plan'); await ev(() => G.idle());
};
// An element of the open window by its words, as { n, rect }
const words = (S, n, sel, t) => S.ev(([sel, t]) => { const e = [...document.querySelectorAll(sel)].find(x => x.textContent.trim().startsWith(t)); if (!e) throw new Error('no "' + t + '" in ' + sel); return G.rect(e); }, [sel, t]).then(rect => ({ n, rect }));
const frame = (S, b, a) => S.ev(async ([b, a]) => G.frame(b[0], b[1], b[2], b[3], a), [b, a]);
const pt = (S, x, y) => S.ev(([x, y]) => G.scr(x, y), [x, y]);
const box = (S, x0, y0, x1, y1) => S.ev(([x0, y0, x1, y1]) => { const p = G.scr(x0, y0), q = G.scr(x1, y1); return [Math.min(p.x, q.x), Math.min(p.y, q.y), Math.abs(q.x - p.x), Math.abs(q.y - p.y)]; }, [x0, y0, x1, y1]);

/* Several pieces selected with Shift: moved, turned and copied together */
async function move(S) {
  await open(S);
  const t = await S.ev(() => SDB.d.items.filter(i => i.type === 'tx').map(i => [i.x, i.y]));
  await frame(S, [t[0][0] - 24, t[0][1] - 26, t[1][0] + 34, t[0][1] + 26], MID);
  await S.page.keyboard.down('Shift');
  const a = await pt(S, t[0][0] - 8, t[0][1] + 7), b = await pt(S, t[1][0] + 25, t[1][1] - 7);
  await S.page.mouse.move(a.x, a.y); await S.page.mouse.down(); await S.page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 5 }); await S.page.mouse.move(b.x, b.y, { steps: 5 }); await S.page.mouse.up(); await S.page.keyboard.up('Shift');
  await S.ev(async () => { await G.idle(); await G.nap(300); });
  S.log('group', await S.ev(() => SDB.multi.length), await S.ev(() => document.querySelector('#sdbInspector').textContent.slice(0, 200)));
  await S.shot({ crop: [250, 60], say: 'move', marks: [{ n: 1, rect: await box(S, t[0][0] - 8, t[0][1] - 7, t[1][0] + 25, t[1][1] + 7) }, { n: 2, sel: '#sdbPlanbar [data-snap]' }, { n: 3, sel: '#sdbPlanbar [data-nb]' }] });
}
/* A switchyard's voltage, its insulation and its clearances */
async function standard(S) {
  await open(S);
  await S.ev(async () => { SDB.select(SDB.d.yards[0].id); await G.idle(); const c = [...document.querySelectorAll('#sdbInspector summary')].find(s => s.textContent.startsWith('Clearances')); if (!c.parentElement.open) c.click(); await G.nap(300); const e = G.field('Named standard'); (e.closest('.field-row, .field') || e).scrollIntoView({ block: 'start' }); await G.nap(200); });
  await frame(S, [38, 60, 112, 142], RIGHT);
  S.log(await S.ev(() => [...document.querySelectorAll('#sdbInspector .field-label')].map(x => x.textContent + ' ' + Math.round(G.rect(x)[1])).join(' | ')));
  await S.shot({ crop: [400, 60, 800, 660], px: 1200, say: 'standard', marks: [{ n: 1, field: 'Nominal voltage' }, { n: 2, field: 'Basis' }, { n: 3, field: 'Phase to earth, N' }] });
}
/* The land and its fence */
async function site(S) {
  await open(S);
  await S.ev(async () => { SDB.select('site'); await G.idle(); await G.nap(300); const e = G.field('Land width'); (e.closest('.field-row, .field') || e).scrollIntoView({ block: 'start' }); document.querySelector('#sdbInspector').scrollTop -= 40; await G.nap(200); });
  const s = await S.ev(() => [SDB.d.site.W, SDB.d.site.D]);
  await frame(S, [-6, -6, s[0] + 6, s[1] + 6], RIGHT);
  const gate = await S.ev(() => { const g = SDB.d.items.find(i => i.type === 'gate'); return [g.x, g.y]; });
  S.log('gate', gate, s);
  await S.shot({ crop: [400, 60], say: 'site', marks: [{ n: 1, at: await pt(S, s[0], s[1]) }, { n: 2, btn: 'Draw the land on a map' }, await words(S, 3, '#sdbInspector summary', 'Fence')] });
}
/* Existing plant drawn grey, a bay to be removed, and Pinned */
async function existing(S) {
  await open(S);
  const ids = await S.ev(async () => {
    const y = SDB.d.yards[0]; SDB.select(y.id); await G.idle(); await G.nap(200); await G.set('Status', 'ex'); await G.nap(300);
    return [y.id, G.field('Status').value, [...G.field('Status').options].map(o => o.value)];
  });
  S.log(ids);
  await S.ev(async () => { const b = SDB.d.yards[0].bays.find(b => b.name === 'Line 2'); SDB.select(b.id); await G.idle(); await G.nap(200); const o = [...G.field('Status').options].find(o => /new/i.test(o.textContent)); await G.set('Status', o.value); await G.nap(300); document.querySelector('#sdbInspector').scrollTop = 0; });
  S.log(await S.ev(() => [...document.querySelectorAll('#sdbInspector .field-label')].slice(0, 6).map(x => x.textContent)));
  await frame(S, [38, 78, 112, 142], RIGHT);
  await S.shot({ crop: [400, 60], say: 'existing', marks: [{ n: 1, field: 'Status' }, await words(S, 2, '#sdbInspector label, #sdbInspector .toggle-row, #sdbInspector .field', 'Pinned')] });
}
/* Dimensions, a section line and a note on the plan */
async function draw(S) {
  await open(S);
  await S.click('#sdbPalette [data-pal="draw"]');
  await frame(S, [34, 44, 104, 100], LEFT);
  const t = await S.ev(() => SDB.d.items.filter(i => i.type === 'tx').map(i => [i.x, i.y]));
  const tool = name => S.ev(async name => { const b = [...document.querySelectorAll('#sdbPalDraw button')].find(b => b.textContent.trim() === name); b.scrollIntoView({ block: 'nearest' }); b.click(); await G.nap(200); }, name);
  const clicks = async pts => { for (const p of pts) { const c = await pt(S, p[0], p[1]); await S.page.mouse.move(c.x - 3, c.y - 2); await S.page.mouse.move(c.x, c.y); await S.page.waitForTimeout(150); await S.page.mouse.click(c.x, c.y); await S.ev(() => G.idle()); await S.page.waitForTimeout(250); } };
  await tool('Dimension'); await clicks([t[0], t[1], [(t[0][0] + t[1][0]) / 2, t[0][1] - 9]]);
  await S.page.keyboard.press('Escape');
  await tool('Section line'); await clicks([[36, 58], [102, 58]]); await clicks([[70, 64]]);
  await S.page.keyboard.press('Escape'); await S.page.keyboard.press('Escape');
  S.log('marks', await S.ev(() => JSON.stringify(SDB.d.marks || SDB.d.notes || []).slice(0, 300)), await S.ev(() => G.toast()));
  await S.shot({ crop: [0, 60, 800, 500], say: 'draw', marks: [await words(S, 1, '#sdbPalDraw button', 'Dimension'), await words(S, 2, '#sdbPalDraw button', 'Section'), { n: 3, at: await pt(S, (t[0][0] + t[1][0]) / 2, t[0][1] - 9) }] });
}
/* The sheets of the drawing set */
async function sheets(S) {
  await open(S);
  await S.click('#sdbSide [data-tab="sheets"]'); await S.click('#sdbFit'); await S.page.waitForTimeout(400);
  S.log(await S.ev(() => [...document.querySelectorAll('#sdbSheets summary, #sdbSheets h3, #sdbSheets .field-label, #sdbSheets .sdb-group-title')].map(x => x.textContent.slice(0, 40)).join(' | ')));
  await S.shot({ crop: [250, 60, 950, 594], px: 1200, say: 'sheets', marks: [{ n: 1, sel: '#sdbSide [data-tab="sheets"]' }] });
}
/* The model, walked at eye height */
async function walk(S) {
  await open(S);
  await S.view('3d'); await S.page.waitForFunction(() => document.querySelector('#sdbThree canvas'), null, { timeout: 60000 }); await S.page.waitForTimeout(5000);
  const y = await S.ev(() => { const y = SDB.d.yards[0], b = Object.entries(SDB.S.els).find(([, r]) => r.el.type === 'cb' && r.bay && r.bay.name === 'Line 1'); return [y.x, y.y, b[0]]; });
  await S.ev(([x, y]) => SDB.view3d.look([x + 14, y + 20, 2], [x - 2, y - 2, 12]), y); await S.page.waitForTimeout(3000);
  await S.click('#sdbCambar [data-cam="walk"]'); await S.page.waitForTimeout(9000);
  await S.shot({ crop: [0, 0, 1200, 750], px: 1200, say: 'walk', marks: [{ n: 1, sel: '#sdbCambar [data-cam="walk"]' }, { n: 2, rect: await S.union(['#sdbCambar [data-cam="iso"]', '#sdbCambar [data-cam="west"]']) }, { n: 3, rect: await S.ev(() => { const a = G.rect(document.querySelector('#sdbRoofs').closest('label, .toggle-row, div')), b = G.rect(document.querySelector('#sdbCambar')); return [a[0], a[1], b[0] + b[2] - a[0] - 10, a[3]]; }) }, { n: 4, sel: '.sdb-walk-card' }, { n: 5, sel: '.sdb-walk-who' }] });
}
/* Busbars and bays joined freely, with a bend */
async function own(S) {
  const { ev, page } = S;
  await S.click('.sdb-blank button'); await page.waitForTimeout(300); await S.view('plan');
  await ev(async () => { await G.set('Land width', 130); await G.set('Land depth', 110); });
  await frame(S, [0, 0, 130, 110], RIGHT);
  S.log(await S.dropAt('yard', await pt(S, 20, 50)));
  await ev(async () => { await G.set('Busbar scheme', 'own'); });
  for (const x of [24, 38, 52, 66]) S.log(await S.dropAt('bay:line', await pt(S, x, 60)));
  await ev(async () => {
    SDB.select(SDB.d.yards[0].id); await G.idle(); await G.nap(200);
    const s = [...document.querySelectorAll('#sdbInspector summary')].find(s => s.textContent.startsWith('Place')); if (!s.parentElement.open) s.click(); await G.nap(200);
    G.button(/Add a bend/).click(); await G.idle(); await G.nap(300); await G.set('Turns by', -45);
  });
  S.log(await ev(() => [JSON.stringify(SDB.d.yards[0].bends), SDB.d.site.W, SDB.d.site.D]));
  await ev(async () => { const e = G.field('After column'); (e.closest('.field-row, .field') || e).scrollIntoView({ block: 'center' }); await G.nap(200); });
  const s = await ev(() => [SDB.d.site.W, SDB.d.site.D]); await frame(S, [4, 14, s[0] - 4, s[1] - 4], RIGHT);
  await S.shot({ crop: [400, 60], say: 'own', marks: [{ n: 1, field: 'Turns by' }, { n: 2, at: await pt(S, 48.5, 44) }] });
}
export const GUIDE = { paths: ['move', 'standard', 'site', 'existing', 'draw', 'sheets', 'walk', 'own'] };
export const GUIDE_FLOWS = { move, standard, site, existing, draw, sheets, walk, own };
