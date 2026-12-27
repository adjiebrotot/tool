/* The Substation Fact Sheet (Export, Reports): what the substation holds and what it will look like, for readers
   who know what electricity is but not what a bay is. Loaded on the click; its facts and pictures come from
   js/report/input.js, factSheet(). Every sentence has to be true of a design with one busbar and nothing else. */
(function(global){
  'use strict';
  var WHAT = {
    pst: 'Steers how much power flows along a line', reactor: 'Holds the voltage down when the lines are lightly loaded', capbank: 'Supports the voltage when demand is high', hfilter: 'Takes distortion out of the current',
    statcom: 'Raises or lowers the voltage, following the network from moment to moment', syncon: 'A spinning machine that steadies the voltage and the frequency', gantry: 'Steel frame that an overhead line lands on', tower: 'Carries an overhead line over its last span',
    mast: 'Takes a lightning strike in place of the equipment', fw: 'Shields what stands beside it from a transformer fire', nwall: 'Holds back the hum of the plant behind it', zig: 'Gives a fault current its path to earth', ner: 'Limits the current that flows to earth in a fault',
    aux: 'Supplies the substation itself at low voltage', dg: 'Supplies the substation when its other supplies are lost', light: 'Lights the yard for work at night', gate: 'The way in for vehicles', road: 'Gives trucks and cranes access to the equipment', fence: 'Keeps people and animals away from live equipment'
  };
  var PART = {
    bus: 'The conductors that join every bay of the switchyard', ds: 'Opens a visible gap in the circuit, so that equipment can be worked on safely', cb: 'Switches the circuit on and off, and cuts off a fault in a fraction of a second', hyb: 'A breaker and disconnectors built as one enclosed unit',
    ct: 'Measures the current, for protection and metering', vt: 'Measures the voltage, for protection and metering', es: 'Connects the circuit to earth before work on it starts', sa: 'Passes the surge of a lightning strike to earth', lt: 'Keeps the signals carried on the line out of the substation',
    cse: 'Where the circuit goes on as a cable', gab: 'Joins gas-insulated conductors to open-air ones', gantry: 'Where the overhead line lands', pi: 'Holds a conductor clear of its steel support'
  };
  var SCHEME = {
    sbb: 'every circuit connects to one busbar, the simplest arrangement', dbb: 'each circuit can be switched to either of two busbars, so that one can be taken out for work', mtb: 'a second busbar can carry a circuit while its own breaker is out for maintenance',
    bh: 'three breakers in a row serve two circuits, so that any one breaker can be taken out with both circuits still connected', dbrk: 'each circuit has two breakers, one to each of two busbars', ring: 'the breakers form a ring, and each circuit is fed from both sides of it'
  };

  /* What a design chose, in words for each kind that apart.js finds: [its name for one, for several, what is worth
     knowing about it]. Each has to be true of the kind wherever it is used, not only of this design. */
  var APART = {
    'ds:cb': ['Centre-break disconnector', 'Centre-break disconnectors', 'Two insulators turn together, and the arms on them swing apart in the middle like a pair of saloon doors. The gap stays in plain sight, so anyone in the yard can see that the circuit is open.'],
    'ds:db': ['Double-break disconnector', 'Double-break disconnectors', 'The insulator in the middle turns and swings one long blade clear of the contacts at both ends. One movement opens two gaps at once.'],
    'ds:vb': ['Vertical-break disconnector', 'Vertical-break disconnectors', 'The blade lifts from one end until it stands upright, like a drawbridge. It needs height instead of width, so the three phases can stand close together.'],
    'ds:pg': ['Pantograph disconnector', 'Pantograph disconnectors', 'The arms fold like scissors. To close, they reach straight up and grip a contact hung from the busbar overhead, much as a tram’s pantograph reaches its wire. Standing right under the busbar, it shortens the bay.'],
    'ds:kn': ['Knee-type disconnector', 'Knee-type disconnectors', 'The arm has a joint in the middle, like a knee, and folds up over its own insulators. Open, it stands about two thirds as high as a blade that lifts in one piece.'],
    'cb:single': ['Live-tank circuit breaker', 'Live-tank circuit breakers', 'The contacts that cut off a fault are in the chamber at the top of each column, at the full voltage of the circuit. A rod inside the column pulls them apart in a fraction of a second.'],
    'cb:double': ['T-shaped circuit breaker', 'T-shaped circuit breakers', 'Each pole is a column with two chambers across its top, and the current is cut in both at once. With the work shared between them, the breaker can stand a higher voltage.'],
    'cb:quad': ['Four-chamber circuit breaker', 'Four-chamber circuit breakers', 'Each pole cuts the current in four chambers at once. With the work shared between them, the breaker can stand some of the highest voltages in use.'],
    'cb:vac': ['Vacuum circuit breaker', 'Vacuum circuit breakers', 'The contacts part inside a sealed bottle with the air pumped out. An arc has almost nothing to live on there, so it goes out in a fraction of a second.'],
    cbdt: ['Dead-tank circuit breaker', 'Dead-tank circuit breakers', 'The contacts are inside an earthed metal tank, and leaning insulators take the circuit in and out of it. Rings round those insulators measure the current, which can save a separate row of current transformers.'],
    hyb: ['Hybrid switchgear', 'Hybrid switchgear', 'One gas-filled casing for each phase holds the breaker and the switches that would otherwise stand in a row beside it. The bay takes much less ground, while the busbars and the lines stay in open air.'],
    lt: ['Line trap', 'Line traps', 'The power line also carries messages between substations, as a faint high-frequency signal. This coil lets the power through and keeps the signal on the line.'],
    'indoor:mc': ['Switchgear in steel cubicles', '', 'Each circuit has a steel cubicle of its own, side by side in a building. The breaker inside can be drawn out for maintenance, like a drawer.'],
    pst: ['Phase-shifting transformer', 'Phase-shifting transformers', 'It shifts the timing of the voltage between its two ends, and that steers how much power flows down a line. It works like a valve for electricity.'],
    statcom: ['STATCOM', 'STATCOMs', 'Power electronics raise or lower the voltage within a few hundredths of a second, following the network from moment to moment.'],
    syncon: ['Synchronous condenser', 'Synchronous condensers', 'A large machine that spins without driving anything. Its turning weight resists sudden changes, which steadies a network that has many solar and wind farms.'],
    hfilter: ['Harmonic filter', 'Harmonic filters', 'Coils and capacitors tuned to certain frequencies, like a radio. They take out the distortion that power electronics put into the current.'],
    reactor: ['Shunt reactor', 'Shunt reactors', 'It looks like a transformer but passes no power on. The voltage of a long line creeps up when little power flows, and this draws it back down.'],
    capbank: ['Capacitor bank', 'Capacitor banks', 'Racks of capacitors that hold the voltage up when demand is high. They are switched in when they are needed.'],
    tower: ['Transmission tower', 'Transmission towers', 'The last structure of the overhead line stands on the site itself, and the conductors come down from it to the substation.'],
    mast: ['Lightning mast', 'Lightning masts', 'It stands higher than what is round it, so that lightning ends on the mast and runs down to earth, away from the equipment.'],
    nwall: ['Noise wall', 'Noise walls', 'Transformers hum. The wall keeps that hum from carrying to whoever is on the other side.'],
    fw: ['Fire wall', 'Fire walls', 'It is built to stand in a fire long enough that what is behind it does not catch.'],
    ner: ['Neutral earthing resistor', 'Neutral earthing resistors', 'When a line or a cable touches the earth, the current comes back through this stack of resistors. It holds that current down to what the equipment can stand.'],
    zig: ['Earthing transformer', 'Earthing transformers', 'Some transformer windings have no connection to earth of their own. This one makes it, so that a fault to earth can be found and cut off.'],
    dg: ['Standby generator', 'Standby generators', 'If every other supply is lost, it keeps the controls, the protection and the lights running.'],
    cvt: ['Capacitor voltage transformer', 'Capacitor voltage transformers', 'The full voltage of the line is too much for any meter. A stack of capacitors divides it, and a small transformer in the base brings it down to a level that can be read.'],
    'ct:tank': ['Hairpin current transformer', 'Hairpin current transformers', 'The conductor goes down inside the insulator, turns in the tank at the foot and comes back up. The rings that measure its current are in that tank, which keeps the weight low.'],
    'ct:head': ['Top-core current transformer', 'Top-core current transformers', 'The conductor runs straight through the head at the top, and the rings round it there measure its current without touching it.'],
    sa: ['Surge arrester', 'Surge arresters', 'Inside is a column of zinc oxide discs. They block the normal voltage, conduct the moment lightning raises it, and block again once the surge has gone to earth.'],
    cse: ['Cable sealing end', 'Cable sealing ends', 'This is where a circuit goes underground. The cable comes up inside the insulator, which keeps the weather out and joins it to the equipment in the open air.']
  };
  // A thing's own card: its name, how many and where, and the words for it, some of which follow the design
  function special(q, R){
    var A = APART[q.key], where = q.where.map(function(w){ return (w[1] ? w[1] + ' in the ' : '') + w[0]; }), t = A ? A[2] : '', name = A ? A[q.n > 1 ? 1 : 0] : '', sub = q.n === 1 && where.length ? 'In the ' + q.where[0][0] : where.length ? R.list(where) : q.n > 1 ? q.n + ' on the site' : '';
    var bars = q.type === 'tubular' ? 'aluminium tubes ' + q.tube + '\u00a0mm\u00a0across' : q.type === 'strung' ? 'bare conductors strung between steel frames' : '', twice = q.where.length < 2 && bars;
    if(/^gantry/.test(q.key)){
      name = q.n > 1 ? 'Line gantries' : 'Line gantry';
      t = 'The overhead line' + (q.n > 1 ? 's end on frames of ' : ' ends on a frame of ') + ({ lattice: 'lattice steel', tubular: 'steel tube', hsec: 'steel beams' }[q.P.style] || 'steel') + ' up to ' + q.h + ' m high.' + (q.key === 'gantry:opgw' ? ' The earthwire that shields the line has optical fibres at its core, which carry the network’s own communications.' : ' Each takes the pull of its line and hands the conductors on to the equipment.');
    }
    if(q.key === 'indoor:gis'){
      name = 'Gas-insulated switchgear';
      t = 'The live parts are sealed in metal enclosures filled with an insulating gas, which takes far less room than open air. ' + (q.one ? 'All ' + q.panels + ' panels of the ' + q.kv + ' kV switchgear stand in a building of ' + q.L + ' × ' + q.W + ' m.' : 'A whole switchboard fits in a building.');
    }
    if(q.key === 'bus:tubular'){ name = 'Tubular busbars'; t = 'The busbars are aluminium tubes' + (q.where.length < 2 ? ' ' + q.tube + '\u00a0mm across' : '') + ', stiff enough to lie level on their insulators. Nothing has to be pulled tight, so no tall frames are needed to hold them.'; }
    if(q.key === 'bus:strung'){ name = 'Strung busbars'; t = 'The busbars are bare conductors pulled tight between steel frames' + (q.where.length < 2 ? ', ' + q.z + ' m above the ground' : '') + '. Every circuit of the switchyard connects to them.'; }
    if(q.key === 'bus:dbb'){ name = 'Double busbar'; t = 'Each circuit can be moved from one busbar to the other. A whole busbar can then be taken out for work while the circuits stay in service.' + (twice ? ' Both are ' + bars + '.' : ''); }
    if(q.key === 'bus:mtb'){ name = 'Main and transfer busbar'; t = 'The second busbar stands by. When the breaker of a circuit needs work, the circuit is moved over to it and stays in service.' + (twice ? ' Both are ' + bars + '.' : ''); }
    if(q.key === 'bus:sbbs'){ name = 'Busbar in sections'; t = (q.where.length < 2 ? 'The busbar is cut into ' + R.count(q.buses) + ' sections with a breaker between them' : 'The busbar is cut into sections with a breaker between them') + ', so a fault on one leaves the rest in service.' + (twice ? ' Its conductors are ' + bars.replace('bare conductors strung', 'bare and strung') + '.' : ''); }
    if(q.key === 'bus:bh'){ name = 'Breaker and a half'; t = 'Two circuits share three breakers, which makes one and a half for each. Any one breaker can be taken out for maintenance with both circuits still in service.'; }
    if(q.key === 'bus:dbrk'){ name = 'Two breakers to a circuit'; t = 'Every circuit has a breaker to each of the two busbars. Either breaker, or a whole busbar, can be taken out while the circuit stays in service.'; }
    if(q.key === 'bus:ring'){ name = 'Breakers in a ring'; t = 'The breakers form a closed ring with the circuits between them. Each circuit is fed from two sides, so it stays in service with any one breaker taken out.'; }
    // (a building's switchgear carries its kind in its name)
    if(q.inside && q.one) sub = 'At ' + q.kv + ' kV';
    return { pic: q.pic, title: name, sub: sub, text: t };
  }

  function write(d, input, R){
    var f = input.f, P = input.pics, F = input.F, B = input.bay, Y = f.yards, m = f.meta;
    var n0 = function(x, u){ return R.group(x) + ' ' + u; }, many = function(n, one, more){ return R.count(n) + ' ' + (n === 1 ? one : more || one + 's'); };
    var lines = R.sum(Y, function(y){ return y.line.length; }), cables = R.sum(Y, function(y){ return y.cable.length; }), brk = R.sum(Y, function(y){ return y.breakers; });
    var tx = f.tx.filter(function(t){ return t.type === 'tx' || t.type === 'tx3'; }), live = tx.filter(function(t){ return t.status === 'new' || t.status === 'ex'; }), mva = R.sum(live, function(t){ return t.top; });
    var kv = []; Y.forEach(function(y){ if(kv.indexOf(y.kv) < 0) kv.push(y.kv); }); tx.forEach(function(t){ t.winds.forEach(function(v){ if(v && kv.indexOf(v) < 0) kv.push(v); }); });
    kv.sort(function(a, b){ return b - a; });
    var txkv = kv.filter(function(v){ return tx.some(function(t){ return t.winds.indexOf(v) >= 0; }); });
    var ha = f.land.area >= 5000 ? n0(Math.round(f.land.area), 'm²') + ' (' + (f.land.area / 1e4).toFixed(f.land.area < 1e5 ? 2 : 1).replace(/0$/, '') + ' ha)' : n0(Math.round(f.land.area), 'm²');
    var tall = f.tall && f.tall.h >= 4 ? { h: f.tall.h, at: where(f.tall) } : null, side = input.front.side;

    d.cover({ title: 'Substation Fact Sheet', subtitle: kv.length ? R.cap(R.an(kv.join('/'))) + ' kV substation on ' + n0(Math.round(f.land.area), 'm²') + ' of land' : 'A site of ' + n0(Math.round(f.land.area), 'm²') + ' for a substation', of: ['Substation', m.title], pic: P.cover });

    /* 1 */
    d.section('The Substation in Brief');
    var arms = Y.filter(function(y){ return y.line.length + y.cable.length; }).map(function(y){ return R.list([y.line.length && many(y.line.length, 'overhead line'), y.cable.length && many(y.cable.length, 'cable circuit')].filter(Boolean)) + ' at ' + y.kv + ' kV'; });
    d.p(tx.length ? 'A substation is where power lines and cables meet, and where electricity is changed from one voltage to another.' : 'A substation is where power lines and cables meet and are switched on and off.',
      arms.length ? 'This one connects ' + R.list(arms) + (tx.length ? ', with ' + many(tx.length, 'power transformer') + ' between ' + R.list(txkv.map(function(v){ return v + ' kV'; })) + '.' : '.') : Y.length ? 'This one has ' + many(Y.length, 'switchyard') + ' at ' + R.list(kv.map(function(v){ return v + ' kV'; })) + ', and no line or cable leaves the site in this design.' : 'This design has no switchyard yet.',
      'The site covers ' + ha + '.', tall && 'Its highest point is ' + tall.h + ' m above the ground, ' + tall.at + (tall.h >= 8 ? ', which is about as high as a building of ' + R.count(Math.round(tall.h / 3)) + ' storeys' : '') + '.',
      m.status && 'The design is marked “' + m.status + '”.');
    var M = [];
    if(kv.length) M.push({ label: 'Highest voltage', value: kv[0] + ' kV', sub: kv.length > 1 ? 'also ' + R.list(kv.slice(1).map(function(v){ return v + ' kV'; })) : '' });
    if(mva) M.push({ label: 'Transformer capacity', value: R.group(mva, mva % 1 ? 1 : 0) + ' MVA', sub: many(live.length, 'power transformer') });
    if(lines + cables) M.push({ label: 'Lines and cables', value: String(lines + cables), sub: R.list([lines && lines + ' overhead', cables && cables + ' underground'].filter(Boolean)) });
    M.push({ label: 'Site area', value: n0(Math.round(f.land.area), 'm²'), sub: f.land.inside ? n0(Math.round(f.land.inside), 'm²') + ' inside the fence' : '' });
    d.metrics(M);
    if(f.marked.length) d.p('Parts of the design are marked as ' + R.list(f.marked) + '. They are counted in this document with the rest.');
    d.p('{tab:key} gathers the main facts.');
    var spare = R.sum(Y, function(y){ return y.spare; });
    d.table('key', { caption: 'The substation in figures', cols: [{ head: 'Item', left: true, wrap: true }, { head: 'In this design', left: true, wrap: true }], rows: [
      m.site && ['Location', m.site], m.project && ['Project', m.project], m.client && ['Client', m.client],
      kv.length && ['Voltage levels', R.list(kv.map(function(v){ return v + ' kV'; }))],
      Y.length && ['Switchyards', Y.map(function(y){ return y.name + (y.own ? '' : ' (' + y.scheme.toLowerCase() + ')'); }).join('; ')],
      brk && ['Circuit breakers', R.group(brk)], spare && ['Bays kept for later', String(spare)],
      lines && ['Overhead lines', String(lines)], cables && ['Cable circuits', String(cables)],
      tx.length && ['Power transformers', groups(tx).join('; ')], others(f).length && ['Other power equipment', others(f).join('; ')],
      f.blds.length && ['Buildings', f.blds.map(function(b){ return b.name + ', ' + b.L + ' × ' + b.W + ' m'; }).join('; ')],
      ['Land', ha + (f.land.poly ? '' : ', ' + f.land.W + ' × ' + f.land.D + ' m')], f.land.inside && ['Inside the fence', n0(Math.round(f.land.inside), 'm²')],
      tall && ['Highest point', tall.h + ' m, ' + tall.at], m.date && ['Date of the design', m.date], m.status && ['Stage', m.status]
    ].filter(Boolean) });

    /* 2 */
    if(F.length){
      var lit = F.some(function(q){ return q.pic; });
      d.section('What It Will Look Like');
      d.p((lit ? 'Each picture shows the whole site from above its ' + (side ? side + (side.indexOf('-') < 0 ? 'ern' : '') + ' side' : 'edge') + ', with one kind of thing on it lit up. ' : 'These are the things that stand on the site. ') + 'The same numbers are used in the drawings that follow.');
      d.cards(F.map(function(q){
        var n = q.key === 'road' || q.key === 'fence' || q.yard ? 0 : q.all || q.n, m = q.key === 'road' ? 0 : q.yard ? q.tall || q.h : q.h;
        return { no: q.no, pic: q.pic, title: q.name, sub: [n > 1 && n + ' of them', m && (n > 1 ? 'up to ' : '') + m + ' m high'].filter(Boolean).join(', '), text: what(q, R, tx) }; }), 3);
      if(P.sides){
        d.h('From the side');
        d.p('{fig:sides} looks at the site from ' + R.list(input.sides.map(function(s){ return 'the ' + s; })) + (input.front.gate ? ', the ' + input.sides[0] + ' being the side of the main gate' : '') + ', with the height of each numbered thing.' + (Y.some(function(y){ return !y.indoor; }) ? ' A switchyard is pointed at on its busbars.' : ''));
        d.fig('sides', P.sides, 'The substation seen from two sides');
        var hs = Y.filter(function(y){ return !y.indoor; }).map(function(y){ var q = F.filter(function(v){ return v.yard === y.id; })[0]; return q && q.tall ? 'the ' + y.name + ' reaches ' + q.tall + ' m' : ''; }).filter(Boolean);
        d.p(hs.length && R.cap(R.list(hs)) + '.', f.blds.length === 1 && 'The height of the ' + low(f.blds[0].name) + ' is ' + h(F, 'bld') + ' m.', f.land.fenceH && f.land.inside && 'The fence in front of it all stands ' + f.land.fenceH + ' m high, so what is taller shows above it.');
      }
      d.h('From above');
      d.p('{fig:plan} is the plan of the site, drawn to scale' + (f.land.north ? ', with an arrow to the north' : ' with north at the top') + '.');
      d.fig('plan', P.plan, 'Plan of the site');
    }

    /* 3 */
    if(input.special.length){
      d.section('What Sets It Apart');
      d.p('Substations differ in the equipment they use and in how it is arranged. ' + (input.special.length > 1 ? 'These are choices made for this one' : 'This is a choice made for this one') + (input.special.some(function(q){ return q.pic; }) ? ', lit up where ' + (input.special.length > 1 ? 'they stand' : 'it stands') + '.' : '.'));
      d.cards(input.special.map(function(q){ return special(q, R); }), 2);
    }

    /* 4 */
    if(Y.length || f.tx.length){
      d.section('How It Works');
      if(Y.length){
        d.h('Switchyards');
        d.p('Each line, cable and transformer connects to the substation through a bay: a row of equipment that switches the circuit, measures it and protects it.', 'The bays of one voltage are joined by busbars, the common conductors that power passes along from one bay to another.', '{tab:yards} lists ' + (Y.length > 1 ? 'the ' + many(Y.length, 'switchyard') : 'what the switchyard has') + '.');
        d.table('yards', { caption: Y.length > 1 ? 'The switchyards' : 'The switchyard', cols: [{ head: 'Switchyard', left: true, wrap: true }, { head: 'Built as', left: true, wrap: true }, { head: 'Busbars', left: true, wrap: true }, { head: 'Lines' }, { head: 'Cables' }, { head: 'Trans-\nformers' }, { head: 'Circuit\nbreakers' }, { head: 'Bays kept\nfor later' }],
          rows: Y.map(function(y){ return [y.name, y.indoor ? 'Indoors: ' + low(y.gear) : 'Outdoors, insulated by air', y.scheme, String(y.line.length), String(y.cable.length), String(y.tx.length), String(y.breakers), String(y.spare)]; }) });
        // (an arrangement with a picture of its own above has had its words there)
        var seen = {}; input.special.forEach(function(q){ if(/^bus:/.test(q.key)) seen[q.key.slice(4)] = 1; });
        d.bullets(Y.map(function(y){
          if(seen[y.key]) return ''; seen[y.key] = 1;
          var t = y.key === 'sbbs' ? y.buses.length > 1 && 'the busbar is in ' + R.count(y.buses.length) + ' sections, so that a fault on one leaves the rest in service' : SCHEME[y.key];
          return t && y.scheme + ': ' + t + '.'; }));
      }
      if(B && P.bay){
        d.h('Along one bay');
        d.p('{fig:bay} cuts through one bay of the ' + B.yard + ', ' + B.name + ', and {tab:bay} says what each numbered part does.', P.bay.man && 'The person at the end is 1.75 m tall.');
        d.fig('bay', P.bay, 'One bay of the ' + B.yard + ' from the side: ' + B.name);
        d.table('bay', { caption: 'The parts of the bay', cols: [{ head: 'No.' }, { head: 'Part', left: true, wrap: true }, { head: 'What it does', left: true, wrap: true }, { head: 'Height' }], rows: B.parts.map(function(q){ return [String(q.n), q.name, PART[q.key], q.h + ' m']; }) });
      }
      if(f.tx.length){
        var T = f.tx, oil = T.filter(function(t){ return t.oil; }), ship = Math.max.apply(null, T.map(function(t){ return t.ship || 0; }));
        d.h('Power transformers');
        d.p(P.tx && '{fig:tx} lights up ' + (T.length > 1 ? 'one of the transformers' : 'the transformer') + ' in its place in the yard.', T.some(function(t){ return t.auto; }) && (T.every(function(t){ return t.auto; }) ? (T.length > 1 ? 'They are' : 'It is an') : 'Some are') + ' autotransformer' + (T.length > 1 ? 's' : '') + ': the two voltages share part of one winding, which makes the unit smaller and lighter than one with a winding for each.',
          T.every(function(t){ return t.oltc; }) && (T.length > 1 ? 'Each has a tap changer' : 'It has a tap changer') + ' that adjusts the voltage' + (T[0].steps && T.every(function(t){ return t.steps === T[0].steps; }) ? ' over ' + T[0].steps + ' positions' : '') + ' while the transformer stays in service.', ship && (T.length > 1 ? 'Each' : 'It') + ' is brought in without its oil, as a load of about ' + ship + ' t' + (T.some(function(t){ return t.ship !== ship; }) ? ' for the heaviest' : '') + '.');
        if(P.tx) d.fig('tx', P.tx, T.length > 1 ? 'One of the power transformers' : 'The power transformer');
        d.table('tx', { caption: 'The power transformers', cols: [{ head: 'Name', left: true, wrap: true }, { head: 'Rating\n(MVA)' }, { head: 'Voltages\n(kV)' }, { head: 'Cooling' }, { head: 'Insulating oil\n(litres)' }, { head: 'Weight with oil\n(t, about)' }],
          rows: T.map(function(t){ return [t.tag, t.mva, t.ratio, t.cooling, t.oil ? R.group(t.oil) : '–', t.mass ? R.group(t.mass) : '–']; }) });
      }
    }

    /* 5 */
    d.section('The Site and Its Surroundings');
    var gate = f.gates, L = f.land;
    d.h('Land and access');
    d.p('The land is ' + (L.poly ? 'an irregular plot of ' + ha : 'a rectangle of ' + L.W + ' m by ' + L.D + ' m, ' + ha) + '.', L.inside && 'A fence ' + L.fenceH + ' m high encloses ' + n0(Math.round(L.inside), 'm²') + ' of it.',
      gate.main && 'Vehicles come in ' + (gate.main > 1 ? 'by ' + many(gate.main, 'gate') : 'by a gate ' + gate.W + ' m wide on the ' + side + ' side') + (gate.ped ? ', and ' + (gate.ped > 1 ? many(gate.ped, 'smaller gate') + ' let' : 'a smaller gate lets') + ' people in on foot' : '') + '.', f.has('road') && 'Roads inside the fence reach the equipment for deliveries and maintenance.');
    var sec = [f.lights && many(f.lights, 'lighting pole') + ' up to ' + f.lightH + ' m tall', f.cams && many(f.cams, 'security camera')].filter(Boolean);
    var cl = Y.filter(function(y){ return !y.indoor && y.H && y.E; });
    if(L.fenced || sec.length || cl.length){
      d.h('Safety and security');
      d.p(L.fenced && 'The fence keeps people and animals away from equipment that is live at all times.', sec.length && 'The yard has ' + R.list(sec) + '.', cl.length && '{tab:clear} gives the least distances that the layout has to keep from live parts.');
      if(cl.length){
        var au = cl.some(function(y){ return y.basis === 'au' && !y.typed.length; }), iec = cl.some(function(y){ return y.basis === 'iec' && !y.typed.length; });
        if(iec) d.source('iec', 'International Electrotechnical Commission, *IEC 61936-1:2021, Power installations exceeding 1 kV AC and 1,5 kV DC, Part 1: AC*, 2021.', 'https://webstore.iec.ch/en/publication/64490');
        if(au) d.source('au', 'Standards Australia, *AS 2067:2016, Substations and high voltage installations exceeding 1 kV a.c.*, 2016.', 'https://store.standards.org.au/product/as-2067-2016');
        d.table('clear', { caption: 'Least distances from live parts', cols: [{ head: 'Switchyard', left: true, wrap: true }, { head: 'Above ground where\npeople walk (m)' }, { head: 'To the outer\nfence (m)' }, { head: 'From', left: true, wrap: true }], rows: cl.map(function(y){ return [y.name, (y.H / 1000).toFixed(2), (y.E / 1000).toFixed(2), y.typed.length ? 'Entered for this design' : y.basis === 'au' ? 'AS 2067 {ref:au}' : 'IEC 61936-1 {ref:iec}']; }) });
      }
    }
    var oilP = f.oil > 0 && (f.oilyTx && f.oily === f.tx.length ? 'The ' + (f.oily > 1 ? many(f.oily, 'transformer') + ' hold ' : 'transformer holds ') : R.cap(many(f.oily, 'oil-filled unit')) + (f.oily > 1 ? ' hold ' : ' holds ')) + R.group(f.oil) + ' litres of insulating oil' + (f.oily > 1 ? ' between them' : '') + '.';
    if(oilP || f.fire || f.drain || f.has('nwall')){
      d.h(R.cap(R.list([oilP && 'oil', f.drain && 'water', f.fire && 'fire', f.has('nwall') && 'noise'].filter(Boolean))));
      d.p(oilP, f.bunds && f.bunds >= f.oily && (f.oily > 1 ? 'Each stands' : 'It stands') + ' in a concrete bund that catches the oil if the tank leaks.', f.separator && 'Rainwater from the yard passes through an oil separator before it leaves the drains.', !f.separator && f.drain && 'Drains collect the rainwater of the yard.', f.fire && 'Fire walls stand beside the transformers.'.replace('beside the transformers', f.has('fw') && !f.tx.length ? 'in the yard' : 'beside the transformers'), f.has('nwall') && 'A noise wall holds back the hum of the equipment behind it.');
    }
    if(f.has('aux') || f.has('dg')){
      d.h('The substation’s own supply');
      d.p(f.has('aux') && R.cap(many(f.has('aux'), 'auxiliary transformer')) + (f.has('aux') > 1 ? ' supply' : ' supplies') + ' the substation’s own lighting, controls and cooling at low voltage.', f.has('dg') && (f.has('dg') > 1 ? R.cap(many(f.has('dg'), 'standby generator')) + ' take' : 'A standby generator takes') + ' over when that supply is lost.'.replace('that supply', f.has('aux') ? 'that supply' : 'the substation’s own supply'));
    }
  }

  function low(s){ return /^[A-Z][A-Z]|^[A-Z]\d/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1); }
  function plural(s){ return /y$/.test(s) && !/[aeo]y$/.test(s) ? s.slice(0, -1) + 'ies' : /s$/.test(s) ? s : s + 's'; }
  function where(q){ return q.yard ? (q.indoor ? 'on the building of the ' : 'in the ') + q.name : 'at the top of the ' + low(q.n > 1 ? plural(q.name) : q.name); }
  function h(F, k){ var q = F.filter(function(v){ return v.key === k; })[0]; return q ? q.h : ''; }
  // "2 × 60 MVA, 132/33 kV"
  function groups(T){
    var by = {}, keys = [];
    T.forEach(function(t){ var k = t.mva + ' MVA, ' + t.ratio + ' kV'; if(!by[k]){ by[k] = 0; keys.push(k); } by[k]++; });
    return keys.map(function(k){ return by[k] + ' × ' + k; });
  }
  function others(f){
    return ['pst', 'reactor', 'capbank', 'hfilter', 'statcom', 'syncon'].map(function(k){ var q = f.features.filter(function(v){ return v.key === k; })[0]; return q ? q.n + ' × ' + low(q.name) : ''; }).filter(Boolean);
  }
  function what(q, R, tx){
    if(q.yard) return q.indoor ? 'Switchgear in a building, which connects and disconnects each circuit at ' + q.kv + ' kV' : 'Open-air equipment that connects and disconnects each circuit at ' + q.kv + ' kV';
    if(q.key === 'tx'){ var v = []; tx.forEach(function(t){ t.winds.forEach(function(k){ if(k && v.indexOf(k) < 0) v.push(k); }); }); v.sort(function(a, b){ return b - a; }); return 'Changes the voltage between ' + R.list(v.map(function(k){ return k + ' kV'; })); }
    if(q.key === 'bld') return q.control ? 'Houses the equipment that controls and protects the substation' : 'Houses switchgear and control equipment';
    return WHAT[q.key] || '';
  }

  global.ToolReport.define('substation-designer/builder#substation-fact-sheet', {
    name: 'Substation Designer', advice: 'engineering, safety or property',
    basis: 'The facts and pictures come from the design as it was drawn in the tool, with equipment of typical size.',
    disclaimer: 'The design is a concept. Sizes, heights and looks change with the equipment that is bought and with the detailed design, so this document is not a commitment to what will be built, and it is not a survey, a safety assessment or a planning application.', write: write });
})(window);
