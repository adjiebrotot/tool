/* Farm kit: costs, revenue lines and net present cost, for the solar and the wind tool.
 *
 * All money is today's, before tax. Year 0 is paid when the farm is built, year t runs from
 * the start of the t-th year of running and counts at (1 + d)^-t.
 *
 * M (the money settings):
 *   { life, rate (0.07), fade (0.007), first (2028, the first year of running), runMW (a year,
 *     per panel MW), rent (a year per ha), swapYear, swapShare (new inverters, of their price),
 *     close (closing cost less resale), lines: [revenue lines] }
 * A design's facts (f):
 *   { pac, pdc, ha, mwh (year 1, after every loss), value (year 1, at the energy price of each
 *     hour), build (US$, year 0), inverter (US$, their price), battery: { upkeep (a year),
 *     swap, swapYear }, minHa }
 *
 * A revenue line is { type, name, amount, counts: 'ac' | 'dc', share (%), from, end, change,
 * deemed, years, off }: from is the first year it pays (1 is the first year of running) and
 * end is { kind: 'life' } | { kind: 'years', n } | { kind: 'date', date: 'YYYY-MM-DD' }. */

/* One entry a type. pays(line, f, t) is the money in year t before the line's yearly change
   and the part of the year it covers; upfront types pay once, in year 0. A type that needs
   the other lines' total for a year (a floor and ceiling contract) will read f.total(t). */
export const TYPES = {
  perMWh:    { name: 'Per MWh', unit: '/MWh', needs: 'energy', pays: (l, f, t) => l.amount * f.energy(t) },
  perMWyear: { name: 'Per MW a year', unit: '/MW a year', needs: 'mw', pays: (l, f) => l.amount * mwOf(l, f) },
  perMWonce: { name: 'Per MW upfront', unit: '/MW', needs: 'mw', upfront: true, pays: (l, f) => l.amount * mwOf(l, f) },
  deemed:    { name: 'Upfront on deemed energy', unit: '/MWh', needs: 'mw', upfront: true, pays: (l, f) => l.amount * mwOf(l, f) * (l.deemed || 0) * (l.years || 0) },
  share:     { name: 'Share of build cost', unit: '% of build', needs: 'build', upfront: true, pays: (l, f) => l.amount / 100 * f.build },
  yearly:    { name: 'Fixed sum a year', unit: 'a year', needs: 'none', pays: l => l.amount },
  once:      { name: 'Fixed sum, once', unit: 'once', needs: 'none', upfront: true, pays: l => l.amount }
};
const mwOf = (l, f) => (l.counts === 'dc' ? f.pdc : f.pac) * (l.share == null ? 1 : l.share / 100);

const DAY = 86400000;
/* The part of year t (1 for the first year of running) that a line covers. */
export function covers(l, t, M) {
  const from = Math.max(1, l.from || 1), end = l.end || { kind: 'life' };
  if (t < from) return 0;
  if (end.kind === 'years') return t < from + (end.n || 0) ? Math.min(1, from + (end.n || 0) - t) : 0;
  if (end.kind === 'date' && end.date) {
    // The line's last day counts, so the end is the start of the day after it.
    const y = M.first + t - 1, a = Date.UTC(y, 0, 1), b = Date.UTC(y + 1, 0, 1), e = Date.parse(end.date + 'T00:00:00Z') + DAY;
    return isFinite(e) ? Math.max(0, Math.min(1, (e - a) / (b - a))) : 1;
  }
  return 1;
}
/* What a line pays in every year, index 0 for upfront. */
export function lineYears(l, f, M) {
  const out = new Array(M.life + 1).fill(0), T = TYPES[l.type];
  if (!T || l.off) return out;
  if (T.upfront) { out[0] = T.pays(l, f, 0); return out; }
  const from = Math.max(1, l.from || 1);
  for (let t = 1; t <= M.life; t++) { const c = covers(l, t, M); if (c > 0) out[t] = T.pays(l, f, t) * c * Math.pow(1 + (l.change || 0) / 100, t - from); }
  return out;
}

