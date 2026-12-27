/* The Lightning Protection Report (Export, Reports): the rolling sphere's study of the design, and the stroke each
   switchyard's insulation stands. Loaded on the click; its figures and pictures come from js/report/input.js,
   lightningReport(). Every sentence has to be true with nothing reached, with everything reached and with one yard. */
(function(global){
  'use strict';
  var run = function(H, S){ return Math.sqrt(H * (2 * S - H)); };
  // How far round a mast H m tall the sphere stays above z
  function hold(H, z, S){ return z >= H || z >= S ? 0 : (H < S ? run(H, S) : S) - run(z, S); }
  function low(s){ return /^[A-Z][A-Z]|^[A-Z]\d/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1); }

  function write(d, input, R){
    var f = input.f, L = input.L, P = input.pics, Y = L.yards, m = f.meta, cuts = input.cuts;
    var g1 = function(x){ return x.toFixed(1); }, g = function(x){ return R.group(x, x % 1 ? 1 : 0); }, S = g(L.Rs) + ' m';
    var many = function(n, one, more){ return R.count(n) + ' ' + (n === 1 ? one : more || one + 's'); }, pc = function(v){ return v > 0 && v < 0.01 ? 'under 1%' : v < 1 && v > 0.99 ? 'over 99%' : Math.round(100 * v) + '%'; }, share = function(a, b){ return pc(a / b); };
    var none = !L.lines, all = L.len >= L.all && L.lines, sh = {}, three = Y.length > 1;
    L.shields.forEach(function(q){ sh[q.key] = q; });
    var over = Y.filter(function(y){ return y.fits === 'no'; }), mast = Y.filter(function(y){ return y.fits === 'mast'; }), fit = Y.filter(function(y){ return y.fits === 'all'; }), names = function(a){ return R.list(a.map(function(y){ return 'the ' + y.name; })); };
    var steel = L.shields.filter(function(q){ return ['mast', 'wire', 'fence'].indexOf(q.key) < 0; });
    d.source('ieee', 'IEEE, *IEEE Std 998-2012, IEEE Guide for Direct Lightning Stroke Shielding of Substations*, 2013.', 'https://standards.ieee.org/ieee/998/5438');
    d.source('wp', 'Western Power, *Lightning Protection for Transmission Substations*, design standard, 2025.', 'https://www.westernpower.com.au/link/d6b2f579237c46b1b94e50cd056bd450.aspx');
    d.source('hor', 'Horizon Power, *Substation Lightning Protection Design*, HPC-7DC-08-0001-2013, 2013.', 'https://prod-cms12.horizonpower.com.au/globalassets/media/documents/manuals-standards/procedures/hpc-7dc-08-0001-2013_-_pcd_-_substation_lightning_protection_design.pdf');

    d.cover({ title: 'Lightning Protection Report', subtitle: 'A rolling sphere of ' + S + ' over ' + m.title, of: ['Substation', m.title], pic: P.cover });

    /* 1 */
    d.section('Executive Summary');
    d.p('The substation has ' + g(L.all) + ' m of busbar and overhead conductor in the open' + (Y.length ? ', in ' + names(Y) + (L.other ? ' and outside ' + (three ? 'them' : 'it') : '') : '') + '.', 'A lightning stroke that ends on one of them, rather than on a mast, an earthwire or the steel around it, can break down the insulation and take the circuit out.', 'This report asks which of these conductors a direct stroke could reach, by rolling a sphere of ' + S + ' over everything earthed in the design.');
    d.p(none ? 'The sphere reaches none of them. Everywhere it rests on earthed objects or on the ground before it can touch a live conductor.'
      : all ? 'The sphere reaches all of them.' + (L.shields.length ? ' The earthed objects of the design, ' + R.list(L.shields.map(function(q){ return low(q.name); })) + ', hold it off nowhere.' : ' Nothing earthed in the design holds it off.')
      : 'The sphere reaches ' + g(L.len) + ' m of the conductor, ' + share(L.len, L.all) + ' of it, in ' + (L.lines > 10 ? R.group(L.lines) : R.count(L.lines)) + ' separate ' + (L.lines === 1 ? 'stretch' : 'stretches') + '.' + (Y.length > 1 ? ' ' + spread() : '') + ' The rest is shielded.',
      !all && (!sh.mast && !sh.wire ? 'The design has no lightning mast and no earthwire, so what shielding there is comes from ' + (steel.length ? 'steel put up for other purposes: ' + R.list(steel.map(function(q){ return low(q.name); })) + '.' : 'the ground and the fence alone.') : 'The shielding comes from ' + R.list([sh.mast && many(sh.mast.n, 'lightning mast'), sh.wire && many(sh.wire.n, 'span') + ' of earthwire', steel.length && 'the steel structures of the yard'].filter(Boolean)) + '.'));
    if(Y.length) d.p('How large a sphere is right depends on the insulation. The stronger it is, the larger the stroke it stands, and the larger the sphere may be.',
      fit.length && 'For ' + names(fit) + ', ' + S + ' is small enough: a stroke weak enough to slip past the shielding is one that the insulation stands.' + fit.filter(function(y){ return y.lines; }).map(function(y){ return ' A stroke of ' + g1(y.Is) + ' kA, the largest that ' + (three ? 'the insulation of the ' + y.name : 'it') + ' stands, makes a sphere of ' + g1(y.S1) + ' m, which ' + (y.own ? 'still reaches ' + pc(y.own) + ' of ' + (three ? 'its' : 'the') + ' conductor.' : 'reaches none of ' + (three ? 'its' : 'the') + ' conductor.'); }).join(''),
      mast.length && 'For ' + names(mast) + ', ' + S + ' suits shielding by masts, and is a little large for shielding by wires and steelwork.',
      over.length && 'For ' + names(over) + ', ' + S + ' is too large. The largest ' + (over.length > 1 ? 'strokes that their insulation stands, ' + R.list(over.map(function(y){ return g1(y.Is); })) + ' kA, make spheres of ' + R.list(over.map(function(y){ return g1(y.S1); })) + ' m, which reach ' : 'stroke that its insulation stands, ' + g1(over[0].Is) + ' kA, makes a sphere of ' + g1(over[0].S1) + ' m, which reaches ')
        + (over.every(function(y){ return !y.own; }) ? 'none of ' + (over.length > 1 ? 'their conductors' : 'its conductors') + (none ? ' either' : '') : R.list(over.map(function(y){ return pc(y.own); })) + ' of ' + (over.length > 1 ? 'their conductors' : 'its conductor')) + '.');
    d.p('{sec:Results} shows where the sphere touches, on the plan and in section, and how the answer changes with its radius.');
    function spread(){
      var hit = Y.filter(function(y){ return y.lines; }), cl = Y.filter(function(y){ return !y.lines; }), top = hit.slice().sort(function(a, b){ return b.len - a.len; })[0];
      if(!hit.length) return '';
      if(cl.length) return (hit.length === 1 ? 'All of it is' : 'It is') + ' in ' + names(hit) + '; ' + names(cl) + (cl.length > 1 ? ' are' : ' is') + ' clear of it.';
      return 'Most of it, ' + g(top.len) + ' m, is in the ' + top.name + '.';
    }

    /* 2 */
    d.section('Methodology');
    d.h('The rolling sphere');
    d.p('The method pictures the tip of a descending stroke at the centre of a sphere {ref:ieee}. The stroke ends on whatever the sphere touches first. {fig:idea} shows the idea: the sphere is rolled over the ground and over every earthed object, and what lies below the surface it leaves is shielded. A conductor that rises through that surface can be struck.');
    d.fig('idea', P.idea, 'The principle of the rolling sphere, with two masts');
    d.h('The stroke behind the radius');
    d.p('The radius is the striking distance: how far the stroke jumps in its last step. A larger current jumps further. The guide of the IEEE gives the relation {ref:ieee}:');
    d.math('radius');
    d.where([['S', 'striking distance, the radius of the sphere (m)'], ['Is', 'peak current of the stroke (kA)'], ['k', '1 for a stroke to a wire or to the ground, 1.2 for a stroke to a mast']]);
    d.p('A smaller stroke makes a smaller sphere, which can slip between masts that hold a larger one off. So the shielding is designed for the largest stroke that the insulation still stands. A stroke that ends on a conductor splits and runs both ways along it, which gives the current:');
    d.math('current');
    d.where([['V', 'lightning impulse withstand voltage of the insulation, LIWV (kV)'], ['Zs', 'surge impedance of the conductor (Ω)']]);
    d.p('The surge impedance follows from the height and the thickness of the conductor, with the corona that forms round it at that voltage {ref:ieee}:');
    d.math('surge'); d.math('corona');
    d.where([['h', 'height of the conductor above ground (m)'], ['r', 'radius of the conductor (m)'], ['Rc', 'radius of the corona round it (m), at least r'], ['E0', 'field at the edge of the corona, 1500 kV/m']]);
    d.h('What was tested');
    d.p('Every busbar and every overhead conductor of the design was divided into steps of at most ' + g(L.step) + ' m, which gives ' + R.group(L.n) + ' points. At each point the sphere is held against the conductor from every direction. If in one of them it clears the ground and every earthed object, the point is reached. Neighbouring points that are reached make one stretch.');

    /* 3 */
    d.section('Assumptions');
    d.bullets([
      'One radius is used for the whole site and for every object the sphere touches, whether a mast, a wire or the ground' + (L.Rs === 24 ? ', as substation practice does {ref:hor}' : '') + '.',
      sh.mast && 'A lightning mast is a line from the ground to its tip.',
      'Earthwires, steel structures and poles are taken as their centre lines, which leaves out half their thickness and so errs on the safe side. Parts lower than 4 m are left out, apart from the wires of the fence.',
      'Every steel structure counts as earthed.',
      f.blds.length && 'Buildings do not count as shielding. Their roofs need lightning protection of their own.',
      Y.some(function(y){ return y.line; }) && 'Transmission towers of the lines outside the fence do not count, although in the field they shield the first span.',
      'The conductors alone are tested. Bushings, breakers and other equipment are not tested by themselves; most stand just below the conductors that join them.',
      L.indoor.length && 'The ' + R.list(L.indoor) + (L.indoor.length > 1 ? ' stand' : ' stands') + ' in a building and ' + (L.indoor.length > 1 ? 'are' : 'is') + ' left out.',
      'The stroke that each switchyard stands is worked out for its highest live conductor and for the thinnest one used in it. Both give the smaller current. Where a phase has several conductors side by side, it is taken as one of them.',
      'The report covers direct strokes. Surges that arrive along the lines are the work of the surge arresters and are not studied here.'
    ]);

    /* 4 */
    d.section('Input Data');
    d.h('The sphere');
    d.pairs([['Radius of the sphere', S], ['Stroke it stands for, to a wire or the ground', g1(L.I1) + ' kA'], ['Stroke it stands for, to a mast', g1(L.I2) + ' kA'], ['Live points tested', R.group(L.n)]]);
    if(L.Rs === 24) d.p('A radius of 24 m is what the network operators Western Power and Horizon Power use for their substations {ref:wp,hor}.');
    if(Y.length){
      d.h(three ? 'The switchyards' : 'The switchyard');
      d.p('{tab:yards} gives what the calculation takes from ' + (three ? 'each outdoor switchyard' : 'the outdoor switchyard') + '.');
      d.table('yards', { caption: 'Insulation and conductors', cols: [{ head: 'Switchyard', left: true, wrap: true }, { head: 'Voltage\n(kV)' }, { head: 'LIWV\n(kV)' }, { head: 'Highest live\npart (m)' }, { head: 'Thinnest conductor\n(mm)' }, { head: 'Length in\nthe open (m)' }], rows: Y.map(function(y){ return [y.name, g(y.kv), R.group(y.LI), g1(y.top), R.group(y.cond * 1000), R.group(y.all)]; }) });
    }
    d.h('What holds the sphere up');
    if(L.shields.length){
      d.p('{tab:shields} lists the earthed objects that the sphere rolls over.');
      d.table('shields', { caption: 'Earthed objects', cols: [{ head: 'Object', left: true, wrap: true }, { head: 'Number', left: true }, { head: 'Highest point (m)' }], rows: L.shields.map(function(q){ return [q.name, q.key === 'bus' ? 'on ' + many(q.n, 'busbar') : q.key === 'portal' ? 'in ' + many(q.n, 'bay') : q.key === 'wire' ? many(q.n, 'span') : q.key === 'fence' ? 'along the boundary' : q.key === 'other' ? '' : String(q.n), g1(q.h)]; }),
        note: !sh.mast && !sh.wire ? 'No lightning mast and no earthwire stands in the design.' : !sh.mast ? 'No lightning mast stands in the design.' : !sh.wire ? 'No earthwire hangs in the design.' : '' });
    } else d.p('No earthed object in the design is high enough to hold the sphere up, so it rests on the ground everywhere.');

    /* 5 */
    d.section('Results');
    d.metrics([{ label: 'Stretches reached', value: R.group(L.lines), sub: 'by a sphere of ' + S }, { label: 'Conductor reached', value: g(L.len) + ' m', sub: 'of ' + R.group(L.all) + ' m in the open' }, { label: 'Lightning masts', value: String(sh.mast ? sh.mast.n : 0), sub: sh.mast ? 'the tallest ' + g1(sh.mast.h) + ' m' : 'none in the design' }, { label: 'Spans of earthwire', value: String(sh.wire ? sh.wire.n : 0), sub: sh.wire ? 'the highest at ' + g1(sh.wire.h) + ' m' : 'none in the design' }]);
    d.h('Where the sphere reaches');
    var lv = P.plan.zones || [];
    d.p('{fig:plan} draws the site from above.', lv.length ? 'Inside each green line, everything up to the height written on it is out of the sphere’s reach.' : '', none ? 'No conductor is marked, because the sphere touches none.' : 'The conductors that the sphere touches are in red.');
    d.fig('plan', P.plan, 'Zones shielded from a sphere of ' + S + (none ? '' : ', and the conductors it reaches (red)'));
    if(Y.length) d.bullets(Y.map(function(y){
      var mine = L.parts.filter(function(p){ return p.yard === y.id; }), bays = mine.filter(function(p){ return p.kind === 'bay'; }).length, buses = mine.filter(function(p){ return p.kind === 'bus'; }).length;
      if(!y.lines) return 'In the ' + y.name + ' the sphere reaches nothing. Its highest live part is ' + g1(y.top) + ' m up.';
      var of = function(n, t, one){ return t === 1 ? (n ? 'its ' + one : '') : n === t ? (t === 2 ? 'both ' : 'all ' + R.count(t) + ' ') + more(one) : n ? R.count(n) + ' of its ' + R.count(t) + ' ' + more(one) : ''; }, more = function(o){ return o === 'busbar' ? 'busbars' : 'bays'; };
      var parts = [of(bays, y.bays, 'bay'), of(buses, y.buses, 'busbar')].filter(Boolean);
      return 'In the ' + y.name + ' the sphere reaches ' + (y.len >= y.all ? 'all ' + R.group(y.all) + ' m of the conductor' : g(y.len) + ' m of ' + R.group(y.all) + ' m, ' + pc(y.share)) + (parts.length ? ', on ' + R.list(parts) : '') + '.' + (!buses && y.buses ? ' Its ' + (y.buses > 1 ? 'busbars are' : 'busbar is') + ' shielded from end to end.' : '');
    }).concat(L.other ? ['Outside the switchyards, the sphere reaches ' + (L.other.len ? g(L.other.len) + ' m of the ' + R.group(L.other.all) + ' m of conductor run there.' : 'none of the ' + R.group(L.other.all) + ' m of conductor run there.')] : []));
    if(cuts.length){
      d.p((cuts.length > 1 ? 'The sections that follow cut' : 'The section that follows cuts') + ' along ' + (cuts.length > 1 ? 'one bay of each switchyard' : 'one bay') + ', with the surface that the sphere leaves in green.');
      cuts.forEach(function(c, i){ d.fig('cut' + i, c.pic, c.bay + ', ' + c.yard + ': the shielded space' + (c.reached ? ', and the conductors reached (red)' : '')); });
    }
    if(L.parts.length){
      var N = 34, shown = L.parts.slice(0, N);
      d.p('{tab:parts} lists every busbar and bay that the sphere reaches, with the heights of the conductors where it touches them.');
      d.table('parts', { caption: 'Conductors reached by the sphere', cols: [{ head: 'Part', left: true, wrap: true }, { head: 'Switchyard', left: true, wrap: true }, { head: 'Stretches' }, { head: 'Length\nreached (m)' }, { head: 'Length in\nall (m)' }, { head: 'Heights (m)' }], rows: shown.map(function(p){ return [p.name, p.yname, String(p.lines), R.group(p.len, 1), R.group(p.of, 1), p.z1 - p.z0 < 0.05 ? g1(p.z0) : g1(p.z0) + ' to ' + g1(p.z1)]; }),
        note: 'A busbar or a bay has three phases, and their lengths are added.' + (L.parts.length > N ? ' ' + R.cap(many(L.parts.length - N, 'further part')) + ' with shorter lengths ' + (L.parts.length - N > 1 ? 'are' : 'is') + ' left out.' : '') });
    }
    if(Y.length){
      d.h('The radius and the insulation');
      d.p('{tab:egm} sets the radius used against the striking distance of the largest stroke that ' + (three ? 'each switchyard’s' : 'the switchyard’s') + ' insulation stands, by the equations of {sec:Methodology}.');
      d.table('egm', { caption: 'Largest stroke the insulation stands, and its striking distance', cols: [{ head: 'Switchyard', left: true, wrap: true }, { head: 'Surge\nimpedance (Ω)' }, { head: 'Stroke\n(kA)' }, { head: 'To a wire or\nthe ground (m)' }, { head: 'To a mast\n(m)' }, { head: 'Radius\nused (m)' }], rows: Y.map(function(y){ return [y.name, R.group(y.Zs), g1(y.Is), g1(y.S1), g1(y.S2), g(L.Rs)]; }) });
      var mine = function(y){ return pc(y.own) === pc(y.share) ? 'it reaches the same ' + pc(y.own) + ' of the conductor.' : 'it reaches ' + pc(y.own) + ' of the conductor, against ' + pc(y.share) + ' for the radius used.'; };
      d.bullets(Y.map(function(y){
        if(y.fits === 'all') return 'In the ' + y.name + ' the radius used is no larger than the striking distance. A stroke small enough to pass the shielding is below ' + g1(L.I1) + ' kA, and the insulation stands ' + g1(y.Is) + ' kA.';
        if(y.fits === 'mast') return 'In the ' + y.name + ' the radius used lies between the two distances. It suits strokes to a mast. For wires and steelwork the sphere would be ' + g1(y.S1) + ' m, and ' + mine(y);
        return 'In the ' + y.name + ' the radius used is larger than both distances, so strokes of ' + g1(y.Is) + ' to ' + g1(L.I1) + ' kA, more than the insulation stands, are not covered by it. A sphere of ' + g1(y.S1) + ' m covers them, and ' + mine(y);
      }));
    }
    if(Y.length){
      d.h('A smaller or a larger sphere');
      var i = L.sweep.map(function(q){ return q.R; }).indexOf(L.Rs), a = L.sweep[i - 1], b = L.sweep[i + 1];
      d.p('{fig:sweep} repeats the test with other radii. A larger sphere stands for a larger stroke, and it is held off more easily, so the share of the conductor that it reaches falls or stays the same.');
      d.fig('sweep', P.sweep, 'Share of the open conductor that the sphere reaches, by its radius');
      d.bullets(Y.map(function(y, j){
        var v = L.sweep.map(function(q){ return q.by[j]; }), say = [a && pc(a.by[j]) + ' at ' + g(a.R) + ' m', pc(v[i]) + ' at the ' + S + ' used', b && pc(b.by[j]) + ' at ' + g(b.R) + ' m'].filter(Boolean);
        return v[0] === v[v.length - 1] ? 'In the ' + y.name + ' the share is ' + pc(v[0]) + ' at every radius from ' + g(L.sweep[0].R) + ' to ' + g(L.sweep[v.length - 1].R) + ' m.' : a && b && pc(a.by[j]) === pc(b.by[j]) ? 'In the ' + y.name + ' the share stays at ' + pc(v[i]) + ' from ' + g(a.R) + ' to ' + g(b.R) + ' m.' : 'In the ' + y.name + ' the share is ' + R.list(say) + '.';
      }));
      d.table('sweep', { caption: 'Radius, stroke and share of the conductor reached', cols: [{ head: 'Radius (m)', left: true }, { head: 'Stroke to a wire\nor the ground (kA)' }].concat(Y.map(function(y){ return { head: y.name }; }).slice(0, 5)), rows: L.sweep.map(function(q){ return [g(q.R), g1(q.I)].concat(q.by.slice(0, 5).map(pc)); }), note: Y.length > 5 ? 'The first five switchyards are shown.' : '' });
    }
    if(!none && Y.length){
      var z = L.reach.slice(0, 5), lowest = Math.min.apply(null, z.map(function(q){ return q.z; })), H = [9, 12, 15, 18, 21, 24, 27, 30, 36, 45].filter(function(v){ return v > lowest + 1 && v <= L.Rs; }).slice(-5);
      d.h('What a mast would hold clear');
      if(H.length){
        d.p('One lightning mast by itself keeps the sphere above a given height for some distance around its foot, by the geometry of the sphere:');
        d.math('mast');
        d.where([['d', 'distance from the mast that stays shielded (m)'], ['H', 'height of the mast (m)'], ['z', 'height to be shielded (m)']]);
        d.p('{tab:mast} works it out at the height of the highest live part of ' + (three ? 'each switchyard' : 'the switchyard') + '. Several masts together shield more than the sum of these circles, because the sphere also rests between them.');
        d.table('mast', { caption: 'Distance shielded around a single mast (m)', cols: [{ head: 'Height of\nthe mast (m)', left: true }].concat(z.map(function(q){ return { head: q.name + '\nat ' + g1(q.z) + ' m' }; })), rows: H.map(function(v){ return [String(v)].concat(z.map(function(q){ var r = hold(v, q.z, L.Rs); return r < 0.05 ? 'none' : g1(r); })); }) });
      } else d.p('The highest live parts stand ' + g1(lowest) + ' m up' + (three ? ' or more' : '') + (lowest >= L.Rs ? ', higher than the radius of the sphere. At that height a single mast shields nothing around it' : ', close to the radius of the sphere. At that height a single mast shields hardly anything around it') + ', so shielding there would have to come from earthwires over the conductors.');
    }
  }

  global.ToolReport.define('substation-designer/builder#substation-lightning-protection-report', {
    name: 'Substation Designer', advice: 'engineering or safety',
    disclaimer: 'These results are a concept check of the layout by a simplified model. They are not a substitute for a shielding study in a validated program or for the judgement of a qualified engineer, and they should not be used alone for a design, safety or investment decision. No shielding stops every stroke.', write: write });
})(window);
