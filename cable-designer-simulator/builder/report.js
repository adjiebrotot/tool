/* The Cable Study Report (Export, Reports): what the cables of the design can carry, how warm they run and why, beside
   the standard. Loaded on the click; its figures and pictures come from js/report/input.js, cableStudy(). Every
   sentence has to be true of one circuit and of ten, rated or loaded, in soil, air, a tunnel or the sea. */
(function(global){
  'use strict';
  var FORM = { flat: 'Flat', touch: 'Flat, touching', vert: 'Vertical', tre: 'Trefoil, touching', tres: 'Trefoil, spaced', custom: 'Custom' }, FORMD = { flat: 'Side by side', touch: 'Touching', vert: 'Vertical', custom: 'Custom' };
  var BOND = { single: 'Single point', both: 'Both ends', cross: 'Cross-bonded' };
  function uniq(a){ return a.filter(function(v, i){ return a.indexOf(v) === i; }); }
  function max(a){ return Math.max.apply(null, a); }
  function min(a){ return Math.min.apply(null, a); }
  function low(s){ return /^[A-Z][A-Z]|^[A-Z]\d/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1); }

  function write(d, input, R){
    var f = input.f, P = input.pics, s = f.scene, st = f.study, K = f.cables, live = f.live, on = f.on, many = on.length > 1, sea = f.type === 'subsea', airy = f.type === 'air', tun = f.type === 'tunnel';
    // Figures: v as it was typed; t a temperature; A a current
    var v = function(x){ var q = String(+(+x).toPrecision(5)), m = q.charAt(0) === '-'; if(m) q = q.slice(1); return (m ? '−' : '') + q.replace('-', '−').replace(/^\d+(?=\.|$)/, function(n){ return R.group(+n); }); }, neg = function(q){ return q.replace('-', '−'); };
    var fx = function(x, n){ return neg((+x).toFixed(n)).replace(/^−(0(\.0+)?)$/, '$1'); }, t = function(x){ return fx(x, 1) + ' °C'; }, dT = function(x){ return fx(Math.abs(x), 1) + ' °C'; }, A = function(x){ return R.group(Math.round(x)) + ' A'; }, whole = function(x){ return Math.round(x) + ' °C'; }, r1 = function(x){ return Math.round(10 * x) / 10; };
    var MW = function(S){ return S >= 99.5 ? R.group(S) : fx(S, S >= 9.95 ? 0 : 1); }, MVA = function(c, S){ return MW(S) + (c.dc ? ' MW' : ' MVA'); }, share = function(x){ return x <= 0 ? '0%' : x < 0.01 ? 'under 1%' : x < 1 && x > 0.99 ? 'over 99%' : Math.round(100 * x) + '%'; };
    var pc = function(x, n){ var p = 100 * Math.abs(x); return p.toFixed(n !== undefined ? n : p < 10 ? 1 : 0) + '%'; }, sign = function(x){ var p = Math.abs(100 * x).toFixed(1); return (p === '0.0' ? '' : x < 0 ? '−' : '+') + p + '%'; };
    var some = function(n, one, more){ return R.count(n) + ' ' + (n === 1 ? one : more || one + 's'); }, are = function(n){ return n === 1 ? 'is' : 'are'; };
    var span = function(h){ return h * 60 < 1 ? 'less than a minute' : h < 1 ? Math.round(h * 60) + ' minutes' : h < 48 ? fx(h, 1).replace(/\.0$/, '') + (fx(h, 1) === '1.0' ? ' hour' : ' hours') : fx(h / 24, 1).replace(/\.0$/, '') + ' days'; };
    // A share of something, as a sentence has it, and the warmest conductor of the cables that carry current
    var part = function(x){ return share(x) === '100%' ? 'all' : x <= 0 ? 'none' : share(x); }, lone = live.length === 1 && !live[0].multi, warmest = lone ? 'the conductor' : 'the hottest conductor';
    // Who: a cable in a sentence, a conductor, a circuit
    var who = function(q, inside){ inside = inside === true; var c = q.nth ? 'cable ' + q.nth + ' of ' : '', a = q.alone ? 'the cable' : q.dc ? (c ? c + 'the ' + (q.ph === '+' ? 'positive' : 'negative') + ' pole' : 'the ' + (q.ph === '+' ? 'positive' : 'negative') + ' cable') : q.multi ? 'cable ' + (K.filter(function(z){ return z.ci === q.ci; }).indexOf(q) + 1) : c + 'phase ' + q.ph; return a + (f.circuits.length > 1 && !inside ? ' of ' + q.circuit : ''); }, whoIn = function(q){ return who(q, true); };
    var it = function(c){ return many ? c.name : 'the circuit'; }, names = function(a){ return R.list(a.map(function(c){ return c.name; })); }, T = R.cap;
    // The same where a sentence opens with it: a name that begins with a figure gets a word before it
    var Of = function(a, kind){ a = [].concat(a); return (/^[^a-z]*\d/i.test(a[0].name) ? 'The ' + (kind || 'circuit') + (a.length > 1 ? 's ' : ' ') : '') + T(names(a)); }, It = function(c){ return many ? Of(c) : 'The circuit'; };
    // The conductor of a cable, by its cable, or the hottest of several in one
    var conOf = function(q){ return q.multi ? 'the hottest conductor of ' + (!q.alone ? who(q) : f.circuits.length > 1 ? q.circuit : 'the cable') : 'the conductor of ' + who(q); };
    var idle = !on.some(function(c){ return c.I0 > 0.5; }), emer = f.kind === 'emer' && !idle, day = f.kind === 'day' && !idle, sc = f.kind === 'sc', find = f.find, given = f.given, stuck = f.stuck, asked = find.length + stuck.length > 0;
    var cabs = K.length > 1 ? 'cables' : 'cable', level = function(c){ return max(c.peak) - min(c.peak) < 1e-6; }, steady = day && on.every(function(c){ return c.stuck || level(c); });
    // The run a day is measured against: every ampacity at a constant load, or the given peak held all day
    var still = asked ? 'at a constant load' : 'with the load held at its peak', cut = function(q){ q = q.replace(/\S{19,}/g, function(w){ return w.slice(0, 16) + '…'; }); return q.length > 40 ? q.slice(0, 38).trim() + '…' : q; };
    var crossed = f.cross && f.cross.on.length > 0, xs = crossed && f.cross.on.length > 1, xing = xs ? 'the crossings' : 'the crossing', hurt = find.filter(function(c){ return c.cross < 1; }), warmed = crossed && f.cross.cables.some(function(q){ return q.peak - q.far > 0.15; }), off = warmed ? ' and away from ' + xing : '', hot = live.reduce(function(a, b){ return b.Tc > a.Tc ? b : a; }), over = given.filter(function(c){ return c.over > 0.05; });
    var ac = f.live.some(function(q){ return !q.dc; }), dc = f.live.some(function(q){ return q.dc; }), metal = live.filter(function(q){ return !q.dc && q.sh.length; }), ground = sea ? 'seabed' : 'ground';
    var Us = uniq(on.map(function(c){ return c.U; })).sort(function(a, b){ return a - b; }), allDC = on.every(function(c){ return c.dc; });

    /* ---- Where the cables are ---- */
    var lies = uniq(K.map(function(q){ return airy ? 'air' : sea ? q.lie : q.d < 0 ? 'air' : 'in'; })), where = airy ? 'in open air' : tun ? (f.inside === 'all' ? 'in a tunnel' : 'in and around a tunnel') : sea ? (lies.length > 1 ? 'at the seabed' : lies[0] === 'in' ? 'under the seabed' : lies[0] === 'part' ? 'partly sunk into the seabed' : 'in the water') : lies.length > 1 ? 'in the ground and in the air above it' : lies[0] === 'air' ? 'in open air' : 'in the ground';
    var system = (many ? R.count(on.length) + ' ' : '') + (Us.length === 1 ? v(Us[0]) + ' kV ' + (allDC ? 'DC ' : '') : allDC ? 'DC ' : '') + 'circuit' + (many ? 's' : '') + (Us.length > 1 ? ' at ' + R.list(Us.map(function(u){ return v(u); })) + ' kV' : '');
    if(!many) system = R.an(system);
    var zs = K.map(function(q){ return q.d; }), z0 = min(zs), z1 = max(zs), m = function(x){ return v(+(+x).toFixed(3)) + ' m'; };
    var deep = (lies.length === 1 && lies[0] === 'in') ? (z1 - z0 < 0.0005 ? m(z0) + ' deep' : 'between ' + v(+z0.toFixed(2)) + ' and ' + v(+z1.toFixed(2)) + ' m deep') : '';
    var TITLE = { amp: 'Ampacity of ', cur: 'Temperatures of ', day: 'Daily load of ', emer: 'Emergency overload of ', sc: 'Short circuit rating of ', sup: 'Supports for ' }, title = (TITLE[idle && !sc ? (asked ? 'amp' : 'cur') : f.kind === 'amp' && !asked ? 'cur' : f.kind] || 'Study of ') + system + ' ' + where;

    d.source('i11', 'IEC, *IEC 60287-1-1:2023, Electric cables - Calculation of the current rating - Part 1-1: Current rating equations (100 % load factor) and calculation of losses - General*.', 'https://webstore.iec.ch/en/publication/68118');
    d.source('i21', 'IEC, *IEC 60287-2-1:2023, Electric cables - Calculation of the current rating - Part 2-1: Thermal resistance - Calculation of thermal resistance*.', 'https://webstore.iec.ch/en/publication/68134');
    d.source('i33', 'IEC, *IEC 60287-3-3:2007, Electric cables - Calculation of the current rating - Part 3-3: Sections on operating conditions - Cables crossing external heat sources*.', 'https://webstore.iec.ch/en/publication/1280');
    d.source('i853', 'IEC, *IEC 60853-2:1989, Calculation of the cyclic and emergency current rating of cables - Part 2*.', 'https://webstore.iec.ch/en/publication/3711');
    d.source('i949', 'IEC, *IEC 60949:1988, Calculation of thermally permissible short-circuit currents, taking into account non-adiabatic heating effects*.', 'https://webstore.iec.ch/en/publication/4016');
    d.source('i502', 'IEC, *IEC 60502-2:2014, Power cables with extruded insulation and their accessories for rated voltages from 1 kV up to 30 kV - Part 2: Cables for rated voltages from 6 kV up to 30 kV*.', 'https://webstore.iec.ch/en/publication/2272');
    d.source('i228', 'IEC, *IEC 60228:2004, Conductors of insulated cables*.', 'https://webstore.iec.ch/en/publication/1065');
    d.source('i364', 'IEC, *IEC 60364-5-52:2009, Low-voltage electrical installations - Part 5-52: Selection and erection of electrical equipment - Wiring systems*.', 'https://webstore.iec.ch/en/publication/1878');
    d.source('ms', 'Morud, J.C. and Simonsen, A., *Heat transfer from partially buried pipes*, 16th Australasian Fluid Mechanics Conference, 2007.', 'https://people.eng.unimelb.edu.au/imarusic/proceedings/16/Morud.pdf');
    d.source('ohtc', 'Cableizer, *Overall heat transfer coefficient*, documentation.', 'https://www.cableizer.com/documentation/U_OHTC/');

    d.cover({ title: 'Cable Study Report', subtitle: title, of: ['Installation', f.name || 'Untitled'], pic: P.cover });

    // What holds the cables up in open air, as a sentence has it: a ladder of steel, wall brackets of aluminium
    var up = f.support, HOLD = { free: 'a ladder', perf: 'a perforated tray', tray: 'a solid tray', wall: 'a wall', bracket: 'wall brackets', pole: 'a pole', tower: 'a lattice tower' }, held = function(q){ return HOLD[q.mount] + (q.of ? ' of ' + low(q.of) : ''); }, itself = up && { free: 'the ladder', perf: 'the tray', tray: 'the tray', wall: 'the wall', bracket: 'the brackets', pole: 'the cross-arm', tower: 'the cross-arm' }[up.mount], takes = up && !up.bare && up.W >= 0.05;

    // What can be read off a figure or a table: a list, or a sentence where there is only one
    var read = function(items){ items = items.filter(Boolean); if(!items.length) return; if(items.length === 1) d.p(items[0]); else d.bullets(items); };

    /* ---- What stops a circuit, in a sentence of its own ---- */
    var picks = f.picks || [], hotOf = function(c){ return K[c.hot]; }, best = find.slice().sort(function(a, b){ return a.Ix - b.Ix; }), least = best[0], most = best[best.length - 1];
    var stops = function(c){
      var part = c.limit.kind === 's' ? 'jacket' : 'conductor', val = function(q){ return part === 'jacket' ? q.Tj : q.Tc; }, tie = c.cables.filter(function(q){ return val(q) > val(K[c.limit.i]) - 0.05; }), all = tie.length === c.n, noun = (c.multi && part === 'conductor' ? 'hottest ' : '') + part;
      if(c.n === 1) return 'its ' + part + (c.multi && part === 'conductor' ? 's, the warmest of which reaches' : ', which reaches') + ' the limit of ' + v(c.limit.T) + ' °C';
      if(tie.length === 1) return 'the ' + noun + ' of ' + whoIn(K[c.limit.i]) + ', which reaches its limit of ' + v(c.limit.T) + ' °C first';
      return 'the ' + noun + 's of ' + (all ? (c.n === 2 ? 'both cables' : 'all ' + R.count(c.n) + ' cables') : R.list(tie.map(whoIn))) + ', which reach their limit of ' + v(c.limit.T) + ' °C ' + (all ? 'together' : 'first');
    };

    /* 1 */
    d.section('Executive Summary');
    d.p(opening(), design1(), 'A cable warms as it carries current, and its insulation sets how warm its conductor may get.', question());
    if(picks.length) d.p.apply(d, chosen1());
    d.p.apply(d, answer());
    d.p.apply(d, study1());
    if(crossed) d.p(crossing1());
    d.p.apply(d, heat1());
    d.p(beside1());
    d.p('{sec:Results} gives the temperatures, the losses and the limits of ' + (K.length > 1 ? 'every cable' : 'the cable') + (f.vary ? ', and how the ampacity moves with the ' + ground : '') + '.');

    function opening(){
      return (/^\d/.test(system) ? 'In all, ' + system : T(system)) + ' ' + (many ? 'lie' : 'lies') + ' ' + where + (deep ? ', ' + deep : '') + (f.ducts && K.every(function(q){ return q.inDuct; }) ? ', in ducts' : '') + (up ? ', ' + ({ wall: 'against ', pole: 'hung from ', tower: 'hung from ' }[up.mount] || 'on ') + held(up) : '') + '.';
    }
    function design1(){
      var D = f.designs.filter(function(q){ return live.some(function(k){ return P2(k) === q.id; }); });
      if(D.length !== 1) return 'They use ' + R.count(D.length) + ' cable designs.';
      var q = D[0], one = live.length === 1, met = low(q.sigma), each = one ? (many ? 'The cable has ' : 'Its cable has ') : many ? 'Each cable has ' : 'Each of its ' + R.count(live.length) + ' cables has ';
      return q.cores > 1 ? each + R.count(q.cores) + ' ' + met + ' conductors of ' + v(q.area) + ' mm², insulated with ' + ins(q) + '.' : each + (met === 'aluminium' ? 'an ' : 'a ') + met + ' conductor of ' + v(q.area) + ' mm², insulated with ' + ins(q) + '.';
    }
    function P2(k){ return f.circuits.filter(function(c){ return c.ci === k.ci; })[0].design.id; }
    function ins(q){ return low(q.ins); }
    function question(){
      var n = find.length + stuck.length, each = !many ? 'the circuit' : !given.length || !n ? 'each circuit' : n === 1 ? find.concat(stuck)[0].name : R.count(n) + ' of them';
      if(emer) return 'This study asks ' + (st.find === 'time' ? 'how long ' + (many ? 'the circuits' : 'the circuit') + ' can stay overloaded before a conductor passes its emergency limit.' : 'how large an overload ' + (many ? 'the circuits' : 'the circuit') + ' can take for ' + span(st.hours) + ' before a conductor passes its emergency limit.');
      if(sc) return 'This study asks how large a short circuit the ' + (live.length > 1 ? 'cables withstand' : 'cable withstands') + ' for ' + v(st.tsc) + ' s, and ' + (asked ? 'what ' + each + ' can carry in normal service.' : 'how warm ' + (live.length > 1 ? 'they get' : 'it gets') + ' in normal service.');
      if(day) return 'This study asks ' + (find.length || stuck.length ? 'how much ' + each + ' can carry ' + (steady ? 'over a day.' : 'at the peak of a day whose load rises and falls.') : 'how warm ' + (many ? 'they get' : 'it gets') + ' over a day' + (steady ? '.' : ' whose load rises and falls.'));
      var also = f.sup ? ', and what another support would change' : '';
      if(!asked) return 'This study asks how warm ' + (many ? 'they get' : 'it gets') + ' at the load ' + (many ? 'they have' : 'it has') + ' to carry' + also + '.';
      return 'This study asks how much current ' + each + ' can carry' + (given.length ? ', next to ' + (given.length === 1 ? 'one' : R.count(given.length)) + ' whose load is given' : many ? ' when all of them are loaded at once' : '') + also + '.';
    }
    // The cables that were chosen and not given
    function chosen1(){
      var vary = !day && picks.some(function(p){ return p.daily; }) && 'The choice counts the load as it varies over the day, while the temperatures below are for its peak held without end.';
      var none = { cost: 'None that costs less', life: 'None that costs less over its life', diameter: 'None that is smaller', losses: 'None that loses less' };
      if(picks.length > 1) return ['The design leaves the choice of ' + R.count(picks.length) + ' cables open, each to be ' + (uniq(picks.map(function(p){ return p.goal; })).length > 1 ? 'the best for its goal' : 'the ' + picks[0].best) + ' that holds the limits set for it.'].concat(picks.slice(0, 4).map(function(p){ return 'For ' + R.list(p.loads.map(function(l){ return l.name; })) + ' it is ' + p.full + '.'; }), vary || []);
      var p = picks[0]; if(p.n === 1) return ['There was only one cable to choose, ' + p.full + '. It holds every limit set, at ' + (p.priced ? '' : 'about ') + p.cost + ' a metre.', vary]; return ['The cable itself was chosen, ' + (p.list ? 'from a list of ' + R.group(p.n) + '.' : 'out of ' + R.group(p.n) + ' that could be built.'), 'The ' + p.best + ' that holds every limit set is ' + p.full + (p.life ? '. It costs ' : ', at ') + (p.priced ? '' : 'about ') + p.cost + ' a metre' + (p.life ? ' to buy.' : '.'), !p.first && none[p.goal] + ' does.', vary];
    }
    function answer(){
      var out = [];
      if(find.length === 1 && find[0].Ix < 0.5) out.push(It(find[0]) + ' can carry nothing once the heat of what crosses the route is counted.');
      else if(find.length === 1) out.push(It(find[0]) + ' can carry ' + A(find[0].Ix) + (day ? ' at the peak' : ' continuously') + ', or ' + MVA(find[0], find[0].Sx) + (find[0].cross < 1 ? ', once the heat of what crosses the route is counted' : '') + '.');
      else if(find.length){
        if(Math.round(least.Ix) === Math.round(most.Ix)) out.push((find.length === 2 && on.length === 2 ? 'Each of the two' : find.length === on.length ? 'Each of them' : 'Each of the ' + R.count(find.length) + ' whose limit is asked') + ' can carry ' + A(least.Ix) + (day ? ' at the peak' : ' continuously') + (Math.round(least.Sx) === Math.round(most.Sx) ? ', or ' + MVA(least, least.Sx) : '') + '.');
        else if(find.length === 2) out.push(Of(find[0]) + ' can carry ' + A(find[0].Ix) + (day ? ' at the peak' : ' continuously') + ' and ' + find[1].name + ' can carry ' + A(find[1].Ix) + ', both at the same time.');
        else out.push('Loaded together, they can carry from ' + A(least.Ix) + ' (' + least.name + ') to ' + A(most.Ix) + ' (' + most.name + ')' + (day ? ' at the peak' : ' continuously') + '.');
      }
      if(stuck.length) out.push((many ? Of(stuck) : 'The circuit') + ' can carry nothing: ' + (stuck.length > 1 ? 'their cables are' : stuck[0].n > 1 ? 'its cables are' : 'its cable is') + ' over the limit before any current of ' + (stuck.length === 1 ? 'its' : 'their') + ' own flows.');
      if(idle && (f.kind === 'emer' || f.kind === 'day')) out.push('With nothing to carry, there is no ' + (f.kind === 'emer' ? 'overload' : 'daily load') + ' to study.');
      if(find.length && !hurt.length){
        var kinds = uniq(find.map(function(c){ return c.limit.kind + c.limit.T; }));
        if(day) out.push('At its warmest, ' + conOf(hotOf(least)) + ' then touches its limit of ' + v(K[least.hot].lim.c) + ' °C.');
        else if(find.length === 1) out.push('It is stopped there by ' + stops(find[0]) + '.');
        else if(kinds.length === 1) out.push('In each of them it is ' + (kinds[0].charAt(0) === 's' ? 'a jacket' : 'a conductor') + ' that stops the current, at ' + v(find[0].limit.T) + ' °C.');
        else out.push('The one that carries least, ' + least.name + ', is stopped by ' + stops(least) + '.');
      }
      if(given.length && !day){
        var g = given.slice().sort(function(a, b){ return b.over - a.over; })[0], q = hotOf(g);
        if(given.length === 1) out.push((find.length || stuck.length ? (g.I < 0.5 ? 'With no current given for ' : 'At the ' + A(g.I) + ' given for ') + g.name : g.I < 0.5 ? 'With no current in it' : 'At the ' + A(g.I) + ' it carries') + off + (g.n === 1 && !g.multi ? ', its conductor settles at ' : ', its hottest conductor settles at ') + t(g.Tc) + (g.over > 0.05 ? ', which is ' + dT(g.over) + ' over its limit of ' + v(q.lim.c) + ' °C.' : g.over > -0.05 ? ', right at its limit.' : ', ' + dT(g.over) + ' below its limit of ' + v(q.lim.c) + ' °C.'));
        else if(over.length === 1) out.push('At the loads given' + off + ', ' + g.name + ' is over its limit: its hottest conductor settles at ' + t(g.Tc) + ', ' + dT(g.over) + ' too warm. ' + (given.length === 2 ? Of(given.filter(function(c){ return c !== g; })) + ' stays within its own.' : 'The others stay within theirs.'));
        else out.push(over.length ? 'At the loads given' + off + ', ' + (over.length === given.length ? (given.length === 2 ? 'both circuits' : 'all ' + R.count(given.length) + ' circuits') : names(over)) + ' are over their limit. The worst is ' + g.name + ', whose hottest conductor settles at ' + t(g.Tc) + ', ' + dT(g.over) + ' too warm.' : 'At the loads given' + off + ', no conductor passes its limit. The closest to it is in ' + g.name + ', at ' + t(g.Tc) + ', with ' + dT(g.over) + ' to spare.');
      }
      return out;
    }
    function study1(){
      if(day) return day1();
      if(emer) return [emer1()];
      if(sc) return [sc1()];
      if(f.sup) return [sup1()];
      return [];
    }
    function day1(){
      var out = [], F = find.filter(function(c){ return c.M; }), g = given;
      if(F.length){ var a = min(F.map(function(c){ return c.M; })), b = max(F.map(function(c){ return c.M; })), lo = min(F.map(function(c){ return c.mean; })), hi = max(F.map(function(c){ return c.mean; }));
        if(lo > 0.9995) out.push('The load is at its peak all day, so the day allows no more than a constant load.');
        else out.push((hi > 0.9995 ? 'Not all of them are at their peak all day: ' : (F.length > 1 ? 'Their' : 'Its') + ' load is not at the peak all day: ') + (share(lo) === share(hi) ? 'the mean is ' + share(lo) + ' of it.' : 'the mean is between ' + share(lo) + ' and ' + share(hi) + ' of it.'), b < 1.0005 ? 'That adds nothing to what a constant load would allow.' : 'That lets ' + (F.length > 1 ? 'them' : 'it') + ' carry ' + (pc(a - 1, 0) === pc(b - 1, 0) ? pc(b - 1, b < 1.02 ? 1 : 0) : pc(a - 1, 0) + ' to ' + pc(b - 1, 0)) + ' more than at a constant load.'); }
      var way = function(c){ if(c.Tday.hi - c.Tday.lo < 0.1) return ' stays at ' + t(c.Tday.hi) + ' all day, ' + (c.Tday.hi > K[c.hot].lim.c + 0.05 ? 'over' : 'within') + ' its limit of ' + v(K[c.hot].lim.c) + ' °C.'; return ' moves between ' + t(c.Tday.lo) + ' and ' + t(c.Tday.hi) + ' over the day' + (c.Tday.hi > K[c.hot].lim.c + 0.05 ? ', and passes its limit of ' + v(K[c.hot].lim.c) + ' °C.' : ', and stays within its limit of ' + v(K[c.hot].lim.c) + ' °C.'); }, one = function(c){ return A(c.I) + way(c); };
      if(g.length > 1 && uniq(g.map(one)).length === 1) out.push('At a peak of ' + A(g[0].I) + off + ', the hottest conductor of each circuit' + way(g[0]));
      else if(g.length < 3) g.forEach(function(c){ out.push('At a peak of ' + A(c.I) + off + ', the hottest conductor of ' + it(c) + way(c)); });
      else { var w = g.slice().sort(function(a, b){ return (b.Tday.hi - K[b.hot].lim.c) - (a.Tday.hi - K[a.hot].lim.c); })[0]; out.push('The closest to its limit is ' + w.name + ': at a peak of ' + A(w.I) + off + ', its hottest conductor' + way(w)); }
      return out;
    }
    // The conductor an overload is judged by: the first at its limit, or the closest to it where none gets there
    function first(){ var q = f.emer, L = q.one.filter(function(z){ return K[z.i].on; }), top = L.reduce(function(a, b){ return b.T[0] - b.lim > a.T[0] - a.lim ? b : a; }); return late(top) ? top : q.hours !== null ? q.one.filter(function(z){ return z.i === q.who; })[0] : L.reduce(function(a, b){ return b.T[b.T.length - 1] - b.lim > a.T[a.T.length - 1] - a.lim ? b : a; }); }
    function late(z){ return z.T[0] > z.lim + 0.05; }
    function bases(){ return given.length ? (many ? 'their continuous currents' : 'its continuous current') : (many ? 'their ratings' : 'its rating'); }
    function emer1(){
      var q = f.emer, z = first(), w = K[z.i], lim = z.lim, them = many ? 'the circuits' : 'the circuit', before = st.lf0 > 0 ? (warmed ? 'Away from ' + xing + ', after' : 'After') + ' running at ' + v(100 * st.lf0) + '% of ' + bases() + ' long enough to settle, ' : (warmed ? 'Away from ' + xing + ' and starting' : 'Starting') + ' with no load, ';
      if(late(z)) return before + '' + conOf(w) + ' is already at ' + t(z.T[0]) + ', over its emergency limit of ' + v(lim) + ' °C. That leaves no room for an overload.';
      if(q.find === 'time') return before + them + ' can run at ' + v(100 * q.over) + '% ' + (q.hours === null ? 'without end: no conductor reaches its emergency limit within the 60 days followed, and the warmest gets to ' + t(max(q.one.map(function(z){ return max(z.T); }))) + '.' : 'for ' + span(q.hours) + '. ' + T(conOf(w)) + ' then reaches its emergency limit of ' + v(lim) + ' °C.');
      return before + them + (q.over < 0.005 ? ' can carry nothing for ' + span(q.hours) + ' without passing the emergency limit of ' + v(lim) + ' °C.' : ' can run at ' + Math.round(100 * q.over) + '% for ' + span(q.hours) + '. At the end of it ' + conOf(w) + ' is at its emergency limit of ' + v(lim) + ' °C.');
    }
    function kA(x){ return fx(x, 1) + ' kA'; }
    function sc1(){
      var q = f.sc.slice().sort(function(x, y){ return x.con.I - y.con.I; }), a = q[0], n = q.length, S = q.filter(function(z){ return z.sh; }).sort(function(x, y){ return x.sh.I - y.sh.I; }), b = S[0], even = q[n - 1].con.I - a.con.I < 0.05;
      return 'The conductor ' + (n === 1 ? '' : even ? 'of each cable design ' : 'of ' + a.design.name + ', the ' + (n === 2 ? 'weaker of the two' : 'weakest of the ' + R.count(n)) + ' cable designs, ') + 'withstands ' + kA(a.con.I) + ' for ' + v(st.tsc) + ' s, which warms it from ' + v(a.con.T0) + ' to ' + v(a.con.T1) + ' °C. '
        + (!b ? (n > 1 ? 'No cable has a' : live.length > 1 ? 'The cables have no' : 'The cable has no') + ' metal screen or sheath to carry an earth fault.' : n === 1 ? 'The ' + (b.sh.parts.length > 1 ? 'screen and sheath round it withstand ' : low(b.sh.parts[0].name) + ' round it ' + (/s$/.test(b.sh.parts[0].name) ? 'withstand ' : 'withstands ')) + kA(b.sh.I) + ' in the same time.' : (S.length === 1 ? 'Only ' + b.design.name + ' has a screen or sheath, which withstands ' : S[S.length - 1].sh.I - b.sh.I < 0.05 ? 'The screens and sheaths of each withstand ' : 'Of the screens and sheaths, that of ' + b.design.name + ' withstands the least, ') + kA(b.sh.I) + '.');
    }
    function crossing1(){
      var X = f.cross.on, one = X.length === 1; if(!f.cross.cables.length) return '';
      var lead = 'The route has ' + (one ? 'one crossing: ' + X[0].name + '. ' : R.count(X.length) + ' crossings. ');
      if(hurt.length){
        var w = hurt.slice().sort(function(a, b){ return a.cross - b.cross; })[0];
        if(w.cross < 0.0005) return lead + 'There, ' + it(w) + ' is over its limit before it carries any current.';
        return lead + (one ? 'The warmth it brings takes ' : 'The warmth they bring takes ') + pc(1 - w.cross) + ' off the ampacity' + (hurt.length > 1 ? ' of ' + w.name + ', the most of any circuit.' : ': away from ' + (one ? 'it, ' : 'them, ') + it(w) + ' could carry ' + A(w.I) + '.');
      }
      var top = f.cross.cables.slice().sort(function(a, b){ return (b.peak - b.lim) - (a.peak - a.lim); })[0];
      return lead + (top.peak - top.far <= 0.15 ? (one ? 'It warms' : 'They warm') + ' no conductor by as much as 0.2 °C.' : 'There ' + conOf(K[top.i]) + ' rises from ' + t(top.far) + ' to ' + t(top.peak) + (top.peak > top.lim + 0.05 ? ', over its limit of ' + v(top.lim) + ' °C.' : '.'));
    }
    // Of how the rise to the hottest conductor divides between a cable and what is round it, the least and the most of any circuit
    function shares(){
      var L = on.filter(function(c){ var q = hotOf(c); return q.Tc - f.amb > 1 && q.Tj - f.amb > 0; }); if(on.length < 2 || L.length < on.length) return null;
      var of = function(c){ var q = hotOf(c); return (r1(q.Tj) - f.amb) / (r1(q.Tc) - f.amb); }; L.sort(function(a, b){ return of(a) - of(b); }); var a = L[0], b = L[L.length - 1];
      return { a: a, b: b, lo: of(a), hi: of(b), even: share(of(a)) === share(of(b)), out: on.filter(function(c){ return L.indexOf(c) >= 0 && of(c) > 0.5; }) };
    }
    function heat1(){
      var L = f.loss, rise = hot.Tc - f.amb, out = hot.Tj - f.amb, a = [], rises = shares();
      if(!(L.all > 0.05)) return [live.length > 1 ? 'The cables give off next to no heat.' : 'The cable gives off next to no heat.'];
      if(!(L.con > 0)) return ['Without a load ' + (live.length > 1 ? 'the cables still give off ' : 'the cable still gives off ') + watt(L.all) + ' of heat for each metre of route, in the insulation.'];
      a.push((day ? T(still) + ' ' : emer ? 'At ' + (given.length ? 'the continuous current ' : 'the continuous rating ') : sc ? 'In normal service ' : hurt.length ? 'At the current' + (on.length > 1 ? 's' : '') + ' possible ' : given.length > 1 ? 'At these loads ' : 'At this load ') + (hurt.length ? 'away from ' + xing + ' ' : '') + (live.length > 1 ? 'the cables give off ' : 'the cable gives off ') + watt(L.all) + ' of heat for each metre of route, ' + part(L.con / L.all) + ' of it in the conductors.');
      if(rises) { if(rises.lo > 0) a.push('Of the rise from the ' + round1() + ' to the hottest conductor of each circuit, ' + (rises.even ? share(rises.hi) : share(rises.lo) + ' (' + rises.a.name + ') to ' + share(rises.hi) + ' (' + rises.b.name + ')') + ' lies outside the cable' + (rises.lo > 0.5 ? ', so the surroundings matter more to every one of them than its own layers.' : rises.hi < 0.5 ? '. The rest is taken up by its own layers.' : '. ' + Of(rises.out) + (rises.out.length > 1 ? ' owe' : ' owes') + ' more to the surroundings than to ' + (rises.out.length > 1 ? 'their' : 'its') + ' own layers.')); }
      else if(rise > 1 && out > 0) a.push('Of the ' + whole(rise) + ' between the ' + round1() + ' and ' + warmest + ', ' + (out < 0.95 ? 'less than 1 °C' : whole(out)) + ' lies outside the cable' + (out / rise > 0.5 ? ', so its surroundings matter more to the result than its own layers.' : '. The rest is taken up by its own layers.'));
      if(takes) a.push(T(itself) + ' of ' + low(up.of) + (up.mount === 'bracket' ? ' take ' : ' takes ') + 'another ' + watt(up.W) + ' for each metre of route from the magnetic field.');
      if(f.dried) a.push('The soil next to the ' + cabs + ' passes ' + v(s.tCrit) + ' °C and dries out, which makes it harder for the heat to leave.');
      return a;
    }
    function watt(x){ return (x >= 99.5 ? R.group(Math.round(x)) : fx(x, 1).replace(/\.0$/, '')) + ' W'; }
    function round1(){ return airy ? 'air' : sea ? 'sea' : 'soil'; }
    // What the standard has no formula for, in this run
    function out1(){ var far = 'the exact positions, using their mean spacing', s = f.std.skip.filter(function(q){ return q !== far; }); return s.length < f.std.skip.length ? s.concat('the exact positions of the cables, for which they take the mean spacing') : s; }
    function less(){ return f.std.skip.length ? ' They leave out ' + R.list(out1()) + '.' : ''; }
    function ratio(c){ return c.I0 / f.std.circuits[c.ci].I - 1; }
    function sound(){ return f.std && f.std.ok ? find.filter(function(c){ return f.std.circuits[c.ci].I > 1.5; }) : []; }
    function beside1(){
      if(f.std && f.std.ok){
        var F = sound(), away = (day ? 'At a constant load' + (hurt.length ? ' and away from ' + xing : '') + ', the' : hurt.length ? 'Away from ' + xing + ', the' : 'The') + ' formulas of IEC 60287 ';
        if(F.length === 1){ var x = ratio(F[0]); return away + 'give ' + A(f.std.circuits[F[0].ci].I) + (many ? ' for ' + F[0].name : '') + '. The finite element result' + (day || hurt.length ? ', ' + A(F[0].I0) + ',' : '') + ' is ' + (Math.abs(x) < 0.0005 ? 'the same.' : pc(x) + (x > 0 ? ' higher.' : ' lower.')) + less(); }
        if(F.length > 1){ var r = F.map(ratio), a = min(r), b = max(r), far = max(r.map(Math.abs)); return away + (far < 0.0005 ? 'agree with the finite element results for every ' + (given.length ? 'ampacity asked.' : 'circuit.') : (far < 0.0495 ? 'agree with the finite element results to within ' + pc(far) + ' for every ' + (given.length ? 'ampacity asked' : 'circuit') : 'differ from the finite element results by up to ' + pc(far)) + (a >= 0 ? ', and are the lower of the two.' : b <= 0 ? ', and are the higher of the two.' : '.')) + less(); }
        if(!asked && !day){ var q = f.std.cables[hot.i], e = r1(hot.Tc) - r1(q.Tc); return 'The formulas of IEC 60287 put ' + warmest + ' at ' + t(q.Tc) + (Math.abs(e) < 0.05 ? ' as well.' : ', ' + dT(e) + (e > 0 ? ' cooler' : ' warmer') + ' than the finite element result.') + less(); }
        return '';
      }
      if(f.sea){ var S = f.sea.filter(function(q){ return q.ok; }); if(S.length > 1 && find.length){ var c = least, I = S.map(function(q){ return q.circuits[c.ci].I; }), lo = min(I), hi = max(I); return 'IEC 60287 has no formula for a cable that is not fully buried. ' + T(some(S.length, 'published formula')) + ' for such cables ' + (Math.round(lo) === Math.round(hi) ? 'give ' + A(lo) : 'give between ' + A(lo) + ' and ' + A(hi)) + (many ? ' for ' + c.name : '') + ', against ' + A(c.I0) + ' here.'; } }
      return '';
    }

    /* 2 */
    d.section('Methodology');
    d.p('The study works on a cross-section of the installation, one metre of route long, in which nothing changes along the cables.', ac ? 'Two fields are solved on it with the finite element method: a magnetic one, which gives the losses, and a thermal one, which carries their heat to the surroundings.' : 'The heat of the conductors is followed through it to the surroundings with the finite element method.');
    d.h('Losses');
    if(ac){
      d.p((dc ? 'In the AC circuits, the' : 'The') + ' currents set up a magnetic field that drives further currents in every conductor, screen, sheath and armour near it. The field and all of these currents are found together:');
      d.math('field');
      d.where([['A', 'magnetic vector potential along the cable (Wb/m)'], ['nu', 'magnetic reluctivity of the material (m/H)'], ['sigma', 'electrical conductivity at the metal’s own temperature (S/m)'], ['E', 'voltage drop for each metre of the metal part (V/m)'], ['omega', 'angular frequency (rad/s)']]);
      d.p('The heat that arises in a metal part follows from the density of its current. Skin effect, proximity effect and the losses in screens and sheaths are all part of it:');
      d.math('loss');
      d.where([['W', 'loss for each metre of the part (W/m)'], ['J', 'current density (A/m²)'], ['S', 'cross-section of the part (m²)']]);
      var B = uniq(on.filter(function(c){ return !c.dc && c.cables[0].sh.length; }).map(function(c){ return c.bond; }));
      d.p(B.indexOf('both') >= 0 && 'Screens and sheaths bonded at both ends share one voltage, with a net current of zero between them, so currents circulate through them.', B.indexOf('single') >= 0 && 'A screen or sheath bonded at a single point has no net current, so only the eddy currents within it are left.', B.indexOf('cross') >= 0 && 'Cross-bonding joins the sheath of each phase to that of the next at every section, so the voltages along three equal sections cancel and no current circulates. Unequal sections leave a remainder, which drives one.',
        f.designs.some(function(q){ return !q.dc && q.ownK && (q.p.ks < 1 || q.p.kp < 1); }) && 'Conductors built to weaken the skin and proximity effects count with the factors that IEC 60287-1-1 gives for them {ref:i11}.',
        iecArm() && 'The steel armour of a cable with several cores is the exception. Its loss follows IEC 60287-1-1 {ref:i11}, because a flat section cannot show the twist of its wires.');
      if(live.some(function(q){ return q.Wd > 0; })){
        d.p('The insulation of an AC cable warms as well, whether or not a current flows:');
        d.math('diel');
        d.where([['Wd', 'dielectric loss of one core (W/m)'], ['C', 'capacitance (F/m)'], ['U0', 'voltage between conductor and screen (V)'], ['tan', 'loss factor of the insulation']]);
      }
    }
    if(dc){
      d.p((ac ? 'In the DC circuits, a' : 'A') + ' steady current drives none in the sheath or the armour. The heat of a DC cable arises in its conductor alone:');
      d.math('joule');
      d.where([['Wc', 'loss of the conductor (W/m)'], ['I', 'current (A)'], ['R', 'DC resistance at the conductor’s own temperature (Ω/m)']]);
    }
    if(up && (up.parts.length || f.sup)){
      var beside = f.sup || up.mount === 'free' || up.mount === 'perf' || up.mount === 'tray', acrossIt = f.sup || up.mount !== 'perf' && up.mount !== 'tray', lots = f.sup || up.mount === 'free' || up.mount === 'bracket';
      d.p(beside && (f.sup ? 'The side rails of a metal ladder and the sheet of a metal tray are' : up.mount === 'free' ? 'The side rails of the ladder are' : 'The sheet of the tray is') + ' part of the section, so the currents in them are found with those of the cables.',
        acrossIt && (f.sup ? 'Rungs, brackets and cross-arms run' : up.mount === 'free' ? 'The rungs run' : up.mount === 'bracket' ? 'The brackets run' : 'The cross-arm runs') + ' across the route, which a flat section cannot hold. ' + (lots ? 'Their' : 'Its') + ' loss is worked out from the field where ' + (lots ? 'they stand' : 'it stands') + ': the part of it along the member magnetises it, and the part through its flat side drives eddy currents in the sheet.');
    }
    d.h('Heat');
    d.p('The losses are the heat sources of the thermal field:');
    d.math('heat');
    d.where([['T', 'temperature (°C)'], ['k', 'thermal conductivity, the inverse of the resistivity (W/m·K)'], ['q', 'heat given off in each cubic metre (W/m³)']]);
    var openAir = live.some(function(q){ return airy || (!sea && q.d < 0 && !q.inDuct); }), wet = sea && f.film, room = tun || f.ducts || f.air.length;
    d.p((f.type === 'buried' || tun) && f.buried && (s.surf === 'iso' ? 'The surface of the ground is held at the temperature of the soil, ' + v(s.tSoil) + ' °C.' : 'The surface of the ground gives its heat to air of ' + v(s.tAir) + ' °C, with ' + v(s.hSurf) + ' W/m²K.'), sea && 'The surface of the seabed is held at the temperature of the sea, ' + v(s.tSea) + ' °C.',
      s.dry && !sea && !airy && 'Soil that passes ' + v(s.tCrit) + ' °C dries out: its thermal resistivity there goes from ' + v(s.rho) + ' to ' + v(s.rhoDry) + ' K·m/W.',
      f.ducts && live.some(function(q){ return q.inDuct; }) && f.air.length && 'The air in a duct takes heat from the cable to the wall by the constants of IEC 60287-2-1 {ref:i21}.');
    if(openAir || wet || tun){
      d.p('A surface in ' + (sea ? 'water' : 'air') + ' gives its heat away through a film:');
      d.math('film');
      d.where([['qs', 'heat leaving each square metre of the surface (W/m²)'], ['h', 'heat transfer coefficient (W/m²K)'], ['TsTa', 'temperatures of the surface and of the ' + (sea ? 'water' : 'air') + ' (°C)']]);
      if(!sea) d.p('In still air the coefficient follows IEC 60287-2-1 {ref:i21} and covers convection and radiation together.', openAir && s.wind > 0 && 'With wind across the cable it follows the correlation of Churchill and Bernstein, with radiation added.', openAir && s.solar > 0 && 'The sun adds the share of its radiation that the jacket absorbs.',
        up && (up.mount === 'tray' || f.sup) && 'On a tray with no openings no air rises past the cables, and IEC 60364-5-52 rates them as if they were fixed to a wall {ref:i364}. The coefficient here is then that of a cable on a wall, and half of what the tray itself warms comes back to them.', up && (up.mount === 'perf' || f.sup) && 'A tray counts as perforated from ' + 100 * up.holes + '% of openings, and cables on it are then rated as in free air {ref:i364}.');
      else {
        d.p('For a cable in water the coefficient is the larger of two: one for the current that passes it, by the correlation of Churchill and Bernstein, and one for the flow that its own warmth sets up, by that of Churchill and Chu:');
        d.math('water');
        d.where([['kw', 'thermal conductivity of the water (W/m·K)'], ['De', 'outer diameter of the cable (m)'], ['Nu', 'Nusselt numbers of the forced and the natural flow']]);
      }
    }
    if(tun && f.air.some(function(a){ return a.tunnel; })) d.p('The air of the tunnel has one temperature across the section.', s.tun.v > 0 ? 'It enters at ' + v(s.tun.tin) + ' °C, moves at ' + v(s.tun.v) + ' m/s and warms on its way through ' + v(s.tun.L) + ' m of tunnel. The section studied is at the outlet, where it is warmest.' : 'It does not move, so its heat leaves through the lining.');
    if(asked){
      d.h('Current rating');
      d.p('The ampacity is the current at which the first ' + (live.some(function(q){ return q.lim.s; }) ? 'conductor or jacket' : 'conductor') + ' of a circuit reaches its limit:');
      d.math('rating');
      d.where([['I', 'ampacity of the circuit (A)'], ['Tmax', 'limit of the conductor in cable i (°C)'], ['T0', 'its temperature when the circuit carries no current and all else is in place (°C)'], ['r', 'its rise for each ampere squared (K/A²)']]);
      d.p('Resistance grows with temperature, and temperature with the losses, so currents, losses and temperatures are found together until they agree.', many && find.length + stuck.length > 1 && 'Every circuit is brought to its limit at the same time, each warming the others.');
    } else d.p('The currents are given. Resistance grows with temperature, and temperature with the losses, so the two are found together until they agree.');
    if(day){
      d.h('The daily cycle');
      d.p('The same day is repeated until each is as warm as the one before. The losses follow the load hour by hour, with the resistance at the temperature of the hour, and the thermal field takes the heat that cables and soil store into account.', find.length && 'The current of a circuit is scaled until its hottest moment touches the limit, which gives its cyclic rating factor:');
      if(find.length){ d.math('day'); d.where([['M', 'cyclic rating factor'], ['Id', 'current at the peak of the day (A)'], ['I', 'ampacity at a constant load (A)']]); }
    }
    if(emer){
      d.h('The overload');
      d.p('The rise of each conductor is followed in time from the moment the losses change. As in IEC 60853-2 {ref:i853}, the overload counts with the resistance at the emergency limit:');
      d.math('emer');
      d.where([['T', 'temperature of the conductor (°C)'], ['Tb', 'its temperature before the overload (°C)'], ['kk', 'overload, and load before it, as shares of the ' + (given.length ? 'continuous current' : 'rating')], ['Reb', 'resistance at the emergency limit, and before the overload (Ω/m)'], ['R', 'resistance at the ' + (given.length ? 'continuous current' : 'rating') + ' (Ω/m)'], ['Theta', 'rise after a time t, when the losses at the ' + (given.length ? 'continuous current' : 'rating') + ' are switched on (K)']]);
    }
    if(sc){
      d.h('The short circuit');
      d.p('A fault is too short for much heat to leave the metal. IEC 60949 {ref:i949} gives the current that warms it from its first to its final temperature, with a factor for the heat that does leave:');
      d.math('short');
      d.where([['I', 'short-circuit current (A)'], ['eps', 'factor for the heat that leaves during the fault'], ['K', 'constant of the metal'], ['S', 'cross-section of the metal (mm²)'], ['t', 'duration (s)'], ['theta', 'temperatures at the start and at the end (°C)'], ['beta', 'reciprocal of the temperature coefficient of resistance at 0 °C (K)']]);
    }
    if(crossed && f.cross.cables.length){
      d.h('Crossings');
      d.p('What crosses the route warms it over a short stretch, and the conductor carries part of that heat away along itself. The temperature along the cable follows from the balance of each metre, after IEC 60287-3-3 {ref:i33}:');
      d.math('cross');
      d.where([['z', 'distance along the route (m)'], ['T', 'temperature of the conductor (°C)'], ['RL', 'thermal resistance along the conductor (K/W·m)'], ['Rt', 'thermal resistance from the conductor to its surroundings (K·m/W)'], ['Ta', 'temperature of the surroundings (°C)'], ['Tu', 'warming of the ' + (sea ? 'seabed' : 'soil') + ' by what crosses (K)'], ['W', 'loss of the conductor (W/m)']]);
    }
    var sigmaDC = f.eHot !== undefined && live.some(function(q){ return q.dc && q.el; });
    if(f.eHot !== undefined){
      d.h('Electric field');
      d.p(ac && (dc ? 'In an AC cable the' : 'The') + ' field in the insulation follows from the shape of the core and the permittivity of its layers.', sigmaDC && (ac ? 'In a DC cable it follows from their conductivity instead' : 'The field in the insulation of a DC cable follows from its conductivity') + ', which rises with the temperature and with the field itself:');
      if(sigmaDC){ d.math('sigma'); d.where([['sigma', 'conductivity of the insulation (S/m)'], ['sig0', 'its value at 0 °C with no field (S/m)'], ['T', 'temperature (°C)'], ['E', 'electric field (kV/mm)'], ['a', 'rise with temperature (1/K)'], ['b', 'rise with the field (mm/kV)']]); d.p('Loading the cable therefore moves the field outwards.'); }
    }
    var ways = f.sea ? f.sea.filter(function(q){ return q.ok; }) : [], bare = f.std && f.std.ok ? f.std.cables : null;
    if(bare || ways.length){
      d.h(sea ? 'The published formulas' : 'IEC 60287');
      d.p('The same installation is worked out a second time by ' + (bare ? 'the formulas of IEC 60287 {ref:i11,i21}, which stand' : 'published formulas, which stand') + ' beside the finite element result as a check.', 'They follow the heat from the conductor outwards through one thermal resistance after another:');
      if(ac){ d.math('iec'); d.where([['dth', 'temperature rise of the conductor (K)'], ['dthx', 'warming by the other cables and by external heat (K)'], ['I', 'current (A)'], ['R', 'AC resistance of the conductor (Ω/m)'], ['Wd', 'dielectric loss (W/m)'], ['n', 'conductors in the cable that carry current'], ['l1', 'sheath and armour losses, as shares of the conductor losses'], ['T1', 'thermal resistance between conductor and sheath (K·m/W)'], ['T2', 'thermal resistance between sheath and armour (K·m/W)'], ['T3', 'thermal resistance of the jacket (K·m/W)'], ['T4', 'thermal resistance outside the cable (K·m/W)']]); }
      else { d.math('iecdc'); d.where([['dth', 'temperature rise of the conductor (K)'], ['dthx', 'warming by the other cables and by external heat (K)'], ['I', 'current (A)'], ['R', 'DC resistance of the conductor (Ω/m)'], ['n', 'conductors in the cable that carry current'], ['T1', 'thermal resistance between conductor and sheath (K·m/W)'], ['T2', 'thermal resistance between sheath and armour (K·m/W)'], ['T3', 'thermal resistance of the jacket (K·m/W)'], ['T4', 'thermal resistance outside the cable (K·m/W)']]); }
      if(bare && !sea && f.parts.some(function(p){ return (p.type === 'fill' || p.type === 'bank') && p.rho !== s.rho && Math.max(p.w, p.h) > 3 * Math.min(p.w, p.h) && live.some(function(q){ return Math.abs(q.x - p.x) < p.w / 2 && Math.abs(q.d - p.d) < p.h / 2; }); }))
        d.p('The formula of the standard for a block of another resistivity round the cables ends where one side is three times the other. Past that, as here, the heat that crosses the sides of the block is solved instead.');
      if(ways.length > 1) d.p((bare ? 'For the way from the jacket to the sea, four more formulas are set beside that of the standard: ' : 'IEC 60287 has no formula for a cable that is not fully buried. For the way from the jacket to the sea there are four others: ') + 'Carslaw and Jaeger, Morud and Simonsen {ref:ms}, Ovuworie, and the one of the conference paper OTC 23033 {ref:ohtc}. The layers inside the cable follow IEC 60287 in all of them' + (bare ? '.' : ' {ref:i11,i21}.'));
    }

    if(picks.length) choiceM();
    function choiceM(){
      var lists = picks.filter(function(p){ return p.list; }), made = picks.filter(function(p){ return !p.list; }), one = picks.length === 1, by = uniq(picks.map(function(p){ return p.by; }));
      d.h('Choice of the ' + (one ? 'cable' : 'cables'));
      if(lists.length) d.p('Each row of ' + (lists.length > 1 ? 'a' : 'the') + ' list was turned into a cable, layer by layer, from the figures it gives. Where it leaves a layer out, a usual thickness took its place, and where it gives the overall diameter, the layers around the insulation were fitted to it.');
      uniq(made.map(function(p){ return p.make.key; })).forEach(function(key, i, all){
        var own = made.filter(function(p){ return p.make.key === key; }), p = own[0], k = p.make, how = [k.ins === 'std' ? 'the insulation has the thickness that IEC 60502-2 {ref:i502} gives for the voltage' : k.ins && 'the insulation holds the electric stress at ' + v(k.ins[0]) + ' kV/mm at the conductor screen and at ' + v(k.ins[1]) + ' kV/mm at the insulation screen', k.screens.length && (k.fault ? (k.keeps ? 'every screen or sheath but the one kept' : 'the screen or sheath') + ' is large enough for ' + v(k.fault[0]) + ' kA during ' + v(k.fault[1]) + ' s' : (k.keeps ? 'every screen or sheath but the one kept' : 'the screen or sheath') + ' is the thinnest of its kind'), k.jacket && 'the jacket is 0.035 times the diameter under it and 1 mm more, and at the least ' + (p.U > 36 ? '2.5' : '1.8') + ' mm'].filter(Boolean);
        var or = function(l){ return l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' or ' + l[l.length - 1]; }, one1 = k.sizes[0] === k.sizes[1], over = [k.metals.length > 1 && 'metal (' + or(k.metals) + ')', !one1 && 'size (' + R.group(k.sizes[0]) + ' to ' + R.group(k.sizes[1]) + ' mm²)', k.screens.length > 1 && 'screen (' + or(k.screens) + ')'].filter(Boolean), fixed = [(k.metals.length < 2 || one1) && R.an((k.metals.length < 2 ? k.metals[0] + ' ' : '') + 'conductor') + (one1 ? ' of ' + R.group(k.sizes[0]) + ' mm²' : ''), k.screens.length === 1 && (/wires$/.test(k.screens[0]) ? k.screens[0] : R.an(k.screens[0]))].filter(Boolean);
        d.p((all.length > 1 || lists.length ? 'For ' + R.list(own.map(function(q){ return q.name; })) + ', the' : 'The') + ' cable ' + k.from + ' gave the layers to start from. ' + (over.length ? 'Every ' + (over.length > 1 ? 'combination of ' + over.slice(0, -1).join(', ') + ' and ' : '') + over[over.length - 1] + (fixed.length ? ', with ' + R.list(fixed) + ',' : '') + ' was made into a cable, ' + R.group(p.n) + ' in all.' : 'One cable was made of it, with ' + R.list(fixed) + '.'), how.length && (p.n > 1 ? 'In each of them ' : 'In it ') + R.list(how) + '.');
      });
      var F = by.map(function(b){ return b === 'ms' ? 'the formula for a cylinder partly buried in the seabed' : b === 'air' ? 'the formulas of IEC 60287 for open air' : 'the formulas of IEC 60287'; });
      var cite = ' {ref:' + uniq([].concat.apply([], by.map(function(b){ return b === 'ms' ? ['ms'] : ['i11', 'i21']; }))).join() + '}';
      if(picks.every(function(p){ return p.n === 1; })) d.p('It was rated at the loads given by ' + R.list(F) + cite + ', and then solved in full with the method above.'); else d.p('Every cable was then rated at the loads given by ' + R.list(F) + cite + ', and those that break a limit were set aside. The rest were put in the order of the goal, and the first that should pass was solved in full with the method above. One that failed there gave way to the next, until a cable had passed and nothing ahead of it still could.');
      var life = picks.filter(function(p){ return p.life; })[0]; if(life) d.p('The lifetime cost adds the losses to the cost of the cable. They are priced at ' + (life.cur === 'USD' ? 'US$' : life.cur + ' ') + v(life.life.price) + ' per kWh over ' + R.group(life.life.years) + (life.life.years === 1 ? ' year' : ' years') + ' and brought to today at ' + v(+(100 * life.life.rate).toFixed(3)) + '% a year. The losses that follow the current count at ' + v(life.life.llf) + ' of those at the load given, and those of the insulation in full.');
    }

    /* 3 */
    d.section('Assumptions');
    var tpl = f.designs.filter(function(q){ return q.tpl; }), hotSoil = f.type === 'buried' && !s.dry && f.buried ? max(live.filter(function(q){ return q.d > 0; }).map(function(q){ return q.Tj; }).concat(-99)) : -99;
    d.bullets([
      tpl.length && (tpl.length === f.designs.length && tpl.length === 1 ? 'The cable is a typical design of its size and voltage, not the product of one maker.' : tpl.length === f.designs.length ? 'The cables are typical designs of their size and voltage, not the products of one maker.' : (tpl.length === 1 ? 'The cable ' : 'The cables ') + R.list(tpl.map(function(q){ return q.name; })) + (tpl.length === 1 ? ' is a typical design, not the product of one maker.' : ' are typical designs, not the products of one maker.')),
      picks.length && (function(){ var own = picks.filter(function(p){ return p.priced; }).length, r = picks[0].rates, each = function(x){ return 'US$' + (Math.round(x * 100 + 1e-6) / 100).toFixed(2); }, alone = ' the cable alone, without its laying, joints or terminations.'; return own === picks.length ? 'The costs are the prices in the list. They cover' + alone : (own ? 'Where no price was given, a cable' : 'A cable') + ' is taken to cost ' + R.count(picks[0].times) + ' times its materials, with copper at ' + each(r.cu) + ', aluminium at ' + each(r.al) + ' and lead at ' + each(r.pb) + ' a kilogram, prices of 18 December 2026. That covers' + alone; })(),
      picks.some(function(p){ return p.foil; }) && 'An aluminium foil of ' + v(picks.filter(function(p){ return p.foil; })[0].foil) + ' mm lies over the screen wires' + (picks.length > 1 ? ' of ' + R.list(picks.filter(function(p){ return p.foil; }).map(function(p){ return p.name; })) : '') + (picks.some(function(p){ return p.foil && p.list; }) ? ', as is usual above 36 kV. The list names none.' : ', as is usual above 36 kV.') + ' It counts in the losses and not in the fault.',
      !day && !emer && (picks.some(function(p){ return p.daily; }) ? 'The choice of the cable takes the load as it varies over the day. All else takes its peak as constant, and lasting until the temperatures no longer change.' : 'The load is constant and has lasted until the temperatures no longer change.'),
      find.length + stuck.length > 1 && 'Every circuit whose ampacity is asked runs at its limit at the same time. With one of them lightly loaded, the others could carry more.',
      f.off.length && (f.off.length === 1 ? Of(f.off) + ' is out of service. It carries no current, and its cables only stand in the way of the heat.' : Of(f.off) + ' are out of service. They carry no current, and their cables only stand in the way of the heat.'),
      'The route is straight and the section is the same along it' + (crossed ? ', apart from what crosses it' : '') + '. Joints, terminations and bends are not modelled.',
      f.type === 'buried' && f.buried && !f.layers.length && !s.dry && 'The soil has the same thermal resistivity everywhere, ' + v(s.rho) + ' K·m/W' + (f.parts.some(function(p){ return p.type === 'fill' || p.type === 'bank'; }) ? ', outside the ' + R.list(uniq(f.parts.filter(function(p){ return p.type === 'fill' || p.type === 'bank'; }).map(function(p){ return low(p.kind); }))) : '') + (hotSoil > 50 ? '. It keeps it although the jacket reaches ' + t(hotSoil) + (day ? ' ' + still : '') + ', where soil beside a cable can dry out.' : '.'),
      s.dry && !sea && !airy && 'Moisture does not move through the soil. A place is dry or moist by its temperature alone' + (day || emer ? ', and the dry zone stays as it is at ' + (day ? (asked ? 'a constant load.' : 'the peak load.') : 'the ' + (given.length ? 'continuous current.' : 'rating.')) : '.'),
      (f.type === 'buried' || tun) && f.buried && s.surf === 'iso' && 'The ground surface stays at ' + v(s.tSoil) + ' °C whatever the ' + (K.length > 1 ? 'cables give off.' : 'cable gives off.'),
      sea && 'The sea holds the seabed at ' + v(s.tSea) + ' °C, and the seabed has the same thermal resistivity everywhere, ' + v(s.rhoSea) + ' K·m/W.',
      wet && (f.film.still ? 'The sea takes ' + Math.round(f.film.h) + ' W/m²K from the ' + cabs + ', by the flow that ' + (K.length > 1 ? 'their' : 'its') + ' own warmth sets up. ' + (s.water > 0 ? 'The current of ' + v(s.water) + ' m/s is too slow to take more.' : 'The water itself is still.') : 'The sea passes the ' + cabs + ' at ' + v(s.water) + ' m/s and takes ' + Math.round(f.film.h) + ' W/m²K from ' + (K.length > 1 ? 'them.' : 'it.')),
      openAir && (s.wind > 0 ? 'A wind of ' + v(s.wind) + ' m/s blows across the ' + cabs + ', ' : 'The air round the ' + cabs + ' is still, ') + (s.solar > 0 ? 'with ' + v(s.solar) + ' W/m² of sun on ' + (K.length > 1 ? 'them.' : 'it.') : 'with no sun on ' + (K.length > 1 ? 'them.' : 'it.')),
      up && !f.sup && up.mat === 'grp' && T(itself) + (up.mount === 'bracket' ? ' are' : ' is') + ' of glass fibre or wood, in which the magnetic field causes no loss.',
      up && !up.bare && up.shut && T(itself) + ' has no room for its metal between the cables, so its loss is left out.',
      up && (f.sup || !up.bare && !up.shut && up.mount === 'free') && 'The two side rails of a metal ladder are joined to each other at both ends, so a current can circulate in them.',
      up && (f.sup || !up.bare && up.mount === 'perf') && 'A perforated tray is ' + 100 * up.holes + '% open, and its sheet conducts and magnetises less in proportion.',
      up && (f.sup || !up.bare && up.mount !== 'perf' && up.mount !== 'tray') && 'The heat of ' + (f.sup ? 'rungs, brackets and cross-arms' : up.mount === 'free' ? 'the rungs' : itself) + ' leaves to the air and does not warm the cables.',
      up && (f.sup || up.mat === 'steel') && 'The steel has a relative permeability of ' + v(s.sup.mu) + ', however strong the field.',
      f.sup && 'Only the support changes in the comparison. The cables stay where they are, in the same air.',
      live.some(function(q){ return q.multi && !q.dc; }) && f.designs.some(function(q){ return q.cores > 1 && !q.dc && (q.armour === 'steel' || q.armour === 'tape') && q.armLoss === 'fem'; }) && 'The armour loss is that of the field, which counts the wires as untwisted and can come out high.',
      given.length > 0 && 'The load given is carried whether or not the limit allows it.',
      day && 'The load has the same shape every day, so the soil has warmed all it will.',
      emer && 'All circuits in service are overloaded together, by the same share.',
      sc && 'The fault starts from ' + (st.ti === null || st.ti === undefined ? 'the continuous limit of the conductor, the warmest it is in normal service.' : v(st.ti) + ' °C in the conductor.'),
      crossed && f.cross.cables.length && T(xing) + (xs ? ' are' : ' is') + ' worked out in ' + (sea ? 'a seabed' : 'soil') + ' of ' + v(sea ? s.rhoSea : s.rho) + ' K·m/W throughout' + (f.layers.length || f.parts.some(function(p){ return p.type === 'fill' || p.type === 'bank'; }) ? ', without the ' + R.list([f.layers.length && 'soil layers'].concat(uniq(f.parts.filter(function(p){ return p.type === 'fill' || p.type === 'bank'; }).map(function(p){ return low(p.kind); }))).filter(Boolean)) + '.' : '.'),
      crossed && f.cross.cables.length < live.length && (function(){ var out = live.filter(function(q){ return !f.cross.cables.some(function(z){ return z.i === q.i; }); }), bare = out.some(function(q){ return q.I > 0.5; }); return f.cross.cables.length ? 'Cables ' + (bare ? 'that are not fully below the surface' : 'without a current') + ' are left out of the crossing.' : 'What crosses the route is left out, because ' + (bare ? 'no cable lies fully below the surface.' : 'no current flows.'); })(),
      f.unsettled && 'The temperatures had not come fully to rest when this run ended, so its figures can still move a little.'
    ]);

    /* 4 */
    d.section('Input Data');
    var multiD = f.designs.length > 1, by228 = f.designs.filter(function(q){ return q.by228; }), ohm = function(q){ return String(+q.r20.toPrecision(4)); };
    if(multiD) designsI();
    f.designs.forEach(function(q, i){
      var key = 'cab' + i, dry = q.dc;
      d.h(multiD ? 'Cable ' + (i + 1) + (q.name === 'Cable ' + (i + 1) ? '' : ': ' + q.name) : 'The cable');
      d.p('{fig:' + key + '} shows ' + (multiD ? 'the cable' : q.name) + (f.solid ? ' with each layer cut back to show the next, and {tab:' : ' in section, and {tab:') + key + '} lists its layers from the centre outwards.');
      d.fig(key, P.cables[i], (f.solid ? 'Construction of ' : 'Section of ') + (multiD ? q.name : 'the cable'));
      d.table(key, { caption: 'Layers of ' + (multiD ? q.name : 'the cable'), cols: [{ head: 'No.', left: true, w: 16 }, { head: 'Layer', left: true, wrap: true, w: 88 }, { head: 'Material', left: true, wrap: true, w: 142 }, { head: 'Thickness\n(mm)', w: 40 }, { head: 'Outer\ndiameter\n(mm)', w: 36 }, { head: 'Thermal\nresistivity\n(K·m/W)', w: 41 }, { head: 'DC resistance\nat 20 °C\n(Ω/km)', w: 56 }],
        rows: q.rows.map(function(r, j){ return [String(j + 1), r.name, r.of || (r.key === 'cs' || r.key === 'is' ? 'Semiconducting' : '–'), r.t === null ? '–' : fx(r.t, r.t < 0.995 ? 2 : 1), r.D === null ? '–' : fx(r.D, 1), r.rho === null ? '–' : v(r.rho), r.R === null ? '–' : +r.R.toPrecision(3) < 10 ? String(+r.R.toPrecision(3)) : fx(r.R, 1)]; }),
        note: (q.cores > 1 ? 'The cable has ' + R.count(q.cores) + ' cores' + (q.L.S ? ' shaped as sectors, whose layers have no diameter.' : ', and the layers of a core are given for one of them.') : '') });
      if(!multiD) d.pairs([[dry ? 'Voltage to ground' : 'Rated voltage', v(q.U) + ' kV'], !dry && ['Voltage to ground', fx(q.U0, 1) + ' kV'], ['Outer diameter', fx(q.De, 1) + ' mm'], ['DC resistance of the conductor at 20 °C', ohm(q) + ' Ω/km'],
        !dry && ['Skin and proximity effect factors', v(q.p.ks) + ' and ' + v(q.p.kp)], ['Relative permittivity of the insulation', v(q.p.eps)], !dry && ['Loss factor of the insulation', v(q.p.tan)], !dry && q.C && ['Capacitance', fx(q.C * 1e9, 3) + ' µF/km'],
        dry && ['Conductivity of the insulation at 0 °C', sci(q.p.sig) + ' S/m'], dry && ['Its rise with temperature', v(q.p.sa) + ' 1/K'], dry && ['Its rise with the field', v(q.p.sb) + ' mm/kV'],
        ['Limit of the conductor, continuous', v(q.lim.c) + ' °C'], emer && ['Limit of the conductor, emergency', v(q.lim.e) + ' °C'], sc && ['Limit of the conductor, short circuit', v(q.lim.sc) + ' °C'], q.lim.s && ['Limit of the jacket', v(q.lim.s) + ' °C'], q.lim.E && ['Limit of the electric field', v(q.lim.E) + ' kV/mm']]);
    });
    if(!multiD && by228.length) d.p('The DC resistance is the highest that IEC 60228 allows for a stranded conductor of the size {ref:i228}.');

    d.h('Circuits');
    var anySh = f.circuits.some(function(c){ return !c.dc && c.cables[0].sh.length; }), high = K.every(function(q){ return airy || (!sea && q.d < 0); });
    d.p('{tab:cir} lists the circuits.');
    d.table('cir', { caption: 'Circuits', cols: fit([{ head: 'Circuit', left: true, wrap: true }].concat(multiD ? [{ head: 'Cable\ndesign', w: 28 }] : [], [{ head: 'Cables', w: 26 }, { head: 'Formation', left: true, wrap: true, w: 67 }, { head: 'Closest\ncentres\n(mm)', w: 32 }, { head: (high ? 'Height' : 'Depth') + ' of\ncentre (m)', w: 54 }], anySh ? [{ head: 'Sheath\nbonding', left: true, wrap: true, w: 52 }] : [], [{ head: 'Load', left: true, wrap: true, w: 66 }])),
      rows: f.circuits.map(function(c){ var u = high ? -1 : 1, a = c.top * u, b = c.bot * u, r = function(x){ return v(+x.toFixed(3)); }; return [c.name.replace(/ (\d+)$/, '\u00a0$1')].concat(multiD ? [String(f.designs.findIndex(function(q){ return q.id === c.design.id; }) + 1)] : [], [String(c.n), c.ducted === c.n ? 'In ducts' : c.n === 1 ? 'One cable' : c.multi && c.form !== 'custom' ? 'Side by side' : (c.dc ? FORMD : FORM)[c.form] || 'Custom', c.gap ? fx(c.gap * 1000, 0) : '–', Math.abs(a - b) < 5e-4 ? r(a) : r(Math.min(a, b)) + ' to ' + r(Math.max(a, b))], anySh ? [c.dc || !c.cables[0].sh.length ? '–' : BOND[c.bond]] : [], [!c.on ? 'Out of service' : c.find ? 'Ampacity asked' + (day && on.length < 5 ? ', mean ' + share(c.mean) + ' of the peak' : '') : A(c.I) + (c.load.mode === 'pow' ? ', ' + v(c.load.S) + (c.dc ? ' MW' : ' MVA') : '') + (day ? ' at the peak' + (on.length < 5 ? ', mean ' + share(c.mean) : '') : '')]); }),
      note: f.circuits.filter(function(c){ return !c.dc && c.bond === 'cross' && c.minor && !c.multi && c.cables[0].sh.length; }).map(function(c){ return 'The minor sections of ' + (f.circuits.length > 1 ? c.name : 'the circuit') + ' are ' + R.list(c.minor.map(v)) + ' m long. '; }).join('') + shared() });
    d.p('{fig:layout} shows where the ' + (K.length > 1 ? 'cables lie, and {tab:pos} gives the position of each.' : 'cable lies.'));
    d.fig('layout', P.layout, 'Layout of the installation' + (f.parts.length ? ', with its components' : ''));
    if(K.length > 1){ var N = 60; d.table('pos', { caption: 'Position of each cable', cols: [{ head: 'Cable', left: true, wrap: true }, { head: 'Across the route (m)' }, { head: (high ? 'Height' : 'Depth') + ' of centre (m)' }].concat(sea || airy || !f.ducts ? [] : [{ head: 'In a duct', left: true }]), rows: K.slice(0, N).map(function(q){ return [q.name, fx(q.x, 3), fx(high ? -q.d : q.d, 3)].concat(sea || airy || !f.ducts ? [] : [q.inDuct ? 'Yes' : 'No']); }), note: (K.length > N ? 'The first ' + N + ' of ' + K.length + ' cables are shown. ' : '') + (!high && K.some(function(q){ return q.d < -5e-4; }) ? 'A depth below zero is a height above the ' + ground + '.' : '') }); }

    d.h('Surroundings');
    var KIND = { buried: 'Buried', air: 'In air', tunnel: 'Tunnel', subsea: 'Subsea' };
    d.pairs([['Installation', KIND[f.type]], ac && ['Frequency', v(s.f) + ' Hz'],
      sea && ['Sea temperature', v(s.tSea) + ' °C'], sea && ['Thermal resistivity of the seabed', v(s.rhoSea) + ' K·m/W'], wet && ['Speed of the water', v(s.water) + ' m/s'],
      (f.type === 'buried' || tun) && ['Soil temperature', v(s.tSoil) + ' °C'], (f.type === 'buried' || tun) && ['Thermal resistivity of the soil', v(s.rho) + ' K·m/W'],
      (day || emer) && !airy && ['Heat capacity of the ' + (sea ? 'seabed' : 'soil'), v(sea ? s.cvSea : s.cv) + ' MJ/m³K'],
      s.dry && !sea && !airy && ['Soil dries out above', v(s.tCrit) + ' °C'], s.dry && !sea && !airy && ['Thermal resistivity of dry soil', v(s.rhoDry) + ' K·m/W'],
      (f.type === 'buried' || tun) && ['Ground surface', s.surf === 'iso' ? 'At soil temperature' : 'Cooled by air, ' + v(s.hSurf) + ' W/m²K'],
      (airy || openAir || (!sea && s.surf === 'conv')) && ['Air temperature', v(s.tAir) + ' °C'], openAir && ['Wind', v(s.wind) + ' m/s'], openAir && ['Solar radiation', v(s.solar) + ' W/m²'], openAir && s.solar > 0 && ['Absorptivity of the jacket', v(s.absorb)], openAir && s.wind > 0 && ['Emissivity of the jacket', v(s.emis)], up && ['Support', up.name]].concat(up ? up.say.map(function(q){ return [q[0] === 'Material' ? 'Material of the support' : q[0], typeof q[1] === 'number' ? v(q[1]) + (q[2] ? ' ' + q[2] : '') : q[1]]; }) : [], [
      tun && [s.tun.shape === 'rect' ? 'Tunnel, inside' : 'Tunnel, inside diameter', (s.tun.shape === 'rect' ? v(s.tun.w) + ' × ' + v(s.tun.h) : v(s.tun.w)) + ' m'], tun && ['Depth of its centre', v(s.tun.d) + ' m'], tun && ['Lining', v(s.tun.wall) + ' m of ' + v(s.tun.rho) + ' K·m/W'], tun && ['Air speed in the tunnel', v(s.tun.v) + ' m/s'], tun && s.tun.v > 0 && ['Air at the inlet', v(s.tun.tin) + ' °C'], tun && s.tun.v > 0 && ['Length of the tunnel', v(s.tun.L) + ' m']]));
    if(f.layers.length && !airy && !sea) { d.p('{tab:soil} lists the layers of the soil from the surface down.'); d.table('soil', { caption: 'Soil layers', cols: [{ head: 'From (m)', left: true }, { head: 'Down to (m)' }, { head: 'Thermal resistivity (K·m/W)' }], rows: f.layers.map(function(q, i){ return [i ? v(f.layers[i - 1].d) : '0', v(q.d), v(q.rho)]; }).concat([[v(f.layers[f.layers.length - 1].d), 'below', v(s.rho)]]) }); }
    var detail = function(a){ return R.cap(a.map(function(q){ return typeof q === 'string' ? low(q) : low(q[0]) + ' ' + (typeof q[1] === 'number' ? v(q[1]) + (q[2] ? (q[2] === '°' ? '°' : ' ' + q[2]) : '') : low(q[1])); }).join(', ')); };
    if(f.parts.length) { d.p('{tab:parts} lists what else ' + (airy ? 'stands' : 'lies') + ' in the section.'); d.table('parts', { caption: 'Components', cols: [{ head: 'Component', left: true, wrap: true }, { head: 'Across the\nroute (m)' }, { head: (airy ? 'Height' : 'Depth') + ' (m)' }, { head: 'Details', left: true, wrap: true }], rows: f.parts.slice(0, 24).map(function(p){ return [(p.name || p.kind) + (p.name && p.name.toLowerCase().indexOf(p.kind.toLowerCase()) < 0 ? ' (' + low(p.kind) + ')' : ''), v(+p.x.toFixed(3)), v(+(airy ? -p.d : p.d).toFixed(3)), detail(p.say)]; }), note: f.parts.length > 24 ? 'The first 24 of ' + f.parts.length + ' components are shown.' : '' }); }
    if(crossed) { d.p('{tab:cross} lists what crosses the route.'); d.table('cross', { caption: 'What crosses the route', cols: [{ head: 'Crossing', left: true, wrap: true }, { head: 'Along the\nroute (m)' }, { head: 'Depth (m)' }, { head: 'Angle' }, { head: 'Heat (W/m)' }, { head: 'Details', left: true, wrap: true }], rows: f.cross.on.map(function(x){ return [x.name, v(x.z), v(x.d), v(x.ang) + '°', fx(x.W, 1), detail(x.say)]; }), note: 'The heat is that of ' + (f.cross.on.length > 1 ? 'each crossing' : 'the crossing') + ' for a metre of its own length.' }); }
    if(day){
      var run = on.filter(function(c){ return !c.stuck; }), G = [[function(c){ return c.curve; }, ' was given hour by hour.', 'It was given hour by hour.'], [function(c){ return !c.curve && !level(c); }, ' one smooth peak at 18:00.', 'Its shape is one smooth peak at 18:00, with the mean set by the load factor.'], [function(c){ return !c.curve && level(c); }, ' the same at every hour.', 'It is the same at every hour.']].map(function(g, i){ return { i: i, a: run.filter(g[0]), of: g[1], all: g[2] }; }).filter(function(g){ return g.a.length; });
      d.h('The load over the day');
      var lots = on.length > 4;
      d.p('{fig:load} shows the load of ' + (run.length > 8 ? 'the first eight circuits' : run.length < on.length ? 'each circuit that can carry one' : many ? 'each circuit' : 'the circuit') + ' through the day' + (lots ? ', and {tab:shape} gives the mean of each over its peak.' : '.'), lots ? '' : G.length === 1 ? G[0].all : G.map(function(g, n){ var rest = n === G.length - 1, two = rest && g.a.length > 1; return (rest ? two ? 'The others' : 'The other' : 'That of ' + names(g.a)) + (g.i === 1 ? two ? ' have' : ' has' : g.i === 2 ? two ? ' are' : ' is' : '') + g.of; }).join(' '));
      d.fig('load', P.load, 'Load through the day');
      if(lots) d.table('shape', { caption: 'The load of each circuit over the day', cols: [{ head: 'Circuit', left: true, wrap: true }, { head: 'Shape', left: true }, { head: 'Mean over\nthe peak' }], rows: on.map(function(c){ return [c.name, c.curve ? 'Given hour by hour' : level(c) ? 'Constant' : 'One smooth peak at 18:00', share(c.mean)]; }) });
    }
    if(emer){ d.h('The overload studied'); d.pairs([['Load before', v(100 * st.lf0) + '% of ' + (given.length ? 'the continuous current' : 'the rating')], st.find === 'time' ? ['Overload', v(100 * st.over) + '% of ' + (given.length ? 'the continuous current' : 'the rating')] : ['Duration of the overload', span(st.hours)]]); }
    if(sc){ d.h('The fault studied'); d.pairs([['Duration', v(st.tsc) + ' s']]); }
    function sci(x){ var e = Math.floor(Math.log(x) / Math.LN10 + 1e-9), c = +(x / Math.pow(10, e)).toPrecision(3); return c === 1 ? '1e' + neg(String(e)) : c + 'e' + neg(String(e)); }

    /* 5 */
    d.section('Results');
    d.metrics(keys());
    picks.forEach(choiceR);
    if(f.unsettled) d.p('The temperatures had not come fully to rest when this run ended, so the figures below can still move a little.');
    if(day) dayR(); else if(emer) emerR(); else if(sc) scR();
    if(f.sup) supR();
    circuitsR(); warmR(); lossR(); sheathR();
    if(crossed && f.cross.cables.length) crossR();
    besideR(); if(f.vary) varyR(); if(f.eHot !== undefined && P.E) fieldR(); if(P.mag) magR(); holdR(); restR();

    function keys(){
      var out = [], hc = K[hot.i];
      if(picks.length === 1) out.push({ label: 'Cable chosen', value: picks[0].size, sub: picks[0].cost + ' a metre, of ' + R.group(picks[0].n) + ' compared' });
      if(emer) { var q = f.emer; out.push(late(first()) ? { label: 'Room for an overload', value: 'None', sub: 'over the limit before it' } : q.find === 'time' ? { label: 'Time at ' + v(100 * q.over) + '%', value: q.hours === null ? 'Unlimited' : span(q.hours).replace('less than a minute', 'Under 1 min').replace(' minutes', ' min').replace(/ hours?$/, ' h'), sub: 'after ' + v(100 * st.lf0) + '% before' } : { label: 'Overload for ' + span(q.hours), value: Math.round(100 * q.over) + '%', sub: 'after ' + v(100 * st.lf0) + '% before' }); }
      if(sc) { var a = f.sc.slice().sort(function(x, y){ return x.con.I - y.con.I; })[0], b = f.sc.filter(function(z){ return z.sh; }).sort(function(x, y){ return x.sh.I - y.sh.I; })[0]; out.push({ label: 'Conductor, ' + v(st.tsc) + ' s', value: kA(a.con.I), sub: 'from ' + v(a.con.T0) + ' to ' + v(a.con.T1) + ' °C' }); if(b) out.push({ label: 'Screen and sheath, ' + v(st.tsc) + ' s', value: kA(b.sh.I), sub: 'for an earth fault' }); }
      if(find.length === 1 || (find.length && Math.round(least.Ix) === Math.round(most.Ix))) out.push({ label: day ? 'Ampacity at the peak' : 'Ampacity', value: A(least.Ix), sub: find.length > 1 ? 'each circuit' : MVA(least, least.Sx) + ' at ' + v(least.U) + ' kV' });
      else if(find.length) out.push({ label: 'Lowest ampacity', value: A(least.Ix), sub: cut(least.name) }, { label: 'Highest ampacity', value: A(most.Ix), sub: cut(most.name) });
      else if(stuck.length) out.push({ label: 'Ampacity', value: '0 A', sub: 'over the limit without load' });
      if(day && find.length) out.push({ label: find.length > 1 ? 'Lowest rating factor' : 'Cyclic rating factor', value: fx(min(find.map(function(c){ return c.M; })), 2), sub: 'against a constant load' });
      if(day && !asked){
        var w = given.slice().sort(function(a, b){ return (b.Tday.hi - K[b.hot].lim.c) - (a.Tday.hi - K[a.hot].lim.c); })[0], lim = K[w.hot].lim.c;
        return [{ label: 'Hottest conductor', value: t(w.Tday.hi), sub: many ? cut(w.name) : 'at the warmest hour' }, { label: w.Tday.hi > lim + 0.05 ? 'Over the limit' : 'Left to the limit', value: dT(r1(w.Tday.hi) - lim), sub: 'the limit is ' + v(lim) + ' °C' }, { label: 'Coolest of the day', value: t(w.Tday.lo), sub: many ? 'in the same circuit' : 'of the same conductor' }, { label: 'Mean load', value: share(w.mean), sub: 'of its peak of ' + A(w.I) }];
      }
      if(!asked || (given.length && out.length < 3 && !day)) { var g = K[given.length ? given.slice().sort(function(a, b){ return b.over - a.over; })[0].hot : hot.i]; out.push(asked ? { label: 'Conductor at a given load', value: t(g.Tc), sub: 'limit ' + v(g.lim.c) + ' °C, ' + cut(g.circuit) } : { label: 'Hottest conductor', value: t(g.Tc), sub: 'limit ' + v(g.lim.c) + ' °C' }); if(!asked) out.push({ label: g.Tc > g.lim.c + 0.05 ? 'Over the limit' : 'Left to the limit', value: dT(r1(g.Tc) - g.lim.c), sub: g.alone && !many ? 'at ' + A(g.I) : cut(who(g)) }); }
      if(hurt.length && out.length < 4) out.push({ label: 'Taken by ' + xing, value: pc(1 - min(hurt.map(function(c){ return c.cross; }))), sub: 'of the ampacity' });
      if(crossed && !hurt.length && f.cross.cables.length && out.length < 4){ var X = f.cross.cables.slice().sort(function(a, b){ return b.peak - a.peak; })[0]; if(X.peak - X.far > 0.15) out.push({ label: 'Warmest at a crossing', value: t(X.peak), sub: 'limit ' + v(X.lim) + ' °C' }); }
      if(out.length < 4) out.push({ label: 'Heat given off', value: watt(f.loss.all) + '/m', sub: day ? still : hurt.length ? 'away from ' + xing : part(f.loss.con / (f.loss.all || 1)) + ' in the conductors' });
      if(out.length < 4 && sound().length){ var F = sound(), r = F.map(ratio), k = r.map(Math.abs).indexOf(max(r.map(Math.abs))); out.push({ label: 'Against IEC 60287', value: sign(r[k]), sub: hurt.length ? 'away from ' + xing : F.length > 1 ? 'the largest difference' : A(f.std.circuits[F[0].ci].I) + ' by its formulas' }); }
      if(out.length < 4) out.push({ label: 'Warmest jacket', value: t(f.Tj), sub: day ? still : 'the ' + round1() + ' is at ' + v(f.amb) + ' °C' });
      return out.slice(0, 4);
    }
    // Fixed columns, with what they leave given to the first
    function fit(cols){ cols[0].w = 479 - 10 * (cols.length - 1) - cols.slice(1).reduce(function(a, c){ return a + c.w; }, 0); return cols; }
    // How one cable was chosen: its limits, the next cheaper one, and the cables it was chosen from in order
    function choiceR(p, i){
      var many1 = p.loads.length > 1, L = p.leaves, all = L.filter(function(q){ return q[1] === p.n; }), rest = L.filter(function(q){ return q[1] < p.n; }), n = R.group(p.n), aim = { cost: 'lowest cost', life: 'lowest cost over its life', diameter: 'smallest diameter', losses: 'lowest losses' }[p.goal];
      d.h(picks.length > 1 ? 'How ' + p.name + ' was chosen' : 'How the cable was chosen');
      d.p((p.list ? 'The list' + (p.file ? ', ' + cut(p.file) + ',' : '') + ' has ' + (p.n === 1 ? 'one cable.' : n + ' cables.') : p.n === 1 ? 'One cable could be built.' : 'In all, ' + n + ' cables could be built.') + ' The goal is the ' + aim + ', and {tab:lim' + i + '} gives the limits that had to hold, with what ' + p.full + ' has of each.');
      d.table('lim' + i, { caption: 'Limits' + (picks.length > 1 ? ' of ' + p.name : '') + ', and what the pick has', cols: fit([{ head: 'Limit', left: true, wrap: true }, { head: 'Asked', left: true, wrap: true, w: 170 }, { head: 'The pick has', left: true, wrap: true, w: 130 }]), rows: p.limits });
      read([p.n === 1 ? 'It was solved in full, and it passed.' : p.why ? 'The next ' + ({ diameter: 'smaller one', losses: 'one that loses less' }[p.goal] || 'cheaper one') + ' fails: ' + p.why : 'Nothing that could be used comes before it in the order of the goal.',
        p.n > 1 && rest.length && 'Taken alone, ' + R.list(rest.map(function(q){ return low(q[0]) + ' leaves ' + (q[1] ? R.group(q[1]) : 'none'); })) + ' of the ' + n + '.' + (all.length ? ' ' + R.cap(R.list(all.map(function(q){ return low(q[0]); }))) + (all.length > 1 ? ' rule' : ' rules') + ' none out.' : ''),
        p.n > 1 && (p.solves === 1 ? 'One of the ' + n + ' was solved in full, and it passed.' : R.cap(R.count(p.solves)) + ' of the ' + n + ' were solved in full before the choice stood.')]);
      d.p('{tab:rank' + i + '} ' + (p.n === 1 ? 'gives its figures.' : (p.left ? 'lists ' + (p.from ? 'the 40 nearest to the pick' : 'the first 40') : 'lists them all') + ' in the order of the goal, with the reason each was left out.'));
      d.table('rank' + i, { caption: 'Cables compared' + (picks.length > 1 ? ' for ' + p.name : ''), cols: fit([{ head: 'No.', w: 20 }, { head: 'Cable', left: true, wrap: true, w: 126 }, { head: 'Diameter\n(mm)', w: 40 }, { head: 'Weight\n(kg/m)', w: 34 }, { head: 'Cost\n(' + p.unit + ')', w: 46 }, { head: 'Carries\n(A)', w: 36 }, { head: 'Outcome', left: true, wrap: true, w: 117 }]),
        rows: p.rows.map(function(r){ return [String(r.no), r.name, r.De === undefined || r.De === null ? '–' : fx(r.De, 1), r.kg === undefined || r.kg === null ? '–' : fx(r.kg, 1), r.cost === null ? '–' : r.cost, r.I === null ? '–' : R.group(Math.round(r.I)), r.say]; }),
        note: (many1 ? 'The current is that of ' + p.hot + ', whose conductor is the warmest. ' : '') + (p.n > 1 ? 'The current of the pick is the one solved in full, and those of the others are by formula.' : '') + (p.left ? ' The results CSV has the other ' + R.group(p.left) + '.' : '') });
    }
    // Several designs side by side: what tells them apart, and then the data that a single one has in a list of its own
    function designsI(){
      var line = {}, AC = f.designs.filter(function(q){ return !q.dc; }), DC = f.designs.filter(function(q){ return q.dc; });
      f.circuits.forEach(function(c){ (line[c.design.id] = line[c.design.id] || []).push(c.name); });
      d.h('The cables side by side');
      d.p('The layout uses ' + R.count(f.designs.length) + ' cable designs. {tab:kinds} sets them side by side.');
      d.table('kinds', { caption: 'Cable designs', cols: [{ head: 'No.', left: true, w: 16 }, { head: 'Cable', left: true, wrap: true, w: 116 }, { head: 'Voltage\n(kV)', w: 40 }, { head: 'Conductors', left: true, wrap: true, w: 92 }, { head: 'Insulation', left: true, wrap: true, w: 56 }, { head: 'Outer\ndiameter\n(mm)', w: 36 }, { head: 'Circuits', left: true, wrap: true, w: 63 }],
        rows: f.designs.map(function(q, i){ var L = line[q.id]; return [String(i + 1), q.name, v(q.U) + (AC.length && DC.length ? q.dc ? ' DC' : ' AC' : ''), q.cores + ' × ' + q.area + ' mm² ' + low(q.sigma), q.ins, fx(q.De, 1), L.length > 4 ? L.slice(0, 3).join(', ') + ' and ' + (L.length - 3) + ' more' : L.join(', ')]; }), note: DC.length ? 'The voltage of a DC cable is the one to ground.' : '' });
      var lims = [{ head: 'Limit\n(°C)', w: 26 }].concat(emer ? [{ head: 'Emergency\nlimit (°C)', w: 44 }] : [], sc ? [{ head: 'Limit in a\nfault (°C)', w: 40 }] : []), limit = function(q){ return [v(q.lim.c)].concat(emer ? [v(q.lim.e)] : [], sc ? [v(q.lim.sc)] : []); };
      var own = f.designs.map(function(q){ return q.lim.s || q.lim.E ? 'For ' + q.name + (q.lim.s ? ' the jacket is held to ' + v(q.lim.s) + ' °C' : '') + (q.lim.s && q.lim.E ? ' and' : '') + (q.lim.E ? ' the electric field to ' + v(q.lim.E) + ' kV/mm' : '') + '. ' : ''; }).join(''), note = 'The limit is that of the conductor. ' + own;
      d.p('{tab:' + (AC.length ? 'acs' : 'dcs') + '}' + (AC.length && DC.length ? ' and {tab:dcs} give' : ' gives') + ' their resistances, the data of their insulation and their limits.');
      if(AC.length) d.table('acs', { caption: DC.length ? 'Data of the AC cables' : 'Data of the cables', cols: fit([{ head: 'Cable', left: true, wrap: true }, { head: 'DC resistance\nat 20 °C (Ω/km)', w: 60 }, { head: 'Skin and\nproximity\nfactors', w: 46 }, { head: 'Relative\npermittivity', w: 50 }, { head: 'Loss\nfactor', w: 28 }, { head: 'Capacitance\n(µF/km)', w: 50 }].concat(lims)),
        rows: AC.map(function(q){ return [q.name, ohm(q), v(q.p.ks) + ', ' + v(q.p.kp), v(q.p.eps), v(q.p.tan), q.C ? fx(q.C * 1e9, 3) : '–'].concat(limit(q)); }), note: note });
      if(DC.length) d.table('dcs', { caption: AC.length ? 'Data of the DC cables' : 'Data of the cables', cols: fit([{ head: 'Cable', left: true, wrap: true }, { head: 'DC resistance\nat 20 °C (Ω/km)', w: 60 }, { head: 'Relative\npermittivity', w: 50 }, { head: 'Conductivity\nat 0 °C (S/m)', w: 52 }, { head: 'Its rise with\ntemperature\n(1/K)', w: 50 }, { head: 'Its rise with\nthe field\n(mm/kV)', w: 48 }].concat(lims)),
        rows: DC.map(function(q){ return [q.name, ohm(q), v(q.p.eps), sci(q.p.sig), v(q.p.sa), v(q.p.sb)].concat(limit(q)); }), note: 'The conductivity is that of the insulation.' + (AC.length ? '' : ' ' + note) });
      if(by228.length) d.p('The DC resistance ' + (by228.length === f.designs.length ? 'of each' : 'of ' + R.list(by228.map(function(q){ return q.name; }))) + ' is the highest that IEC 60228 allows for a stranded conductor of the size {ref:i228}.');
    }
    // How cables in parallel share the current of their circuit
    function shared(){
      var P = f.circuits.filter(function(c){ return c.np > 1 && !c.multi && !c.dc; }), imp = P.filter(function(c){ return c.share === 'imp'; }), even = P.filter(function(c){ return c.share !== 'imp'; });
      return !P.length ? '' : imp.length && even.length ? 'Cables in parallel share the current by their impedance in ' + names(imp) + ' and equally in ' + names(even) + '.' : 'Cables in parallel share the current ' + (imp.length ? 'by their impedance.' : 'equally.');
    }
    function circuitsR(){
      d.h(asked ? (many ? 'What each circuit can carry' : 'What the circuit can carry') : many ? 'The circuits at their load' : 'The circuit at its load');
      var past = hurt.length > 0, held = day && !asked, wide = on.length > 4 && !day;
      d.p(held ? '{tab:amp} gives the current of ' + (many ? 'each circuit' : 'the circuit') + ' at the peak of the day and the warmest its conductors get.' : day ? '{tab:amp} gives the current of ' + (many ? 'each circuit' : 'the circuit') + ' at the peak of the day beside the one at a constant load.' : past ? '{tab:amp} gives the current of ' + (many ? 'each circuit' : 'the circuit') + ' away from ' + xing + ' and with ' + (xs ? 'them.' : 'it.') : '{tab:amp} gives the current and the hottest conductor of ' + (many ? 'each circuit.' : 'the circuit.'));
      d.table('amp', { caption: asked ? 'Ampacity' : 'Load and temperature', cols: [{ head: 'Circuit', left: true, wrap: true }].concat(held ? [{ head: 'Peak of the\nday (A)' }] : day ? [{ head: 'Constant\nload (A)' }, { head: 'Peak of the\nday (A)' }, { head: 'Rating\nfactor' }] : [{ head: past ? 'Away from the\ncrossing (A)' : 'Current\n(A)' }], past ? [{ head: 'With the\ncrossing (A)' }] : [], [{ head: 'Power\n(' + (allDC ? 'MW' : ac && dc ? 'MVA, MW' : 'MVA') + ')' }, { head: 'Hottest\nconductor (°C)' }], wide ? [{ head: 'Coolest\nconductor (°C)' }] : [], [{ head: 'Limit\n(°C)' }]),
        rows: on.map(function(c){ var q = hotOf(c); return [c.name].concat(held ? [R.group(c.I)] : day ? [R.group(c.I0), R.group(c.I), c.find && !c.stuck ? fx(c.M, 3) : '–'] : [R.group(c.stuck ? 0 : c.I0)], past ? [R.group(c.Ix)] : [], [c.stuck ? '0' : c.Sx < 99.5 ? fx(c.Sx, 1) : R.group(c.Sx), fx(day && c.Tday ? c.Tday.hi : c.Tc, 1)], wide ? [c.n > 1 ? fx(K[c.cool].Tc, 1) : '–'] : [], [v(q.lim.c)]); }),
        note: past ? 'The temperature is the one away from ' + xing + ', at the current given for it.' : '' });
      if(wide) return manyR();
      read(on.map(function(c){
        var q = hotOf(c), n = It(c);
        if(c.stuck) return n + ' is over its limit before any current of its own flows. Its hottest conductor, that of ' + who(q) + ', is at ' + t(c.Tc) + ' with no load.';
        if(!c.find) return day ? '' : 'At ' + A(c.I) + off + ', ' + conOf(q) + ' settles at ' + t(c.Tc) + (c.over > 0.05 ? ', ' + dT(c.over) + ' over its limit.' : c.over > -0.05 ? ', right at its limit.' : ', ' + dT(c.over) + ' below its limit.');
        if(day) return '';
        var a = c.limit.i === c.hot && c.limit.kind === 'c', cool = K[c.cool];
        return 'The current of ' + it(c) + ' is set by ' + stops(c) + '.' + (c.cross < 1 ? '' : c.spread > 0.5 && a ? ' The coolest conductor is then at ' + t(cool.Tc) + '.' : c.spread <= 0.5 && c.spread > 0.05 && a ? ' The conductors of the circuit are within ' + fx(Math.max(0.1, c.spread), 1) + ' °C of each other.' : c.limit.kind === 's' ? ' Its conductors are then at ' + t(c.Tc) + ' at most, against a limit of ' + v(q.lim.c) + ' °C.' : '');
      }));
    }
    // More than four circuits: what sets them apart, and not a line for each
    function manyR(){
      var gap = on.filter(function(c){ return c.n > 1 && !c.stuck; }).sort(function(a, b){ return b.spread - a.spread; })[0], J = find.filter(function(c){ return c.limit.kind === 's'; }), g = given.slice().sort(function(a, b){ return b.over - a.over; })[0];
      read([
        find.length > J.length && (J.length ? 'The current of ' + (find.length - J.length > 1 ? 'the others' : 'the other') + ' whose ampacity is asked is set by a conductor at its limit.' : find.length > 1 ? 'Each ampacity is the current at which the hottest conductor of the circuit reaches its limit.' : 'The current of ' + find[0].name + ' is set by ' + stops(find[0]) + '.'),
        gap && gap.spread > 0.05 && 'The conductors of one circuit differ most in ' + gap.name + ', where ' + dT(gap.spread) + ' lie between the hottest' + mark(gap.cables, 'Tc', K[gap.hot], true) + ' and the coolest' + mark(gap.cables, 'Tc', K[gap.cool], true) + '.',
        g && (over.length ? 'At the load' + (given.length > 1 ? 's' : '') + ' given' + off + ', ' + names(over) + (over.length > 1 ? ' are over their limits, ' + g.name + ' the most, by ' : ' is over its limit, by ') + dT(g.over) + '.' : 'At the load' + (given.length > 1 ? 's' : '') + ' given' + off + ', no conductor passes its limit. The closest to it is in ' + g.name + ', with ' + dT(g.over) + ' to spare.')
      ].concat(stuck.map(function(c){ var q = hotOf(c); return Of(c) + ' is over its limit before any current of its own flows. Its hottest conductor, that of ' + who(q) + ', is at ' + t(c.Tc) + ' with no load.'; }), J.map(function(c){ return 'The current of ' + c.name + ' is set by ' + stops(c) + '. Its conductors are then at ' + t(c.Tc) + ' at most, against a limit of ' + v(hotOf(c).lim.c) + ' °C.'; })));
    }
    function warmR(){
      d.h('Temperatures');
      var hr = Math.round(f.hour * 4) / 4, clock = day ? ('0' + Math.floor(hr % 24)).slice(-2) + ':' + ('0' + Math.round(hr % 1 * 60)).slice(-2) : '';
      d.p('{fig:temp} shows the temperature across the section' + (day ? ' at ' + clock + ', when the hottest conductor is at its peak.' : warmed ? ', away from ' + xing + '.' : emer ? ' at ' + (given.length ? 'the continuous current' : 'the rating') + ', before any overload.' : '.'), f.byCircuit && 'The label of a circuit gives its hottest conductor.', f.dried && !day && 'The dashed line is the edge of the soil that has dried out.');
      d.fig('temp', P.T, 'Temperature across the section' + (day ? ' at ' + clock : ''));
      var L = live.slice().sort(function(a, b){ return b.Tc - a.Tc; }), c = L[L.length - 1], rise = r1(hot.Tc) - f.amb, jac = r1(hot.Tj) - f.amb, rises = shares();
      var apart = function(L, a, b){ return L.length > 1 && (a.Tc - b.Tc > 0.1 ? 'The hottest conductor' + mark(L, 'Tc', a) + ' is at ' + t(a.Tc) + ' and the coolest' + mark(L, 'Tc', b) + ' at ' + t(b.Tc) + '.' : 'All conductors are at the same temperature, ' + t(a.Tc) + ', to a tenth of a degree.'); };
      if(day){
        // (the picture is of one hour, the table of the load that does not change)
        var j = Math.round(f.hour * f.day.NT / 24), now = live.map(function(q){ var z = f.day.T.filter(function(k){ return k.i === q.i; }); return z.length ? Object.assign({}, q, { Tc: max(z.map(function(k){ return k.T[j]; })) }) : null; }).filter(Boolean).sort(function(a, b){ return b.Tc - a.Tc; });
        if(now.length > 1) d.p(apart(now, now[0], now[now.length - 1]));
      }
      var more = [
        !day && apart(L, hot, c),
        rises ? 'Of the rise from the ' + round1() + ' at ' + v(f.amb) + ' °C to the hottest conductor of each circuit' + (day ? ', ' + still : '') + ', ' + (rises.even ? share(rises.hi) + ' lies outside the jacket and the rest within the cable.' : 'the part outside the jacket runs from ' + share(rises.lo) + ' (' + rises.a.name + ') to ' + share(rises.hi) + ' (' + rises.b.name + ').') : rise > 1 && jac > 0 && 'From the ' + round1() + ' at ' + v(f.amb) + ' °C to ' + warmest + ' the temperature rises by ' + dT(rise) + (day ? ' ' + still : '') + '. Of this, ' + dT(jac) + ' (' + share(jac / rise) + ') lies outside the jacket and ' + dT(rise - jac) + ' within the cable.',
        f.dried === true && 'The soil passes ' + v(s.tCrit) + ' °C next to the ' + cabs + (day ? ' ' + still : '') + ' and dries out there.', f.dried === false && 'The soil stays below ' + v(s.tCrit) + ' °C everywhere, so none of it dries out.'
      ];
      if(!day) read(more);
      var N = 60, sh = live.some(function(q){ return q.Ts !== null; });
      d.p('{tab:temp} gives the temperatures ' + (day ? still + '.' : live.length > 1 ? 'cable by cable.' : 'of the cable from the inside out.'));
      d.table('temp', { caption: 'Temperature of each cable' + (day ? ', ' + still : ''), cols: [{ head: 'Cable', left: true, wrap: true }, { head: 'Current\n(A)' }, { head: 'Conductor\n(°C)' }].concat(sh ? [{ head: 'Screen or\nsheath (°C)' }] : [], [{ head: 'Jacket\n(°C)' }, { head: 'Limit of the\nconductor (°C)' }]), rows: live.slice(0, N).map(function(q){ return [q.name, R.group(q.I), fx(q.Tc, 1)].concat(sh ? [q.Ts === null ? '–' : fx(q.Ts, 1)] : [], [fx(q.Tj, 1), v(q.lim.c)]); }), note: live.length > N ? 'The first ' + N + ' of ' + live.length + ' cables are shown.' : live.some(function(q){ return q.multi; }) ? 'In a cable with several cores, the temperature is that of the hottest.' : '' });
      if(day) read(more);
    }
    // The one at an end of a list by its name, or nothing where several share the place
    function mark(L, k, q, inside){ return L.filter(function(z){ return Math.abs(z[k] - q[k]) < 0.05; }).length > 1 ? '' : ' (' + who(q, inside) + ')'; }
    function lossR(){
      if(!P.loss) return;
      d.h('Where the heat arises');
      var L = f.loss, parts = [['the conductors', L.con], ['the insulation', L.ins], ['the screens and sheaths', L.sh], ['the armour', L.arm]].filter(function(q){ return q[1] / L.all > 0.0005; }), w = live.slice().sort(function(a, b){ return b.W - a.W; }), Wa = w[0], Wb = w[w.length - 1];
      d.p('{fig:loss} divides the heat of each cable by the part in which it arises' + (day ? ', ' + still : '') + '.');
      d.fig('loss', P.loss, 'Heat given off by each cable, W/m');
      read([
        (live.length > 1 ? 'Together the cables give off ' : 'The cable gives off ') + watt(L.all) + ' for each metre of route: ' + (parts.length === 1 ? 'all of it in the conductors.' : R.list(parts.map(function(q){ return share(q[1] / L.all) + ' in ' + q[0]; })) + '.'),
        live.length > 1 && (Wa.W - Wb.W > 0.02 * Wa.W ? 'The heat of a cable runs from ' + fx(Wb.W, 1) + ' W/m' + mark(w, 'W', Wb) + ' to ' + fx(Wa.W, 1) + ' W/m' + mark(w, 'W', Wa) + '.' : 'Every cable gives off close to the same, ' + fx(Wa.W, 1) + ' W/m at the most.')
      ]);
      if(ac){
        var Q = live.filter(function(q){ return !q.dc && q.Rac; }), N = 60, arm = Q.some(function(q){ return q.l2 >= 5e-4; }), sh = Q.some(function(q){ return q.sh.length; });
        if(Q.length){
          d.p('{tab:res} gives the resistance of each conductor' + (dc ? ' in the AC circuits' : '') + (sh || arm ? ' and the losses in the metal round it.' : '.'));
          d.table('res', { caption: 'Resistance and loss factors', cols: [{ head: 'Cable', left: true, wrap: true }, { head: 'DC resistance\n(µΩ/m)' }, { head: 'AC resistance\n(µΩ/m)' }, { head: 'AC over DC' }].concat(sh ? [{ head: 'Sheath loss\nfactor' }] : [], arm ? [{ head: 'Armour loss\nfactor' }] : []), rows: Q.slice(0, N).map(function(q){ return [q.name, fx(q.Rdc * 1e6, 2), fx(q.Rac * 1e6, 2), fx(q.Rac / q.Rdc, 3)].concat(sh ? [q.sh.length ? fx(q.l1, 4) : '–'] : [], arm ? [fx(q.l2, 4)] : []); }), note: 'Both resistances are at the temperature of the conductor. A loss factor is the loss of the part over that of the conductor.' });
          var r = Q.slice().sort(function(a, b){ return b.Rac / b.Rdc - a.Rac / a.Rdc; })[0], e = r.Rac / r.Rdc - 1;
          d.p('Skin and proximity effects raise the resistance of ' + (Q.length > 1 ? 'a conductor by ' + pc(e) + ' at the most' + (Q.filter(function(q){ return Math.abs(q.Rac / q.Rdc - 1 - e) < 0.0005; }).length > 1 ? '.' : ', in ' + who(r) + '.') : 'the conductor by ' + pc(e) + '.'));
        }
      }
    }
    function sheathR(){
      var C = on.filter(function(c){ return !c.dc && c.cables.some(function(q){ return q.sh.length; }); }); if(!C.length || !C.some(function(c){ return c.I0 > 1; })) return;
      d.h('Screens and sheaths');
      var rows = C.map(function(c){ var P0 = []; c.cables.forEach(function(q){ q.sh.forEach(function(z){ P0.push({ q: q, E: z.E, I: z.I }); }); }); var u = P0.reduce(function(a, b){ return b.E > a.E ? b : a; }), i = P0.reduce(function(a, b){ return b.I > a.I ? b : a; }); var both = c.bond === 'both', at = uniq(P0.filter(function(z){ return both ? z.I > i.I * 0.999 : z.E > u.E * 0.999; }).map(function(z){ return z.q; })); return { c: c, u: u, i: i, both: both, at: at }; }), volt = rows.filter(function(r){ return !r.both; }), amps = rows.filter(function(r){ return r.both; });
      d.p('{tab:sheath} gives the highest ' + (volt.length && amps.length ? 'voltage or current' : volt.length ? 'voltage' : 'current') + ' in the screens and sheaths of ' + (C.length > 1 ? 'each circuit' : 'the circuit') + (day ? ', ' + still : '') + '.');
      d.table('sheath', { caption: 'Screens and sheaths', cols: fit([{ head: 'Circuit', left: true, wrap: true }, { head: 'Bonding', left: true, w: 60 }].concat(volt.length ? [{ head: 'Voltage along\nit (V/km)', w: 54 }, { head: 'For each\n100 A (V/km)', w: 52 }] : [], amps.length ? [{ head: 'Current\n(A)', w: 34 }, { head: 'Share of the\nconductor’s', w: 50 }] : [], [{ head: 'Highest in', left: true, wrap: true, w: volt.length && amps.length ? 80 : 120 }])),
        rows: rows.map(function(r){ var w = r.both ? r.i : r.u; return [r.c.name, BOND[r.c.bond]].concat(volt.length ? r.both ? ['–', '–'] : [fx(r.u.E, 1), r.u.q.I > 0.5 ? fx(100 * r.u.E / r.u.q.I, 1) : '–'] : [], amps.length ? r.both ? [fx(r.i.I, 1), r.i.q.I > 0.5 ? share(r.i.I / r.i.q.I) : '–'] : ['–', '–'] : [], [r.at.length === 1 || c1(r) ? T(whoIn(w.q)) : r.at.length === r.c.n ? 'Every cable' : r.at.length === 2 ? T(R.list(r.at.map(whoIn))) : 'Several cables']); }) });
      function c1(r){ return r.c.n === 1; }
      read([
        volt.length && (function(){ var r = volt.slice().sort(function(a, b){ return b.u.E - a.u.E; })[0]; return 'With the sheaths ' + (uniq(volt.map(function(q){ return q.c.bond; })).length > 1 ? 'bonded at a single point or cross-bonded' : r.c.bond === 'cross' ? 'cross-bonded' : 'bonded at a single point') + ', a voltage builds up along them. In ' + who(r.u.q) + ' it is ' + fx(r.u.E, 1) + ' V for each kilometre' + (r.c.bond === 'cross' ? ', counted along one minor section.' : ' from the bond.'); })(),
        amps.length && (function(){ var r = amps.slice().sort(function(a, b){ return b.i.I - a.i.I; })[0], x = r.c.cables.reduce(function(a, q){ return a + q.Ws; }, 0), y = r.c.cables.reduce(function(a, q){ return a + q.Wc; }, 0); return 'With both ends bonded, a current circulates in the ' + (r.i.q.multi ? 'screens' : 'sheaths') + ', ' + (r.i.I < 9.95 ? fx(r.i.I, 1) + ' A' : A(r.i.I)) + ' at the most' + (r.at.length > 1 || r.i.q.alone && !many ? '' : ', in ' + who(r.i.q)) + '. The screens and sheaths of ' + it(r.c) + ' then lose ' + (x / y >= 1.5 ? fx(x / y, 1) + ' times' : share(x / y) + ' of') + ' what its conductors do.'; })()
      ]);
    }
    function dayR(){
      d.h('The day');
      var one = uniq(f.day.T.map(function(z){ return z.i; })).filter(function(i){ return K[i].on; });
      d.p('{fig:day} follows the ' + (one.length > 1 ? 'conductors' : 'conductor') + ' through a day' + (f.dayDrawn < one.length ? ', the ' + R.count(f.dayDrawn) + ' warmest of ' + one.length : '') + '.');
      d.fig('day', P.day, 'Conductor temperature through the day');
      if(on.length > 4) manyDay(); else read(on.map(function(c){
        if(c.stuck) return It(c) + ' can carry nothing, so its conductors do not follow a load.';
        var q = swing(c), h = hour, j = q.j, i = q.i, late = q.late, flat = q.flat;
        return 'The hottest conductor of ' + it(c) + ' ' + (flat ? 'stays at ' + t(max(q.T)) + ' all day.' : 'moves between ' + t(min(q.T)) + ' at ' + h(i) + ' and ' + t(max(q.T)) + ' at ' + h(j) + (late > 0.24 && late < 12 ? ', ' + span(late) + ' after the load peaks.' : '.')) + (c.find ? c.M > 1.0005 ? ' Its peak current is ' + pc(c.M - 1) + ' above the ampacity at a constant load.' : ' Its peak current is the ampacity at a constant load.' : max(q.T) > q.lim + 0.05 ? ' It passes its limit of ' + v(q.lim) + ' °C.' : ' Its limit is ' + v(q.lim) + ' °C.');
      }));
      if(hurt.length) d.p(T(xing) + (xs ? ' are not in these temperatures. They lower' : ' is not in these temperatures. It lowers') + ' the current that {tab:amp} gives.');
      else if(warmed) d.p(T(xing) + (xs ? ' are' : ' is') + ' not in these temperatures.');
    }
    function hour(n){ var x = Math.round(n * 24 / f.day.NT * 4) / 4; return ('0' + Math.floor(x % 24)).slice(-2) + ':' + ('0' + Math.round(x % 1 * 60)).slice(-2); }
    // The day of the conductor of a circuit that gets the hottest: its warmest step j and its coolest i, and how long after the peak of the load it is
    function swing(c){ var q = f.day.T.filter(function(z){ return z.ci === c.ci; }).reduce(function(a, b){ return max(b.T) > max(a.T) ? b : a; }), j = R.argmax(q.T), n = f.day.NT; return { T: q.T, lim: q.lim, j: j, i: R.argmin(q.T), late: ((j - crest(c.peak) + n) % n) * 24 / n, flat: max(q.T) - min(q.T) < 0.1 }; }
    // More than four circuits: a line of a table for each, and what stands out
    function manyDay(){
      var L = on.filter(function(c){ return !c.stuck; }).map(function(c){ var q = swing(c); q.c = c; q.by = max(q.T) - min(q.T); return q; }), S = L.slice().sort(function(a, b){ return b.by - a.by; }), a = S[0], b = S[S.length - 1], past = L.filter(function(q){ return !q.c.find && max(q.T) > q.lim + 0.05; }).map(function(q){ return q.c; });
      d.p('{tab:hours} gives the coolest and the warmest hour of the hottest conductor of each circuit.');
      d.table('hours', { caption: 'The day of each circuit', cols: [{ head: 'Circuit', left: true, wrap: true }, { head: 'Coolest\n(°C)' }, { head: 'At' }, { head: 'Warmest\n(°C)' }, { head: 'At' }, { head: 'After the load\npeaks (h)' }], rows: L.map(function(q){ return [q.c.name, fx(min(q.T), 1), q.flat ? '–' : hour(q.i), fx(max(q.T), 1), q.flat ? '–' : hour(q.j), q.flat || q.late < 0.24 || q.late >= 12 ? '–' : fx(q.late, 1)]; }) });
      read([
        a && a.by > b.by + 0.1 && 'The temperature of ' + a.c.name + ' swings the most, by ' + dT(a.by) + ', and that of ' + b.c.name + (b.flat ? ' stays the same all day.' : ' the least, by ' + dT(b.by) + '.'),
        past.length > 0 && 'At the peak given, ' + names(past) + (past.length > 1 ? ' pass the limits of their conductors.' : ' passes the limit of its conductor.')
      ].concat(stuck.map(function(c){ return Of(c) + ' can carry nothing, so its conductors do not follow a load.'; })));
    }
    // The middle of the time a load is at its peak, which can last more than one step
    function crest(a){ var hi = max(a), n = a.length, i = R.argmax(a), up = 0, down = 0; while(up < n && a[(i + up + 1) % n] > hi - 1e-9) up++; while(down < n && a[(i - down - 1 + n) % n] > hi - 1e-9) down++; return i + (up - down) / 2; }
    function emerR(){
      d.h('The overload');
      var q = f.emer, n = q.one.filter(function(z){ return K[z.i].on; }).length;
      d.p('{fig:emer} follows the ' + (n > 1 ? 'conductors' : 'conductor') + ' from the moment the load goes to ' + (q.over < 0.005 ? 'zero' : (q.find === 'time' ? v(100 * q.over) : Math.round(100 * q.over)) + '% of the ' + (given.length ? 'continuous current' : 'rating')) + (f.emerDrawn < n ? ', for the ' + R.count(f.emerDrawn) + ' warmest of ' + n : '') + '.');
      d.fig('emer', P.emer, 'Conductor temperature during the overload');
      var w = first(), cur = f.circuits.filter(function(c){ return c.ci === w.ci; })[0], others = q.one.filter(function(z){ return z.i !== w.i && K[z.i].on; });
      if(late(w)) read(['Before the overload ' + conOf(K[w.i]) + ' is at ' + t(w.T[0]) + ', over its emergency limit of ' + v(w.lim) + ' °C.', q.find === 'cur' && (q.over < 0.005 ? 'Even with no load at all, not every conductor would be back within its limit after ' + span(q.hours) + '.' : 'For every conductor to be back within its limit after ' + span(q.hours) + ', the load would have to fall to ' + Math.round(100 * q.over) + '% of ' + bases() + '.')]);
      else read([
        'Before the overload ' + conOf(K[w.i]) + ' is at ' + t(w.T[0]) + '.' + (q.over >= 0.005 && cur.I0 > 1 ? ' ' + It(cur) + ' then goes from ' + A(cur.I0 * st.lf0) + ' to ' + A(cur.I0 * q.over) + '.' : ''),
        q.find === 'time' ? (q.hours === null ? 'It never reaches its emergency limit of ' + v(w.lim) + ' °C. After 60 days it is at ' + t(w.T[w.T.length - 1]) + '.' : 'It reaches its emergency limit of ' + v(w.lim) + ' °C after ' + span(q.hours) + '.' + (others.length ? ' No other conductor reaches its own limit sooner.' : '')) : 'It reaches its emergency limit of ' + v(w.lim) + ' °C at the end of the ' + span(q.hours) + '.' + (others.length ? ' No other conductor passes its own limit in that time.' : '')
      ]);
      if(warmed) d.p(T(xing) + (xs ? ' are' : ' is') + ' not in these temperatures.');
    }
    function scR(){
      d.h('The short circuit');
      d.p('{tab:sc} gives the current that ' + (f.sc.length > 1 ? 'each cable design withstands' : 'the cable withstands') + ' for ' + v(st.tsc) + ' s.');
      var rows = []; f.sc.forEach(function(q){ var n = f.sc.length > 1 ? q.design.name + ', ' : ''; rows.push([n ? n + 'conductor' : 'Conductor', v(q.con.A), v(q.con.T0), v(q.con.T1), fx(q.con.ad, 1), fx(q.con.eps, 3), fx(q.con.I, 1)]); if(q.sh) q.sh.parts.forEach(function(p){ rows.push([n ? n + low(p.name) : p.name, v(Math.round(p.A)), v(p.T0), v(p.T1), fx(p.ad, 1), fx(p.eps, 3), fx(p.I, 1)]); }); });
      d.table('sc', { caption: 'Short-circuit current for ' + v(st.tsc) + ' s', cols: [{ head: 'Part', left: true, wrap: true }, { head: 'Cross-section\n(mm²)' }, { head: 'Before\n(°C)' }, { head: 'After\n(°C)' }, { head: 'With no heat\nlost (kA)' }, { head: 'Factor' }, { head: 'Current\n(kA)' }], rows: rows });
      if(f.sc.length > 4) return manySc();
      read(f.sc.map(function(q){ var two = q.sh && q.sh.parts.length > 1, n = f.sc.length > 1 ? ' of ' + q.design.name : ''; return 'The conductor' + n + ' withstands ' + kA(q.con.I) + '. The heat that leaves it during the fault adds ' + pc(q.con.eps - 1) + '.' + (q.sh ? ' ' + (two ? 'Its screen and sheath withstand ' + kA(q.sh.I) + ' together' : 'Its ' + low(q.sh.parts[0].name) + (/s$/.test(q.sh.parts[0].name) ? ' withstand ' : ' withstands ') + kA(q.sh.I)) + ', ' + (function(x){ return x < 0.95 ? share(x) + ' of what the conductor does.' : x < 1.05 ? 'about as much as the conductor.' : fx(x, 1) + ' times what the conductor does.'; })(q.sh.I / q.con.I) : ''); }));
    }
    function manySc(){
      var Z = f.sc.slice().sort(function(a, b){ return a.con.I - b.con.I; }), S = f.sc.filter(function(q){ return q.sh; }).sort(function(a, b){ return a.sh.I - b.sh.I; }), none = f.sc.filter(function(q){ return !q.sh; }), a = Z[0], z = Z[Z.length - 1], e = f.sc.reduce(function(a, b){ return b.con.eps > a.con.eps ? b : a; }), r = S.map(function(q){ return q.sh.I / q.con.I; });
      read([
        z.con.I - a.con.I < 0.05 ? 'Every conductor withstands ' + kA(a.con.I) + '.' : 'The conductors withstand from ' + kA(a.con.I) + ' (' + a.design.name + ') to ' + kA(z.con.I) + ' (' + z.design.name + ').',
        'The heat that leaves a conductor during the fault adds ' + pc(e.con.eps - 1) + ' at the most.',
        S.length > 1 && 'The screens and sheaths withstand from ' + kA(S[0].sh.I) + ' (' + S[0].design.name + ') to ' + kA(S[S.length - 1].sh.I) + ' (' + S[S.length - 1].design.name + ')' + (S.some(function(q){ return q.sh.parts.length > 1; }) ? ', with the screen and the sheath of one cable taken together' : '') + '. ' + (share(min(r)) === share(max(r)) ? 'That is ' + share(min(r)) : 'That is between ' + share(min(r)) + ' and ' + share(max(r))) + ' of what the conductor of the same cable does.',
        S.length === 1 && 'Only ' + S[0].design.name + ' has a screen or sheath. It withstands ' + kA(S[0].sh.I) + '.',
        S.length > 1 && none.length > 0 && 'There is no screen or sheath to carry an earth fault in ' + R.list(none.map(function(q){ return q.design.name; })) + '.'
      ]);
    }
    function crossR(){
      d.h('Crossings');
      var X = f.cross.on, q = f.cross.cables, one = X.length === 1;
      var D = f.stretch, m = Math.round(D.to - D.from) + ' m of the route';
      d.p('{fig:route} shows ' + m + (D.solid ? ' in 3D' : ' from above') + (D.at ? ' around ' + names([{ name: D.at }]) : one ? ' with what crosses it' : ' with the ' + R.count(X.length) + ' crossings') + ', over the temperature of the ' + (q.length > 1 ? 'conductors' : 'conductor') + ' along the same metres. ' + (D.at ? 'Nowhere else along the route is a conductor warmer. ' : '') + (D.dots ? 'A dot marks where a cable passes ' + (one ? 'the crossing' : 'a crossing') + '.' : ''));
      d.fig('route', P.route, 'The route, and the conductor temperature along it' + (f.crossDrawn < q.length ? ', for the ' + R.count(f.crossDrawn) + ' warmest cables' : ''));
      var top = q.slice().sort(function(a, b){ return b.peak - a.peak; })[0], up = top.peak - top.far, half = null, end = Math.min.apply(null, [D.from, D.to].map(function(z){ return top.T[R.argmax(top.z.map(function(q){ return -Math.abs(q - z); }))]; })), past = t(end) !== t(top.far) ? ', beyond the stretch shown,' : '';
      if(one && up > 0.5){ var at = R.argmax(top.T), i = at; while(i < top.T.length - 1 && top.T[i] > top.far + up / 2) i++; if(i < top.T.length - 1) half = Math.abs(top.z[i] - top.z[at]); }
      read([
        up <= 0.15 ? (one ? Of(X, 'crossing') + ' warms' : 'The crossings warm') + ' no conductor by as much as 0.2 °C.' : T(conOf(K[top.i])) + ' is at ' + t(top.far) + ' far from the crossing' + (one ? '' : 's') + past + ' and at ' + t(top.peak) + ' at its warmest.' + (half ? ' Half of that rise is gone ' + fx(half, 1) + ' m away.' : ''),
      ].concat(hurt.map(function(c){ return c.cross < 0.0005 ? 'At ' + (one ? 'the' : 'a') + ' crossing ' + it(c) + ' is over its limit before it carries any current.' : 'To keep its conductors at their limit there, ' + it(c) + ' has to come down from ' + A(c.I) + ' to ' + A(c.Ix) + ', ' + pc(1 - c.cross) + ' less.'; }),
        find.filter(function(c){ return c.cross === 1; }).length && hurt.length ? Of(find.filter(function(c){ return c.cross === 1; })) + ' ' + (find.filter(function(c){ return c.cross === 1; }).length > 1 ? 'keep their' : 'keeps its') + ' ampacity.' : '',
        given.map(function(c){ var z = q.filter(function(k){ return k.ci === c.ci; }).sort(function(a, b){ return b.peak - a.peak; })[0]; return z ? 'At the ' + A(c.I) + ' given for ' + it(c) + ', its hottest conductor reaches ' + t(z.peak) + ' there, ' + (z.peak > z.lim + 0.05 ? dT(z.peak - z.lim) + ' over its limit.' : dT(z.lim - z.peak) + ' below its limit.') : ''; }),
        X.filter(function(x){ return x.clash; }).map(function(x){ return Of(x, 'crossing') + ' runs at the depth of a cable, so the two would touch where they cross.'; })));
    }
    function besideR(){
      if(!f.std && !ways.length) return;
      if(f.std && !f.std.ok && !ways.length){ d.h('Beside IEC 60287'); d.p(tun ? 'The finite element result stands alone here. IEC 60287 treats cables in tunnels in a part of its own, 60287-2-3, which this study does not work out.' : f.std.why); return; }
      if(bare){
        d.h('Beside IEC 60287');
        var F = on.filter(function(c){ return !c.stuck; });
        d.p('{tab:iec} sets the finite element result beside the formulas of the standard' + (day ? ', ' + still : '') + (hurt.length ? ', away from ' + xing : '') + '.', f.std.skip.length && 'The formulas leave out ' + R.list(out1()) + '.');
        if(F.length > 3) wideR(F);
        else if(F.length){
          d.table('iec', { caption: 'Finite element result and IEC 60287', cols: [{ head: 'Circuit', left: true, wrap: true }, { head: 'Quantity', left: true }, { head: 'Finite\nelements' }, { head: 'IEC 60287' }, { head: 'Difference' }], rows: [].concat.apply([], F.map(function(c){
            var q = K[c.hot], z = f.std.cables[c.hot], n = 0, row = function(l, a, b, k, plain){ return [n++ ? '' : c.name, l, k === 0 ? R.group(a) : fx(a, k), k === 0 ? R.group(b) : fx(b, k), plain ? (function(){ var e = r1(r1(a) - r1(b)); return (e > 0 ? '+' : e < 0 ? '−' : '') + Math.abs(e).toFixed(1) + ' °C'; })() : Math.abs(b) > 1e-9 ? sign(a / b - 1) : '–']; };
            return [c.find ? row('Ampacity (A)', c.I0, f.std.circuits[c.ci].I, 0) : row('Conductor (°C)', q.Tc, z.Tc, 1, true), q.Rac && row(c.dc ? 'DC resistance (µΩ/m)' : 'AC resistance (µΩ/m)', q.Rac * 1e6, z.Rac * 1e6, 2), !c.dc && q.sh.length && row('Sheath loss factor', q.l1, z.l1c + z.l1e, 4), q.l2 >= 5e-4 && row('Armour loss factor', q.l2, z.l2, 4), row('Jacket (°C)', q.Tj, z.Tj, 1, true)].filter(Boolean);
          })), note: 'The rows below the first are for the hottest cable of the circuit.' });
          read(F.map(function(c){ if(!c.find) return ''; var I = f.std.circuits[c.ci].I; if(I < 1.5) return 'The formulas leave ' + it(c) + ' no current at all.'; var x = c.I0 / I - 1; return 'For ' + it(c) + ' the finite element result is ' + (Math.abs(x) < 0.0005 ? 'the same as that of the standard.' : A(Math.abs(Math.round(c.I0) - Math.round(I))) + ', or ' + pc(x) + ',' + (x > 0 ? ' above' : ' below') + ' that of the standard.'); }));
        }
        if(F.length){
          var N = 24, X = F.slice(0, N).map(function(c){ return c.hot; }), arm = X.some(function(i){ return f.std.cables[i].T2 > 0; });
          d.p('{tab:t4} gives the thermal resistances behind the formulas, for the hottest cable of ' + (F.length > 1 ? 'each circuit' : 'the circuit') + '.');
          d.table('t4', { caption: 'Thermal resistances by IEC 60287 (K·m/W)', cols: [{ head: 'Cable', left: true, wrap: true }, { head: 'T1, to the\nsheath' }].concat(arm ? [{ head: 'T2, to the\narmour' }] : [], [{ head: 'T3, the\njacket' }, { head: 'T4, outside\nthe cable' }]), rows: X.map(function(i){ var z = f.std.cables[i]; return [K[i].name, fx(z.T1, 3)].concat(arm ? [z.T2 > 0 ? fx(z.T2, 3) : '–'] : [], [fx(z.T3, 3), fx(z.T4, 3)]); }), note: F.length > N ? 'The first ' + N + ' of ' + F.length + ' circuits are shown.' : '' });
        }
      }
      if(ways.length > 1) seaR();
    }
    // Many circuits beside the standard: a line for each, with how far apart the two are
    function wideR(F){
      var N = 24, un = function(a, b){ var e = r1(r1(a) - r1(b)); return (e > 0 ? '+' : e < 0 ? '−' : '') + Math.abs(e).toFixed(1) + ' °C'; }, by = function(a, b){ return Math.abs(b) > 1e-9 ? sign(a / b - 1) : '–'; }, more = function(a, b){ var e = a - b, s = Math.abs(e).toFixed(4); return (s === '0.0000' ? '' : e > 0 ? '+' : '−') + s; }, arm = F.some(function(c){ return K[c.hot].l2 >= 5e-4; }), sh = F.some(function(c){ return !c.dc && K[c.hot].sh.length; });
      d.table('iec', { caption: 'Finite element result and IEC 60287', cols: [{ head: 'Circuit', left: true, wrap: true }, { head: 'Finite\nelements' }, { head: 'IEC 60287' }, { head: 'Difference' }, { head: 'Conductor\nresistance' }].concat(sh ? [{ head: 'Sheath loss\nfactor' }] : [], arm ? [{ head: 'Armour loss\nfactor' }] : [], [{ head: 'Jacket' }]), rows: F.slice(0, N).map(function(c){
        var q = K[c.hot], z = f.std.cables[c.hot], I = f.std.circuits[c.ci].I; return [c.name].concat(c.find ? [A(c.I0), A(I), I > 1.5 ? sign(c.I0 / I - 1) : '–'] : [t(q.Tc), t(z.Tc), un(q.Tc, z.Tc)], [q.Rac ? by(q.Rac, z.Rac) : '–'], sh ? [!c.dc && q.sh.length ? more(q.l1, z.l1c + z.l1e) : '–'] : [], arm ? [q.l2 >= 5e-4 ? more(q.l2, z.l2) : '–'] : [], [un(q.Tj, z.Tj)]);
      }), note: (find.length ? 'In amperes the ampacity is compared' + (given.length ? ', in degrees the hottest conductor at the load given. ' : '. ') : 'The hottest conductor is compared at the load given. ') + 'The columns after that are the differences for the hottest cable of the circuit.' + (F.length > N ? ' The first ' + N + ' of ' + F.length + ' circuits are shown.' : '') });
      var S = sound().slice().sort(function(a, b){ return Math.abs(ratio(b)) - Math.abs(ratio(a)); }), top = S[0], none = find.filter(function(c){ return S.indexOf(c) < 0; }), G = given.slice().sort(function(a, b){ return apart(b) - apart(a); }), g = G[0];
      function apart(c){ return Math.abs(r1(K[c.hot].Tc) - r1(f.std.cables[c.hot].Tc)); }
      read([
        top && (Math.abs(ratio(top)) < 0.0005 ? 'The two give the same ampacity' + (S.length > 1 ? ' for every circuit.' : ' for ' + top.name + '.') : 'For ' + top.name + ' the finite element result is ' + A(Math.abs(Math.round(top.I0) - Math.round(f.std.circuits[top.ci].I))) + ', or ' + pc(ratio(top)) + ',' + (ratio(top) > 0 ? ' above' : ' below') + ' that of the standard' + (S.length > 1 ? ', the largest difference. ' + (S.length === 2 ? 'For ' + S[1].name + ' it is ' : 'For the other ' + R.count(S.length - 1) + ' it is at most ') + pc(ratio(S[1])) + '.' : '.')),
        g && (apart(g) < 0.05 ? 'At the load' + (G.length > 1 ? 's' : '') + ' given the two put every conductor at the same temperature.' : 'At the load' + (G.length > 1 ? 's' : '') + ' given the two are ' + (G.length > 1 ? 'at most ' : '') + dT(apart(g)) + ' apart, in ' + g.name + '.'),
        none.length > 0 && 'The formulas leave ' + names(none) + ' no current at all.'
      ]);
    }
    function seaR(){
      d.h(bare ? 'Other formulas for a cable at sea' : 'Beside the published formulas');
      var c = find.length ? least : on.filter(function(q){ return !q.stuck; })[0]; if(!c) return; var q = K[c.hot], rate = c.find, W = function(z){ return z.Wc + z.Ws + z.Wa + z.Wd; }, into = function(z){ return (z.Tj - f.amb) / W(z); }, per = function(z){ return (z.Tc - z.Tj) / W(z); }, I = ways.map(function(w){ return rate ? w.circuits[c.ci].I : w.cables[c.hot].Tc; }), mine = rate ? c.I0 : q.Tc, k = rate ? 0 : 1;
      d.p('{tab:sea} sets the finite element result ' + (many ? 'for ' + c.name + ' ' : '') + 'beside each formula, with the thermal resistance between the jacket and the sea.', !bare && ways[0].skip && ways[0].skip.length ? 'They leave out ' + R.list(ways[0].skip.slice()) + '.' : '');
      d.table('sea', { caption: (rate ? 'Ampacity' : 'Conductor temperature') + ' by each formula', cols: [{ head: 'Method', left: true, wrap: true }, { head: rate ? 'Ampacity\n(A)' : 'Conductor\n(°C)' }, { head: 'Finite elements\nagainst it' }, { head: 'Jacket to sea\n(K·m/W)' }], rows: [['Finite elements', rate ? R.group(mine) : fx(mine, 1), '–', fx(into(q), 3)]].concat(ways.map(function(w, i){ var z = w.cables[c.hot]; return [w.name, rate ? R.group(I[i]) : fx(I[i], 1), rate ? sign(mine / I[i] - 1) : (function(){ var e = +(mine - I[i]).toFixed(1); return (e > 0 ? '+' : e < 0 ? '−' : '') + Math.abs(e).toFixed(1) + ' °C'; })(), fx(into(z), 3)]; })) });
      var lo = R.argmin(I), hi = R.argmax(I), u = function(x){ return rate ? A(x) : t(x); };
      d.p(u(I[lo]) === u(I[hi]) ? 'All of the formulas give ' + u(I[lo]) + (u(I[lo]) === u(mine) ? ', and so do the finite elements.' : ', against ' + u(mine) + ' by finite elements.') : 'The formulas run from ' + u(I[lo]) + ' (' + ways[lo].name + ') to ' + u(I[hi]) + ' (' + ways[hi].name + '), and the finite element result is ' + (mine > I[hi] ? 'above all of them.' : mine < I[lo] ? 'below all of them.' : 'among them.'), ways.every(function(w){ var z = w.cables[c.hot], a = Math.abs(per(q) - per(z)); return a > 0.05 * per(q) && a > Math.abs(into(q) - into(z)); }) && 'Most of the gap lies inside the jacket, where every formula uses IEC 60287.');
    }
    function varyR(){
      var q = f.vary, b = q.base, i0 = q.T.indexOf(q.t0), j0 = q.rho.indexOf(q.r0), cell = function(i, j){ var x = q.I[i][j]; return i === i0 && j === j0 ? A(b) : x === null || x === undefined ? '–' : x < 1.5 ? 'none' : Math.abs(x / b - 1) >= 0.0995 ? (x < b ? '−' : '+') + pc(x / b - 1) : sign(x / b - 1); };
      d.h('How the ' + ground + ' moves the ampacity');
      d.p('The thermal resistivity and the temperature of the ' + ground + ' differ along a route and through the year. {tab:vary} works the ampacity' + (many ? ' of ' + q.name + (find.length > 1 ? ', the lowest,' : '') : '') + ' out again by IEC 60287 for values other than the ' + v(q.r0) + ' K·m/W and ' + v(q.t0) + ' °C of this study' + (day ? ', at a constant load' : '') + (hurt.length ? ', away from ' + xing : '') + '.');
      d.table('vary', { caption: 'Change of the ampacity by IEC 60287 with the ' + ground, cols: [{ head: 'Temperature of\nthe ' + ground, left: true }].concat(q.rho.map(function(r){ return { head: v(r) + '\nK·m/W' }; })), rows: q.T.map(function(x, i){ return [v(x) + ' °C'].concat(q.rho.map(function(_, j){ return cell(i, j); })); }), note: 'The ampacity in amperes is that of this study; the other cells are the change from it.' + (q.I.some(function(r){ return r.some(function(x){ return x === null || x === undefined; }); }) ? ' A dash stands where the formulas have no result.' : '') });
      var j = q.rho.length - 1 > j0 ? q.rho.length - 1 : 0, x = q.I[i0][j] / b - 1, y = q.I[i0 + 2][j0], z = q.I[i0 - 2][j0];
      read([
        j !== j0 && q.I[i0][j] !== null && 'In ' + (sea ? 'a seabed' : 'soil') + ' of ' + v(q.rho[j]) + ' K·m/W in place of ' + v(q.r0) + ', ' + (q.I[i0][j] < 1.5 ? 'nothing is left of the ampacity.' : 'the ampacity is ' + pc(x) + (x > 0 ? ' higher.' : ' lower.')),
        y !== null && z !== null && (y < 1.5 ? 'With the ' + ground + ' 10 °C warmer nothing is left of it. With it 10 °C cooler the ampacity is ' + pc(z / b - 1) + ' higher.' : 'With the ' + ground + ' 10 °C warmer it is ' + pc(1 - y / b) + ' lower, and with it 10 °C cooler ' + pc(z / b - 1) + ' higher.')
      ]);
    }
    function fieldR(){
      d.h('Electric field in the insulation');
      var q = K[f.eHot], e = q.el, L = q.lim.E, all = f.designs.map(function(z){ var m = live.filter(function(k){ return P2(k) === z.id && k.el; }).sort(function(a, b){ return b.el.max - a.el.max; })[0]; return m && [z, m]; }).filter(Boolean), same = (live.length > 1 || q.multi) && live.every(function(k){ return k.el && Math.abs(k.el.max - e.max) < 0.005 * e.max; });
      d.p('{fig:field} follows the field through the insulation of ' + (same ? 'one ' + (q.multi ? 'core' : 'cable') : who(q)) + (q.multi && !same ? ', in one core' : '') + ', from the conductor out to the screen' + (same ? '. It is the same in ' + (live.length > 1 ? 'every cable.' : 'every core.') : live.length > 1 ? '. No other cable has a higher one.' : '.'));
      d.fig('field', P.E, 'Electric field through the insulation');
      read([
        'The field is ' + fx(e.inner, 1) + ' kV/mm at the conductor side and ' + fx(e.outer, 1) + ' kV/mm at the outside.' + (e.outer > e.inner + 0.05 && q.dc ? ' The insulation is warmer and more conductive near the conductor, which moves the field outwards.' : ''),
        L ? (e.max > L ? 'It peaks at ' + fx(e.max, 1) + ' kV/mm, over the limit of ' + v(L) + ' kV/mm.' : 'Its peak of ' + fx(e.max, 1) + ' kV/mm is within the limit of ' + v(L) + ' kV/mm.') : ''
      ]);
      if(all.length > 1) { d.p('{tab:E} gives the highest field of each cable design.'); d.table('E', { caption: 'Highest electric field of each cable design', cols: [{ head: 'Cable', left: true, wrap: true }, { head: 'Voltage to\nground (kV)' }, { head: 'Highest field\n(kV/mm)' }, { head: 'Limit\n(kV/mm)' }], rows: all.map(function(a){ return [a[0].name, fx(a[0].U0, 1), fx(a[1].el.max, 1), a[1].lim.E ? v(a[1].lim.E) : '–']; }) }); }
    }
    function magR(){
      var q = f.mag, B = function(x){ return (x >= 99.5 ? R.group(Math.round(x)) : x >= 9.95 ? fx(x, 1) : x >= 0.0995 ? fx(x, 2) : x >= 0.001 ? fx(x, 3) : 'under 0.001') + ' µT'; }, side = Math.max(q.B[0] || 0, q.B[q.B.length - 1] || 0), kind = q.ac && q.dc ? '' : q.ac ? ' (rms)' : '';
      d.h('Magnetic field');
      if(P.B){ d.p('{fig:mag} shows the magnetic field across the section' + (day ? ', ' + still : '') + '.', q.ac && q.dc && 'It is the size of the AC and the DC field together, with the AC part as rms.'); d.fig('mag', P.B, 'Magnetic flux density across the section'); }
      d.p('{fig:prof} shows the strength of the ' + (P.B ? '' : 'magnetic ') + 'field ' + v(q.y) + ' m above the ' + ground + (day && !P.B ? ', ' + still : '') + '.');
      d.fig('prof', P.mag, 'Magnetic flux density ' + v(q.y) + ' m above the ' + ground + kind);
      read([
        'The field is highest ' + (Math.abs(q.at - q.mid) < 0.3 * Math.max(1, q.half / 10) ? (airy ? 'below' : 'above') + ' the middle of the ' + cabs : 'at ' + fx(q.at, 1) + ' m across the route') + ', at ' + B(q.top) + ', and falls to ' + B(side) + ' at the ' + (Math.abs((q.B[0] || 0) - (q.B[q.B.length - 1] || 0)) < 0.02 * q.top ? 'edges' : 'stronger edge') + ' of the figure, ' + v(+q.half.toFixed(1)) + ' m from the middle.',
        q.lim && (q.top > q.lim ? 'That is over the limit of ' + v(q.lim) + ' µT set for it.' : 'That is within the limit of ' + v(q.lim) + ' µT set for it.')
      ]);
    }
    // The support the cables are on
    function holdR(){
      if(!up || !up.parts.length) return; var one = up.parts.length === 1, cross = up.parts.some(function(p){ return p.W !== undefined; }), w = function(x){ return x < 0.005 ? 'under 0.01' : fx(x, 2); }, a = f.loss.all, top = up.parts.reduce(function(x, y){ return y.T > x.T ? y : x; });
      d.h('The support');
      d.p('{tab:hold} gives the loss in ' + itself + ' of ' + low(up.of) + (day ? ', ' + still : '') + '.');
      d.table('hold', { caption: 'Loss in the support', cols: [{ head: 'Part', left: true, wrap: true }].concat(cross ? [{ head: 'Heat of\none (W)' }, { head: 'Spacing\n(m)' }] : [], [{ head: 'Heat\n(W/m)' }, { head: 'Hottest place\n(°C)' }]), rows: up.parts.map(function(p){ return [p.name].concat(cross ? p.W === undefined ? ['–', '–'] : [w(p.W), v(p.span)] : [], [w(p.Wm), fx(p.T, 1)]); }) });
      read([
        up.W < 0.05 ? T(itself) + (up.mount === 'bracket' ? ' take' : ' takes') + ' next to no heat from the field.' : T(itself) + (up.mount === 'bracket' ? ' take ' : ' takes ') + watt(up.W) + ' for each metre of route' + (a > 0.05 ? ', against the ' + watt(a) + ' of the ' + cabs + '.' : '.'),
        top.T - f.amb > 1 && 'The hottest place on ' + (one ? 'it' : 'the support') + ' is at ' + t(top.T) + (one ? '' : ', in the ' + low(top.name)) + ', with the air at ' + v(f.amb) + ' °C.'
      ]);
    }
    // The same layout on every support: what a circuit gets on each
    function gains(c){
      var amp = c.find, of = function(q){ return amp ? q.I && q.I[c.ci] : q.Tc && q.Tc[c.ci]; }, L = f.sup.filter(function(q){ return typeof of(q) === 'number' && isFinite(of(q)); }), good = L.map(of), hi = amp ? max(good) : min(good), lo = amp ? min(good) : max(good), eps = amp ? 0.5 : 0.05, near = function(x){ return L.filter(function(q){ return Math.abs(of(q) - x) < eps; }); };
      return { c: c, amp: amp, of: of, best: hi, worst: lo, gap: Math.abs(hi - lo), same: Math.abs(hi - lo) < 2 * eps, tops: near(hi), lows: near(lo), rel: hi > 0 ? 1 - lo / hi : 0 };
    }
    function onto(l){ var m = uniq(l.map(function(q){ return q.mount; })), shut = m.every(function(x){ return x === 'tray' || x === 'wall'; }); return l.length === 1 ? (l[0].mount === 'wall' ? 'against a wall' : 'on ' + held(l[0])) : m.length === 1 ? 'on ' + HOLD[m[0]] + ', whatever ' + (m[0] === 'bracket' ? 'their' : 'its') + ' material' : shut ? 'where no air rises past the cables, on a solid tray or against a wall' : ''; }
    function moved(){ return on.filter(function(c){ return !c.stuck; }).map(gains).filter(function(g){ return g.best > 0; }).sort(function(a, b){ return (b.amp ? b.rel : b.gap / 100) - (a.amp ? a.rel : a.gap / 100); }); }
    function sup1(){
      var g = moved()[0]; if(!g) return ''; var n = many ? g.c.name : 'the circuit', u = function(x){ return g.amp ? A(x) : t(x); };
      if(g.same) return 'Seven kinds of support were compared, and the choice between them makes no difference to ' + (g.amp ? 'the ampacity.' : 'the temperature of the conductors.');
      var low1 = onto(g.lows), top1 = onto(g.tops);
      return 'Seven kinds of support were compared. ' + (g.amp ? (many ? Of(g.c) : 'The circuit') + ' carries the least' : 'The hottest conductor of ' + n + ' is warmest') + (low1 ? ' ' + low1 : '') + ', ' + (g.amp ? 'with ' : 'at ') + u(g.worst) + (g.amp ? ', which is ' + pc(g.rel) + ' less than the ' + u(g.best) : ', which is ' + dT(r1(g.worst) - r1(g.best)) + ' above the ' + u(g.best)) + ' ' + (top1 || 'on the best of them') + '.';
    }
    function supR(){
      var M = moved(); if(!M.length) return; var show = M.length > 2 ? M.slice(0, 1) : M.slice().sort(function(a, b){ return a.c.ci - b.c.ci; }), KIND = uniq(f.sup.map(function(q){ return q.mount; })), MAT = ['grp', 'al', 'ss', 'steel'], heads = [{ head: 'Support', left: true }, { head: 'No metal' }, { head: 'Aluminium' }, { head: 'Stainless steel' }, { head: 'Steel' }];
      var NAME = function(m){ return f.sup.filter(function(q){ return q.mount === m; })[0].name; }, grid = function(cell){ return KIND.map(function(m){ return [NAME(m)].concat(MAT.map(function(k){ var q = f.sup.filter(function(z){ return z.mount === m && (z.mat === k || z.mat === null && k === 'grp'); })[0]; return q ? cell(q) : '–'; })); }); }, shut = uniq(f.sup.filter(function(q){ return q.shut; }).map(function(q){ return HOLD[q.mount]; }));
      d.h('The supports compared');
      d.p('The layout was solved again on each support, with everything else as it is. ' + (show.length > 1 ? '{tab:sup0} and {tab:sup1} give what each circuit gets' : '{tab:sup0} gives ' + (show[0].amp ? 'the ampacity' : 'the temperature of the hottest conductor') + (many ? ' of ' + show[0].c.name + (M.length > 1 ? ', the circuit that the support moves the most' : '') : '')) + ', and {tab:supW} the loss in the support.');
      show.forEach(function(g, i){ d.table('sup' + i, { caption: 'The supports: ' + (g.amp ? 'ampacity' : 'hottest conductor') + (many ? ' of ' + g.c.name : '') + ' (' + (g.amp ? 'A' : '°C') + ')', cols: heads, rows: grid(function(q){ var x = g.of(q); return typeof x !== 'number' ? '–' : g.amp ? R.group(Math.round(x)) : fx(x, 1); }), note: i === show.length - 1 ? 'The first column is for glass fibre or wood, and for the wall itself.' : '' }); });
      d.table('supW', { caption: 'The supports: loss in each (W/m)', cols: heads, rows: grid(function(q){ return q.mat === null || q.mat === 'grp' || q.W === null ? '–' : q.W < 0.05 ? 'under 0.1' : fx(q.W, 1); }), note: shut.length ? 'There is no room between the cables for the metal of ' + R.list(shut) + ', so its loss is left out.' : '' });
      var W0 = f.sup.filter(function(q){ return q.W >= 0.05; }).sort(function(a, b){ return b.W - a.W; })[0], g = M[0], u = function(x){ return g.amp ? A(x) : t(x); }, at = function(k){ return g.of(f.sup.filter(function(q){ return q.mount === k[0] && q.mat === k[1]; })[0]); }, x = at(['free', 'grp']), y = at(['tray', 'grp']), z = at(['tray', 'steel']), eps = g.amp ? 0.5 : 0.05, num = function(p, q){ return typeof p === 'number' && typeof q === 'number'; }, dif = function(p, q){ return g.amp ? pc(1 - q / p) + (q < p ? ' less' : ' more') : dT(r1(q) - r1(p)) + (q > p ? ' warmer' : ' cooler'); }, me = many ? g.c.name : 'the circuit';
      read([
        g.same && 'No support changes ' + (g.amp ? 'an ampacity by as much as 1 A.' : 'a temperature by as much as 0.1 °C.'),
        !g.same && num(x, y) && Math.abs(x - y) > eps && (g.amp ? 'On a solid tray without metal ' + me + ' carries ' + u(y) : 'On a solid tray without metal the hottest conductor of ' + me + ' is at ' + u(y)) + ', ' + dif(x, y) + ' than the ' + u(x) + ' on a ladder without metal, because less air reaches the cables.',
        !g.same && num(y, z) && Math.abs(z - y) > eps && 'On a solid tray of steel it is ' + u(z) + ', another ' + dif(y, z) + ', with the heat of the sheet itself.',
        W0 ? 'The most heat arises in ' + held(W0) + ', ' + watt(W0.W) + ' for each metre of route.' + (W0.T - f.amb > 1 ? ' Its hottest place is at ' + t(W0.T) + '.' : '') : 'No support takes as much as 0.1 W for each metre of route from the field.'
      ]);
    }
    function restR(){
      var M = f.metal, a = f.air; if(!M.length && !a.length) return;
      d.h(M.length && a.length ? 'Other metal and enclosed air' : M.length ? 'Other metal' : 'Enclosed air');
      if(M.length){ d.p('{tab:metal} lists the metal beside the ' + cabs + ' that carries a current or gives off heat.'); d.table('metal', { caption: 'Metal beside the ' + cabs, cols: [{ head: 'Part', left: true, wrap: true }, { head: 'Heat (W/m)' }, { head: 'Current (A)' }, { head: 'Temperature (°C)' }], rows: M.slice(0, 24).map(function(p){ return [p.name, fx(p.W, 2), fx(p.I, 1), fx(p.T, 1)]; }) }); }
      if(a.length){ var lo = a.reduce(function(x, y){ return y.T < x.T ? y : x; }), hi = a.reduce(function(x, y){ return y.T > x.T ? y : x; }); d.p(a.length === 1 ? 'The air inside ' + (a[0].tunnel ? 'the tunnel' + (s.tun.v > 0 ? ', at its outlet,' : '') : low(a[0].name)) + ' is at ' + t(a[0].T) + '.' : 'The air enclosed in the ' + R.count(a.length) + ' spaces round the ' + cabs + ' is between ' + t(lo.T) + ' (' + lo.name + ') and ' + t(hi.T) + ' (' + hi.name + ').'); }
    }
    function iecArm(){ return f.designs.some(function(q){ return q.cores > 2 && !q.dc && (q.armour === 'steel' || q.armour === 'tape') && q.armLoss !== 'fem'; }); }
  }

  global.ToolReport.define('cable-designer-simulator/builder#cable-study-report', {
    name: 'Cable Designer & Simulator', advice: 'engineering or safety',
    disclaimer: 'These results come from a simplified model of a cross-section and are for study and comparison. They are not a substitute for the data sheet of the cable, a calculation in a validated program or the judgement of a qualified engineer, and they should not be used alone for a design, operating, safety or investment decision.', write: write });
})(window);