/* Year by year, and the totals in today's money. */
export function cash(f, M) {
  const N = M.life, d = M.rate, disc = Array.from({ length: N + 1 }, (_, t) => Math.pow(1 + d, -t));
  const fade = t => t < 1 ? 0 : Math.pow(1 - M.fade, t - 1), g = { ...f, energy: t => f.mwh * fade(t) };
  const zero = () => new Array(N + 1).fill(0), pv = a => a.reduce((s, v, t) => s + v * disc[t], 0);
  const upkeep = zero(), rent = zero(), swap = zero(), battery = zero(), close = zero(), price = zero(), energy = zero();
  const B = f.battery || {};
  for (let t = 1; t <= N; t++) {
    energy[t] = g.energy(t); price[t] = f.value * fade(t);
    upkeep[t] = M.runMW * f.pdc; rent[t] = (M.rent || 0) * (f.ha || 0);
    battery[t] = (B.upkeep || 0) + (t === B.swapYear ? B.swap || 0 : 0);
  }
  if (M.swapShare > 0 && M.swapYear >= 1 && M.swapYear <= N) swap[M.swapYear] = M.swapShare * (f.inverter || 0);
  close[N] = M.close || 0;
  const lines = (M.lines || []).map(l => { const years = lineYears(l, g, M); return { line: l, years, pv: pv(years) }; });
  const run = zero().map((_, t) => upkeep[t] + rent[t] + swap[t] + battery[t] + close[t]);
  const rev = zero().map((_, t) => price[t] + lines.reduce((s, l) => s + l.years[t], 0));
  const net = zero().map((_, t) => rev[t] - run[t] - (t ? 0 : f.build));
  const pvE = pv(energy), runPv = pv(run), pricePv = pv(price), revPv = pv(rev), npc = f.build + runPv - revPv;
  const per = pvE > 0 ? (f.build + runPv - lines.reduce((s, l) => s + (TYPES[l.line.type].needs === 'energy' ? 0 : l.pv), 0)) / pvE : NaN;
  return {
    npc, build: f.build, run: runPv, revenue: revPv, pricePv, lines, pvEnergy: pvE,
    parts: { upkeep: pv(upkeep), rent: pv(rent), swap: pv(swap), battery: pv(battery), close: pv(close) },
    // The one energy price, the same in every hour, at which the net present cost is zero.
    breakEven: pvE > 0 ? (npc + pricePv) / pvE : NaN,
    // What a MWh costs over the farm's life, with nothing taken off for revenue.
    lcoe: pvE > 0 ? (f.build + runPv) / pvE : NaN, netLcoe: per,
    years: { energy, price, upkeep, rent, swap, battery, close, run, rev, net }
  };
}
/* The same sum as a straight line in a design's facts, so a search can price a design in a few
   multiplications: npc = k.build * build + k.mwh * mwh + k.value * value + k.ac * pac +
   k.dc * pdc + k.ha * ha + k.inverter * inverter + k.fixed. */
export function rates(M) {
  const at = (f) => cash({ pac: 0, pdc: 0, ha: 0, mwh: 0, value: 0, build: 0, inverter: 0, ...f }, M).npc, zero = at({}), k = { fixed: zero };
  for (const [n, f] of Object.entries({ build: 'build', mwh: 'mwh', value: 'value', ac: 'pac', dc: 'pdc', ha: 'ha', inverter: 'inverter' })) k[n] = at({ [f]: 1 }) - zero;
  const N = M.life; k.annuity = 0; for (let t = 1; t <= N; t++) k.annuity += Math.pow(1 + M.rate, -t);
  k.at = t => t >= 1 && t <= N ? Math.pow(1 + M.rate, -t) : 0;
  return k;
}
export const priceOf = (k, f) => k.build * f.build + k.mwh * f.mwh + k.value * f.value + k.ac * f.pac + k.dc * f.pdc + k.ha * f.ha + k.inverter * (f.inverter || 0) + k.fixed +
  (f.battery ? f.battery.upkeep * k.annuity + (f.battery.swap || 0) * k.at(f.battery.swapYear) : 0);

/* What would move a design. A line that pays the same whatever the design is said to be so. */
export function moves(l, setGrid) {
  const T = TYPES[l.type]; if (!T) return false;
  return T.needs === 'energy' || T.needs === 'build' || (T.needs === 'mw' && (l.counts === 'dc' || !setGrid));
}

/* ── Ready-made scheme rates (C15), each with its source and date ──
   Amounts are in the scheme's own currency; `cur` names it and the page converts at the rate
   the reader sees. `group` names what can't be claimed twice on the same energy or MW (C14). */
