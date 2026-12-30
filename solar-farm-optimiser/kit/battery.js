/* Farm kit: a battery run through a year, for the solar and the wind tool (M10 to M13).
 *
 * Everything is per MW of grid limit, so one year of output prices a farm of any size. x is
 * what the farm could send in every step, before the grid limit; the battery stores c, holds
 * e and sells d, and the farm sells s straight away:
 *     e = e + eff * c - d,  0 <= e <= E,  0 <= c, d <= P,  s + d <= 1,
 *     c + s <= x beside the inverters, or min(x, 1) at the grid connection. */

/* Two prices, a day and an evening one. The best use needs no search: keep what the inverter
   would waste first and sell it at the better price, then move daytime energy to the evening when
   the evening price times the round trip beats the day's. cls names each step (0 day, 1 evening, 2 told to stop). */
export function twoPrice(x, cls, o) {
  const { P, E, eff, dt = 1, beside = true, day, eve } = o, n = x.length, cap = P * dt;
  const out = { s0: 0, s1: 0, d0: 0, d1: 0, stored: 0, spilt: 0, held: 0, moved: 0, x: 0 };
  const trace = o.trace ? { s: new Float32Array(n), c: new Float32Array(n), d: new Float32Array(n), e: new Float32Array(n) } : null;
  const real = E > 0 && P > 0, shift = real && eve * eff > day, hold = real && eve > day, wait = real && eve < day;
  let e = 0, i = 0;
  while (i < n) {
    // A cycle runs from the end of one evening to the end of the next.
    let j = i; while (j < n && cls[j] !== 1) j++;
    const dayEnd = j; while (j < n && cls[j] === 1) j++;
    // What the evening can take, and what the day would waste.
    let room = 0; for (let k = dayEnd; k < j; k++) room += Math.min(cap, Math.max(0, 1 - Math.min(x[k], 1)) * dt);
    let ahead = 0; // charge still to come from waste, after losses
    const waste = k => beside ? Math.min(cap, Math.max(0, x[k] - (cls[k] === 2 ? 0 : 1)) * dt) : cls[k] === 2 ? Math.min(cap, Math.min(x[k], 1) * dt) : 0;
    for (let k = i; k < dayEnd; k++) ahead += waste(k) * eff;
    const want = hold ? Math.min(E, room) : 0;
    // Daytime energy moved to the evening, latest steps first, so waste keeps its place.
    let need = shift ? Math.max(0, want - e - ahead) : 0, take = null;
    if (need > 1e-9) {
      take = new Float32Array(dayEnd - i);
      for (let k = dayEnd - 1; k >= i && need > 1e-9; k--) {
        if (cls[k] === 2) continue;
        const c = Math.min(cap - waste(k), Math.min(x[k], 1) * dt - (beside ? 0 : waste(k)), need / eff);
        if (c > 0) { take[k - i] = c; need -= c * eff; }
      }
    }
    // An evening that pays less sells only what the hours after it can't, before they have waste to keep.
    let after = 0; if (wait) for (let k = j; k < n && cls[k] !== 1 && !(waste(k) > 0); k++) if (cls[k] !== 2) after += Math.min(cap, Math.max(0, 1 - Math.min(x[k], 1)) * dt);
    let late = 0; if (take) for (const c of take) late += c * eff;
    for (let k = i; k < j; k++) {
      const eveN = cls[k] === 1, stop = cls[k] === 2, all = x[k] * dt, can = beside ? all : Math.min(all, dt), lim = stop ? 0 : dt;
      const w = waste(k); if (!eveN) ahead -= w * eff;
      let c = Math.min(w, (E - e) / eff); if (c < 0) c = 0;
      let m = 0;
      if (take && !eveN && take[k - i] > 0) { m = Math.min(take[k - i], Math.max(0, (E - e) / eff - c)); late -= take[k - i] * eff; }
      const sold = Math.max(0, Math.min(can - c - m, lim)); // sold straight away
      e += (c + m) * eff;
      let d = 0;
      if (c + m < 1e-12 && !stop) {
        const free = Math.max(0, lim - sold);
        if (eveN) d = Math.min(cap, free, Math.max(0, e - after));
        // By day, sell only what the evening has no room for, or what is in the way of more waste.
        else { const over = hold ? e + ahead + late - Math.max(want, 0) : e; if (over > 1e-9) d = Math.min(cap, free, over, e); }
      }
      e -= d;
      if (eveN) { out.s1 += sold; out.d1 += d; } else { out.s0 += sold; out.d0 += d; }
      out.stored += c + m; out.moved += m; out.x += all; out.spilt += Math.max(0, all - sold - c - m);
      if (trace) { trace.s[k] = sold; trace.c[k] = c + m; trace.d[k] = d; trace.e[k] = e; }
    }
    i = j;
  }
  out.held = e; out.lost = out.stored - out.d0 - out.d1 - e;
  out.value = (out.s0 + out.d0) * day + (out.s1 + out.d1) * eve; out.sold = out.s0 + out.s1 + out.d0 + out.d1;
  if (trace) out.trace = trace;
  return out;
}
/* A price that changes every hour (C13): each day is solved exactly on even levels of charge,
   by dynamic programming backwards from an empty battery at the day's end. */
