// Batteries: a day by hand, a year against a solver that sees every hour, and what the search chooses (T-B1 to T-B4).
import { check, near, done, site, json, C, CASES, output, evening } from './lib.mjs';
import * as B from '../../farm-kit/battery.js';
import * as M from '../../farm-kit/money.js';
const Y = site('merredin').ctx.Y;

{ // One day, 100 MW of grid limit: 20 MWh in each of 8 daytime hours, nothing after, a 25 MW battery that takes 100 MWh.
  const x = Array.from({ length: 24 }, (_, h) => h >= 8 && h < 16 ? 0.8 : 0), cls = Uint8Array.from({ length: 24 }, (_, h) => h >= 17 && h < 21 ? 1 : 0), o = { E: 0.87, P: 0.25, eff: 0.87, day: 40, eve: 150 }, r = B.twoPrice(x, cls, o), none = x.reduce((a, v) => a + v * 40, 0);
  near('T-B1', '100 MWh moved from US$40 by day to US$150 in the evening, 87% round trip, in one day', (r.value - none) * 100, 9050, 9050 * 0.001, '', 0); }
{ const ref = json('ref/solver.json'), cls = evening(Y), off = CASES.map(([P, E, ratio, day, eve, beside], i) => { const v = B.twoPrice(output(Y, ratio), cls, { P, E, eff: beside ? 0.87 : 0.85, day, eve, beside }).value, w = ref[i]; if (w.P !== P || w.E !== E || w.day !== day) throw new Error('ref/solver.json is of other cases: run ref/make.py'); return 100 * (v / w.best - 1); });
  check('T-B2', `${off.length} batteries over a year: never more than the solver, at most 2% less`, off.every(v => v <= 0.005 && v >= -2), off.map(v => v.toFixed(2)).join(', ') + '%'); }

const money = { life: 30, rate: 0.07, fade: 0.007, first: 2028, runMW: 17000, lines: [] }, S = (D, bat = B.BATTERY) => ({ Y, D: { goal: { kind: 'set', mw: 100, count: 'ac', limit: 0 }, gridMW: 100, panels: C.PANELS, inverters: C.INVERTERS, panel: 'one', inv: 'central', mount: 'track', eff: { inv: 0.87, grid: 0.85 }, albedo: 0.2, table: { L: 41, W: 2.38, kW: 21, rows: 1 }, battery: { mode: 'best', place: 'best' }, ...D }, C: C.COSTS, M: money, L: C.LOSSES, rates: M.rates(money), batteryCost: (a, b) => B.batteryCost(a, b, bat), twoPrice: B.twoPrice, anyPrice: B.anyPrice, fits: () => Infinity, tick: async () => {} });
{ const r = await C.search(S({ price: { day: 60, eve: 60, from: 17, to: 21 } })); check('T-B3', 'one flat price all day: no battery is chosen, and the page is told why', !r.best.battery && !!r.why, String(r.why)); }
{ const half = Object.fromEntries(Object.entries(B.BATTERY).map(([k, v]) => [k, k === 'energy' || k === 'power' ? v / 2 : v])), size = []; for (const eve of [60, 80, 100, 120, 150]) { const r = await C.search(S({ price: { day: 60, eve, from: 17, to: 21 } }, half)); size.push(r.best.battery ? r.best.battery.mwh : 0); }
  check('T-B4', 'the battery never shrinks as the evening price rises from US$60 to US$150 (at half the usual battery price)', size.every((v, i) => !i || v >= size[i - 1] - 1e-6) && size.at(-1) > 0, size.map(v => v.toFixed(0)).join(', ') + ' MWh'); }
done();