export const SCHEMES = [
  { id: 'au-lgc', name: 'Large-scale certificates (Australia)', cur: 'AUD', line: { type: 'perMWh', amount: 7.65, from: 1, end: { kind: 'date', date: '2030-12-31' }, change: 0 }, group: 'au-ret',
    source: 'Clean Energy Regulator, spot price, September quarter 2026', date: '2026-09-30', url: 'https://cer.gov.au/markets/reports-and-data/quarterly-carbon-market-reports/quarterly-carbon-market-report-september-quarter-2026/large-scale-renewable-electricity', note: 'The scheme ends in 2030.' },
  { id: 'au-stc', name: 'Small-scale certificates, up to 1 MW (Australia)', cur: 'AUD', line: { type: 'deemed', amount: 40, counts: 'dc', share: 100, deemed: 1382, years: 5 }, group: 'au-ret', maxDc: 1,
    source: 'Clean Energy Regulator, mid-scale solar, zone 3 rating, five deemed years. The certificate price of A$40 is the clearing house ceiling', date: '2026-12-01', url: 'https://cer.gov.au/schemes/renewable-energy-target/small-scale-renewable-energy-scheme/small-scale-renewable-energy-systems/mid-scale-solar', note: 'Only for systems of 1 MW or less.' },
  { id: 'wa-cap', name: 'Capacity credits (Western Australia)', cur: 'AUD', line: { type: 'perMWyear', amount: 459192, counts: 'ac', share: 7.7, from: 1, end: { kind: 'life' }, change: 0 }, group: 'wa-cap',
    source: 'AEMO, reserve capacity price for 2028 to 2029. 7.7% is what a 100 MW solar farm at Merredin was credited for 2025 to 2026', date: '2026-12-01', url: 'https://www.aemo.com.au/energy-systems/electricity/wholesale-electricity-market-wem/wa-reserve-capacity-mechanism/reserve-capacity-price', note: 'The price is set again each year.' },
  { id: 'us-ptc', name: 'Production credit (United States)', cur: 'USD', line: { type: 'perMWh', amount: 31, from: 1, end: { kind: 'years', n: 10 }, change: 0 }, group: 'us-credit',
    source: 'IRS, applicable amount for 2026 with wage rules met. 6 without', date: '2026-09-15', url: 'https://public-inspection.federalregister.gov/2026-18105.pdf', note: 'Solar had to start building by 4 July 2026, or be running before 2028.' },
  { id: 'us-itc', name: 'Investment credit (United States)', cur: 'USD', line: { type: 'share', amount: 30 }, group: 'us-credit',
    source: 'IRS, clean electricity investment credit, with wage rules met. 6% without', date: '2026-12-01', url: 'https://www.irs.gov/credits-deductions/clean-electricity-investment-credit', note: 'Not together with the production credit.' },
  { id: 'id-10', name: 'Ceiling price, years 1 to 10 (Indonesia)', cur: 'USD', line: { type: 'perMWh', amount: 69.5, from: 1, end: { kind: 'years', n: 10 }, change: 0 }, group: 'id-a',
    source: 'Presidential Regulation 112 of 2022, solar over 20 MW, location factor 1', date: '2022-09-13', url: 'https://hbtlaw.com/sites/default/files/field/pdf/download/Appendices%20to%20Presidential%20Regulation%20112%20of%202022%20%286%20October%202022%29%20-%20HBT.pdf', note: 'Multiply by the location factor.' },
  { id: 'id-30', name: 'Ceiling price, years 11 to 30 (Indonesia)', cur: 'USD', line: { type: 'perMWh', amount: 41.7, from: 11, end: { kind: 'years', n: 20 }, change: 0 }, group: 'id-b',
    source: 'Presidential Regulation 112 of 2022, solar over 20 MW', date: '2022-09-13', url: 'https://hbtlaw.com/sites/default/files/field/pdf/download/Appendices%20to%20Presidential%20Regulation%20112%20of%202022%20%286%20October%202022%29%20-%20HBT.pdf', note: 'No location factor after year 10.' }
];
/* Pairs of lines that can't be claimed on the same energy or MW, while both pay. */
export function clashes(lines, M) {
  const out = [], on = lines.map((l, i) => [l, i]).filter(([l]) => !l.off && l.scheme);
  for (let a = 0; a < on.length; a++) for (let b = a + 1; b < on.length; b++) {
    const A = SCHEMES.find(s => s.id === on[a][0].scheme), B = SCHEMES.find(s => s.id === on[b][0].scheme);
    if (!A || !B || A.group !== B.group) continue;
    out.push({ a: on[a][1], b: on[b][1], text: `${A.name.replace(/ \(.*/, '')} and ${B.name.replace(/ \(.*/, '').replace(/^\w/, c => c.toLowerCase())} can't both be claimed.` });
  }
  return out;
}