export function anyPrice(x, price, o) {
  const { P, E, eff, dt = 1, beside = true, levels = 24, stop } = o, n = x.length, day = Math.round(24 / dt), cap = P * dt, h = E / levels;
  const out = { stored: 0, spilt: 0, held: 0, moved: 0, x: 0, value: 0, sold: 0, d0: 0, d1: 0, s0: 0, s1: 0 };
  const trace = o.trace ? { s: new Float32Array(n), c: new Float32Array(n), d: new Float32Array(n), e: new Float32Array(n) } : null;
  const up = Math.max(1, Math.floor(cap * eff / h + 1e-9)), dn = Math.max(1, Math.floor(cap / h + 1e-9)), best = new Float64Array((day + 1) * (levels + 1)), act = new Int16Array(day * (levels + 1));
  const step = (k, m) => { // m levels up (charge) or down (sell): what is sold straight away and the money
    const lim = stop && stop[k] ? 0 : dt, can = x[k] * dt, pool = beside ? can : Math.min(can, dt);
    if (m >= 0) { const c = m * h / eff; if (c > Math.min(cap, pool) + 1e-9) return null; const s = Math.min(pool - c, lim); return { s, c, d: 0, v: s * price[k] }; }
    const d = -m * h, s = Math.min(can, lim); if (d > Math.min(cap, lim - s) + 1e-9) return null; return { s, c: 0, d, v: (s + d) * price[k] };
  };
  for (let i = 0; i + day <= n; i += day) {
    for (let l = 0; l <= levels; l++) best[day * (levels + 1) + l] = 0;
    for (let q = day - 1; q >= 0; q--) for (let l = 0; l <= levels; l++) {
      let b = -Infinity, a = 0;
      for (let m = -Math.min(dn, l); m <= Math.min(up, levels - l); m++) { const r = step(i + q, m); if (!r) continue; const v = r.v + best[(q + 1) * (levels + 1) + l + m]; if (v > b + 1e-9) { b = v; a = m; } }
      best[q * (levels + 1) + l] = b; act[q * (levels + 1) + l] = a;
    }
    let l = 0;
    for (let q = 0; q < day; q++) {
      const k = i + q, m = act[q * (levels + 1) + l], r = step(k, m) || { s: 0, c: 0, d: 0, v: 0 }; l += m;
      out.value += r.v; out.s0 += r.s; out.d0 += r.d; out.stored += r.c; out.x += x[k] * dt; out.spilt += Math.max(0, x[k] * dt - r.s - r.c);
      if (trace) { trace.s[k] = r.s; trace.c[k] = r.c; trace.d[k] = r.d; trace.e[k] = l * h; }
    }
  }
  out.sold = out.s0 + out.d0; out.moved = out.stored; out.lost = out.stored - out.d0;
  if (trace) out.trace = trace;
  return out;
}

/* ── Its price (M13) ── B: { energy: US$/kWh, power: US$/kW, upkeep: share a year, swapYear, swapShare } */
export const BATTERY = { energy: 241, power: 372, upkeep: 0.04, swapYear: 15, swapShare: 0.8, inv: 0.87, grid: 0.85 };
export function batteryCost(mw, mwh, B = BATTERY) {
  const cells = B.energy * 1000 * mwh, build = cells + B.power * 1000 * mw;
  return { build, upkeep: B.upkeep * build, swap: B.swapShare * cells, swapYear: B.swapYear };
}
