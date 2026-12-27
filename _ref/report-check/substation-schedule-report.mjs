// What _ref/report-check.mjs needs to know about the schedule of the Substation Designer as a PDF.
import { page, edit, NAMED, grp } from './_substation.mjs';

export default {
  ...page, tool: page.tool + '#substation-schedule-report', button: 'sdbRepSchedule', without: ['eq'],
  sections: ['Summary', 'Equipment and Works', 'Cables?', 'Accepted Deviations?', 'How the Quantities Are Made', 'Disclaimer'],
  none: async () => { const M = await import('/substation-designer/builder/js/model.js'); SDB.load(M.bareDesign(), 'bare'); document.getElementById('sdbStart').hidden = true; }, why: 'The design is empty.',
  cites: { zone132: 0 },
  runs: {
    zone132: { preset: 'zone132' }, dist66: { preset: 'dist66' }, sec132: { preset: 'sec132' }, dbb150: { preset: 'dbb150' }, mtb220: { preset: 'mtb220' }, bh400: { preset: 'bh400' }, dbb220: { preset: 'dbb220' }, ren132: { preset: 'ren132' }, gis150: { preset: 'gis150' },
    'a long name': { preset: 'dbb220', code: NAMED },
    'every status and deviations accepted': { preset: 'brown:sec132' }, 'by hand with no transformer': { preset: 'hand:0' }, 'by hand in its own arrangement': { preset: 'hand:7' },
    'plant alone': { preset: 'bare', code: edit(d => { d.items.push({ id: 't1', type: 'tx3', x: 40, y: 40, rot: 0, desig: 'TR1', P: {} }); }) },
  },
  // The CSV beside it in the menu, read back row by row
  take: async () => {
    const X = await import('/substation-designer/builder/js/export.js'), S = await import('/substation-designer/builder/js/schedule.js');
    return { rows: S.schedule(SDB.S, SDB.d).map(r => [r.group, String(r.item), Number(r.qty)]), cables: S.cableRuns(SDB.S, SDB.d).length, acc: (SDB.d.accept || []).length, model: ToolReport.last.model, csv: typeof X.exportCSV };
  },
  facts: t => {
    const B = t.model.sections.flatMap(s => s.blocks).filter(b => b.t === 'table'), got = B.flatMap(b => { const q = b.cols.findIndex(c => c.head === 'Quantity'); return q < 0 ? [] : b.rows.map(r => [b.text, String(r[b.cols.findIndex(c => c.head === 'Item')]).replace(/\u00a0/g, ' '), Number(String(r[q]).replace(/,/g, ''))]); });
    const lost = t.rows.filter(([g, i, q]) => !got.some(r => r[0] === g && r[1].startsWith(i) && Math.abs(r[2] - q) < 0.06));
    return [
      [1, 'the number of items', grp(t.rows.length) + (t.rows.length === 1 ? ' item' : ' items')],
      [1, 'a row for each of the schedule’s', got.length === t.rows.length && !lost.length ? /./ : got.length + ' for ' + t.rows.length + ', without ' + lost.slice(0, 3).join(' / ')],
      [1, 'its cable routes', t.cables ? /cable routes? through the trenches/ : /^(?!.*through the trenches)/],
    ];
  },
};
