/* Solar Farm Site Optimiser: the background worker. It keeps the site's weather, heights and
 * worked-out light between runs, tells the page how far it is, and stops when asked.
 *
 *   site      { wx, site, own, h }             what a site brings, once
 *   figure    { job, pick, seq }               a layout's figures. A newer one ends an older one
 *   years     { job, pick, ratio, wx, site }   the same design in another year's weather
 *   optimise  { job }                          the search. Stop answers with the best so far
 *   stop      {} */
import { sunYear } from './sf-core.js';
import { place, overlay, figure, optimise, land, otherYear } from './sf-layout.js';

const ctx = { Y: null, h: null, memo: new Map(), grounds: new Map(), placed: null };
let turn = 0, stopped = false, busy = Promise.resolve(), stamp = 0;
class Halt extends Error {}
const pause = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
const breath = alive => { let t = performance.now(); return async () => { if (performance.now() - t < 24) return; await pause(); t = performance.now(); if (!alive()) throw new Halt(); }; };
const lean = r => { if (r && r.soil && r.soil.D) return [r.soil.D.buffer]; return []; };
const g = (job, m) => { const v = land(ctx, job, m === 'all' ? 'track' : m || 'track'); return { ha: v.ha, drawn: v.drawn, x0: v.x0, y0: v.y0, W: v.W, H: v.H, cell: v.cell, why: v.why }; };

const jobs = {
  site(m) {
    if (m.wx) { const key = JSON.stringify([m.site, m.own && [m.own.t0, m.own.step, m.own.G.length, m.own.plane]]); if (ctx.siteKey !== key || m.fresh) { ctx.Y = sunYear(m.wx, m.site, m.own || undefined); ctx.Y.id = ++stamp; ctx.siteKey = key; ctx.memo = new Map(); } }
    if (m.h !== undefined) { ctx.h = m.h; if (m.h) m.h.stamp = ++stamp; ctx.grounds = new Map(); ctx.placed = null; ctx.warm = null; }
    return { ghi: ctx.Y && ctx.Y.ghi, dif: ctx.Y && ctx.Y.dif };
  },
  land: m => g(m.job, m.job.D.mount),
  years: m => otherYear(sunYear(m.wx, m.site), m.job, m.pick, m.ratio),
  async figure(m, id) {
    const my = turn, alive = () => my === turn, tick = breath(alive), { job, pick } = m, base = job.parts.filter(p => p.base), key = JSON.stringify([pick, base, job.land, job.D.table, job.K, job.roads, job.E.dig, job.P, ctx.h && ctx.h.stamp, ctx.Y && ctx.Y.id]);
    if (!ctx.placed || ctx.placed.key !== key) { ctx.placed = { key, v: place(ctx, job, pick) }; await tick(); }
    if (m.cold) ctx.warm = null; ctx.quick = false; const f = await figure(ctx, job, overlay(ctx.placed.v, job), { tick, keep: true }); f.land = g(job, pick.mount); f.holds = ctx.placed.v.holds; f.short = ctx.placed.v.short; f.asked = pick; f.quick = ctx.quick; return f;
  },
  async optimise(m, id) {
    stopped = false; const my = turn; let t = performance.now(), last = null;
    const say = async s => { if (s.partial) last = s.partial; if (performance.now() - t < 24 && s.step !== 8 && s.step !== 3) return; self.postMessage({ id, say: { ...s, partial: undefined } }); await pause(); t = performance.now(); if (stopped || my !== turn) throw new Halt(); };
    let r; try { r = await optimise(ctx, m.job, say); } catch (e) { if (!(e instanceof Halt)) throw e; r = last && last(); if (!r || !r.best) throw e; r.stopped = true; }
    if (!r) return null; for (const p of r.few) { delete p.placed; if (p !== r.best) { const { T, soil, ...f } = p.fig; p.fig = { ...f, soil: soil && { cut: soil.cut, fill: soil.fill, under: soil.under } }; } } r.best = r.few.indexOf(r.best); for (const p of r.few) delete p.fig.land; r.land = g(m.job, r.few[r.best].pick.mount); return r;
  }
};
self.onmessage = e => {
  const m = e.data; if (m.type === 'stop') { stopped = true; if (m.all) turn++; return; }
  // A figure in progress gives way to whatever was asked next.
  if (m.type === 'figure' || m.type === 'optimise') turn++; const mine = turn;
  busy = busy.then(async () => {
    if (m.type === 'figure' && mine !== turn) { self.postMessage({ id: m.id, gone: true }); return; }
    try { const r = await jobs[m.type](m, m.id); self.postMessage({ id: m.id, ok: r }, m.type === 'figure' ? lean(r) : []); }
    catch (x) { self.postMessage(x instanceof Halt ? { id: m.id, gone: true } : { id: m.id, error: String(x && x.message || x), stack: String(x && x.stack || '') }); }
  });
};
