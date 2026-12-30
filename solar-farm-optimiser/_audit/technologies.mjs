// What the search says of each technology on wide open land at Merredin, and how the price moves the spacing (T-B5, T-B6, T-N6).
import { check, near, note, done, site, C } from './lib.mjs';
import * as B from '../kit/battery.js';
import * as M from '../kit/money.js';
const Y = site('merredin').ctx.Y, money = { life: 30, rate: 0.07, fade: 0.007, first: 2028, runMW: 17000, lines: [] }, memo = new Map();
const run = (D = {}, cap = Infinity) => C.search({ Y, memo, D: { goal: { kind: 'set', mw: 100, count: 'ac', limit: 0 }, gridMW: 100, panels: C.PANELS, inverters: C.INVERTERS, panel: 'all', inv: 'all', mount: 'all', battery: { mode: 'none' }, eff: { inv: 0.87, grid: 0.85 }, price: { day: 60, eve: 60, from: 17, to: 21 }, albedo: 0.2, table: { L: 41, W: 2.38, kW: 21, rows: 1 }, ...D }, C: C.COSTS, M: money, L: C.LOSSES, rates: M.rates(money), batteryCost: (a, b) => B.batteryCost(a, b, B.BATTERY), twoPrice: B.twoPrice, anyPrice: B.anyPrice, fits: () => cap, tick: async () => {} });
const all = await run(), of = (l, mount, panel, inv = 'central') => l.techs.map(t => t.best).find(b => b.mount === mount && b.panel === panel && b.inv === inv);
for (const [mount, panel, name, want] of [['track', 'two', 'two-sided on trackers', -48.7], ['track', 'one', 'one-sided on trackers', -38.5], ['track', 'thin', 'thin film on trackers', -31.9], ['fixed', 'one', 'one-sided, fixed', -12.3]]) near('T-B5', `net present cost of ${name}, central inverters, against the plan's trial`, of(all, mount, panel).npc / 1e6, want, 1.1, ' US$M', 1);
check('T-B5', 'every panel, inverter and mounting is priced', all.techs.length === 18, `${all.techs.length} of 18`);
note('best of each: ' + all.techs.map(t => t.best).filter(b => b.inv === 'central').sort((a, b) => a.npc - b.npc).map(b => `${b.panel} ${b.mount} ${(b.npc / 1e6).toFixed(1)}`).join(', '));
{ let ok = true, w = []; for (const panel of ['one', 'two', 'thin']) { const r = await run({ panel }), a = r.techs.map(t => t.best); ok = ok && a.length === 6 && a.every(b => b.panel === panel && Math.abs(b.npc / of(all, b.mount, panel, b.inv).npc - 1) < 1e-9 && b.cover === of(all, b.mount, panel, b.inv).cover); w.push((r.best.npc / 1e6).toFixed(1)); }
  check('T-B6', 'a panel type fixed by the reader: only that type is searched, and it comes to the same line', ok, w.join(', ') + ' US$M'); }
{ const r = [], want = [30, 25, 25]; for (const p of [30, 45, 60]) r.push((await run({ panel: 'one', inv: 'central', mount: 'track', price: { day: p, eve: p, from: 17, to: 21 } })).best.cover); check('T-N6', "best cover at US$30, 45 and 60/MWh within 3 points of the trial's answer on pvlib's energy", r.every((v, i) => Math.abs(v - want[i]) <= 3) && r[0] > r[1] && r[1] >= r[2], r.join(', ') + '% against ' + want.join(', ') + '%'); }
done();
