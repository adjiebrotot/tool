// What _ref/report-check.mjs needs to know about the Indonesian Rent vs Own Sensitivity report: the runs, the answered
// exchange rates and what is read off the page are rentvsownhouse-sensitivity.mjs's, the facts are looked for in
// Indonesian words and figures (1.234,5).
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { grpId } from './_lib.mjs';
import en from './rentvsownhouse-sensitivity.mjs';
const KEEP = (process.argv.find(a => a.startsWith('--keep=')) || '').slice(7);
const COUNT = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh'];

export default {
  tool: 'rentvsownhouse/sensitivity/id',
  net: en.net,
  ready: en.ready,
  before: () => { localStorage.setItem('rvos-id-tour-v3-seen', '1'); localStorage.setItem('abt:ctrl:/rentvsownhouse/sensitivity/id/', '1'); },
  run: null,
  engine: /browser|peramban|chart\.js|javascript|\bklik|kursor|slider|di layar|engine\.js/i,
  move: en.move,
  runs: en.runs,
  cites: en.cites,
  take: en.take,
  facts: d => {
    if (KEEP) { mkdirSync(KEEP, { recursive: true }); writeFileSync(join(KEEP, String(d.run).replace(/\W+/g, '-') + '.result.json'), JSON.stringify(d)); }
    const out = [], cur = d.multi ? d.base + ' ' : d.symbol, full = v => (v <= -0.5 ? '−' : '') + cur + grpId(Math.abs(Math.round(v))), esc = s => s.replace(/[.$]/g, '\\$&');
    const live = d.cols.map((c, i) => ({ ...c, v: d.exact[i] })).filter(c => c.own.length), n = live.length;
    out.push([1, 'the years', 'selama ' + d.H + ' tahun'], [1, 'the number of scenarios', 'dalam ' + (COUNT[n] || n) + ' skenario']);
    for (const [k, who] of [['costOwn', 'owning'], ['costRent', 'renting']]) { const v = live.map(c => c[k].at(-1)); out.push([5, 'the least ' + who + ' has cost', full(Math.min(...v))], [5, 'the most ' + who + ' has cost', full(Math.max(...v))]); }
    const gaps = live[0].own.map((_, y) => Math.max(...live.map(c => c.own[y])) - Math.min(...live.map(c => c.own[y]))), wide = Math.max(...gaps);
    if (wide > 2) out.push([5, 'how far apart the owning lines get, to the dollar or one off', new RegExp('paling besar pada tahun ke-\\d+, yaitu (' + [wide - 1, wide, wide + 1].map(v => esc(full(v))).join('|') + ')')]);
    // Who is ahead at the end, in the summary and over the scenarios.
    const own = live.filter(c => c.v[0] - c.v[1] > 0.5).length, rent = live.filter(c => c.v[1] - c.v[0] > 0.5).length;
    if (n > 1) out.push([5, 'how many end with owning ahead', own + ' dari ' + n]);
    out.push([1, 'who ends ahead', own === n ? /[Mm]embeli lebih unggul daripada menyewa/ : rent === n ? /[Mm]enyewa lebih unggul daripada membeli/ : /lebih unggul di|setara/]);
    // The best of each choice, to three figures as the summary says it, and in full in the results.
    if (n > 1) out.push([5, 'the highest net equity of owning', full(Math.max(...live.map(c => c.v[0])))], [5, 'the highest net equity of renting', full(Math.max(...live.map(c => c.v[1])))]);
    else out.push([5, 'owning’s net equity at the end', full(live[0].v[0])], [5, 'renting’s net equity at the end', full(live[0].v[1])]);
    // The first year owning is ahead for good, from the page's own lines.
    const since = live.map(c => { let y = d.H; if (!(c.v[0] - c.v[1] > 0.5)) return null; while (y > 0 && c.own[y - 1] - c.rent[y - 1] > 0.5) y--; return y; }).filter(y => y !== null);
    out.push([5, 'the earliest breakeven year', since.length ? 'Tahun ke-' + Math.min(...since) : 'Tidak ada']);
    return out;
  }
};
