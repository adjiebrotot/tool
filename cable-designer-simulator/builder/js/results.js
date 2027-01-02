/* The results, in the Simulation tab: the answer first, then every cable, the standard beside it, and what the study adds. */

import { assumes } from './assumes.js';
import { h, show } from './dom.js';
import { lineChart } from './charts.js';
import { labelName } from './stage.js';
import { pictureOf } from './project.js';
import { STUDY_F, MOUNT_NAME, SUP_MAT } from './schema.js';
import { MOUNTS, MATS } from './engine/support.js';
import { groundLine } from './field.js';

const n0 = v => show(v, 0), n1 = v => show(v, 1), pc = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1) + '%';
const sec = (t, s, ...k) => h('section', { class: 'cds-sec' }, h('h3', { text: t }), s ? h('div', { class: 'cds-sec-s', text: s }) : null, ...k);
export const table = (head, body, o = {}) => h('div', { class: 'cds-scroll' }, h('table', { class: 'cds-t' }, h('thead', null, h('tr', null, head.map(t => h('th', { scope: 'col', text: t })))), h('tbody', null, body.map((r, i) => { const tr = h('tr', { class: o.pick && o.pick(i) ? 'is-pick' : null, 'data-id': o.go ? String(i) : null }, r.map(c => c && c.nodeType ? h('td', null, c) : h('td', { text: c ?? '–' }))); if (o.go) tr.addEventListener('click', () => o.go(i)); return tr; }))));
const kpi = (l, v, u) => h('div', { class: 'cds-kpi' }, h('div', { class: 'cds-kpi-l', text: l }), h('div', { class: 'cds-kpi-v' }, v, u ? h('small', { text: ' ' + u }) : null));
const time = t => t < 1 ? Math.round(t * 60) + ' min' : t < 48 ? (+t.toFixed(1)) + ' h' : (+(t / 24).toFixed(1)) + ' days';

