/* ──────────────────────────────────────────────────────────────────────────
   FarmBattery: what a battery beside a farm moves in a year

   Shared by the farm tools. The farm's output, hour by hour, goes in. Each day
   the battery takes the energy that is over the grid's limit first, then cheap
   hours, and gives it back in the evening, as long as the evening pays more
   than the day by its losses. Wear and the battery's own use are not counted.
   ────────────────────────────────────────────────────────────────────────── */
(function(root, make){
  var api = make();
  if(typeof module === 'object' && module.exports) module.exports = api; else root.FarmBattery = api;
})(typeof self !== 'undefined' ? self : this, function(){
  'use strict';
  var B = {}, HOUR = 3600000;
  /* usd: US$ a kWh for a four-hour battery, of which `power` % pays for its inverters and connection and goes with its MW.
     eff: energy out for energy in, %. upkeep: % of the price a year. renewYear: how many years the cells last, and renew: what new ones cost, % of the price.
     The price, the losses, the upkeep and the 15 years are NREL's; the split and the price of new cells are assumed. */
  B.DEF = { usd: 334, eff: 85, upkeep: 2.5, renewYear: 15, renew: 50, power: 25 };
  B.price = function(size, P){ var q = (P.power == null ? 25 : P.power) / 100; return 1000 * P.usd * (size.mwh * (1 - q) + size.mw * 4 * q); };
  B.SIZES = { mw: [25, 50, 75, 100], h: [2, 4, 6] };
  B.EVE = [17, 21];

  /* out: MW each hour (−1 where there is none), t0: its first hour in UTC, shift: hours from UTC to the farm's clock.
     Returns shares of a year: what is sold by day and in the evening, and what the grid's limit cuts. */
  B.split = function(out, t0, shift, grid, eve){
    var h0 = (Math.floor(t0 / HOUR) + shift) % 24, a = eve || B.EVE, day = 0, ev = 0, over = 0, n = 0, cap = grid > 0 ? grid : Infinity;
    for(var i = 0; i < out.length; i++){ var p = out[i]; if(p < 0) continue; n++; if(p > cap){ over += p - cap; p = cap; } var h = (((h0 + i) % 24) + 24) % 24; if(h >= a[0] && h < a[1]) ev += p; else day += p; }
    var k = n ? 8760 / n : 0;
    return { day: day * k, eve: ev * k, over: over * k, share: day + ev > 0 ? ev / (day + ev) : (a[1] - a[0]) / 24, hours: n };
  };

  /* o: { mw, mwh, eff: %, grid: MW, pay: evening price over day price, eve }.
     Returns, for a year: day (MWh taken from what would have been sold by day), saved (MWh taken that the grid
     would have cut) and eve (MWh given back). */
  B.run = function(out, t0, shift, o){
    var a = o.eve || B.EVE, cap = o.grid > 0 ? o.grid : Infinity, eff = o.eff / 100, one = Math.sqrt(eff), n = out.length, h0 = (((Math.floor(t0 / HOUR) + shift) % 24) + 24) % 24, i = (24 - ((h0 - a[1] % 24 + 24) % 24)) % 24, day = 0, eve = 0, saved = 0, days = 0, worth = o.pay * eff > 1.0001;
    // A battery's day runs from the end of one evening to the end of the next
    for(; i + 24 <= n; i += 24){
      var bad = false, room = 0, j, p, spare = 0, sold = 0, len = a[1] - a[0], from = 24 - len;
      for(j = 0; j < 24; j++) if(out[i + j] < 0){ bad = true; break; }
      if(bad) continue;
      days++;
      for(j = from; j < 24; j++) room += Math.min(o.mw, Math.max(0, cap - out[i + j]));
      // Out of the store this evening: what the hours, the grid and the store allow
      var give = Math.min(room, o.mwh * one), need = give / eff, got = 0;
      for(j = 0; j < from; j++){ p = out[i + j]; if(p > cap) spare += Math.min(o.mw, p - cap); sold += Math.max(0, Math.min(o.mw - Math.max(0, Math.min(o.mw, p - cap)), Math.min(p, cap))); }
      var free = Math.min(need, spare); got = free;
      var bought = worth ? Math.min(need - free, sold) : 0; got += bought;
      saved += free; day += bought; eve += got * eff;
    }
    var k = days ? 365 / days : 0;
    return { day: day * k, eve: eve * k, saved: saved * k, days: days };
  };

  // The battery's own costs and what it moves, for FarmMoney.npc
  B.flows = function(run, size, P){
    var price = B.price(size, P);
    return { mw: size.mw, mwh: size.mwh, build: price, upkeep: price * P.upkeep / 100, renew: P.renewYear > 0 ? price * P.renew / 100 : 0, renewYear: P.renewYear, day: run.day, eve: run.eve, saved: 0, free: run.saved };
  };

  /* The size that brings the net present cost down most, or none.
     cost(flows or null) gives the net present cost. */
  B.best = function(out, t0, shift, o, cost){
    var none = cost(null), best = { size: null, npc: none }, tried = [];
    (o.mw || B.SIZES.mw).forEach(function(mw){ (o.h || B.SIZES.h).forEach(function(h){
      var size = { mw: mw, mwh: mw * h }, f = B.flows(B.run(out, t0, shift, Object.assign({}, o, size)), size, o.P), c = cost(f);
      tried.push({ mw: mw, mwh: mw * h, npc: c });
      if(c < best.npc - 1) best = { size: size, npc: c, flows: f };
    }); });
    best.none = none; best.tried = tried;
    return best;
  };
  return B;
});
