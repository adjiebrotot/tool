/* ──────────────────────────────────────────────────────────────────────────
   WFPlan: from a site and a goal to a farm

   Puts the parts together: the open land, the wind, the search for places, then
   roads, pads, cable, soil, battery and money. The page never calls the heavy
   steps itself: a worker runs WFPlan.ops, and WFPlan.optimise hands them out,
   one start to a worker. The test plan runs the same steps in one thread.

   A job J (all lengths in metres, x east and y north):
     rings       boundaries                   feats   what to keep away from (FarmLand.mask)
     ground      heights grid or null         steep   steepest ground for a turbine, %
     hub         { x, y } grid connection     grid    its limit, MW
     wind        sectors (WF.stats, typed)    rec     the hourly record, packed, or null
     ti rho T    turbulence, air at the ground, °C
     types       turbine records to choose from
     hubs        { opt, lo, hi, at, two }     tip, clear   highest tip, lowest blade
     near along  rotor widths apart           rows    straight rows
     goal        { kind: 'set' | 'most', mw, limit }
     money loss  FarmMoney's prices; other losses, 0…1
     earth       { on, o } FarmEarth's prices  road { w, climb, bend, tilt }   cable { cap }
     battery     { mode: 'none' | 'set' | 'best', mw, mwh, P }   shift  hours from UTC
     held        turbines that stay where they are: [{ x, y, H, type, ghost, id }]
     starts      how many places to begin from
   ────────────────────────────────────────────────────────────────────────── */
