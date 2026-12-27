/* The Schedule as a PDF (Export, Reports): the same rows as its CSV (js/schedule.js), with the plan the tags are on,
   the cable routes and the deviations accepted. Loaded on the click; its rows come from js/report/input.js, scheduleReport(). */
(function(global){
  'use strict';
  /* Tags in a row that only count on read as a span: =B05-Q9, =B06-Q9, =B07-Q9 is "=B05-Q9 to =B07-Q9". */
  function spans(s){
    var L = String(s || '').split(/,\s*/).filter(Boolean), out = [], cut = function(t){ var q = /^(\D*)(\d+)(.*)$/.exec(t); return q && { a: q[1], n: +q[2], b: q[3], w: q[2].length }; };
    for(var i = 0; i < L.length; i++){
      var j = i, c = cut(L[i]);
      while(c && j + 1 < L.length){ var e = cut(L[j + 1]); if(!e || e.a !== c.a || e.b !== c.b || e.n !== c.n + j + 1 - i) break; j++; }
      if(j - i > 1){ out.push(L[i] + ' to ' + L[j]); i = j; } else out.push(L[i]);
    }
    return out.join(', ');
  }

  // A long list set in two halves side by side
  function pairs(L, two){
    var n = Math.ceil(L.length / 2);
    return two ? L.slice(0, n).map(function(r, i){ return r.concat(L[n + i] || [' ', ' ', ' ']); }) : L;
  }

  function write(d, input, R){
    var f = input.f, rows = input.rows, C = input.cables, D = input.devs, m = f.meta, many = function(n, one, more){ return R.count(n) + ' ' + (n === 1 ? one : more || one + 's'); };
    var groups = []; rows.forEach(function(r){ if(groups.indexOf(r.group) < 0) groups.push(r.group); });
    var st = rows.some(function(r){ return r.status; }), qty = function(v){ return typeof v === 'number' ? R.group(v, v % 1 ? 1 : 0) : String(v); };
    var found = R.sum(D, function(g){ return g.found.length; }), tx = f.tx.length, brk = R.sum(f.yards, function(y){ return y.breakers; });

    d.cover({ title: 'Substation Schedule', subtitle: 'Equipment, materials and site works of ' + m.title, of: ['Substation', m.title] });

    d.section('Summary');
    d.p('This schedule lists what the substation holds as it is drawn: ' + R.group(rows.length) + ' ' + (rows.length === 1 ? 'item' : 'items') + ' in ' + many(groups.length, 'group') + (C.length ? ', and ' + many(C.length, 'cable route') + ' through the trenches' : '') + '. Quantities are counted or measured on the layout, for an estimate at the concept stage.');
    d.metrics([brk && { label: 'Circuit breakers', value: R.group(brk), sub: 'three-phase' }, tx && { label: 'Power transformers', value: String(tx), sub: '' }, f.yards.length && { label: 'Switchyards', value: String(f.yards.length), sub: R.list(f.yards.map(function(y){ return y.kv + ' kV'; }).filter(function(v, i, a){ return a.indexOf(v) === i; })) }, { label: 'Land', value: R.group(Math.round(f.land.area)) + ' m²', sub: '' }].filter(Boolean).slice(0, 4));
    d.pairs([['Substation', m.title], m.project && ['Project', m.project], m.client && ['Client', m.client], m.site && ['Site', m.site], m.designed && ['Designed by', m.designed], m.drawn && ['Drawn by', m.drawn], m.checked && ['Checked by', m.checked], m.approved && ['Approved by', m.approved], m.date && ['Date of the design', m.date], m.status && ['Status', m.status], f.yards.length && ['Clearances to', f.basis]]);
    if(input.pics.plan){
      var B = input.bays.filter(function(b){ return b.tag; });
      d.h('The layout');
      var on = input.tagged > 0, eg = [].concat.apply([], rows.map(function(r){ return String(r.desig || '').split(/,\s*/); })).filter(function(t){ return /^=[A-Z]+\d+-Q0$/.test(t); }).sort()[0];
      d.p('{fig:plan} is the plan' + (on ? ' with the tag of each outdoor bay' : '') + (B.length ? (on ? ', and' : ' and') + ' {tab:bays} gives the bay behind each tag' : '') + '.', B.length && 'A piece of equipment carries the tag of its bay and then its own' + (eg ? ', so ' + eg + ' is a circuit breaker of bay ' + eg.slice(1, -3) : '') + '.');
      d.fig('plan', input.pics.plan, 'Plan of the substation' + (on ? ' with its bay tags' : ''));
      var two = B.length > 18, cols = [{ head: 'Tag', left: true }, { head: 'Bay', left: true, wrap: true }, { head: 'Switchyard', left: true, wrap: true }];
      if(B.length) d.table('bays', { caption: 'Bays', cols: two ? cols.concat(cols) : cols, rows: pairs(B.map(function(b){ return ['=' + b.tag.replace(/^=/, ''), b.name, b.yard]; }), two) });
    }

    d.section('Equipment and Works');
    if(st) d.p('The Status column says what is new, what stands already, what is for the future and what is to be removed. Each is counted by itself.');
    groups.forEach(function(gr, i){
      var L = rows.filter(function(r){ return r.group === gr; }), tags = L.some(function(r){ return r.desig; }), rated = L.some(function(r){ return r.rating; });
      d.h(gr);
      d.table('g' + i, { caption: gr, cols: [tags && { head: 'Tags', left: true, wrap: true }, { head: 'Item', left: true, wrap: true }, rated && { head: 'Rating', left: true, wrap: true }, { head: 'Quantity' }, { head: 'Unit', left: true }, st && { head: 'Status', left: true, wrap: true }].filter(Boolean),
        rows: L.map(function(r){ return [tags && (spans(r.desig) || ' '), r.item + (r.desc ? ': ' + r.desc : ''), rated && (r.rating || ' '), qty(r.qty), r.unit, st && (r.status || ' ')].filter(function(v){ return v !== false; }); }) });
    });

    if(C.length){
      var ok = C.filter(function(c){ return c.ok; }), len = R.sum(C, function(c){ return c.len ? c.len * c.n : 0; });
      d.section('Cables');
      d.p('{tab:cables} gives the cables that the layout calls for and the way each takes through the trenches.', len && 'Those with a route add up to ' + R.about(Math.round(len)) + ' m.', ok.length < C.length && R.cap(many(C.length - ok.length, 'cable')) + (C.length - ok.length > 1 ? ' have' : ' has') + ' no trench to run in yet.');
      d.table('cables', { caption: 'Cable routes', cols: [{ head: 'Cable', left: true, wrap: true }, { head: 'For', left: true, wrap: true }, { head: 'From', left: true, wrap: true }, { head: 'To', left: true, wrap: true }, { head: 'Route', left: true, wrap: true }, { head: 'Number' }, { head: 'Length of\neach (m)' }],
        rows: C.map(function(c){ return [c.kind, c.why, c.from, c.to || 'As drawn', c.route, String(c.n), c.len == null ? '–' : R.group(c.len)]; }) });
    }

    if(D.length){
      d.section('Accepted Deviations');
      d.p('The checks of the design found ' + many(found, 'point') + ' that ' + (found > 1 ? 'depart' : 'departs') + ' from what they ask for, and ' + (found > 1 ? 'they were' : 'it was') + ' accepted for the reasons given in {tab:devs}.');
      var out = []; D.forEach(function(g){ g.found.forEach(function(c){ out.push([String(g.no), c.title + (c.text ? '. ' + c.text : ''), c.ref || ' ', g.why || ' ', [g.by, g.date].filter(Boolean).join(', ') || ' ']); }); });
      d.table('devs', { caption: 'Deviations accepted', cols: [{ head: 'No.', left: true }, { head: 'Finding', left: true, wrap: true }, { head: 'Requirement', left: true, wrap: true }, { head: 'Reason', left: true, wrap: true }, { head: 'Accepted by', left: true, wrap: true }], rows: out });
    }

    d.section('How the Quantities Are Made');
    var has = function(rx){ return rows.some(function(r){ return rx.test(r.unit); }); };
    d.bullets([
      has(/set of 3/) && 'Bay equipment is counted in sets of three, one for each phase. A gantry is counted as one structure.',
      has(/3 phases/) && 'A busbar’s length is measured once along its run and stands for its three phases.',
      rows.some(function(r){ return /Conductors/.test(r.group); }) && 'Conductors and power cables are measured as they are drawn, without an allowance for waste, jointing or spare length.',
      C.length && 'The length of a control or low-voltage cable follows the trenches from one end to the other.',
      rows.some(function(r){ return r.group === 'Site works'; }) && 'Areas and volumes of the site works are net, as drawn.',
      'Ratings are those set in the design. Where none was set, they are the typical ones for the voltage, and the chosen manufacturer’s data replaces them in detailed design.',
      'Protection relays, secondary wiring, spare parts, fittings and small materials are not listed, unless a row names them.'
    ]);
  }

  global.ToolReport.define('substation-designer/builder#substation-schedule-report', {
    name: 'Substation Designer', advice: 'engineering, procurement or cost',
    basis: 'The quantities come from the design as it was drawn in the tool.',
    disclaimer: 'The schedule is for planning at the concept stage. It is not a bill of quantities for a tender, an order or construction, and it has to be checked against the detailed design before anything is priced or bought.', write: write });
})(window);