const STUDY = Object.fromEntries(STUDY_F[0][1][0].o);
export function createResults(app, box) {
  const nm = i => labelName(app.d, app.P[i]);
  function ampacity(o, ci) { return o.day ? o.day.I[ci] : o.rep.circuits[ci].I; }
  function render() {
    if (!app.fresh()) { box.replaceChildren(); return; }   // the tab is Simulation then (app.js, syncTabs)
    const o = app.res.out, d = app.d, head = h('div', { class: 'cds-res-head' }, h('span', { text: 'Study: ' + STUDY[d.study.kind] }), h('button', { type: 'button', class: 'cds-link', text: 'Simulation settings', onclick: () => app.setTab('sim') })), V = (o.opt || []).map(p => app.pickOf(p.id)).filter(Boolean), cards = V.map(v => app.pickCard(v, { name: V.length > 1 }));   // how each Optimised cable was chosen
    if (o.none) { box.replaceChildren(...cards.filter(Boolean), head); return; }
    const C = o.rep.circuits.map((c, i) => [c, i]).filter(([c]) => c && c.on), picked = app.sel && app.sel.kind === 'circuit' ? o.rep.circuits.findIndex(c => c && c.id === app.sel.id && c.on) : -1, ci = picked >= 0 ? picked : C[0][1], c = o.rep.circuits[ci], amp = o.find[ci], cross = o.cross && o.cross.f[ci] < 0.9995 ? o.cross.f[ci] : 1, I = ampacity(o, ci), out = [...cards.filter(Boolean), head];
    // the answer
    if (C.length > 1) out.push(h('div', { class: 'cds-sec-s', style: 'margin-bottom:8px;font-weight:700', text: c.name }));
    out.push(h('div', { class: 'cds-kpis' }, kpi(amp ? 'Ampacity' : 'Current', n0(I * cross), 'A'), kpi('Hottest conductor', n1(o.day ? Math.max(...o.day.T.filter(q => q.ci === ci).flatMap(q => q.T)) : c.Tc), '°C'), kpi('Power', n0(c.S * I / (c.I || 1) * cross), c.dc ? 'MW' : 'MVA')));
    out.push(sec('What limits it', null, h('div', { class: 'cds-sec-s', style: 'color:var(--text);font-size:.86rem', text: limit(o, c, ci, amp, cross) })));
    if (o.note) out.push(h('div', { class: 'cds-stale', text: 'The temperatures were still moving after the last pass. Allow more passes, or loosen the tolerance.' }));
    if (C.length > 1) out.push(sec('Circuits', null, table(['Circuit', 'A', c.dc ? 'MW' : 'MVA', '°C', 'W/m'], C.map(([q, i]) => [q.name, n0(ampacity(o, i) * (o.cross ? o.cross.f[i] : 1)), n0(q.S * ampacity(o, i) / (q.I || 1) * (o.cross ? o.cross.f[i] : 1)), n1(q.Tc), n1(q.W)]), { pick: i => C[i][1] === ci, go: i => app.select({ kind: 'circuit', id: C[i][0].id }) })));
    // the study's own
    if (o.day && !c.stuck) out.push(day(o, ci)); if (o.emer && !c.stuck) out.push(emer(o, ci)); if (o.sc) out.push(short(o, ci)); if (o.sup) out.push(...compare(o, ci, amp));
    if (o.cross) out.push(sec('At the crossings', null, table(['Circuit', 'Without, A', 'With, A', 'Factor'], C.map(([q, i]) => [q.name, n0(ampacity(o, i)), n0(ampacity(o, i) * o.cross.f[i]), o.cross.f[i].toFixed(3)])), h('button', { type: 'button', class: 'cds-link', text: 'Open the Crossing view', onclick: () => app.setView('X') })));
    // every cable
    const K = o.rep.cables.filter(k => k.ci === ci), all = o.rep.cables; out.push(sec('By cable', null, table(['Cable', 'Conductor °C', 'Sheath °C', 'Jacket °C'], K.map(k => [nm(all.indexOf(k)), n1(k.Tc), k.Ts === null ? '–' : n1(k.Ts), n1(k.Tj)]), { go: i => app.enter(K[i].id) }), h('div', { style: 'height:8px' }), table(['Losses, W/m', 'Conductor', 'Dielectric', 'Sheath', ...(K.some(k => k.arm) ? ['Armour'] : [])], K.map(k => [nm(all.indexOf(k)), show(k.Wc, 2), show(k.Wd, 2), show(k.Ws, 2), ...(K.some(q => q.arm) ? [show(k.Wa, 2)] : [])]))));
    out.push(standard(o, ci, amp), methods(o, ci, amp)); const k0 = K.reduce((a, b) => b.Tc > a.Tc ? b : a);
    // sheath volts, earth conductors and the like
    const sh = K.filter(k => k.sh.length); if (sh.length && !c.dc) { const single = d.circuits[ci].bond !== 'both'; out.push(sec(single ? 'Sheath voltage' : 'Sheath current', null, table(['Cable', single ? 'V/km' : 'A', single ? 'V/km per 100 A' : '% of conductor'], sh.map(k => { const q = k.sh.reduce((a, b) => (single ? b.E > a.E : b.I > a.I) ? b : a), v = single ? q.E : q.I; return [nm(all.indexOf(k)), n1(v), n1(v / (k.I || 1) * 100)]; })))); }
    const E = o.el.filter((q, i) => all[i].ci === ci && q.max > 0), lim = k0.lim.E; if (E.length) out.push(sec('Electric field, kV/mm', null, table(['Cable', 'At conductor', 'At screen', 'Peak'], E.map(q => [nm(o.el.indexOf(q)), show(q.inner, 2), show(q.outer, 2), show(q.max, 2)])), fieldNote(lim, E)));
    const u = o.support; if (u && u.parts.length) out.push(sec('Support', null, table([MOUNT_NAME[u.mount] + ', ' + SUP_MAT[u.mat].toLowerCase(), 'W/m', 'Hottest °C'], u.parts.map(p => [p.name, show(p.Wm, p.Wm < 0.1 ? 3 : 2), n1(p.T)]))));
    const pts = o.rep.parts.filter(p => p.id !== 'sup' && (p.W > 0.005 || p.I > 0.5)); if (pts.length) out.push(sec('Metal around the cables', null, table(['Part', 'W/m', 'A', '°C'], pts.map(p => [p.name, show(p.W, 2), n1(p.I), n1(p.T)]))));
    if (o.rep.air.length) out.push(sec('Air inside', null, table(['Space', '°C'], o.rep.air.map(a => [a.name.replace(/^Inside /, ''), n1(a.T)]))));
    out.push(ground()); const as = assumes(d, o, ci); if (as) out.push(sec('What this assumes', null, as)); box.replaceChildren(...out.filter(Boolean));
  }
  function limit(o, c, ci, amp, cross) {
    const who = i => { const s = nm(i); return s; }, lim = o.rep.cables.find(k => k.id === c.hot)?.lim; if (c.stuck) return 'It is over its limit before any current flows, so it can carry nothing.';
    if (!amp) return c.Tc > lim.c + 0.05 ? `${who(o.rep.cables.findIndex(k => k.id === c.hot))} is over its ${lim.c} °C limit by ${(c.Tc - lim.c).toFixed(1)} °C.` : `Nothing: ${(lim.c - c.Tc).toFixed(1)} °C is left below the ${lim.c} °C limit.`;
    const L = c.limit; if (cross < 1) return `The crossing, which takes ${((1 - cross) * 100).toFixed(1)}% off.`; if (!L) return '–'; const k = o.rep.cables[L.i]; return L.kind === 'c' ? `The conductor of ${who(L.i)} reaches ${k.lim.c} °C first.` : L.kind === 's' ? `The jacket of ${who(L.i)} reaches ${k.lim.s} °C first.` : `The conductor of ${who(L.i)} comes first.`;
  }
  function fieldNote(lim, E) { const t = [lim ? `The limit is ${lim}${Math.max(...E.map(q => q.max)) > lim ? ', which is exceeded' : ''}.` : '', E.some(q => q.inv) ? 'Hot insulation conducts, so the field moves to its cool side.' : ''].filter(Boolean).join(' '); return t ? h('div', { class: 'cds-sec-s', style: 'padding-top:5px', text: t }) : null; }
  /* The same layout by the formulas of IEC 60287. */
  function standard(o, ci, amp) {
    const s = o.std; if (!s || !s.ok && o.sea) return null; if (!s.ok) return sec('Beside IEC 60287', s.why); const a = s.cables.filter((_, i) => o.rep.cables[i].ci === ci), b = o.rep.cables.filter(k => k.ci === ci), hot = b.reduce((m, k, i) => k.Tc > b[m].Tc ? i : m, 0), p = b[hot], q = a[hot], If = o.rep.circuits[ci].I, Is = s.circuits[ci].I, row = (n, x, y, dp, f = 1) => [n, show(x * f, dp), show(y * f, dp), Number.isFinite(y) && Math.abs(y) > 1e-9 ? pc((x / y - 1) * 100) : '–'], df = (n, x, y, dp, u = '') => { const v = +(x - y).toFixed(dp); return [n, show(x, dp), show(y, dp), (v < 0 ? '−' : '+') + Math.abs(v).toFixed(dp) + u]; };
    const R = [amp ? row('Ampacity, A', If, Is, 0) : df('Conductor, °C', p.Tc, q.Tc, 1, ' K')]; if (p.Rac && q.Rac) R.push(row(o.rep.circuits[ci].dc ? 'Resistance, µΩ/m' : 'AC resistance, µΩ/m', p.Rac, q.Rac, 2, 1e6)); if (!o.rep.circuits[ci].dc && p.sh.length) R.push(df('Sheath loss factor', p.l1, q.l1c + q.l1e, 3)); if (p.arm && Math.max(p.l2, q.l2) >= 5e-4) R.push(df('Armour loss factor', p.l2, q.l2, 3)); R.push(df('Jacket, °C', p.Tj, q.Tj, 1, ' K'));
    return sec('Beside IEC 60287', null, table(['', 'FEM', 'IEC 60287', 'Difference'], R), h('div', { class: 'cds-sec-s', style: 'padding-top:5px', text: (o.day ? 'At a constant load. ' : '') + (s.skip.length ? 'The standard leaves out ' + s.skip.join(', ') + '.' : '') }));
  }
  /* A subsea cable by the five formulas for the way to the sea, each with the standard's for all the rest. */
  function methods(o, ci, amp) {
    if (!o.sea) return null; const L = o.rep.cables, hot = L.reduce((m, k, i) => k.ci === ci && (m < 0 || k.Tc > L[m].Tc) ? i : m, -1), per = (k, dT) => dT / (k.Wc + k.Ws + k.Wa + k.Wd), out = k => per(k, k.Tj - o.amb), into = k => per(k, k.Tc - k.Tj), val = (c, k) => amp ? c.I : k.Tc, dp = amp ? 0 : 1, mine = val(o.rep.circuits[ci], L[hot]), std = o.sea.find(q => q.by === 'iec'), ok = o.sea.filter(q => q.ok), lone = ok[0];
    const R = [['FEM', show(mine, dp), '', show(out(L[hot]), 3)], ...o.sea.map(q => { if (!q.ok) return [q.name, '–', '–', '–']; const v = val(q.circuits[ci], q.cables[hot]), e = +(mine - v).toFixed(1); return [q.name, show(v, dp), amp ? pc((mine / v - 1) * 100) : (e < 0 ? '−' : '+') + Math.abs(e).toFixed(1) + ' K', show(out(q.cables[hot]), 3)]; })];
    // where the gap lies: across the cable, which the formulas all take from the standard, or outside it
    const F = L[hot], core = ok.length && ok.every(q => { const c = q.cables[hot], a = Math.abs(into(F) - into(c)); return a > 0.05 * into(F) && a > Math.abs(out(F) - out(c)); });
    const say = [!std.ok && std.why, !std.ok && lone && lone.skip.length && `The formulas leave out ${lone.skip.join(', ')}.`, core && 'Most of the gap to FEM is inside the jacket, where every formula uses IEC 60287.'].filter(Boolean).join(' ');
    return sec('Beside the subsea formulas', null, table(['', amp ? 'Ampacity, A' : 'Conductor, °C', 'Difference', 'Jacket to sea, K·m/W'], R), say ? h('div', { class: 'cds-sec-s', style: 'padding-top:5px', text: say }) : null);
  }
  const keep = title => host => pictureOf(app, title, [{ title, host }], 'png').catch(e => app.toast('That could not be made: ' + e.message, 'error'));
  function day(o, ci) {
    const q = o.day, h0 = Array.from({ length: q.NT + 1 }, (_, i) => i * 24 / q.NT), T = q.T.filter(z => z.ci === ci), one = T.filter((z, i) => T.findIndex(y => y.i === z.i) === i);
    return sec('Through the day', `Rating factor ${q.M[ci].toFixed(3)} on ${n0(o.rep.circuits[ci].I)} A at a constant load.`, lineChart({ save: keep('Through the day'), x: 'Hour', y: 'Conductor, °C', sx: 4, span: 10, series: one.map((z, i) => ({ name: nm(z.i), i, x: h0, y: h0.map((_, j) => z.T[j % q.NT]) })), marks: [{ y: one[0].lim, name: 'Limit' }], fx: v => String(Math.floor(v) % 24).padStart(2, '0') + ':' + String(Math.floor(v % 1 * 60)).padStart(2, '0'), fy: v => v.toFixed(1) + ' °C' }), lineChart({ save: keep('Load of the day'), x: 'Hour', y: 'Load, A', sx: 4, h: 130, zero: true, series: [{ name: 'Load', x: h0, y: h0.map((_, j) => q.load[ci][j % q.NT] * q.I[ci]) }], fx: v => String(Math.floor(v) % 24).padStart(2, '0') + ':00', fy: v => n0(v) + ' A' }));
  }
  function emer(o, ci) {
    const q = o.emer, T = q.T.filter(z => z.ci === ci), one = T.filter((z, i) => T.findIndex(y => y.i === z.i) === i), end = q.hours ? q.hours * 1.6 : q.t[q.t.length - 1] / 3600, days = end > 72, x = q.t.map(t => t / 3600 / (days ? 24 : 1)), cut = Math.max(2, x.findIndex(v => v * (days ? 24 : 1) >= end) + 1 || x.length), I = o.rep.circuits[ci].I;
    return sec('Emergency overload', q.find === 'time' ? (q.hours === null ? `${n0(q.over * I)} A can stay on.` : `${n0(q.over * I)} A may last ${time(q.hours)}, until ${nm(q.who)} reaches ${one[0].lim} °C.`) : `${n0(q.over * I)} A for ${time(q.hours)}, ${q.over.toFixed(2)} times the rating.`, lineChart({ save: keep('Emergency overload'), x: days ? 'Days' : 'Hours', y: 'Conductor, °C', span: 10, series: one.map((z, i) => ({ name: nm(z.i), i, x: x.slice(0, cut), y: z.T.slice(0, cut) })), marks: [{ y: one[0].lim, name: 'Emergency limit' }], fx: v => (+v.toPrecision(3)) + (days ? ' days' : ' h'), fy: v => v.toFixed(1) + ' °C' }));
  }
  function short(o, ci) {
    const seen = new Set(), R = []; o.sc.forEach((q, i) => { if (o.rep.cables[i].ci !== ci || seen.has(app.P[i].c.id)) return; seen.add(app.P[i].c.id); R.push(['Conductor', n0(q.con.A) + ' mm²', q.con.T0 + ' to ' + q.con.T1, show(q.con.ad, 1), show(q.con.I, 1)]); if (q.sh) for (const p of q.sh.parts) R.push([p.name, n0(p.A) + ' mm²', p.T0 + ' to ' + p.T1, show(p.ad, 1), show(p.I, 1)]); });
    return sec('Short circuit, ' + app.d.study.tsc + ' s', 'IEC 60949. The last column counts the heat that leaves during the fault.', table(['', 'Metal', '°C', 'Adiabatic, kA', 'kA'], R));
  }
  /* The layout on every support: a row for each, a column for each metal. */
  function compare(o, ci, amp) {
    const L = o.sup, val = q => amp ? q.I?.[ci] : q.Tc?.[ci], dp = amp ? 0 : 1, on = L.filter(q => Number.isFinite(val(q))), at = (m, k) => L.find(q => q.mount === m && (q.mat === k || q.mat === null)), good = (a, b) => amp ? val(b) > val(a) + 0.5 : val(b) < val(a) - 0.05, best = on.reduce((a, b) => good(a, b) ? b : a), worst = on.reduce((a, b) => good(b, a) ? b : a), full = q => MOUNT_NAME[q.mount].toLowerCase() + (q.mat ? ', ' + SUP_MAT[q.mat].toLowerCase() : ''), now = L.find(q => q.now);
    const cell = (m, k, t) => { const q = at(m, k); return q.mat === null && k !== 'grp' ? '' : q.now ? h('b', { text: t(q) }) : t(q); }, head = ['', 'No metal', 'Aluminium', 'Stainless', 'Steel'], grid = t => table(head, MOUNTS.map(m => [MOUNT_NAME[m], ...MATS.map(k => cell(m, k, t))]), { pick: i => MOUNTS[i] === now.mount });
    const gap = amp ? (1 - val(worst) / val(best)) * 100 : val(worst) - val(best), shut = [...new Set(L.filter(q => q.shut).map(q => MOUNT_NAME[q.mount].toLowerCase()))];
    return [sec(amp ? 'Ampacity on each support, A' : 'Conductor on each support, °C', gap < 0.1 ? 'The support makes no difference here.' : `${amp ? 'Least' : 'Hottest'} on ${full(worst)}: ${show(val(worst), dp)}${amp ? ' A, ' + gap.toFixed(1) + '% below the best.' : ' °C, ' + gap.toFixed(1) + ' K above the coolest.'}`, grid(q => show(val(q), dp)), shut.length ? h('div', { class: 'cds-sec-s', style: 'padding-top:5px', text: `No room for the metal of the ${shut.join(' or the ')}, so its loss is left out.` }) : null),
      sec('Loss in each support, W/m', null, grid(q => q.mat === 'grp' || q.mat === null ? '–' : q.W < 0.05 ? '<0.1' : show(q.W, 1)))];
  }
  /* The magnetic field a person stands in. */
  function ground() {
    const g = groundLine(app); if (!g) return null; const { X, B, top } = g;
    const sea = app.d.scene.type === 'subsea', H = h('input', { class: 'txt-input', type: 'number', min: 0, max: g.most, step: 0.5, value: g.y, style: 'width:5.4rem;padding:4px 8px;font-size:.82rem', 'aria-label': 'Height of the profile, m' }), Lm = h('input', { class: 'txt-input', type: 'number', min: 0, value: app.opt.lim ?? '', placeholder: 'None', style: 'width:5.4rem;padding:4px 8px;font-size:.82rem', 'aria-label': 'Limit to draw, µT' });
    H.addEventListener('change', () => { app.opt.zp = Math.max(0, Math.min(g.most, +H.value || 0)); app.optChanged(); render(); }); Lm.addEventListener('change', () => { app.opt.lim = +Lm.value > 0 ? +Lm.value : null; app.optChanged(); render(); });
    return sec('Magnetic field above the ' + (sea ? 'seabed' : 'ground'), `Highest ${show(top, top < 10 ? 2 : 1)} µT.`, h('div', { style: 'display:flex;gap:8px 14px;align-items:center;flex-wrap:wrap;margin:6px 0;font-size:.82rem' }, h('label', null, 'Height ', H, ' m'), h('label', null, 'Limit ', Lm, ' µT')), lineChart({ save: keep('Magnetic field above the ' + (sea ? 'seabed' : 'ground')), x: 'Across the route, m', y: 'Flux density, µT', zero: true, series: [{ name: 'Flux density', x: X, y: B }], marks: app.opt.lim ? [{ y: app.opt.lim, name: 'Limit' }] : [], fx: v => v.toFixed(1) + ' m', fy: v => show(v, v < 10 ? 2 : 1) + ' µT' }));
  }
  return { render };
}