(function(root, make){
  var req = typeof require === 'function';
  var api = req ? make(require('./wf-core.js'), require('../farm-kit/land.js'), require('../farm-kit/heights.js'), require('../farm-kit/earthworks.js'), require('../farm-kit/roads.js'), require('../farm-kit/cable.js'), require('../farm-kit/money.js'), require('../farm-kit/battery.js'))
                : make(root.WF, root.FarmLand, root.FarmHeights, root.FarmEarth, root.FarmRoads, root.FarmCable, root.FarmMoney, root.FarmBattery);
  if(typeof module === 'object' && module.exports) module.exports = api; else root.WFPlan = api;
})(typeof self !== 'undefined' ? self : this, function(WF, FL, FH, FE, FR, FC, FM, FB){
  'use strict';
  var P = {}, MOST = 150;
  P.MOST = MOST; P.KM2 = 200; P.STEP = 5;
  // Cable is longer than the road it lies in, since circuits share it. The search uses this until the real lengths are known.
  P.SHARE = 1.6;

  /* ── One job, made ready ── */
  P.ready = function(J){
    var c = { J: J, T: J.types.map(function(r){ return WF.turbine(r); }), masks: {}, fields: {}, held: (J.held || []).map(function(h){ return Object.assign({}, h); }) };
    c.at = J.ground ? function(x, y){ return FH.at(J.ground, x, y); } : null;
    // Too steep, or outside the ground the reader left to the tool
    var hill = J.ground && J.steep > 0, only = J.only && J.only.length ? J.only : null;
    c.steep = hill || only ? function(x, y){ return (hill && FH.fall(J.ground, x, y).slope > J.steep) || (only && !only.some(function(r){ return FL.inside([r], x, y); })); } : null;
    c.E = Object.assign({}, FE.DEF, J.earth && J.earth.o || {}, { roadW: J.road && J.road.w || FE.DEF.roadW, climb: J.road && J.road.climb || FE.DEF.climb, bend: J.road && J.road.bend || FE.DEF.bend });
    c.price = FM.worth(J.money, null);
    // A published test case brings its own wake rule and power curve (law: { mw, ci, vr, co })
    var law = J.law; c.law = law ? { method: 'iea', cubic: function(v){ return v < law.ci || v >= law.co ? 0 : v >= law.vr ? law.mw : law.mw * Math.pow((v - law.ci) / (law.vr - law.ci), 3); } } : null;
    c.line = J.money.road + P.SHARE * J.money.cable;
    var shut = (J.feats || []).filter(function(q){ return q.area && q.cls !== 'home'; }).map(function(q){ return { g: q.g, b: FL.box(q.g) }; });
    c.shut = function(x, y){ for(var i = 0; i < shut.length; i++){ var b = shut[i].b; if(x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1 && FL.inside(shut[i].g, x, y)) return true; } return false; };
    var rings = J.rings || [];
    c.within = function(x, y){ if(!rings.length) return true; for(var i = 0; i < rings.length; i++) if(FL.inside([rings[i]], x, y)) return true; return false; };
    var out = J.hub && !c.within(J.hub.x, J.hub.y);
    // Roads stay on the land, unless the grid connection is off it
    var room = rings.length ? FL.box(rings.concat(J.hub ? [[[J.hub.x, J.hub.y]]] : [])) : null, far = out ? 2000 : 0;
    c.finder = FR.finder({ at: c.at, climb: c.E.climb, box: room && { x0: room.x0 - far, y0: room.y0 - far, x1: room.x1 + far, y1: room.y1 + far }, closed: function(x, y){ return c.shut(x, y) || (!out && !c.within(x, y)); } });
    return c;
  };
  // Where turbines of one rotor and tip height may stand
  P.mask = function(c, D, tip){
    var J = c.J, home = J.homeTips > 0 ? J.homeTips * tip : null, k = D + '|' + (home || '');
    if(c.masks[k]) return c.masks[k];
    var feats = home == null ? J.feats : J.feats.map(function(q){ return q.cls === 'home' ? Object.assign({}, q, { dist: home }) : q; });
    return c.masks[k] = FL.mask({ rings: J.rings, inset: D / 2, cell: 25, feats: feats, steep: c.steep });
  };
  // The hub heights one turbine may have, every five metres
  P.heights = function(J, D){
    var lo = Math.max(J.hubs.lo || 0, D / 2 + J.clear), hi = Math.min(J.hubs.hi || 1e9, J.tip - D / 2), s = P.STEP;
    lo = Math.ceil(lo / s - 1e-9) * s; hi = Math.floor(hi / s + 1e-9) * s;
    return hi >= lo ? [lo, hi] : null;
  };
  P.field = function(c, k, H){
    var key = k + '|' + H; if(c.fields[key]) return c.fields[key];
    return c.fields[key] = WF.field(c.T[k], H, { wind: c.J.wind, ti: c.J.ti, rho: WF.density(c.J.rho, H, c.J.T), per: c.J.wind.kind === 'states' ? 1 : 3, method: c.law ? c.law.method : undefined, cubic: c.law ? c.law.cubic : undefined });
  };
  function mwOf(c, turbs){ return turbs.reduce(function(s, t){ return s + (t.ghost ? 0 : c.T[t.k].mw); }, 0); }

  /* ── What a set of turbines costs to build, but for road and cable ── */
  P.build = function(c, turbs){
    var J = c.J, out = { rotor: 0, nacelle: 0, tower: 0, base: 0, erect: 0, transport: 0, pad: 0 }, seen = {};
    turbs.forEach(function(t){ if(t.ghost) return; var key = t.k + '|' + t.H, q = seen[key] || (seen[key] = FM.turbine(J.types[t.k], t.H, J.money)); for(var n in out) out[n] += q[n]; });
    return out;
  };
  function sum(o){ var s = 0; for(var k in o) s += o[k]; return s; }

  /* The energy of a farm, with one or both wake methods. fine: small steps in direction, for the figures shown.
     Speeds go by half a metre a second either way: with whole ones the error swings by 0.6% from one hub height
     to another, enough to pick the wrong one. */
  P.energy = function(c, turbs, o){
    var J = c.J, all = turbs.map(function(t){ return { x: t.x, y: t.y, H: t.H, t: c.T[t.k], ghost: t.ghost }; }), n = 0, H = 0;
    turbs.forEach(function(t){ if(!t.ghost){ H += t.H; n++; } });
    H = n ? H / n : 100;
    return WF.score(all, { wind: J.wind, ti: J.ti, rho: WF.density(J.rho, H, J.T), loss: J.loss, grid: J.grid, method: c.law ? c.law.method : o && o.method || 'main', cubic: c.law ? c.law.cubic : undefined, matrix: !!(o && o.matrix), per: o && o.fine ? 6 : 2, dv: 0.5 });
  };
  P.money = function(c, build, sold, mw, eve, battery){
    return FM.npc({ build: build, energy: sold, eveShare: eve, mw: mw, gridMw: c.J.grid || mw, M: c.J.money, battery: battery || null }, c.J.sure);
  };

  /* ── One start: n turbines of type k at height H, from a seed ── */
  P.explore = function(c, q, say, stop){
    var J = c.J, D = c.T[q.k].D, m = P.mask(c, D, q.H + D / 2), F = [P.field(c, q.k, q.H)], hub = J.hub, held = [], groundCost = null;
    c.held.forEach(function(h){ var i = F.length; if(h.k === q.k && h.H === q.H) i = 0; else F.push(P.field(c, h.k, h.H)); held.push({ x: h.x, y: h.y, f: i, ghost: h.ghost }); });
    var free = Math.max(0, q.n - held.filter(function(h){ return !h.ghost; }).length);
    if(J.earth && J.earth.on && J.ground){ var G = J.ground; groundCost = function(x, y){ return FE.quick(FH.fall(G, x, y).slope, c.E); }; }
    var hubGap = hub ? D * D : 0;
    var S = {
      fields: F, f: 0, free: free, fixed: held, near: J.near, along: J.along || 0, axis: WF.mainWind(J.wind), hub: hub ? [hub] : [], line: c.line, worth: c.price * (1 - J.loss),
      ok: hub ? function(x, y){ return (x - hub.x) * (x - hub.x) + (y - hub.y) * (y - hub.y) >= hubGap && m.ok(x, y); } : m.ok, pick: m.pick, cost: groundCost, box: m.box, span: Math.max(m.box.x1 - m.box.x0, m.box.y1 - m.box.y0)
    };
    // A move costs more the more turbines there are and brings less: over 45 of them each gets fewer (150 on 200 km² end within 0.2% with a quarter of the moves)
    var each = J.law ? Math.min(q.each || 3000, 900000 / Math.max(1, free)) : (q.each || 3000) * Math.pow(Math.min(1, 45 / Math.max(1, free)), 1.3);
    var r = J.rows ? WF.rows(S, { seed: q.seed, tries: q.tries || 200, tick: say, stop: stop }) : WF.search(S, { seed: q.seed, moves: q.moves == null ? each * Math.max(4, free) : q.moves, start: q.start, heat: q.heat, tick: say, stop: stop });
    if(!r.full) return { full: false, fits: (r.fits || 0) + held.filter(function(h){ return !h.ghost; }).length, k: q.k, H: q.H, n: q.n, seed: q.seed };
    var i = 0, turbs = r.turbs.map(function(t){ if(t.fixed){ var h = c.held[i++]; return { x: h.x, y: h.y, H: h.H, k: h.k, ghost: h.ghost, id: h.id, held: true }; } return { x: Math.round(t.x * 10) / 10, y: Math.round(t.y * 10) / 10, H: q.H, k: q.k }; });
    // Rounding to a tenth of a metre must not put one over a limit: take the nearest tenth that keeps to them all
    turbs.forEach(function(t){
      if(t.held || S.ok(t.x, t.y)) return; var X = t.x, Y = t.y, b = 1e9;
      for(var u = -5; u <= 5; u++) for(var v = -5; v <= 5; v++){ var g = u * u + v * v, x = Math.round(X * 10 + u) / 10, y = Math.round(Y * 10 + v) / 10; if(g < b && S.ok(x, y)){ b = g; t.x = x; t.y = y; } }
    });
    return Object.assign({ full: true, k: q.k, H: q.H, n: q.n, seed: q.seed, turbs: turbs, line: r.length }, P.quick(c, turbs, r.length));
  };
  // Net present cost with the full wake sum and straight roads
  P.quick = function(c, turbs, length){
    var E = P.energy(c, turbs), B = sum(P.build(c, turbs)) + length * c.line + (c.J.money.grid || 0), mw = mwOf(c, turbs), N = P.money(c, B, E.sold, mw, null);
    return { npc: N.npc, energy: E.sold, wake: E.wake, mw: mw, spend: N.build + N.run };
  };
  P.straight = function(c, turbs){ var x = [], y = []; if(c.J.hub){ x.push(c.J.hub.x); y.push(c.J.hub.y); } turbs.forEach(function(t){ if(!t.ghost){ x.push(t.x); y.push(t.y); } }); return x.length > 1 ? WF.tree(x, y, x.length) : 0; };

  /* ── Hub heights every five metres, with the places held ──
     Returns the curve and, for turbines the search placed, the best height. */
  P.fine = function(c, q){
    var t0 = q.turbs.filter(function(t){ return !t.held; })[0], k = t0 ? t0.k : q.k, R = P.heights(c.J, c.T[k].D), length = P.straight(c, q.turbs), out = [];
    if(!R || !t0) return { curve: [], H: q.H };
    for(var H = R[0]; H <= R[1]; H += P.STEP){
      if(c.J.homeTips > 0 && H !== t0.H){ var m = P.mask(c, c.T[k].D, H + c.T[k].D / 2); if(!q.turbs.every(function(t){ return t.held || m.ok(t.x, t.y); })) continue; }
      var r = P.quick(c, q.turbs.map(function(t){ return t.held ? t : Object.assign({}, t, { H: H }); }), length);
      out.push({ H: H, npc: r.npc, energy: r.energy, spend: r.spend });
    }
    var b = out.reduce(function(a, r){ return !a || r.npc < a.npc ? r : a; }, null);
    return { curve: out, H: b ? b.H : t0.H, npc: b ? b.npc : null };
  };
  // Two hub heights in one farm (T8): each turbine takes the other height where that lowers the net present cost
  P.twoHeights = function(c, q, stop){
    var k = q.turbs.filter(function(t){ return !t.held; })[0].k, R = P.heights(c.J, c.T[k].D), H0 = q.H, length = P.straight(c, q.turbs), best = { npc: P.quick(c, q.turbs, length).npc, turbs: q.turbs, H2: null };
    if(!R) return best;
    [-40, -20, 20, 40].forEach(function(d){
      var H2 = H0 + d; if(H2 < R[0] || H2 > R[1]) return;
      var cur = q.turbs, npc = P.quick(c, cur, length).npc;
      for(var i = 0; i < cur.length; i++){ if(cur[i].held || (stop && stop())) continue; var next = cur.slice(); next[i] = Object.assign({}, cur[i], { H: cur[i].H === H0 ? H2 : H0 }); var v = P.quick(c, next, length).npc; if(v < npc - 1){ npc = v; cur = next; } }
      if(npc < best.npc - 1) best = { npc: npc, turbs: cur, H2: H2 };
    });
    return best;
  };

  /* A piece of ground shaped by hand, as FarmEarth builds it. q: { k, p, … } with a level or none, which the tool then sets so cut equals fill */
  P.work = function(q, at, E){
    var b = q.batter == null ? undefined : q.batter;
    if(q.k === 'level') return { t: 'level', ring: q.p, level: q.z == null ? FE.balance(at, q.p, E, b) : q.z, batter: b };
    if(q.k === 'raise') return { t: 'raise', ring: q.p, by: q.by == null ? 1 : q.by, batter: b };
    if(q.k === 'basin') return { t: 'basin', ring: q.p, depth: q.depth || 2, batter: b };
    if(q.k === 'drain') return { t: 'drain', line: q.p, w: q.w || 2, depth: q.depth || 1, batter: b };
    if(q.k === 'strip'){ var g = FE.grade(at, FR.round(q.p, q.bend || E.bend).path, Object.assign({}, E, { climb: q.climb || E.climb })); return { t: 'road', st: g.st, w: q.w || E.roadW, steep: g.steep, batter: b }; }
    if(q.k === 'slope'){
      var c = FL.centre(q.p), a = (q.dir || 0) * Math.PI / 180, f = (q.pct == null ? 2 : q.pct) / 100, z = q.z;
      if(q.two && q.z1 != null && q.z2 != null){ // from one level at the top edge to another at the foot, along the way it falls
        var t = q.p.map(function(p){ return p[0] * Math.sin(a) + p[1] * Math.cos(a); }), t0 = Math.min.apply(null, t), t1 = Math.max.apply(null, t); f = (q.z1 - q.z2) / Math.max(1, t1 - t0);
        z = q.z1 - f * (c[0] * Math.sin(a) + c[1] * Math.cos(a) - t0);
      } else if(z == null) z = FE.balance(at, q.p, E, b);
      return { t: 'slope', ring: q.p, plane: { x: c[0], y: c[1], z: z, gx: -Math.sin(a) * f, gy: -Math.cos(a) * f }, batter: b };
    }
    var l = q.l || 40, w = q.w || 25, y = FE.pad(at, q.x, q.y, q.a || 0, Object.assign({}, E, { padL: l, padW: w }), q.z == null ? null : q.z, 2);
    return { t: 'pad', cx: q.x, cy: q.y, ang: q.a || 0, l: l, w: w, level: y.level, batter: b };
  };

  /* ── The whole design, with real roads, pads, cable, soil and battery ──
     D: { turbs: [{ x, y, H, k, ghost, id, pad: { ang, side, level } or null }], works: ground shaped by hand (P.work), cable: metres of cable drawn by hand,
          roads: [[[x, y], …], …] drawn by hand, bare: true for turbines without roads yet }
     o: { fine: small steps in the wake sums, both: also the upper wake method } */
  P.design = function(c, D, o){
    var J = c.J, own = D.turbs.filter(function(t){ return !t.ghost; }), mw = mwOf(c, own), at = c.at || function(){ return 0; }, out = { mw: mw, n: own.length };
    o = o || {};
    // Pads first: the road meets each at its level
    var pads = own.map(function(t){
      var p = t.pad, e = Object.assign({}, c.E, p && p.l ? { padL: p.l } : {}, p && p.w ? { padW: p.w } : {}), free = function(x, y){ return c.within(x, y) && !c.shut(x, y); }, q;
      if(!c.at){ var a0 = p && p.ang != null ? p.ang : 0, s0 = p && p.side || 1, m0 = FE.padAt(t.x, t.y, a0, s0, e); q = { cx: m0[0], cy: m0[1], ang: a0, side: s0, level: 0, cut: 0, fill: 0, area: e.padL * e.padW, cost: 0, flat: 0 }; }
      else if(p && p.ang != null){ var s1 = p.side || 1, m1 = p.cx != null ? [p.cx, p.cy] : FE.padAt(t.x, t.y, p.ang, s1, e); q = FE.pad(at, m1[0], m1[1], p.ang, e, p.level == null ? null : p.level, 2); q.side = s1; q.cost = FE.padCost(q, e); var f1 = FE.padAt(t.x, t.y, 0, 1, e); q.flat = FE.pad(at, f1[0], f1[1], 0, e, null, 2).cut; }
      else { var key = 'pad' + t.x + ',' + t.y + (p ? ',' + p.l + ',' + p.w : ''); q = c[key] || (c[key] = FE.bestPad(at, t.x, t.y, e, free)); if(p && p.level != null){ q = Object.assign({}, FE.pad(at, q.cx, q.cy, q.ang, e, p.level, 2), { side: q.side, flat: q.flat }); q.cost = FE.padCost(q, e); } }
      q.l = e.padL; q.w = e.padW; return q;
    });
    // Roads and circuits, unless there is no grid connection yet
    var nodes = [], plan = null;
    if(J.hub && own.length){
      nodes = [{ x: J.hub.x, y: J.hub.y, mw: 0 }].concat(own.map(function(t){ return { x: t.x, y: t.y, mw: c.T[t.k].mw }; }));
      plan = FC.plan(nodes, { finder: c.finder, cap: J.cable && J.cable.cap || 33, road: J.money.road, cable: J.money.cable });
    }
    var roads = [], works = [], steepest = 0, tight = 0, cutOff = 0;
    if(plan) for(var i = 1; i < nodes.length; i++){
      var ed = plan.tree.edge[i], rd = FR.round(ed.path, c.E.bend), g = FE.grade(at, rd.path, c.E);
      if(ed.cut) cutOff++;
      tight += rd.tight; steepest = Math.max(steepest, g.steep);
      roads.push({ a: plan.tree.parent[i] - 1, b: i - 1, path: rd.path, len: ed.len, steep: g.steep, straight: !!ed.straight, cut: !!ed.cut, circuit: plan.circuits.of[i], share: plan.circuits.share[i], st: g.st });
    }
    var hand = (D.roads || []).map(function(r, n){ var rd = FR.round(r.path, r.bend || c.E.bend), g = FE.grade(at, rd.path, Object.assign({}, c.E, r.climb ? { climb: r.climb } : {})); steepest = Math.max(steepest, g.steep); tight += rd.tight; return { hand: n, path: rd.path, len: g.len, steep: g.steep, w: r.w, st: g.st }; });
    if(c.at){
      roads.concat(hand).forEach(function(r){ works.push({ t: 'road', st: r.st, w: r.w || c.E.roadW }); });
      pads.forEach(function(p){ works.push({ t: 'pad', cx: p.cx, cy: p.cy, ang: p.ang, l: p.l, w: p.w, level: p.level }); });
      (D.works || []).forEach(function(q){ var w = P.work(q, at, c.E); works.push(w); if(w.steep) steepest = Math.max(steepest, w.steep); });
      var B = FE.build(at, works, Object.assign({ cell: o.cell || 2 }, c.E)), nr = roads.length + hand.length, add = function(a, b, k){ var s = 0; for(var i = a; i < b; i++) s += B.each[i][k]; return s; };
      out.earth = { cut: B.cut, fill: B.fill, kept: B.kept, bring: B.bring, take: B.take, area: B.area, cost: B.cost, deepCut: B.deepCut, deepFill: B.deepFill, roads: { cut: add(0, nr, 'cut'), fill: add(0, nr, 'fill') }, pads: { cut: add(nr, nr + pads.length, 'cut'), fill: add(nr, nr + pads.length, 'fill') }, hand: { cut: add(nr + pads.length, works.length, 'cut'), fill: add(nr + pads.length, works.length, 'fill') },
                    each: B.each.slice(nr + pads.length).map(function(e, i){ var w = works[nr + pads.length + i]; return { cut: e.cut, fill: e.fill, area: e.area, level: w.level == null ? w.plane ? w.plane.z : null : w.level }; }), flat: pads.reduce(function(s, p){ return s + (p.flat || 0); }, 0), alone: pads.reduce(function(s, p){ return s + p.cut; }, 0), pits: own.length * FE.pit(c.E) };
      // Each pad's soil as the whole site counts it, so every list of pads adds up to the site's
      pads.forEach(function(p, i){ var e = B.each[nr + i]; p.cut = e.cut; p.fill = e.fill; p.cost = FE.padCost(p, c.E); });
    }
    if(o.stations === false) roads.forEach(function(r){ r.st = null; }); else out.works = works;
    out.pads = pads; out.roads = roads; out.hand = hand; out.steepest = steepest; out.tight = tight; out.cutOff = cutOff;
    out.roadLen = (plan ? plan.road : 0) + hand.reduce(function(s, r){ return s + r.len; }, 0);
    out.cableLen = (plan ? plan.cable : 0) + (D.cable || 0);
    out.circuits = plan ? plan.circuits.list.map(function(q){ return { turbs: q.nodes.map(function(v){ return v - 1; }), mw: q.mw, own: q.own, trunk: q.trunk, len: q.len }; }) : [];
    out.circuitOf = own.map(function(t, i){ return plan ? plan.circuits.of[i + 1] : -1; });
    // Energy, by both wake methods
    var all = own.concat(D.turbs.filter(function(t){ return t.ghost; }));
    var need = !!(J.rec && own.length), E = P.energy(c, all, { fine: o.fine !== false, matrix: need }), U = o.both === false || c.law ? null : P.energy(c, all, { fine: false, method: 'park' }), U0 = U && o.fine !== false ? P.energy(c, all, { fine: false }) : null;
    out.free = E.free; out.gross = E.e; out.wake = E.wake; out.sold = E.sold; out.over = E.over;
    // The upper method runs on wider steps, so it is set beside the main one on the same steps
    out.wakeUp = U ? Math.max(E.wake, U0 ? U.wake + (E.wake - U0.wake) : U.wake) : null;
    out.each = E.each.slice(0, own.length).map(function(q){ return { e: q.e * (1 - J.loss), free: q.free, wake: q.wake, v: q.v, u: q.u }; });
    out.byDir = sectors(E.byDir, J.wind);
    out.hub = own.length ? WF.meanAt(J.wind, own.reduce(function(s, t){ return s + t.H; }, 0) / own.length) : null;
    out.cf = mw > 0 ? E.sold / (mw * 8760) : 0;
    // Money
    var B0 = P.build(c, own), eve = null, build = Object.assign({}, B0, { road: out.roadLen * J.money.road, cable: out.cableLen * J.money.cable, grid: J.money.grid || 0, earth: J.earth && J.earth.on && out.earth ? out.earth.cost : 0 }), usd = sum(build), hrs = null, M = J.money, size = J.battery || { mode: 'none' };
    if(need){
      hrs = WF.hours(J.rec, J.wind, E, { loss: J.loss });
      var sp = FB.split(hrs, J.rec.t0, J.shift || 0, J.grid, null); eve = sp.share;
    }
    function net(f){ return P.money(c, usd, E.sold, mw, eve, f); }
    var p0 = +M.price || 0, pe = M.eve == null || M.eve === '' ? p0 : +M.eve, pay = p0 > 0 ? pe / p0 : pe > 0 ? 9 : 1, bo = { eff: size.P ? size.P.eff : FB.DEF.eff, grid: J.grid, pay: pay, P: size.P || FB.DEF }, BT = null;
    if(size.mode === 'best' && hrs){
      BT = FB.best(hrs, J.rec.t0, J.shift || 0, bo, function(f){ return net(f).npc; });
      out.battery = { size: BT.size, tried: BT.tried, none: BT.none, flows: BT.flows || null, flat: Math.abs(pe - p0) < 0.005, over: sp.over };
    } else if(size.mode === 'set' && size.mw > 0 && size.mwh > 0){
      var fl = hrs ? FB.flows(FB.run(hrs, J.rec.t0, J.shift || 0, Object.assign({}, bo, { mw: size.mw, mwh: size.mwh })), { mw: size.mw, mwh: size.mwh }, bo.P) : FB.flows({ day: 0, eve: 0, saved: 0 }, { mw: size.mw, mwh: size.mwh }, bo.P);
      out.battery = { size: { mw: size.mw, mwh: size.mwh }, flows: fl, none: net(null).npc };
    }
    var N = net(out.battery && out.battery.flows || null);
    build.battery = out.battery && out.battery.flows ? out.battery.flows.build : 0;
    out.build = build; out.usd = N.build; out.run = N.run; out.rev = N.revenue; out.npc = N.npc; out.lo = N.lo; out.hi = N.hi; out.breakEven = N.breakEven; out.lines = N.lines; out.close = N.close; out.eve = eve; out.years = N.years;
    out.near = P.closest(own, c);
    return out;
  };
  function sectors(byDir, wind){
    if(wind.kind === 'states') return byDir.map(function(d){ return { dir: d.dir, e: d.e, free: d.free }; });
    var S = wind.f.length, o = []; for(var i = 0; i < S; i++) o.push({ dir: i * 360 / S, e: 0, free: 0 });
    byDir.forEach(function(d){ o[d.sector].e += d.e; o[d.sector].free += d.free; });
    return o;
  }
  // The two turbines that stand closest, in metres and in rotor widths
  P.closest = function(turbs, c){
    var b = null;
    for(var i = 0; i < turbs.length; i++) for(var j = i + 1; j < turbs.length; j++){ var d = Math.hypot(turbs[i].x - turbs[j].x, turbs[i].y - turbs[j].y), D = Math.max(c.T[turbs[i].k].D, c.T[turbs[j].k].D); if(!b || d / D < b.rotors) b = { a: i, b: j, m: d, rotors: d / D }; }
    return b;
  };

  /* ── What the worker can be asked to do ── */
  P.ops = {
    look: function(c){
      var J = c.J;
      return { types: J.types.map(function(r, k){
        var R = P.heights(J, r.rotor), out = { k: k, id: r.id, H: R };
        if(!R) return out;
        var Hs;
        if(!J.hubs.opt) Hs = [Math.min(R[1], Math.max(R[0], J.hubs.at))];
        else { var n = Math.min(5, Math.round((R[1] - R[0]) / P.STEP) + 1); Hs = []; for(var i = 0; i < n; i++){ var h = n === 1 ? R[0] : R[0] + Math.round((R[1] - R[0]) * i / (n - 1) / P.STEP) * P.STEP; if(Hs.indexOf(h) < 0) Hs.push(h); } }
        out.Hs = Hs; out.fixed = J.hubs.opt ? null : J.hubs.at;
        var m = P.mask(c, r.rotor, Hs[0] + r.rotor / 2); out.open = m.km2.open; out.squares = m.squares;
        return out;
      }) };
    },
    explore: P.explore, fine: P.fine, two: function(c, q, say, stop){ return P.twoHeights(c, q, stop); },
    design: function(c, q){ return P.design(c, q.D, q.o); }
  };

  /* ── The whole search ──
     pool(op, arg, tick) → a promise; calls may run side by side. o: { say(state), stopped() }.
     Gives { best, kept, types, curve, spread, most, note }. A design found is { turbs, k, H, n, seed, …out of P.design }. */
  P.optimise = async function(J, pool, o){
    var S = { step: 0, done: 0, of: 1, best: null, trail: [], starts: [], kept: 0 }, set = J.goal.kind !== 'most', starts = J.starts || 8, t0 = Date.now();
    function say(){ if(o.say) o.say(S); }
    function stopped(){ return !!(o.stopped && o.stopped()); }
    function found(r){ if(!r || !r.full) return; if(S.best == null || r.npc < S.best){ S.best = r.npc; } S.trail.push([Date.now() - t0, S.best]); say(); }
    // Many tasks at once; a task that comes back after Stop is left out
    async function all(op, args, each, must){
      S.done = 0; S.of = args.length; say();
      var res = await Promise.all(args.map(function(a){ return stopped() && !must ? null : pool(op, a, function(q, v){ if(a.show != null && S.starts[a.show]){ S.starts[a.show].q = q; say(); } }).then(function(r){ S.done++; if(each && r) each(r, a); say(); return r; }); }));
      return res.filter(Boolean);
    }
    var heldMw = (J.held || []).filter(function(h){ return !h.ghost; }), hmw = heldMw.reduce(function(s, h){ return s + J.types[h.k].mw; }, 0), out = { kept: [], types: [], curve: [], most: null, note: null, stopped: false };
    say();
    var look = await pool('look', {}); S.step = 1; say();
    var can = look.types.filter(function(t){ return t.H && t.squares > 0 && J.choose.indexOf(t.k) >= 0; });
    out.look = look;
    if(!can.length){ out.note = look.types.every(function(t){ return !t.H || J.choose.indexOf(t.k) < 0; }) ? 'tall' : 'land'; return out; }
    S.step = 2; say();
    function most(k){ var by = set ? Math.floor((J.goal.mw - hmw) / J.types[k].mw + 1e-6) + heldMw.length : MOST; return Math.max(heldMw.length, Math.min(MOST, by)); }
    // Coarse: every type at a few heights, from two starts each
    S.step = 3; say();
    var one = can.length === 1 && can[0].Hs.length === 1, coarse = [], fits = {};
    if(set && one){ coarse = []; }
    else {
      var tasks = [];
      can.forEach(function(t){ var n = set ? most(t.k) : Math.min(most(t.k), Math.max(6, Math.round((J.grid || 100) / J.types[t.k].mw))); t.n = n; if(n < 1) return; t.Hs.forEach(function(H){ for(var s = 1; s <= 2; s++) tasks.push({ k: t.k, H: H, n: n, seed: s, each: 1600 }); }); });
      coarse = await all('explore', tasks, found);
      coarse.forEach(function(r){ if(!r.full) fits[r.k] = Math.max(fits[r.k] || 0, r.fits); });
      // Where they don't all fit: as many as do
      var again = []; can.forEach(function(t){ if(fits[t.k] > 0 && !coarse.some(function(r){ return r.full && r.k === t.k; })){ t.short = true; t.n = fits[t.k]; t.Hs.forEach(function(H){ again.push({ k: t.k, H: H, n: t.n, seed: 1, each: 1600 }); }); } });
      if(again.length && !stopped()) coarse = coarse.concat(await all('explore', again, found));
    }
    var byType = {};
    coarse.forEach(function(r){ if(r.full && (!byType[r.k] || r.npc < byType[r.k].npc)) byType[r.k] = r; });
    // Every five metres of hub height for the best of each type
    var tops = Object.keys(byType).map(function(k){ return byType[k]; });
    if(J.hubs.opt && tops.length && !stopped()){
      var fine = await all('fine', tops.map(function(r){ return { turbs: r.turbs, k: r.k, H: r.H }; }), null);
      fine.forEach(function(f, i){ if(!f.curve.length) return; var r = tops[i]; r.curve = f.curve; if(f.npc < r.npc){ r.turbs = r.turbs.map(function(t){ return t.held ? t : Object.assign({}, t, { H: f.H }); }); r.H = f.H; r.npc = f.npc; } });
    }
    tops.sort(function(a, b){ return a.npc - b.npc; });
    var win = tops[0] || (one ? { k: can[0].k, H: can[0].Hs[0], n: most(can[0].k) } : null);
    if(!win){ out.note = stopped() ? 'early' : 'land'; out.stopped = stopped(); return out; }
    // Most MW: how the net present cost moves with the number of turbines
    if(!set && !stopped()){
      var size = await sizes(tops.length ? tops : [win]);
      out.most = size; if(!size.pick){ out.note = 'nopay'; win = Object.assign({}, size.best, {}); } else win = size.pick;
      S.trail = []; S.best = null;
    }
    // Fewer turbines than asked, when the last ones lose money in a farm that pays
    if(set && tops.length && win.npc < 0 && win.n > 4 && !stopped()){
      var fewer = await all('explore', [0.95, 0.88, 0.8].map(function(q){ return Math.max(heldMw.length, Math.round(win.n * q)); }).filter(function(n, i, a){ return n < win.n && a.indexOf(n) === i; }).map(function(n){ return { k: win.k, H: win.H, n: n, seed: 1, each: 1600 }; }), found);
      fewer.forEach(function(r){ if(r.full && r.npc < win.npc - 0.002 * r.spend) win = r; });
    }
    // The winner from many starts
    S.starts = []; for(var s = 0; s < starts; s++) S.starts.push({ q: 0, npc: null }); say();
    var from = win.turbs ? win.turbs.filter(function(t){ return !t.held; }) : null;
    var runs = stopped() ? [] : await all('explore', S.starts.map(function(q, i){ return { k: win.k, H: win.H, n: win.n, seed: 101 + i, each: J.law ? 9000 : 2000, show: i, start: i === 0 && from ? from : null, heat: i === 0 && from ? 0.012 : null }; }), function(r, a){ S.starts[a.show].q = 1; if(r.full){ S.starts[a.show].npc = r.npc; found(r); } else S.starts[a.show].fits = r.fits; });
    var full = runs.filter(function(r){ return r.full; });
    if(!full.length && runs.length && set){
      // Not all of them fit: the most that do
      var fit = Math.max.apply(null, runs.map(function(r){ return r.fits; })); out.short = fit;
      while(fit > 0 && !full.length && !stopped()){ var f2 = await all('explore', S.starts.map(function(q, i){ return { k: win.k, H: win.H, n: fit, seed: 201 + i, each: 3000, show: i }; }), function(r, a){ S.starts[a.show].q = 1; if(r.full){ S.starts[a.show].npc = r.npc; found(r); } }); full = f2.filter(function(r){ return r.full; }); fit--; }
    }
    if(!full.length && win.turbs) full = [win];
    if(!full.length){ out.note = stopped() ? 'early' : 'land'; out.stopped = stopped(); return out; }
    full.sort(function(a, b){ return a.npc - b.npc; });
    // Score again, with the hub height tried once more on the best places
    S.step = 4; say();
    if(J.hubs.opt && !stopped()){
      var f3 = await pool('fine', { turbs: full[0].turbs, k: full[0].k, H: full[0].H });
      out.curve = f3 ? f3.curve : [];
      if(f3 && f3.curve.length && f3.H !== full[0].H) full.forEach(function(r){ r.turbs = r.turbs.map(function(t){ return t.held ? t : Object.assign({}, t, { H: f3.H }); }); r.H = f3.H; });
      if(J.hubs.two && !stopped()){ var tw = await pool('two', { turbs: full[0].turbs, H: full[0].H }); if(tw) out.two = { H2: tw.H2, saves: Math.max(0, full[0].npc - tw.npc) }; if(tw && tw.H2) full.unshift(Object.assign({}, full[0], { turbs: tw.turbs, npc: tw.npc, two: tw.H2 })); }
    }
    S.step = 5; say();
    var last = full.map(function(r){ return { D: { turbs: r.turbs }, o: { fine: true, both: true, stations: false }, r: r }; }), rest = (out.most ? Object.keys(out.most.by).map(function(k){ return out.most.by[k]; }) : tops).filter(function(r){ return r.k !== win.k; }).map(function(r){ return { D: { turbs: r.turbs }, o: { fine: true, both: true, stations: false }, r: r, other: true }; });
    var made = await all('design', last.concat(rest).map(function(q){ return { D: q.D, o: q.o, tag: q }; }).map(function(q){ var t = q.tag; delete q.tag; q.i = last.indexOf(t); if(q.i < 0) q.i = last.length + rest.indexOf(t); return q; }), function(r, a){ r.i = a.i; }, true);
    S.step = 6; say();
    var L = last.concat(rest);
    made.forEach(function(r){ var q = L[r.i]; r.turbs = q.r.turbs; r.k = q.r.k; r.H = q.r.H; r.seed = q.r.seed; r.two = q.r.two; r.other = !!q.other; });
    if(!made.length){ out.note = 'early'; out.stopped = true; return out; }
    made.sort(function(a, b){ return a.npc - b.npc; });
    if(out.most && out.most.pick && !stopped()) made = await edge(made);
    // A type that ends up cheaper once its roads and pads are counted takes the lead
    var lead = out.most && out.most.pick ? win.k : made[0].k, mine = made.filter(function(r){ return r.k === lead; }), others = made.filter(function(r, i, a){ return r.k !== lead && a.findIndex(function(q){ return q.k === r.k; }) === i; });
    out.best = mine[0];
    // Every design the figures can't tell apart: within 1% of the best one's building and running cost
    out.tie = 0.01 * (mine[0].usd + mine[0].run);
    out.spread = mine.length > 1 ? mine[mine.length - 1].npc - mine[0].npc : 0;
    out.kept = mine.filter(function(r){ return r.npc <= mine[0].npc + out.tie; });
    out.starts = mine.length;
    out.types = [mine[0]].concat(others).map(function(r){ return { k: r.k, id: J.types[r.k].id, n: r.n, mw: r.mw, H: r.H, wake: r.wake, sold: r.sold, usd: r.usd, npc: r.npc, kw: r.usd / r.mw / 1000, turbs: r.turbs }; }).sort(function(a, b){ return out.most && out.most.pick ? b.mw - a.mw : a.npc - b.npc; });
    look.types.forEach(function(t){ if(!t.H && J.choose.indexOf(t.k) >= 0) out.types.push({ k: t.k, id: t.id, tall: true }); });
    if(set && out.short == null) can.forEach(function(t){ if(t.short && t.k === out.best.k) out.short = t.n; });
    out.stopped = stopped(); out.ms = Date.now() - t0;
    say();
    return out;

    // Most MW: the look at the sizes gave each one start. With many starts and real roads one more turbine may still pay, or one too many may not
    async function edge(made){
      var L = J.goal.limit || 0, k = win.k, cost = function(l){ return l.reduce(function(m, r){ return Math.min(m, r.npc); }, Infinity); };
      var ours = made.filter(function(r){ return r.k === k && !r.other; }), others = made.filter(function(r){ return r.other; }), v = cost(ours), n = win.n, H = ours[0].H, good = v <= L ? { n: n, l: ours } : null, over = good ? null : n, seen = {};
      var rows = out.most.rows.filter(function(q){ return q.k === k; }).sort(function(p, q){ return p.n - q.n; }), i = rows.findIndex(function(q){ return q.n === n; }), a = rows[Math.max(0, i - 1)], b = rows[Math.min(rows.length - 1, i + 1)], rise = b.n > a.n ? Math.max(1e5, (b.npc - a.npc) / (b.n - a.n)) : 1e6;
      seen[n] = v;
      for(var t = 0; t < 5 && !stopped() && (!good || !over || over - good.n > 1); t++){
        var lo = good ? good.n + 1 : Math.max(1, heldMw.length), hi = over ? over - 1 : MOST; if(hi < lo) break;
        n = Math.max(lo, Math.min(hi, n + (v <= L ? Math.max(1, Math.floor((L - v) / rise)) : -Math.max(1, Math.ceil((v - L) / rise)))));
        var runs = (await all('explore', S.starts.map(function(q, i){ return { k: k, H: H, n: n, seed: 401 + i, each: 2000 }; }), null)).filter(function(r){ return r.full; });
        if(!runs.length){ if(stopped()) break; over = n; v = L + rise; continue; }
        var l = await all('design', runs.map(function(r, i){ return { D: { turbs: r.turbs }, o: { fine: true, both: true, stations: false }, i: i }; }), function(r, a){ r.i = a.i; }, true);
        l.forEach(function(r){ var q = runs[r.i]; r.turbs = q.turbs; r.k = k; r.H = H; r.seed = q.seed; });
        if(!l.length) break;
        v = cost(l); seen[n] = v; if(v <= L) good = { n: n, l: l }; else over = n;
      }
      out.most.rows = out.most.rows.filter(function(q){ return q.k !== k || seen[q.n] == null; }).concat(Object.keys(seen).map(function(q){ return { k: k, n: +q, mw: +q * J.types[k].mw, npc: seen[q] }; }));
      if(!good) return made;
      return good.l.concat(others).sort(function(a, b){ return a.npc - b.npc; });
    }
    async function sizes(list){
      var L = J.goal.limit || 0, rows = [], pick = null, best = null, by = {};
      // Two passes: a spread of sizes for the best two types, then the sizes in between
      for(var q = 0; q < Math.min(2, list.length); q++){
        var r = list[q], got = [], cap = MOST;
        var first = [0.06, 0.12, 0.2, 0.32, 0.48, 0.68, 0.85, 1].map(function(f){ return Math.max(1, heldMw.length, Math.round(f * MOST)); });
        var res = await all('explore', first.map(function(n){ return { k: r.k, H: r.H, n: n, seed: 1, each: 1000 }; }), null);
        res.forEach(function(x){ if(x.full) got.push(x); else cap = Math.min(cap, Math.max(x.fits, 1)); });
        for(var pass = 0; pass < 5 && !stopped(); pass++){
          got.sort(function(a, b){ return a.n - b.n; });
          var good = got.filter(function(x){ return x.npc <= L; }), hi = good.length ? good[good.length - 1].n : 0, up = got.filter(function(x){ return x.n > hi; })[0], top = up ? up.n : Math.min(MOST, cap), low = got.reduce(function(a, x){ return !a || x.npc < a.npc ? x : a; }, null), want = [];
          if(hi && top - hi > 1) [0.25, 0.5, 0.75].forEach(function(f){ want.push(Math.round(hi + (top - hi) * f)); });
          else if(hi && !up && cap > hi) want.push(cap);
          if(low && pass < 2){ var li = got.indexOf(low); if(li > 0) want.push(Math.round((got[li - 1].n + low.n) / 2)); if(li < got.length - 1) want.push(Math.round((got[li + 1].n + low.n) / 2)); }
          want = want.filter(function(n, i, a){ return n > 0 && a.indexOf(n) === i && !got.some(function(x){ return x.n === n; }); });
          if(!want.length) break;
          (await all('explore', want.map(function(n){ return { k: r.k, H: r.H, n: n, seed: 1, each: 1200 }; }), null)).forEach(function(x){ if(x.full) got.push(x); else cap = Math.min(cap, Math.max(1, x.fits)); });
        }
        got.sort(function(a, b){ return a.n - b.n; });
        got.forEach(function(x){ var y = by[x.k], ok = x.npc <= L; if(!y || (ok && !(y.npc <= L)) || (ok && x.n > y.n) || (!ok && !(y.npc <= L) && x.npc < y.npc)) by[x.k] = x; rows.push({ k: x.k, n: x.n, mw: x.mw, npc: x.npc, wake: x.wake }); if(x.npc <= L && (!pick || x.mw > pick.mw + 1e-6 || (Math.abs(x.mw - pick.mw) < 1e-6 && x.npc < pick.npc))) pick = x; if(!best || x.npc < best.npc) best = x; });
      }
      return { rows: rows, pick: pick, best: best, by: by };
    }
  };
  return P;
});
