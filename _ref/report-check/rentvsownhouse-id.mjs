// What _ref/report-check.mjs needs to know about the Indonesian Rent vs Own report: the runs and what is read off the
// page are rentvsownhouse.mjs's, the facts are looked for in Indonesian words and figures (1.234,5).
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { grpId } from './_lib.mjs';
import en from './rentvsownhouse.mjs';
const KEEP = (process.argv.find(a => a.startsWith('--keep=')) || '').slice(7);

export default {
  tool: 'rentvsownhouse/id',
  ready: en.ready,
  before: () => { localStorage.setItem('rvo-id-tour-v5-seen', '1'); localStorage.setItem('abt:ctrl:/rentvsownhouse/id/', '1'); },
  run: null,
  engine: /browser|peramban|chart\.js|javascript|\bklik|kursor|slider|di layar|engine\.js/i,
  move: en.move,
  runs: en.runs,
  cites: en.cites,
  take: en.take,
  facts: d => {
    if (KEEP) { mkdirSync(KEEP, { recursive: true }); const r = a => a && a.map(Math.round); writeFileSync(join(KEEP, d.run.replace(/\W+/g, '-') + '.result.json'), JSON.stringify({ ...d, own: r(d.own), rent: r(d.rent), rtb: r(d.rtb) })); }
    const H = d.years, esc = s => s.replace(/[.$]/g, '\\$&'), full = v => (v <= -0.5 ? '−' : '') + d.cur + grpId(Math.abs(Math.round(v))), out = [];
    const own = d.own, rent = d.rent, gap = own[H] - rent[H];
    out.push([5, 'owning’s net equity at the end', 'kekayaan bersih skenario Beli adalah ' + full(own[H])], [5, 'renting’s net equity at the end', 'kekayaan bersih skenario Sewa ' + full(rent[H])], [1, 'the years', 'selama ' + H + ' tahun']);
    if (d.rtb) out.push([5, 'Rent-Then-Buy’s net equity', full(d.rtb[H])]);
    if (gap > 0.5) out.push([1, 'that owning ends ahead', /Membeli( sedikit)? lebih unggul daripada menyewa\./]); else if (gap < -0.5) out.push([1, 'that renting ends ahead', /Menyewa( sedikit)? lebih unggul daripada membeli\./]); else out.push([1, 'that they end level', /berakhir setara/]);
    if (Math.abs(gap) > 0.5) out.push([5, 'the difference at the end', 'selisih ' + full(Math.abs(gap))]);
    // Every year the side ahead changes, from the page's own lines.
    let last = 0, first = 0;
    own.forEach((v, y) => { const s = v - rent[y] > 0.5 ? 1 : v - rent[y] < -0.5 ? -1 : 0; if (!s) return; if (last && s !== last) { const [A, B] = s > 0 ? ['Beli', 'Sewa'] : ['Sewa', 'Beli'];
      out.push([5, 'the change of lead in year ' + y, new RegExp((!first ? `Kekayaan bersih skenario ${A} melampaui kekayaan bersih skenario ${B}` : 'Kekayaan bersih [^.]*' + (s === first ? 'melampauinya lagi' : 'terlampaui kembali')) + ' pada tahun ke-' + y + '\\b')]); first = first || s; } last = s; });
    if (gap < -0.5 && own.every((v, y) => v - rent[y] <= 0.5)) out.push([1, 'that owning is never ahead', /membeli tidak pernah lebih unggul/]);
    // The breakeven card, as the page has it.
    const be = (d.breakeven.match(/\d+/) || [])[0];
    out.push([5, 'the breakeven year', be ? 'Tahun ke-' + be : 'Tidak ada']);
    const lead = own.map((v, y) => v - rent[y]), top = Math.max(...lead), at = lead.indexOf(top);
    if (top >= 0.5) out.push([5, 'owning’s largest lead', at === H ? 'Selisih itu adalah keunggulan terbesar skenario Beli' : new RegExp('Keunggulan terbesar skenario Beli, yaitu ' + esc(full(top)) + ', tercapai pada tahun ke-' + at + '\\b')]);
    return out;
  }
};
