/* ──────────────────────────────────────────────────────────────────────────
   FarmMoney: what a farm costs and earns over its life, in today's money

   Shared by the farm tools. No page and no network: a farm's build cost, its
   yearly costs and its revenue lines go in, and the net present cost comes out,
   split the way the page and the report show it. US$ throughout, before tax.

   One wind turbine's price comes from NREL's 2024 Cost of Wind Energy Review
   (3.3 MW, 148 m rotor, 100 m tower), and other sizes are scaled from it with
   the exponents of NREL's turbine cost model.
   ────────────────────────────────────────────────────────────────────────── */
(function(root, make){
  var api = make();
  if(typeof module === 'object' && module.exports) module.exports = api; else root.FarmMoney = api;
})(typeof self !== 'undefined' ? self : this, function(){
  'use strict';
  var F = {};
  F.REF = { mw: 3.3, rotor: 148, hub: 100 };
  // US$ for that one turbine; road and cable US$ a metre; upkeep US$ a MW a year
  F.DEF = { rotor: 1112000, nacelle: 1574000, tower: 911000, base: 396000, erect: 330000, transport: 1779000, pad: 310000, road: 200, cable: 120, grid: 0, upkeep: 43000, rent: 0, close: 0, life: 30, disc: 7, fade: 0 };
  F.PARTS = [['rotor', 'Rotors'], ['nacelle', 'Nacelles'], ['tower', 'Towers'], ['base', 'Foundations'], ['erect', 'Putting them up'], ['transport', 'Transport, finance'], ['pad', 'Pads, transformers']];
  var TOWER = 2.03, ROTOR = 2.5, BASE = 0.4037, ERECT = 1.1736;

  /* One turbine: rec has mw and rotor, H is its hub height, M the prices above. rec.price, when the reader
     gave one, is the whole machine without its tower and stands for the rotor and the nacelle. */
  F.turbine = function(rec, H, M){
    var R = F.REF, d = rec.rotor / R.rotor, h = H / R.hub, m = rec.mw / R.mw, q = {
      rotor: M.rotor * Math.pow(d, ROTOR), nacelle: M.nacelle * m, tower: M.tower * Math.pow(h, TOWER),
      base: M.base * Math.pow(h * d * d, BASE), erect: M.erect * Math.pow(h * d, ERECT), transport: M.transport * m, pad: M.pad
    };
    if(rec.price > 0){ var s = rec.price / (q.rotor + q.nacelle); q.rotor *= s; q.nacelle *= s; }
    q.total = q.rotor + q.nacelle + q.tower + q.base + q.erect + q.transport + q.pad;
    return q;
  };

  /* ── Revenue lines ──
     { name, type, amt, from, to, change, on, of, part }: type is what the amount is paid on.
       mwh    each MWh sold            mwyr   each MW, every year (of: 'farm' or 'grid'; part: the share credited, %)
       mwup   each MW, once, upfront   share  a share of the build cost, upfront, %
       sum    a fixed sum every year
     from and to are years of the farm's life, change its yearly change in %. */
  F.TYPES = [['mwh', 'US$ per MWh'], ['mwyr', 'US$ per MW a year'], ['mwup', 'US$ per MW, once'], ['share', '% of build cost, once'], ['sum', 'US$ a year']];
  function rate(L, t){ return t >= (L.from || 1) && t <= (L.to || 1e9) ? L.amt * Math.pow(1 + (L.change || 0) / 100, t - (L.from || 1)) : 0; }
  function base(L, D){ return (L.of === 'grid' ? D.gridMw : D.mw) * (L.part == null || L.part === '' ? 1 : L.part / 100); }

  // The energy price in year t: day and evening, US$/MWh
  function price(M, t){
    if(M.priceOn === false) return [0, 0];
    var p = +M.price || 0, e = M.eve == null || M.eve === '' ? p : +M.eve, L = { amt: 1, from: M.priceFrom || 1, to: M.priceTo || 1e9, change: M.priceChange || 0 }, k = rate(L, t);
    return [p * k, e * k];
  }
  F.price = price;

  // What one MWh a year, sold through the day like the farm's own, is worth over the life: what the search trades energy for
  F.worth = function(M, eveShare){
    var s = 0, e = eveShare == null ? 1 / 6 : eveShare;
    for(var t = 1; t <= M.life; t++){
      var p = price(M, t), v = p[0] * (1 - e) + p[1] * e;
      (M.lines || []).forEach(function(L){ if(L.on !== false && L.type === 'mwh') v += rate(L, t); });
      s += v * Math.pow(1 - (M.fade || 0) / 100, t - 1) / Math.pow(1 + M.disc / 100, t);
    }
    return s;
  };

  /* ── Net present cost (M1) ──
     D: { build: US$, energy: MWh sold in year 1, eveShare, mw, gridMw, M,
          battery: null or { build, upkeep, gain: US$ a year at year 1's prices (day, eve MWh moved) } }
     s: how far the energy may lie either way, as a share. */
  F.npc = function(D, s){
    var M = D.M, N = Math.max(1, Math.round(M.life)), d = M.disc / 100, e = D.eveShare == null ? 1 / 6 : D.eveShare, B = D.battery;
    var out = { build: D.build + (B ? B.build : 0), up: 0, run: 0, rev: 0, close: (M.close || 0) / Math.pow(1 + d, N), lines: [], years: [], mwhPV: 0 };
    var lines = (M.lines || []).filter(function(L){ return L.on !== false && +L.amt; }).map(function(L){ return { L: L, pv: 0 }; });
    var energy = { name: 'Energy', pv: 0, energy: true }, batt = 0, byEnergy = 0;
    lines.forEach(function(q){
      if(q.L.type === 'share') q.pv = out.build * q.L.amt / 100;
      else if(q.L.type === 'mwup') q.pv = base(q.L, D) * q.L.amt;
      if(q.pv) out.up += q.pv;
    });
    for(var t = 1; t <= N; t++){
      var k = 1 / Math.pow(1 + d, t), E = D.energy * Math.pow(1 - (M.fade || 0) / 100, t - 1), p = price(M, t), cost = M.upkeep * D.mw + (M.rent || 0) + (B ? B.upkeep : 0), rev = E * (p[0] * (1 - e) + p[1] * e);
      (M.parts || []).forEach(function(q){ if(+q.year === t) cost += +q.usd || 0; });
      if(B && B.renew && B.renewYear && t % B.renewYear === 0 && t < N) cost += B.renew;
      energy.pv += rev * k; out.mwhPV += E * k;
      if(B){ var g = B.eve * p[1] - B.day * p[0] + (B.saved || 0) * p[0]; rev += g; batt += g * k; }
      lines.forEach(function(q){
        var L = q.L, v = L.type === 'mwh' ? rate(L, t) * E : L.type === 'mwyr' ? rate(L, t) * base(L, D) : L.type === 'sum' ? rate(L, t) : 0;
        q.pv += v * k; rev += v; if(L.type === 'mwh') byEnergy += v * k;
      });
      out.run += cost * k; out.rev += rev * k;
      out.years.push({ t: t, energy: E, cost: cost, rev: rev });
    }
    out.lines = [energy].concat(B ? [{ name: 'Battery, evening for day', pv: batt }] : []).concat(lines.map(function(q){ return { name: q.L.name || 'Revenue', type: q.L.type, pv: q.pv }; }));
    out.npc = out.build - out.up + out.run + out.close - out.rev;
    // One flat energy price that brings the net present cost to nothing, with every other line as it is
    out.breakEven = out.mwhPV > 0 ? Math.max(0, (out.npc + energy.pv) / out.mwhPV) : null;
    var w = (energy.pv + byEnergy) * (s || 0);
    out.lo = out.npc - w; out.hi = out.npc + w; out.revenue = out.rev + out.up;
    return out;
  };

  /* ── Lines that can't be claimed together, and lines that don't change the layout ── */
  F.clashes = function(lines){
    var on = (lines || []).filter(function(L){ return L.on !== false && L.scheme; }), out = [];
    for(var i = 0; i < on.length; i++) for(var j = i + 1; j < on.length; j++){ var a = F.SCHEMES.filter(function(s){ return s.id === on[i].scheme; })[0]; if(a && a.not && a.not.indexOf(on[j].scheme) >= 0) out.push([on[i].name, on[j].name]); }
    return out;
  };
  /* Rates of real schemes, each with where it was read and when. A reader puts one in and may change it. */
  F.SCHEMES = [
    { id: 'us-ptc', name: 'US production credit, wage rules met', type: 'mwh', amt: 31, from: 1, to: 10, change: 0, not: ['us-itc', 'us-ptc-base'], src: 'US Internal Revenue Service, applicable amounts for 2026', url: 'https://www.federalregister.gov/d/2026-18105', read: '2026-12-31' },
    { id: 'us-ptc-base', name: 'US production credit, base rate', type: 'mwh', amt: 6, from: 1, to: 10, change: 0, not: ['us-itc', 'us-ptc'], src: 'US Internal Revenue Service, applicable amounts for 2026', url: 'https://www.federalregister.gov/d/2026-18105', read: '2026-12-31' },
    { id: 'us-itc', name: 'US investment credit, wage rules met', type: 'share', amt: 30, not: ['us-ptc', 'us-ptc-base'], src: 'US Internal Revenue Service, Clean Electricity Investment Credit', url: 'https://www.irs.gov/credits-deductions/clean-electricity-investment-credit', read: '2026-12-30' }
  ];
  return F;
});
