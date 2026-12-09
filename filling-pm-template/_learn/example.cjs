/* The café fit-out used on filling-pm-template/, built with the project tools' own code.

   Writes the two workbooks the page offers (the Baseline, and the copy at the status date of
   24 March 2027 with its actuals) and prints every figure the page quotes, so a change to the
   engine or the template is caught by running it again and comparing:

     node filling-pm-template/_learn/example.cjs           write the files, print the figures
     node filling-pm-template/_learn/example.cjs --check   print only, write nothing        */
'use strict';
const fs = require('fs');
const path = require('path');
const PS = require('../../project-kit/engine.js');
global.PSched = PS;
global.PSTemplate = require('../../project-kit/template.js');
global.PSHolidays = require('../../project-kit/holidays.js');
const F = require('../../project-kit/fileio.js');

const RES = [['Designer', 'man', 1, 600], ['Crew', 'man', 4, 350], ['Electrician', 'man', 1, 500], ['Fees', 'money', 1500, null]];
// [level, name, duration, milestone, predecessors, resources, deadline]
const ROWS = [
  [0, 'Design'],
  [1, 'Site survey', 2, 0, '', 'Designer'],
  [1, 'Council approval', 5, 0, '1.1', 'Fees[1200]'],
  [0, 'Build'],
  [1, 'Strip-out', 3, 0, '1.1', 'Crew[2]'],
  [1, 'Joinery', 5, 0, '1.2, 2.1', 'Crew[3]'],
  [1, 'Electrical', 4, 0, '2.1SS+1', 'Electrician'],
  [0, 'Opening day', 0, 1, '2.2, 2.3', '', '2027-04-02']
];
// What had happened by the end of Wednesday 24 March 2027.
const ACT = {
  '1.1': { aStart: '2027-03-15', aFinish: '2027-03-16', pct: 100 },
  '1.2': { aStart: '2027-03-17', pct: 80 },
  '2.1': { aStart: '2027-03-18', aFinish: '2027-03-22', pct: 100, aAsg: 'Crew[3]' },
  '2.3': { aStart: '2027-03-22', pct: 50 }
};

function build(withActuals) {
  let id = 1;
  const project = {
    v: 3, name: 'Café fit-out', start: '2027-03-15', status: withActuals ? '2027-03-24' : '2027-03-12',
    cal: { mode: 'business', weekend: [6, 0], hol: [{ date: '2027-03-26', name: 'Good Friday' }, { date: '2027-03-29', name: 'Easter Monday' }], lieu: false },
    weightBy: 'cost', etcBy: 'cpi', cur: '$', rows: [], links: [], res: [], nextId: 1
  };
  const byName = {};
  RES.forEach(r => { const o = { id: id++, name: r[0], type: r[1], cap: r[2], price: r[3], from: '', to: '' }; project.res.push(o); byName[r[0].toLowerCase()] = o; });
  const asg = t => { const out = []; if (t) PS.parseAssignText(t).items.forEach(it => { const r = byName[it.name.toLowerCase()]; if (r) out.push({ r: r.id, q: it.q }); }); return out; };
  ROWS.forEach(r => project.rows.push({ id: id++, lvl: r[0], name: r[1], deadline: r[6] || '', dur: r[2] == null ? null : r[2], ms: !!r[3], asg: asg(r[5]), col: false }));
  const ol = PS.outline(project.rows), byCode = {};
  project.rows.forEach((row, i) => { byCode[ol.code[i]] = row.id; });
  ROWS.forEach((r, i) => { if (r[4]) PS.parseLinkText(r[4]).links.forEach(L => project.links.push({ from: byCode[L.code], to: project.rows[i].id, type: L.type, lag: L.lag })); });
  if (withActuals) project.rows.forEach((row, i) => {
    const a = ACT[ol.code[i]];
    if (!a) return;
    row.aStart = a.aStart || ''; row.aFinish = a.aFinish || ''; row.pct = a.pct;
    if (a.aAsg) row.aAsg = asg(a.aAsg);
  });
  project.nextId = id;
  return { project, ol, S: PS.schedule(project) };
}

const day = d => (d == null ? '' : PS.fmt(d));
const money = v => Math.round(v).toLocaleString('en-US');
function report(label, { project, ol, S }, act) {
  console.log('\n' + label + ' (status ' + project.status + ')');
  S.rows.forEach((x, i) => {
    let line = ol.code[i].padEnd(4) + project.rows[i].name.padEnd(18) + ' ' + day(PS.startShown(x)).padEnd(12) + day(PS.finishShown(x)).padEnd(12) +
      'float ' + String(x.tf).padEnd(3) + 'cost ' + money(x.cost).padEnd(7) + 'weight ' + (x.weight * 100).toFixed(1) + '%' + (x.critical ? ' critical' : '') + (x.late ? ' late ' + x.late : '');
    if (act) line += '\n      now ' + day(PS.startShown(x.u)) + ' to ' + day(PS.finishShown(x.u)) + ', variance ' + x.vari + ', ' + x.st + ' ' + Math.round(x.pct) + '%' +
      (x.isParent ? '' : ', BAC ' + money(x.bac) + ' PV ' + money(x.pv) + ' EV ' + money(x.ev) + ' AC ' + money(x.ac) + ' ETC ' + money(x.etc) + ' EAC ' + money(x.eac)) +
      (x.flags.length ? ' [' + x.flags.map(f => f.msg).join('; ') + ']' : '');
    console.log(line);
  });
  console.log('finish ' + day(S.finish - 1) + (act ? ', now ' + day(S.upd.finish - 1) + ' (' + S.upd.vari + ')' : ''));
  if (act) {
    const e = S.evm;
    console.log('BAC ' + money(e.bac) + ' PV ' + money(e.pv) + ' EV ' + money(e.ev) + ' AC ' + money(e.ac) + ' SV ' + money(e.sv) + ' SPI ' + e.spi.toFixed(2) +
      ' CV ' + money(e.cv) + ' CPI ' + e.cpi.toFixed(2) + ' ETC ' + money(e.etc) + ' EAC ' + money(e.eac) + ' VAC ' + money(e.vac) + ' TCPI ' + e.tcpi.toFixed(2) + ', ' + S.pct.toFixed(1) + '% complete');
  }
}

const base = build(false), week = build(true);
report('Baseline', base, false);
report('Status', week, true);
if (process.argv.indexOf('--check') < 0) {
  const dir = path.join(__dirname, '..');
  fs.writeFileSync(path.join(dir, 'cafe-fit-out-0-baseline.xlsx'), F.xlsxBytes(base.project, base.S));
  fs.writeFileSync(path.join(dir, 'cafe-fit-out-2027-03-24.xlsx'), F.xlsxBytes(week.project, week.S));
  console.log('\nWrote cafe-fit-out-0-baseline.xlsx and cafe-fit-out-2027-03-24.xlsx');
}
