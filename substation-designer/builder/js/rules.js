/* Connection and containment rules: what may be connected to what, and what may be put into what.
   One table for the whole builder, read by the checks (checks.js), by every edit before it is
   kept (app.js refuses a change that breaks a hard rule it did not already break) and by the
   palette and drop preview. The rules are the ones a primary and secondary design engineer works
   to on an air-insulated (AIS) concept layout (IEC 61936-1, IEC 62271-1/-102, IEC 60099-5,
   IEC 60071-2, IEEE C37.122). A real site breaks some of them, so almost none refuses an edit:
     warn    unusual, or more than one circuit normally takes; the designer may still choose it
     error   wrong as a rule (a live part a vehicle would touch, plant on plant): kept in the
             design and listed until it is put right or accepted with a reason (findings.js)
     block   cannot be drawn at all, the edit is refused: a span from nothing, a feed to a building,
             outdoor plant inside a metal-clad panel, a disconnector closed with its earth blades

   CONNECT (what ties to what)
     busbar        ds, es, pi, vt, cvt tie straight to a busbar                          (ok)
                   hyb by the disconnector it holds; one with none on that side           error bus-tie
                   sa on a busbar                                                        warn bus-arrester
                   cb, cbdt, ct, lt, cse, gantry on a busbar                              error bus-tie
     isolation     breaker with no ds to the busbar / on the line or cable side           warn isolate-bus, isolate-line
                   (a transformer bay needs no line side ds); coupler with no ds on a side warn coupler-ds
                   coupler tied to one busbar only                                        warn coupler-one-bus
     earthing      es (own or a ds's 'a'/'both' side) with no ds between it and the bus    error es-live
                   line es with no line ds on its line side                               warn es-line
                   hyb: its line ds and line es closed together, or its busbar earthed    block ds-interlock
     voltage       hyb outside 72.5 to 420 kV                                             warn hyb-kv
                   hyb with two busbar bushings and no busbar behind its own              warn hyb-bars
     order         CT outside the breaker zone (past the line ds, before the bus ds)     warn ct-zone
                   VT/CVT between breaker and line ds                                     warn vt-line
                   VT/CVT/arrester on the bus side of the breaker                         warn line-side
                   line trap on the bus side of the breaker                               warn trap-bus-side
                   line trap with no CVT, or on the line side of its CVT                  warn trap-no-cvt, trap-order
                   series equipment past a gantry or sealing end                          warn past-end
                   arrester not at the line entry                                         warn arrester-entry
                   arrester farther than the protective distance from the transformer     warn arrester-far
                   a transformer bay (33 kV and up) with no arrester                      warn tx-no-arrester
     spans         a high-level span from outside the bay, or to a part that cannot take one  block link-lost, warn link-type
     feeds         a bay feeds tx, reactor, capbank or aux (every PLANT type)             block feed-type
                   two bays on one winding (two incomers, two feeders in parallel)        warn feed-twice
                   the winding fed is the yard's own voltage (15%)                        error feed-kv
                   the two sides of a phase-shifting transformer at two voltages          error pst-kv
                   both of them on one busbar, which it would only drive a current round  warn pst-loop
                   a transformer winding fed by nothing (LV by a bay, an outdoor yard or
                   its LV cable box to a building)                                        warn winding-unfed
                   gantry on a cabled winding, sealing end on open bushings (HV or LV)    warn end-mismatch
     lines         a line that comes from behind its own gantry (over 100° off the bay)    warn entry-back
                   two lines' routes to their bearings crossing outside the fence          warn entry-cross
                   a line's route passing over another bay                                 warn entry-over
     bushings      gas-to-air bushings fed by an outdoor bay or by gear to 40.5 kV                block feed-type
                   a set rated under its panel's voltage                                  error gab-kv
                   two panels on one set                                                  error gab-twice
                   a set on no panel, or with nothing on its terminals                    warn gab-unfed, gab-open
                   terminals nearer than Npp to each other or the next set, or N to a
                   building                                                               error gab-phase, gab-near
                   their busduct: no clear way, or nearer than N to a live conductor      error duct-way, duct-live
                   over 12 m between supports, or under 5.5 m over a road                 warn duct-span, duct-low
     earthing res. an NER with no transformer within 15 m                                  warn ner-alone
                   its only near transformers have no neutral (Dd, Yd ...)                error ner-no-neutral
                   no near neutral at the NER's voltage                                    warn ner-kv
     condenser     a synchronous condenser's own transformer rated under its machine        warn sync-tx

   CONTAIN (what goes into what)
     into a bay    each part has its bay kinds, soft kinds (unusual) and a count a circuit takes:
                   wrong kind warn wrong-bay / unusual-bay, more than usual warn too-many;
                   a future bay holds nothing (warn spare-holds)
     on the site   plant on plant error stands-on; plant on a bay's equipment area
                   error in-bay; road into plant or a bay's foundations error road-over; a road
                   nearer than the vehicle clearance T to live parts error road-live; trench under a plinth warn
                   under-plinth; trench across a road without a duct crossing warn trench-road;
                   road through the fence away from a gate warn road-fence; a fence that does not go
                   round the yard warn fence-none / fence-open; one through plant warn fence-over;
                   a gate in no fence warn gate-loose;
                   fire wall alone warn alone
                   noise wall (noisewalls.js) round nothing warn nwall-alone, all open warn nwall-open;
                   a side on other plant error nwall-over, on its own transformer's bund or coolers
                   error nwall-cut, across a road warn nwall-road, in a bay error in-bay; under 0.8 m
                   to the coolers warn nwall-near; live parts within N error nwall-live; lower than
                   the coolers warn nwall-low; across the way the transformer leaves warn nwall-shut;
                   too few ways out warn nwall-exit; closed with no louvres warn nwall-air
                   kiosk, building, mast, light, camera, generator or road under a strung conductor with
                   less than the clearance (building roof H, others N, road: 4.5 m vehicle + N)
                                                                                          warn under-wire
                   kiosk, mast, light, camera or generator closer than N, building closer than E, to live parts  warn live-near
     cables        a power cable with no trench or duct to where it goes                   warn cable-route
                   a cable run by hand with no trench round it                             warn cable-off
                   a trench with more cables than its section holds                        warn trench-full
     conductors    a loose end, two voltages, a kind a point does not take, two points that do not
                   go together, phases crossed, a tower no line is run to, one of
                    a bay's own taken out with nothing in its place                 warn conn-*
                   a drawn earthwire off an earthed top                                   warn ew-loose
     secondary     a breaker bay no kiosk serves, or one over 50 m away                    warn no-kiosk
                   a kiosk, transformer or switchgear building the cable trench and duct
                   network from the control building does not reach (gap over 0.5 m)       warn cut-off

   INDOOR (a switchboard, indoor.js): a panel takes cb, ds, es, ct, vt, sa, cse; the
   breaker (withdrawable or behind its three-position switch), a VT and a disconnector tie
   straight to a busbar section, and the earthing switch is interlocked inside the panel
   wrong outdoor part in a panel                                                   block wrong-bay
   ct, sa, cse on a busbar                                                         error bus-tie
   an incomer whose transformer's side has open bushings                           warn end-mismatch

   Each finding is { level: 'block' | 'error' | 'warn', rule, ids[], o, title, text, m? }.                */

import { isCoil } from './parts/earthing-resistor.js';
import { cableRoutes, network, outside, REACH, FULL } from './cables.js';
import { inTrench } from './parts/connection.js';
import { linkRules, busesOf, reachesPlant, wiresOf } from './conductors.js';
import { onPhase } from './parts/line.js';
import { DEFS, limited } from './library.js';
import { endsOf, bendsOf } from './net.js';
import { meet } from './grips.js';
import { topZ } from './layout.js';
import { sdist } from './plot.js';
import { isIndoor, roleOf } from './indoor.js';
import { ductRules } from './gasduct.js';
import { feedsOf, allBays, PLANT, diamBay, breakersOf, isDiam } from './model.js';
import { ownTx } from './parts/synchronous-condenser.js';
import { isTx, windsOf, windOf, isLow, mvaOf, ratio, valuesOf, brought, earthedBy, twoEnded, sideName } from './windings.js';
import { noiseWallRules } from './noisewalls.js';
import { isHyb, unfold, clash, twoBars, busBehind } from './hybrid.js';

const LIVE = ['line', 'cable', 'tx', 'coupler'];

/* Bay equipment. bays: the bay kinds it belongs in; soft: kinds where it is unusual but possible;
   max: how many one circuit usually takes (a breaker and a half diameter has three circuits' worth); bus:
   may connect straight to a busbar; zone: where along the bay it goes ('bus' by the busbars,
   'mid' the breaker and its CTs, 'out' on the line side of the breaker, 'end' the last thing,
   'any' anywhere); link: may be the far end of a high-level span. */
export const EQ_RULES = {
  cb: { bays: LIVE, max: 1, bus: false, zone: 'mid', why: 'a circuit breaker' },
  cbdt: { bays: LIVE, max: 1, bus: false, zone: 'mid', why: 'a dead tank breaker' },
  hyb: { bays: LIVE, max: 1, bus: true, zone: 'mid', why: 'a hybrid switchgear module' },   // (read as the devices it holds: hybrid.js)
  ds: { bays: LIVE, max: 4, bus: true, zone: 'any', link: true, why: 'a disconnector' },
  es: { bays: LIVE, max: 2, bus: true, zone: 'any', why: 'an earthing switch' },
  ct: { bays: LIVE, max: 2, bus: false, zone: 'mid', why: 'a current transformer' },
  vt: { bays: ['line', 'cable', 'tx'], soft: ['coupler'], max: 1, bus: true, zone: 'out', why: 'a voltage transformer' },
  cvt: { bays: ['line'], soft: ['cable', 'tx', 'coupler'], max: 1, bus: true, zone: 'out', why: 'a capacitor voltage transformer' },
  sa: { bays: ['line', 'cable', 'tx'], soft: ['coupler'], max: 1, bus: true, zone: 'out', why: 'a surge arrester' },
  lt: { bays: ['line'], max: 1, bus: false, zone: 'out', why: 'a line trap' },
  pi: { bays: LIVE, max: 6, bus: true, zone: 'any', why: 'a post insulator' },
  cse: { bays: ['cable', 'tx'], soft: ['line'], max: 1, bus: false, zone: 'end', link: true, why: 'a cable sealing end' },
  gantry: { bays: ['line', 'tx'], soft: ['cable'], max: 1, bus: false, zone: 'end', link: true, why: 'a line entry gantry' },
};

const KIND_WORD = { line: 'an overhead line bay', cable: 'a cable bay', tx: 'a transformer bay', coupler: 'a bus coupler', spare: 'a future bay' };
const KIND_PLURAL = { line: 'line bays', cable: 'cable bays', tx: 'transformer bays', coupler: 'bus couplers' };
const WHERE_GOES = {
  lt: 'It goes in a line bay.',
  cse: 'It goes in a cable bay, or a transformer bay fed by cable.',
  gantry: 'It goes in a line or transformer bay.',
  cvt: 'It goes in a line bay or on a busbar.',
  sa: 'It goes at the line, cable or transformer end of a bay.',
  vt: 'It needs a circuit to measure.',
  cb: 'It needs a circuit to switch.',
  hyb: 'It needs a circuit to switch.',
};

/* Site items. solid: takes ground others cannot share; cross: what it may overlap; inBay: may
   stand on a bay's equipment area; near: must stand within this many metres of one of these.
   A trench meets a road only through a duct crossing (rule trench-road), so neither lists the
   other. */
export const ITEM_RULES = {
  tx: { solid: true, cross: ['fw', 'nwall', 'trench'], why: 'a transformer' },
  tx3: { solid: true, cross: ['fw', 'nwall', 'trench'], why: 'a transformer' },
  pst: { solid: true, cross: ['fw', 'nwall', 'trench'], why: 'a phase-shifting transformer' },
  reactor: { solid: true, cross: ['fw', 'nwall', 'trench'], why: 'a shunt reactor' },
  capbank: { solid: true, cross: ['trench'], why: 'a capacitor bank' },
  syncon: { solid: true, cross: ['trench'], why: 'a synchronous condenser' },
  hfilter: { solid: true, cross: ['trench'], why: 'a harmonic filter bank' },
  gab: { solid: true, cross: ['trench'], why: 'a set of gas-to-air bushings' },
  statcom: { solid: true, cross: ['fw', 'trench'], why: 'a STATCOM' },
  ner: { solid: true, cross: ['trench'], why: 'an earthing resistor' },
  zig: { solid: true, cross: ['trench'], why: 'an earthing transformer' },
  aux: { solid: true, cross: ['trench'], why: 'an auxiliary transformer' },
  bld: { solid: true, cross: ['trench'], why: 'a building' },
  kiosk: { solid: true, cross: ['trench'], inBay: true, why: 'a marshalling kiosk' },
  fw: { solid: true, cross: ['tx', 'tx3', 'pst', 'reactor', 'nwall', 'trench'], near: { types: ['tx', 'tx3', 'pst', 'reactor', 'statcom', 'syncon'], m: 3 }, why: 'a fire wall' },
  // (a line on the ground round what it guards: only a road or a building in its way matters, barrierRules)
  barrier: { solid: false, ring: true, cross: [], inBay: true, why: 'a barrier fence' },
  // (walls round a transformer: each side by itself, noisewalls.js)
  nwall: { solid: false, ring: true, cross: [], inBay: true, why: 'a noise wall' },
  mast: { solid: true, cross: ['trench'], inBay: true, why: 'a lightning mast' },
  light: { solid: true, cross: ['trench'], inBay: true, why: 'a lighting pole' },
  cctv: { solid: true, cross: ['trench'], inBay: true, why: 'a camera pole' },
  // (the site's own line: what it may not cross is in fenceRules)
  fence: { solid: false, ring: true, cross: [], inBay: true, why: 'the fence' },
  gate: { solid: false, ring: true, cross: [], inBay: true, why: 'a gate' },
  // (by its legs and their foundations: what its arms and its line pass over is a matter of clearance)
  tower: { solid: true, cross: ['trench', 'duct'], why: 'a transmission tower' },
  dg: { solid: true, cross: ['trench', 'duct'], why: 'a standby generator' },
  trench: { solid: false, cross: ['bld', 'kiosk', 'trench', 'duct', 'tx', 'tx3', 'pst', 'reactor', 'capbank', 'hfilter', 'statcom', 'syncon', 'gab', 'ner', 'zig', 'aux', 'fw', 'nwall', 'mast', 'light', 'cctv', 'dg'], inBay: true, why: 'a cable trench' },
  duct: { solid: false, cross: ['road', 'bld', 'kiosk', 'trench', 'duct', 'tx', 'tx3', 'pst', 'reactor', 'capbank', 'hfilter', 'statcom', 'syncon', 'gab', 'ner', 'zig', 'aux', 'fw', 'nwall', 'mast', 'light', 'cctv', 'dg'], inBay: true, why: 'a cable duct' },
  road: { solid: false, cross: ['road', 'duct'], why: 'a road' },
};

// Tuning figures, in metres
const KIOSK_REACH = 50;      // a kiosk serves bays within this (CT and VT cable burden)
export const NEAR_NER = 15;         // an earthing resistor stands within this of its transformer
const LINK_GAP = 0.5;        // trench and duct footprints touch within this
const VEHICLE = 4.5;         // a low loader with a transformer on it: the vehicle profile under live parts

/* Protective distance from a surge arrester to what it protects (IEC 60099-5 separation
   distance, L = (Ut - Upl) * c / (2 * S), for the front steepness a line of that voltage brings
   in). Stated as a concept limit in metres by system voltage; a surge study replaces it. */
export function protectiveDistance(kv) { return kv <= 72.5 ? 30 : kv <= 170 ? 25 : kv <= 300 ? 20 : 15; }

/* ---- Quick questions the palette and a drop ask ---------------------------------------------- */
const known = k => !!KIND_WORD[k];
// Can this piece of equipment go into this bay at all? null when it can, else { level, text }.
export function eqFits(y, bay, type) {
  const r = EQ_RULES[type];
  if (!r || !bay) return null;
  if (isIndoor(y)) {
    if (bay.kind === 'spare') return { level: 'block', text: 'A spare panel keeps space only. Change it to a feeder, incomer or bus section first.' };
    if (!INDOOR_EQ.includes(type)) return { level: 'block', text: cap(r.why) + ' is outdoor plant and does not go in a switchboard panel.' };
    const n = bay.eq.filter(e => e.type === type || (isCb(type) && isCb(e.type))).length;
    if (n >= r.max) return { level: 'warn', text: bayName(bay) + ' already has ' + (r.max === 1 ? r.why : r.max + ' of ' + plural(type)) + '.' };
    return null;
  }
  if (bay.kind === 'spare') return { level: 'warn', text: 'A future bay keeps space only: change its kind to the circuit it becomes.' };
  if (bay.inline && ['cse', 'gantry', 'lt'].includes(type)) return { level: 'warn', text: cap(r.why) + ' is unusual in a bus section: nothing leaves the yard there.' };
  if (!bay.inline && known(bay.kind) && !r.bays.includes(bay.kind) && !(r.soft || []).includes(bay.kind)) return { level: 'warn', text: cap(r.why) + ' does not normally go in ' + KIND_WORD[bay.kind] + '. ' + (WHERE_GOES[type] || '') };
  // (a module takes the place of a breaker: only another module is one too many)
  const n = type === 'hyb' ? bay.eq.filter(isHyb).length : unfold(bay, y).filter(e => e.type === type || (isCb(type) && isCb(e.type))).length;
  const max = r.max * (y && diamBay(y, bay) ? breakersOf(y) : 1);
  if (n >= max) return { level: 'warn', text: bayName(bay) + ' already has ' + (max === 1 ? r.why : max + ' of ' + plural(type)) + '; one circuit usually takes ' + (r.max === 1 ? 'one' : 'at most ' + r.max) + '.' };
  if (!bay.inline && known(bay.kind) && (r.soft || []).includes(bay.kind)) return { level: 'warn', text: cap(r.why) + ' is not normally found in ' + KIND_WORD[bay.kind] + '.' };
  return null;
}

// The bay kinds a part goes into, in words, for the palette: "line and cable bays", or null for a part that is not bay equipment.
export function fitsWhere(type) {
  const r = EQ_RULES[type];
  if (!r) return null;
  const list = a => a.map(k => KIND_PLURAL[k]).join(', ').replace(/, ([^,]*)$/, ' and $1');
  if (r.bays.length === LIVE.length) return 'any bay with a circuit';
  return list(r.bays);
}

/* Can a site item stand at this point? A drop asks before it adds. null when it can, else
   { level, text }. at is [x, y] on the plan; S the layout of d. */
export function itemFits(d, S, type, at) {
  const r = ITEM_RULES[type];
  if (!r || !S || !at) return null;
  if (type !== 'road' && !r.inBay) for (const b of S.bays || []) {
    if (!b.strip || !(b.placed.length || b.bay.kind === 'spare') || !inPoly(at, b.strip)) continue;
    if (b.bay.kind === 'spare') return { level: 'warn', text: 'That is the space kept for ' + b.bay.name + ': the bay could not be built later.' };
    return { level: 'warn', text: cap(r.why) + ' stands on the equipment area of ' + b.bay.name + '.' };
  }
  if (r.solid) for (const R of Object.values(S.items || {})) {
    const o = ITEM_RULES[R.item.type];
    if (!o || !o.solid || r.cross.includes(R.item.type) || o.cross.includes(type)) continue;
    if (inPoly(at, R.foot || itemFoot(R))) return { level: 'warn', text: cap(r.why) + ' stands on ' + o.why + ' (' + (R.item.desig || R.item.type) + ').' };
  }
  return null;
}

// Can this element connect straight to a busbar?
export function busTieOk(type) { return !!(EQ_RULES[type] && EQ_RULES[type].bus); }

// The ground each piece of a bay stands on: along it its own length, across it from outer phase to outer phase
export const stoodOn = b => b.placed.map(R => { const h = R.len / 2, w = b.c.p + 0.4, x = R.el.x, v = R.el.dy || 0; return [[x - h, v - w], [x + h, v - w], [x + h, v + w], [x - h, v + w]].map(p => R.toWorld([p[0], p[1], 0])); });

/* ---- Every rule over a whole design ---------------------------------------------------------- */
// S is the layout of d (layout.js). Gives the findings, block first.
export function ruleIssues(d, S) {
  const out = [];
  const add = (level, rule, ids, title, text, m) => out.push(Object.assign({ level, rule, ids: [...new Set(ids.filter(Boolean))], o: ids[0] || null, title, text }, m && { m }));
  for (const y of d.yards) {
    for (const bay of y.bays) (isIndoor(y) ? indoorBayRules : bayRules)(d, y, bay, diamBay(y, bay) ? breakersOf(y) : 0, add, S);
    for (const bay of y.free || []) for (const e of bay.eq) interlock(bay, e, S, add);
    // A ring has a breaker either side of every circuit
    if (y.scheme === 'ring' && isDiam(y)) for (const u of y.buses) {
      const on = y.bays.filter(b => ['line', 'cable', 'tx'].includes(b.kind) && !diamBay(y, b) && b.eq.some(e => (e.type === 'ds' || e.type === 'hyb') && e.bus === u.id));
      if (on.length > 1) add('warn', 'ring-share', on.map(b => b.id), on.map(b => b.name).join(' and ') + ' share one corner of the ring', 'No breaker parts them on ' + u.name + ', so a fault on one takes the other out with it. ' + (breakersOf(y) === 3 ? 'A breaker and a half suits more than six circuits.' : 'Three breakers a diameter give up to six circuits a corner each.'));
    }
    // One bay per transformer winding
    const fed = {};
    for (const bay of y.bays) for (const f of feedsOf(bay)) {
      const k = f.item + ':' + f.w;
      if ((d.items.find(i => i.id === f.item) || {}).type === 'gab') continue;   // (gab-twice)
      if (fed[k]) add('warn', 'feed-twice', [bay.id, fed[k].id], bay.name + ' and ' + fed[k].name + ' share one winding', 'Check that each can carry the whole load, and whether the two need interlocking.');
      else fed[k] = bay;
    }
  }
  // Two yards feeding the same winding
  const allFed = {};
  for (const y of d.yards) for (const bay of y.bays) for (const f of feedsOf(bay)) {
    const k = f.item + ':' + f.w;
    if ((d.items.find(i => i.id === f.item) || {}).type === 'gab') continue;   // (gab-twice)
    if (allFed[k] && allFed[k].y !== y) add('warn', 'feed-twice', [bay.id, allFed[k].bay.id], bay.name + ' and ' + allFed[k].bay.name + ' share one winding', 'Two switchyards meet on one winding. Check the interlocking between the two bays.');
    allFed[k] = { y, bay };
  }
  // A figure in the file past what its part can be drawn with
  const held = (e, on) => { for (const { p, given, used } of DEFS[e.type] ? limited(DEFS[e.type], e.P) : []) { const u = p.unit ? ' ' + p.unit : ''; add('warn', 'limited', [e.id], (e.desig || DEFS[e.type].name) + ': ' + (p.label || p.k).toLowerCase() + ' limited', 'It is ' + given + u + (on ? ' in ' + on.name : '') + ', and drawn as ' + used + u + ': ' + (p.min != null ? p.min : '') + ' to ' + (p.max != null ? p.max : '') + u + ' can be drawn.'); } };
  for (const y of d.yards) for (const bay of allBays(y)) for (const e of bay.eq) held(e, bay);
  for (const it of d.items) held(it);
  // (a winding with a conductor of the designer's own on it is connected to what that runs to)
  for (const w of wiresOf(d)) for (const [p, q] of [[w.a, w.b], [w.b, w.a]]) if (p.o && q.o && ['hv', 'mv', 'lv'].includes(p.t)) allFed[p.o + ':' + p.t] = allFed[p.o + ':' + p.t] || { by: w };
  // Each transformer winding is connected to something
  const drawn = w => Object.keys(allFed).some(k => k.endsWith(':' + w));
  for (const it of d.items) if (twoEnded(it.type)) sideRules(d, S, it, allFed, add);
  endRules(d, S, add);
  for (const it of d.items) {
    if (!isTx(it.type)) continue;
    const R = S && S.items && S.items[it.id], nm = it.desig || 'Transformer';
    if (!allFed[it.id + ':hv']) add('warn', 'winding-unfed', [it.id], nm + ': its HV winding is fed by nothing', 'Feed the HV winding from a transformer bay of its own voltage (' + (R ? R.P.hv : 'HV') + ' kV).');
    // An LV side that is not drawn at all (no LV yard, no switchgear building) is a choice; one half drawn is a gap
    const sw = d.items.some(i => i.type === 'bld' && /switchgear/i.test(String((i.P && i.P.label) || '')));
    for (const w of windsOf(it.type).filter(isLow)) {
      const cable = R && R.out && R.out.cable && R.out.cable[w], W = w.toUpperCase();
      if (!allFed[it.id + ':' + w] && !sw && (cable || drawn(w))) add('warn', 'winding-unfed', [it.id], nm + ': its ' + W + ' winding goes nowhere', 'Feed an ' + W + ' yard bay from it, or run its ' + W + ' cable box to a switchgear building.');
    }
    if (it.type === 'tx3' && R) windingRules(R, nm, add);
  }
  if (S) siteRules(d, S, add);
  if (S) lineRules(S, add);
  if (S) ductRules(d, S, R => R.foot || itemFoot(R), add);
  // The cables in the trenches (cables.js), and the connections drawn on the plan (links.js)
  if (S) { try { S.cables = cableRoutes(d, S, itemFoot); cableRules(S, add, d); } catch (e) { console.error(e); } linkRules(d, S, add); }
  const order = { block: 0, warn: 1 };
  return out.sort((a, b) => order[a.level] - order[b.level]);
}

/* A phase-shifting transformer: both sides in circuit, at one voltage, and not on one busbar. */
function sideRules(d, S, it, allFed, add) {
  const nm = it.desig || 'PST', V = valuesOf(d, it), kv = +V.hv;
  const off = ['hv', 'lv'].filter(w => !allFed[it.id + ':' + w]);
  if (off.length === 2) add('warn', 'winding-unfed', [it.id], nm + ' is in no circuit', 'It goes in series: one side on a bay, the other on a second bay or a line.');
  else for (const w of off) add('warn', 'winding-unfed', [it.id], nm + ': its ' + sideName('pst', w) + ' goes nowhere', 'Take it on to a bay, a line gantry, a tower or a cable sealing end.');
  const on = d.yards.flatMap(y => y.bays.flatMap(b => feedsOf(b).filter(f => f.item === it.id).map(f => ({ y, b, w: windOf(f.w) }))));
  const src = on.find(q => q.w === 'hv'), load = on.find(q => q.w === 'lv' && src && Math.abs(q.y.kv - src.y.kv) / src.y.kv > 0.15);
  if (load) add('error', 'pst-kv', [it.id, src.b.id, load.b.id], nm + ' joins ' + src.y.kv + ' kV to ' + load.y.kv + ' kV', 'It shifts the angle, not the voltage: both sides are at one voltage. Between two voltages goes a power transformer.');
  else for (const q of on) if (kv > 0 && Math.abs(kv - q.y.kv) / q.y.kv > 0.15) add('error', 'feed-kv', [q.b.id, it.id], nm + ' is made for ' + kv + ' kV, ' + q.b.name + ' is at ' + q.y.kv + ' kV', 'Set its rated voltage to ' + q.y.kv + ' kV.');
  for (const q of src ? on.filter(v => v.w === 'lv' && v.y === src.y) : []) {
    const a = busesOf(d, src.b, false), b = busesOf(d, q.b, false);
    if (a.size === 1 && b.size === 1 && [...a][0] === [...b][0]) { add('warn', 'pst-loop', [it.id, src.b.id, q.b.id], nm + ' has both sides on one busbar', 'It would only drive a current round itself. Put its load side on another busbar or bus section, or on a line.'); break; }
  }
}

/* The cable sealing ends plant has beside it, where its cables come up (S.ends), stand on ground of their own */
function endRules(d, S, add) {
  for (const E of (S && S.ends) || []) {
    const it = S.items[E.item].item, nm = it.desig || S.items[E.item].defn.desig;
    const R = Object.values(S.items).find(q => q.item !== it && (ITEM_RULES[q.item.type] || {}).solid && overlapArea(E.poly, q.foot || itemFoot(q)) > 0.05);
    const b = !R && S.bays.find(q => q.placed && q.placed.length && q.strip && (q.bay.kind === 'free' ? stoodOn(q).some(p => overlapArea(E.poly, p) > 0.05) : overlapArea(E.poly, q.strip) > 0.25));
    if (R || b) add('error', R ? 'stands-on' : 'in-bay', [it.id, R ? R.item.id : b.id], nm + ': its cable sealing ends stand on ' + (R ? R.item.desig || R.defn.desig : b.bay.name), (twoEnded(it.type) ? 'They stand on its far side, where the cable from its other bay comes up.' : 'They stand on its HV side, where its cables come up.') + ' Move one of the two.');
  }
}

/* Three windings that belong to one transformer: their voltages in order, neither of the lower two
   rated above the HV that supplies them, and impedances that make a star. Between each pair as given
   (on the HV rating), each winding's own share is half of (its two less the third): the one between
   the others on the core may come out near nothing, or a little under; well under, the three cannot
   be of one transformer (IEC 60076-8). */
function windingRules(R, nm, add) {
  const P = R.P, id = [R.item.id];
  if (!(P.hv > P.mv && P.mv >= P.lv)) add('warn', 'winding-kv', id, nm + ': its voltages are out of order', 'It is ' + ratio('tx3', P) + ' kV. HV is the highest, then MV, then LV.');
  for (const w of ['mv', 'lv']) if (mvaOf(P, w) > P.mva * 1.001) add('warn', 'winding-mva', id, nm + ': its ' + w.toUpperCase() + ' is rated above its HV', mvaOf(P, w) + ' MVA cannot reach it through ' + P.mva + ' MVA of HV.', [P.mva, mvaOf(P, w), 'MVA', '', 'min']);
  const z = [+P.z, +P.zhl, +P.zml], S = [['HV', z[0] + z[1] - z[2]], ['MV', z[0] + z[2] - z[1]], ['LV', z[1] + z[2] - z[0]]].map(([w, v]) => [w, v / 2]), low = S.sort((a, b) => a[1] - b[1])[0];
  if (z.every(v => v > 0) && low[1] < -0.12 * Math.max(...z)) add('warn', 'winding-z', id, nm + ': its impedances do not go together', 'They leave the ' + low[0] + ' winding ' + Math.round(low[1] * 10) / 10 + ' %. The largest of the three is about the sum of the other two.');
}

/* A panel of an indoor switchboard. Its clearances, interlocks and the order of its parts are the
   maker's (a type-tested functional unit, IEC 62271-200); what it holds and how it ties are not. */
const INDOOR_EQ = ['cb', 'cbdt', 'ds', 'es', 'ct', 'vt', 'sa', 'cse'];
function indoorBayRules(d, y, bay, bh, add, S) {
  const nm = e => (e.desig || (DEFS[e.type] && DEFS[e.type].desig) || e.type), counts = {};
  for (const e of bay.eq) {
    const r = EQ_RULES[e.type];
    if (!r) continue;
    if (!INDOOR_EQ.includes(e.type)) add('block', 'wrong-bay', [e.id, bay.id], nm(e) + ' does not belong in ' + bay.name, cap(r.why) + ' is outdoor plant and does not go in a switchboard panel.');
    if (e.bus && ['ct', 'sa', 'cse'].includes(e.type)) add('error', 'bus-tie', [e.id, bay.id], nm(e) + ' connects straight to a busbar', cap(r.why) + ' never connects straight to a busbar: the panel\'s breaker or VT does.');
    if (e.bus && !y.buses.some(b => b.id === e.bus)) add('warn', 'bus-gone', [e.id, bay.id], nm(e) + ' is tied to a busbar that is gone', 'Pick its busbar again in its properties.');
    const key = isCb(e.type) ? 'cb' : e.type;
    counts[key] = (counts[key] || 0) + 1;
  }
  for (const k of Object.keys(counts)) {
    const r = EQ_RULES[k];
    if (counts[k] > r.max) add('warn', 'too-many', [bay.id, ...bay.eq.filter(e => e.type === k || (k === 'cb' && isCb(e.type))).map(e => e.id)], bay.name + ' has ' + counts[k] + ' ' + plural(k), 'One panel usually takes ' + (r.max === 1 ? 'one' : 'at most ' + r.max) + '.');
  }
  if (bay.kind === 'spare' && bay.eq.length) add('warn', 'spare-holds', [bay.id], bay.name + ' is a spare panel with equipment in it', 'Change its kind to the circuit it now is.');
  if (roleOf(bay) === 'inc' && !bay.feeds) add('warn', 'no-feed', [bay.id], bay.name + ' feeds no transformer', 'Pick the transformer and winding it feeds in its properties.');
  if (bay.feeds && bay.feeds.item) {
    const it = d.items.find(i => i.id === bay.feeds.item);
    if (it && !PLANT.includes(it.type)) add('block', 'feed-type', [bay.id, it.id], bay.name + ' feeds ' + (it.desig || it.type), 'A panel feeds a transformer or reactive plant, not ' + ((ITEM_RULES[it.type] || {}).why || 'that') + '.');
    else if (it && it.P) {
      const kv = it.type === 'gab' ? NaN : valuesOf(d, it)[windOf(bay.feeds.w)];   // (a set of bushings: ductRules)
      if (isFinite(+kv) && +kv > 0 && !twoEnded(it.type) && Math.abs(+kv - y.kv) / y.kv > 0.15) add('error', 'feed-kv', [bay.id, it.id], bay.name + ' (' + y.kv + ' kV) feeds a ' + kv + ' kV winding', 'Change the transformer\'s ' + windOf(bay.feeds.w).toUpperCase() + ' rating, or feed it from the ' + kv + ' kV switchgear.');
    }
    const R = S && S.items && S.items[bay.feeds.item];
    // (none where its cable comes up in sealing ends beside it: cableends.js)
    if (R && R.term && isTx(R.item.type) && R.term[bay.feeds.w] && !R.term[bay.feeds.w + 'Cable'] && !(S.ends || []).some(e => e.o === bay.id && e.item === R.item.id)) add('warn', 'end-mismatch', [bay.id, R.item.id], bay.name + ' is cabled, but ' + (R.item.desig || 'its transformer') + ' has open ' + bay.feeds.w.toUpperCase() + ' bushings', 'Give the transformer a cable box on that side (' + bay.feeds.w.toUpperCase() + ' connection).');
  }
}

// A disconnector's main and earth blades are never closed together
function interlock(bay, e, S, add) {
  const P = S?.els?.[e.id]?.P;
  if (e.type === 'ds' && P && P.state === 'closed' && (P.earthA === 'closed' || P.earthB === 'closed'))
    add('block', 'ds-interlock', [e.id, bay.id], (e.desig || DEFS.ds.desig) + ' has the main and earth blades closed together',
      'Open the earthing blades before closing the disconnector.');
}
/* A hybrid module's own interlocks: an earthing switch closed on its closed line disconnector, or on
   the busbar through its closed contacts; and a voltage nobody makes one for. */
function moduleRules(y, bay, e, S, add) {
  const R = S?.els?.[e.id], why = clash(R ? R.P : e.P), nm = e.desig || DEFS.hyb.desig;
  if (why) add('block', 'ds-interlock', [e.id, bay.id], nm + (why === 'line' ? ' has its line disconnector and line earthing switch closed together' : ' would earth the busbar'),
    why === 'line' ? 'Open the line earthing switch before closing the disconnector.' : 'Open its breaker or a disconnector before closing the earthing switch.');
  if (R && (R.c.Um < 72.5 || R.c.Um > 420)) add('warn', 'hyb-kv', [e.id, bay.id], nm + ': no hybrid module at this voltage', 'Makers sell them from 72.5 to 420 kV. Use a separate breaker, disconnectors and CTs.');
  if (twoBars(e.P) && !busBehind(e, bay, y)) add('warn', 'hyb-bars', [e.id, bay.id], nm + ': its rear bushing meets no busbar', 'Tie it to the busbar nearest its circuit with another behind that one, or give it one busbar bushing.');
}
function bayRules(d, y, bay, bh, add, S) {
  const eq = unfold(bay, y).slice().sort((a, b) => a.x - b.x);
  for (const e of bay.eq) if (isHyb(e)) moduleRules(y, bay, e, S, add);
  const nm = e => (e.desig || (DEFS[e.type] && DEFS[e.type].desig) || e.type);
  if (bay.kind === 'spare' && eq.length) add('warn', 'spare-holds', [bay.id], bay.name + ' is a future bay with equipment in it', 'Change its kind to the circuit it now is.');
  // Into the bay, and how many
  const counts = {};
  for (const e of eq) {
    const r = EQ_RULES[e.type];
    if (!r) continue;
    // A breaker-and-a-half diameter feeding a cabled winding ends its transformer circuit in sealing ends
    const cabledFeed = e.type === 'cse' && bay.feeds && S?.items?.[bay.feeds.item]?.term?.[bay.feeds.w + 'Cable'];
    const cableTap = bh && e.type === 'cse' && e.link;
    // A short underground transition can retain the overhead circuit's carrier equipment.
    // Flag the coupling for review, without discarding a fitted trap or its CVT on conversion.
    const transitionTrap = e.type === 'lt' && bay.kind === 'cable' && eq.some(q => q.type === 'cse') && eq.some(q => q.type === 'cvt');
    if (transitionTrap) add('warn', 'unusual-bay', [e.id, bay.id], nm(e) + ' in ' + bay.name + ' is unusual', WHERE_GOES.lt);
    else if (bay.inline) { if (['cse', 'gantry', 'lt'].includes(e.type)) add('warn', 'unusual-bay', [e.id, bay.id], nm(e) + ' in ' + bay.name + ' is unusual', cap(r.why) + ' belongs where a circuit leaves the yard, and nothing leaves it in a bus section.'); }
    else if (known(bay.kind) && bay.kind !== 'spare' && !r.bays.includes(bay.kind) && !cabledFeed && !cableTap) {
      if ((r.soft || []).includes(bay.kind)) add('warn', 'unusual-bay', [e.id, bay.id], nm(e) + ' in ' + bay.name + ' is unusual', cap(r.why) + ' is not normally found in ' + KIND_WORD[bay.kind] + '. ' + (WHERE_GOES[e.type] || ''));
      else add('warn', 'wrong-bay', [e.id, bay.id], nm(e) + ' does not belong in ' + bay.name, cap(r.why) + ' does not normally go in ' + KIND_WORD[bay.kind] + '. ' + (WHERE_GOES[e.type] || ''));
    }
    if (!e.of) interlock(bay, e, S, add);
    const key = isCb(e.type) ? 'cb' : e.type;
    counts[key] = (counts[key] || 0) + 1;
  }
  for (const k of Object.keys(counts)) {
    const r = EQ_RULES[k], max = r.max * (bh || 1);
    if (counts[k] > max) add('warn', 'too-many', [bay.id, ...eq.filter(e => e.type === k || (k === 'cb' && isCb(e.type))).map(e => e.id)], bay.name + ' has ' + counts[k] + ' ' + plural(k), 'One circuit usually takes ' + (r.max === 1 ? 'one' : 'at most ' + r.max) + (bh ? ' (' + (bh > 2 ? 'three times' : 'twice') + ' that in a diameter)' : '') + '.');
  }
  // To a busbar
  for (const e of eq) if (e.bus && EQ_RULES[e.type] && !EQ_RULES[e.type].bus) add('error', 'bus-tie', [e.id, bay.id], nm(e) + ' connects straight to a busbar', cap(EQ_RULES[e.type].why) + ' needs a disconnector between it and the busbar.');
  for (const e of eq) if (e.bus && e.type === 'sa') add('warn', 'bus-arrester', [e.id, bay.id], nm(e) + ': a surge arrester on a busbar is unusual', 'Arresters stand at the line entry and by the transformer, where the surge arrives.');
  for (const e of eq) if (e.bus && !y.buses.some(b => b.id === e.bus)) add('warn', 'bus-gone', [e.id, bay.id], nm(e) + ' is tied to a busbar that is gone', 'Pick its busbar again in its properties.');
  // High-level spans
  for (const e of eq) if (e.link && e.link.from) {
    const src = eq.find(q => q.id === e.link.from);
    if (!src) add('block', 'link-lost', [e.id, bay.id], nm(e) + ': its span comes from equipment outside the bay', 'A high-level span runs between equipment of the same bay. Pick where it comes from again.');
    else if (EQ_RULES[e.type] && !EQ_RULES[e.type].link) add('warn', 'link-type', [e.id, bay.id], nm(e) + ' takes a high-level span', 'A span from ' + nm(src) + ' lands on a disconnector, a gantry or a sealing end.');
  }
  if (bh || bay.inline || bay.kind === 'spare' || !eq.length) return;
  // Along the bay: the main run is what is in series and not reached by a span
  const main = eq.filter(e => !e.link && !e.bus && EQ_RULES[e.type]);
  const cb = main.find(e => isCb(e.type));
  const ends = main.filter(e => EQ_RULES[e.type].zone === 'end');
  const lastEnd = ends.length ? ends[ends.length - 1] : null;
  if (lastEnd) {
    const past = main.filter(e => e.x > lastEnd.x + 0.01 && DEFS[e.type] && DEFS[e.type].role === 'series');
    if (past.length) add('warn', 'past-end', [past[0].id, bay.id], nm(past[0]) + ' is past the end of ' + bay.name, nm(lastEnd) + ' is where the circuit leaves the yard; nothing in series normally goes beyond it.');
  }
  const tied = eq.filter(e => e.type === 'ds' && e.bus), lineDs = cb ? main.filter(e => e.type === 'ds' && e.x > cb.x + 0.01) : [];
  const lt = main.find(e => e.type === 'lt'), cvt = main.find(e => e.type === 'cvt');
  if (cb && bay.kind !== 'coupler') {
    const out = main.filter(e => EQ_RULES[e.type].zone === 'out' && e.type !== 'lt' && e.x < cb.x - 0.01);
    if (out.length) add('warn', 'line-side', [out[0].id, bay.id], nm(out[0]) + ' is on the busbar side of the breaker', cap(EQ_RULES[out[0].type].why) + ' belongs on the line side of ' + nm(cb) + ', where it sees the circuit when the breaker is open.');
    const busSide = eq.some(e => e.type === 'ds' && (e.bus || e.x < cb.x - 0.01));
    if (!busSide && y.buses.length) add('warn', 'isolate-bus', [cb.id, bay.id], nm(cb) + ' cannot be isolated from the busbar', 'Put a disconnector between the busbar and the breaker.');
    if ((bay.kind === 'line' || bay.kind === 'cable') && !eq.some(e => e.type === 'ds' && !e.bus && e.x > cb.x + 0.01)) add('warn', 'isolate-line', [cb.id, bay.id], nm(cb) + ' cannot be isolated from the ' + bay.kind, 'Add a line disconnector past the breaker, with its earthing switch.');
  }
  if (cb && lt && lt.x < cb.x - 0.01) add('warn', 'trap-bus-side', [lt.id, bay.id], nm(lt) + ' is on the busbar side of the breaker', 'A line trap stands past the breaker and the line disconnector, to keep the carrier signal on the line.');
  if (lt && !cvt) add('warn', 'trap-no-cvt', [lt.id, bay.id], nm(lt) + ' has no coupling capacitor', 'A line trap works with a CVT in the same bay.');
  else if (lt && cvt && lt.x > cvt.x + 0.01) add('warn', 'trap-order', [lt.id, bay.id], nm(lt) + ' is on the line side of ' + nm(cvt), 'Put it on the yard side of the CVT, so the carrier signal stays on the line.');
  if (lt && cvt && S?.els?.[lt.id] && S.els[cvt.id]) {
    const phases = [0, 1, 2].filter(k => onPhase(S.els[lt.id].P.phases, k) && !onPhase(S.els[cvt.id].P.hf, k));
    if (phases.length) add('warn', 'carrier-phase', [lt.id, cvt.id], nm(cvt) + ' lacks a carrier terminal on ' + phases.map(k => 'L' + (k + 1)).join(', '),
      'Match the CVT carrier terminals to the coupled phases of ' + nm(lt) + '.');
  }
  // Earthing switches only on a section that can be isolated
  const dsBefore = (e, skip) => eq.some(q => q !== skip && q.type === 'ds' && !q.link && (q.bus || q.x < e.x - 0.01));
  if (y.buses.length) for (const e of eq) {
    if (e.type === 'es' && !e.bus && !e.link && !dsBefore(e)) add('error', 'es-live', [e.id, bay.id], nm(e) + ' would earth a live busbar', 'Put a disconnector on its busbar side, or tie it to the busbar as a busbar earthing switch.');
    if (e.type === 'ds' && !e.bus && !e.link && DEFS.ds) {
      const side = (!e.of && S && S.els && S.els[e.id] && S.els[e.id].P.es) || (e.P && e.P.es) || 'none';
      if ((side === 'a' || side === 'both') && !dsBefore(e, e)) add('error', 'es-live', [e.id, bay.id], nm(e) + ' has an earthing switch on its busbar side, which is live', 'It would earth the busbar. Set it to the line side, or add a bus disconnector.');
    }
  }
  if (cb && (bay.kind === 'line' || bay.kind === 'cable')) {
    const e = eq.find(q => q.type === 'es' && !q.bus && !q.link && q.x > cb.x + 0.01);
    if (e && !lineDs.length) add('warn', 'es-line', [e.id, bay.id], nm(e) + ' has no line disconnector to earth behind', 'Add a line disconnector on its busbar side, so earthing the ' + bay.kind + ' cannot reach the breaker or the busbar.');
  }
  // Current transformers sit in the breaker zone
  if (cb) {
    const first = tied.length ? Math.min(...tied.map(e => e.x)) : null, ld = lineDs.length ? Math.min(...lineDs.map(e => e.x)) : null;
    for (const e of main) if (e.type === 'ct' && ((ld != null && e.x > ld + 0.01) || (first != null && e.x < first - 0.01))) { add('warn', 'ct-zone', [e.id, bay.id], nm(e) + ' is outside the breaker zone', 'CTs stand between the bus and line disconnectors, next to ' + nm(cb) + ', so its protection sees every fault it can clear.'); break; }
    if (ld != null) for (const e of main) if ((e.type === 'vt' || e.type === 'cvt') && e.x < ld - 0.01 && e.x > cb.x) { add('warn', 'vt-line', [e.id, bay.id], nm(e) + ' is on the breaker side of the line disconnector', 'A line VT stands on the line side of it, to see the ' + bay.kind + ' with the disconnector open.'); break; }
  }
  // Coupler: a breaker with a disconnector on each side, to a different busbar each
  if (bay.kind === 'coupler' && cb) {
    const a = eq.some(e => e.type === 'ds' && (e.x < cb.x - 0.01 || (e.bus && !e.link))), b = eq.some(e => e.type === 'ds' && (e.link || e.x > cb.x + 0.01));
    if (!a || !b) add('warn', 'coupler-ds', [cb.id, bay.id], bay.name + ' has no disconnector on one side of its breaker', 'A bus coupler has a disconnector between the breaker and each busbar.');
  }
  // Surge arresters
  for (const sa of main.filter(e => e.type === 'sa')) {
    if ((bay.kind === 'line' || bay.kind === 'cable') && main.some(e => ['cb', 'cbdt', 'ct', 'ds'].includes(e.type) && e.x > sa.x + 0.01)) add('warn', 'arrester-entry', [sa.id, bay.id], nm(sa) + ' is not at the line entry', 'The arrester stands outermost on the ' + bay.kind + ', just before the ' + (bay.kind === 'line' ? 'gantry' : 'sealing end') + ', where the surge arrives.');
    const R = S && S.els && S.els[sa.id], it = bay.feeds && S && S.items && S.items[bay.feeds.item];
    if (bay.kind === 'tx' && R && it && it.term[bay.feeds.w]) {
      const t = R.term[0] && (R.term[0].t || R.term[0].a || R.term[0].b), p = t && R.toWorld(t), lim = protectiveDistance(y.Um || y.kv);
      const dist = p ? Math.min(...it.term[bay.feeds.w].map(q => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]))) : 0;
      if (dist > lim) add('warn', 'arrester-far', [sa.id, it.item.id], nm(sa) + ' is ' + Math.round(dist) + ' m from ' + (it.item.desig || 'the transformer'), 'Past about ' + lim + ' m the reflected surge can exceed the transformer\'s impulse level (IEC 60099-5 separation distance).', [dist, lim, 'm', '', 'max']);
    }
  }
  if (bay.kind === 'tx' && bay.feeds && (bay.feeds.w === 'hv' || twoEnded((d.items.find(i => i.id === bay.feeds.item) || {}).type)) && y.kv >= 33 && !eq.some(e => e.type === 'sa')) add('warn', 'tx-no-arrester', [bay.id], bay.name + ' has no surge arrester', 'Put an arrester close to the transformer terminals (IEC 60071-2 insulation co-ordination).');
  if (bay.kind === 'line' && !eq.some(e => e.type === 'gantry')) add('warn', 'no-end', [bay.id], bay.name + ' has no line entry gantry', 'An overhead line bay ends at a gantry that takes the line in.');
  if (bay.kind === 'cable' && !eq.some(e => e.type === 'cse')) add('warn', 'no-end', [bay.id], bay.name + ' has no cable sealing end', 'A cable bay ends at the sealing ends where the cable leaves the yard.');
  if (bay.kind === 'tx' && !bay.feeds && !reachesPlant(d, bay)) add('warn', 'no-feed', [bay.id], bay.name + ' feeds no transformer', 'Pick the transformer and winding it feeds in its properties.');
  if (bay.kind === 'coupler' && y.buses.length >= 2 && busesOf(d, bay, false).size < 2) add('warn', 'coupler-one-bus', [bay.id], bay.name + ' ties to one busbar only', 'Tie its other disconnector to the second busbar.');
  // The winding fed has to be this yard's voltage
  for (const F of feedsOf(bay)) {
    const it = d.items.find(i => i.id === F.item);
    if (it && !PLANT.includes(it.type)) add('block', 'feed-type', [bay.id, it.id], bay.name + ' feeds ' + (it.desig || it.type), 'A bay feeds a transformer or reactive plant, not ' + ((ITEM_RULES[it.type] || {}).why || 'that') + '.');
    else if (it && it.P) {
      const kv = it.type === 'gab' ? NaN : valuesOf(d, it)[windOf(F.w)];   // (a set of bushings: ductRules)
      if (isFinite(+kv) && +kv > 0 && !twoEnded(it.type) && Math.abs(+kv - y.kv) / y.kv > 0.15) add('error', 'feed-kv', [bay.id, it.id], bay.name + ' (' + y.kv + ' kV) feeds a ' + kv + ' kV winding', 'Change the transformer\'s ' + windOf(F.w).toUpperCase() + ' rating, or feed it from the ' + kv + ' kV yard.');
    }
    // A strung connection takes a gantry, a cable a sealing end
    const R = S && S.items && S.items[F.item];
    if (bay.kind === 'tx' && ['hv', 'mv', 'lv'].includes(F.w) && R && R.term && !twoEnded(it.type)) {
      const w = F.w, W = w.toUpperCase(), cabled = !!R.term[w + 'Cable'], g = eq.find(e => e.type === 'gantry'), c = eq.find(e => e.type === 'cse');
      if (cabled && g) add('warn', 'end-mismatch', [g.id, bay.id], bay.name + ' ends in a gantry but its transformer\'s ' + W + ' side is cabled', 'Change the transformer\'s ' + W + ' connection to open bushings, or the gantry to a sealing end.');
      else if (!cabled && c) add('warn', 'end-mismatch', [c.id, bay.id], bay.name + ' ends in a sealing end but its transformer\'s ' + W + ' side has open bushings', 'Change the transformer\'s ' + W + ' connection to cable, or take the sealing end out.');
    }
  }
}

function siteRules(d, S, add) {
  const items = Object.values(S.items || {});
  const foot = R => R.foot || itemFoot(R);
  const nm = R => R.item.desig || R.defn.desig;
  // (the paving inside a road's bends and turnings, past its own rectangle)
  const curves = new Map(items.filter(R => R.item.type === 'road' && S.net && S.net[R.item.id] && S.net[R.item.id].fil).map(R => [R, bendsOf(R.item, S.net[R.item.id])]));
  const onBend = (road, pg) => (curves.get(road) || []).some(t => overlapArea(pg, t) > 0.05);
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
    const A = items[i], B = items[j], ra = ITEM_RULES[A.item.type], rb = ITEM_RULES[B.item.type];
    if (!ra || !rb || ra.ring || rb.ring) continue;
    const ta = A.item.type, tb = B.item.type;
    // A trench or duct bank meets a road only through a duct crossing
    if ((ta === 'trench' && tb === 'road') || (ta === 'road' && tb === 'trench')) {
      const T = ta === 'trench' ? A : B, Rd = ta === 'road' ? A : B;
      // The route analysis uses the actual paving, including curved returns.
      // Fall back to rectangular footprints only for layouts without that analysis.
      if (S.net?.[T.item.id]?.ducts) continue;
      if (overlapArea(foot(T), foot(Rd)) > 0.05 && !items.some(Q => Q.item.type === 'duct' && overlapArea(foot(Q), foot(T)) > 0.02 && overlapArea(foot(Q), foot(Rd)) > 0.02))
        add('warn', 'trench-road', [T.item.id, Rd.item.id], nm(T) + ' crosses ' + nm(Rd) + ' with no duct crossing', 'Cables cross a road in a duct bank, not in an open trench.');
      continue;
    }
    if (ra.cross.includes(tb) || rb.cross.includes(ta)) continue;
    if (overlapArea(foot(A), foot(B)) > 0.05) {
      const road = ta === 'road' ? A : tb === 'road' ? B : null;
      if (road) { const o = road === A ? B : A; add('error', 'road-over', [o.item.id, road.item.id], nm(road) + ' runs into ' + nm(o), 'A road keeps clear of plant and buildings. Move ' + (ITEM_RULES[o.item.type] || {}).why + ' off the road or the road round it.'); }
      else add('error', 'stands-on', [B.item.id, A.item.id], nm(B) + ' stands on ' + nm(A), cap(rb.why) + ' and ' + ra.why + ' cannot share the same ground. Move one of them.');
    } else if ((ta === 'road') !== (tb === 'road')) {
      const road = ta === 'road' ? A : B, o = road === A ? B : A;
      if (onBend(road, groundOf(o))) add('error', 'road-over', [o.item.id, road.item.id], 'A bend of ' + nm(road) + ' runs into ' + nm(o), 'A road keeps clear of plant and buildings. Move ' + (ITEM_RULES[o.item.type] || {}).why + ' off the road or the road round it.');
    }
  }
  for (const R of items) {
    const r = ITEM_RULES[R.item.type];
    if (!r || r.inBay || R.item.type === 'road') continue;   // (a road by its clearances: roadRules)
    for (const b of S.bays || []) {
      if (!b.placed || !b.placed.length || !b.strip) continue;
      // (what stands on its own takes only the ground its pieces stand on)
      if (b.bay.kind === 'free' ? stoodOn(b).some(p => overlapArea(foot(R), p) > 0.05) : overlapArea(foot(R), b.strip) > 0.25) {
        add('error', 'in-bay', [R.item.id, b.id], nm(R) + ' is inside ' + b.bay.name, cap(r.why) + ' stands on the bay\'s equipment area. Move it clear of the bay.');
        break;
      }
    }
  }
  roadRules(S, items, foot, nm, add);
  barrierRules(items, foot, nm, add);
  noiseWallRules(d, S, items, add);
  fenceRules(d, S, items, foot, nm, add);
  // A trench or duct runs beside the plinths, never under them
  const plinths = [];
  for (const p of S.prims || []) {
    if (p.L !== 'eq' || p.k !== 'box' || p.m !== 'conc' || p.c[2] - p.s[2] / 2 > 0.4) continue;
    const c = Math.abs(Math.cos(p.yaw || 0)), s = Math.abs(Math.sin(p.yaw || 0)), ex = (p.s[0] * c + p.s[1] * s) / 2, ey = (p.s[0] * s + p.s[1] * c) / 2;
    plinths.push({ o: p.o, r: [[p.c[0] - ex, p.c[1] - ey], [p.c[0] + ex, p.c[1] - ey], [p.c[0] + ex, p.c[1] + ey], [p.c[0] - ex, p.c[1] + ey]] });
  }
  for (const R of items) {
    if (R.item.type !== 'trench' && R.item.type !== 'duct') continue;
    const q = plinths.find(P => overlapArea(foot(R), P.r) > 0.05);
    if (q) {
      const el = S.els && S.els[q.o], what = el ? (el.el.desig || el.defn.desig || el.el.type) : 'a plinth';
      add('warn', 'under-plinth', [R.item.id, q.o], nm(R) + ' runs under ' + what, 'A cable route keeps clear of foundations: run it beside the plinths.');
    }
  }
  // Fire walls stand against what they protect
  for (const R of items) {
    const r = ITEM_RULES[R.item.type];
    if (!r || !r.near) continue;
    const ok = items.some(Q => r.near.types.includes(Q.item.type) && gapBetween(foot(R), foot(Q)) <= r.near.m);
    if (!ok) add('warn', 'alone', [R.item.id], nm(R) + ' protects nothing', cap(r.why) + ' stands within ' + r.near.m + ' m of the transformer or reactor it separates.');
  }
  nerRules(items, foot, nm, add);
  for (const R of items) if (R.item.type === 'syncon' && ownTx(R.P) && R.P.tmva < R.P.mvar) add('warn', 'sync-tx', [R.item.id], nm(R) + ' is held back by its transformer', 'The transformer carries ' + R.P.tmva + ' MVA of the ' + R.P.mvar + ' Mvar the machine can give.', [R.P.tmva, R.P.mvar, 'MVA']);
  overheadRules(S, items, foot, nm, add);
  secondaryRules(S, items, foot, nm, add);
}

// A barrier fence's own line: not over paving, nor through a building, a transformer's bund or a fire wall
function barrierRules(items, foot, nm, add) {
  for (const B of items) {
    if (B.item.type !== 'barrier') continue;
    const pg = foot(B), runs = pg.map((p, i) => { const q = pg[(i + 1) % pg.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, nx = -(q[1] - p[1]) / L * 0.05, ny = (q[0] - p[0]) / L * 0.05; return [[p[0] + nx, p[1] + ny], [q[0] + nx, q[1] + ny], [q[0] - nx, q[1] - ny], [p[0] - nx, p[1] - ny]]; });
    for (const R of items) {
      if (!['road', 'bld', 'kiosk', 'tx', 'tx3', 'pst', 'reactor', 'statcom', 'syncon', 'fw', 'nwall'].includes(R.item.type)) continue;
      if (runs.some(r => overlapArea(r, foot(R)) > 0.02)) add('warn', 'barrier-over', [B.item.id, R.item.id], nm(B) + ' runs ' + (R.item.type === 'road' ? 'across ' : 'into ') + nm(R), R.item.type === 'road' ? 'A barrier fence across a road closes it.' : 'Its posts stand where ' + nm(R) + ' does.');
    }
  }
}
// The site's own fence: all the way round an outdoor yard, through nothing that stands there, a gate only in it
function fenceRules(d, S, items, foot, nm, add) {
  const T = S.site;
  if (!T || (d.site && d.site.raw)) return;
  if ((S.yards || []).some(y => !y.indoor)) {
    if (T.line === 'none') add('warn', 'fence-none', ['site'], 'No fence round the site', 'An outdoor yard stands inside a closed fence (IEC 61936-1 clause 7.2.6).');
    else if (T.line === 'open') add('warn', 'fence-open', ['site'], 'The fence has a gap ' + (Math.round(Math.hypot(T.gap[0][0] - T.gap[1][0], T.gap[0][1] - T.gap[1][1]) * 10) / 10) + ' m wide', 'Close it with a fence or a gate.');
  }
  for (const R of items) if (R.item.type === 'gate' && ((S.net || {})[R.item.id] || {}).loose) add('warn', 'gate-loose', [R.item.id], nm(R) + ' stands in no fence', 'Move it onto a fence, or take it out.');
  for (const s of T.runs) for (const R of items) {
    if (!['bld', 'kiosk', 'tx', 'tx3', 'pst', 'reactor', 'capbank', 'hfilter', 'statcom', 'syncon', 'gab', 'ner', 'zig', 'aux', 'fw', 'nwall', 'dg'].includes(R.item.type)) continue;
    // (a fence may end against a building's wall)
    const pg = foot(R), L = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]), n = Math.max(1, Math.ceil(L / 0.25));
    let k = 0;
    for (let i = 0; i <= n; i++) if (inPoly([s.a[0] + (s.b[0] - s.a[0]) * i / n, s.a[1] + (s.b[1] - s.a[1]) * i / n], pg)) k++;
    if (k * L / n > 0.6) add('warn', 'fence-over', [s.id, R.item.id], nm(S.items[s.id]) + ' runs into ' + nm(R), 'Move the fence, or ' + (ITEM_RULES[R.item.type] || {}).why.replace(/^an? /, 'the ') + '.');
  }
}
/* A road among the equipment (IEC 61936-1 7.2.6, transport routes in closed electrical operating
   areas). What decides it is the vehicle, not the bay it passes through: the paving clear of
   foundations and steel, and the profile of the tallest vehicle on it (its own veh, the paving wide) at
   least T = N + 100 mm, never under 500 mm, from every live part. A live part over the road is
   measured down to the profile, one beside it across to it. */
export const vehicleClear = N => Math.max(0.5, N + 0.1);
function roadRules(S, items, foot, nm, add) {
  const roads = items.filter(R => R.item.type === 'road');
  if (!roads.length) return;
  const yards = new Map((S.yards || []).map(y => [y.id, y])), bays = new Map((S.bays || []).map(b => [b.id, b]));
  const sfOf = p => (bays.get(p.o) || (S.els || {})[p.o] || yards.get(p.yardId || ((S.buses || {})[p.o] || {}).yardId) || {}).sf;
  const what = o => { const R = (S.els || {})[o]; return R ? (R.el.desig || R.defn.desig) + ' of ' + R.bay.name : bays.has(o) ? bays.get(o).bay.name : (S.wires || {})[o] ? S.wires[o].item.desig || 'a conductor' : ((S.buses || {})[o] || { bus: { name: 'the busbar' } }).bus.name; };
  const box = pts => [Math.min(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1])), Math.max(...pts.map(p => p[0])), Math.max(...pts.map(p => p[1]))];
  const areas = roads.map(R => { const pg = foot(R); return { R, pg, bb: box(pg), veh: +R.P.veh || VEHICLE, live: null, hit: null }; });
  for (const p of S.prims || []) {
    if (p.only2d || p.planOnly || p.stub) continue;
    // Foundations and the feet of supports on the paving
    if ((p.L === 'eq' || p.L === 'bus') && p.k === 'box' && p.c[2] - p.s[2] / 2 < 0.4 && (p.m === 'conc' || p.m === 'steel')) {
      const c = Math.abs(Math.cos(p.yaw || 0)), s = Math.abs(Math.sin(p.yaw || 0)), ex = (p.s[0] * c + p.s[1] * s) / 2, ey = (p.s[0] * s + p.s[1] * c) / 2;
      for (const A of areas) if (!A.hit && p.c[0] + ex > A.bb[0] && p.c[0] - ex < A.bb[2] && p.c[1] + ey > A.bb[1] && p.c[1] - ey < A.bb[3]
        && overlapArea(A.pg, [[p.c[0] - ex, p.c[1] - ey], [p.c[0] + ex, p.c[1] - ey], [p.c[0] + ex, p.c[1] + ey], [p.c[0] - ex, p.c[1] + ey]]) > 0.02) A.hit = p.o;
      continue;
    }
    // Live parts: bus, bay conductors and drawn ones (an insulated cable is not a live part)
    if (!p.pts || !(p.m === 'cond' || ((p.L === 'cond' || p.L === 'bus') && p.m === 'alu')) || p.k !== 'tube') continue;
    const sf = sfOf(p);
    if (!sf) continue;
    const T = vehicleClear(sf.N / 1000), bb = box(p.pts);
    for (const A of areas) {
      if (bb[2] < A.bb[0] - T || bb[0] > A.bb[2] + T || bb[3] < A.bb[1] - T || bb[1] > A.bb[3] + T) continue;
      for (let i = 0; i < p.pts.length - 1; i++) {
        const a = p.pts[i], b = p.pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / 0.4));
        for (let k = 0; k <= n; k++) {
          const t = k / n, q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], z = a[2] + (b[2] - a[2]) * t - (p.r || 0);
          const side = inPoly(q, A.pg) ? 0 : Math.min(...A.pg.map((v, j) => ptSeg(q, v, A.pg[(j + 1) % A.pg.length]))) - (p.r || 0);
          const gap = Math.hypot(Math.max(0, side), Math.max(0, z - A.veh));
          if (gap < T - 0.005 && (!A.live || gap - T < A.live.gap - A.live.T)) A.live = { gap, T, z, side, o: p.o };
        }
      }
    }
  }
  // Out through the fence only at a vehicle gate
  const T = S.site || {}, G = (T.gates || []).filter(g => !g.ped);
  for (const R of roads) {
    const e = endsOf(R.item, R.P), x = (T.runs || []).map(s => meet(e[0], e[1], s.a, s.b)).find(p => p && !G.some(g => ptSeg(p, g.a, g.b) < 0.3));
    if (x) add('warn', 'road-fence', [R.item.id], nm(R) + ' goes through the fence where there is no gate', 'A road leaves the site through a vehicle gate. Put one there, or bring the road to a gate.');
  }
  const m = v => (Math.round(v * 100) / 100) + ' m';
  for (const A of areas) {
    if (A.hit) add('error', 'road-over', [A.R.item.id, A.hit], nm(A.R) + ' runs over the foundation of ' + what(A.hit), 'Keep the paving clear of foundations and supports: move the road, or narrow it.');
    if (A.live) add('error', 'road-live', [A.R.item.id, A.live.o], nm(A.R) + ' passes too close to live parts of ' + what(A.live.o),
      'A vehicle ' + A.veh + ' m high comes within ' + m(A.live.gap) + ' of a conductor ' + m(A.live.z) + ' up; the transport clearance is ' + m(A.live.T) + ' (N + 100 mm).', [A.live.gap, A.live.T, 'm']);
  }
}

/* A neutral earthing resistor sits by a transformer with a neutral to earth. The vector group
   says which winding has one: capitals first for the HV (YN, ZN), lower case after for the LV. */
export const neutralOf = (vector, hv, lv) => {
  const v = String(vector == null ? 'YNd1' : vector).trim(), out = [];
  if (/^(YN|ZN)/.test(v)) out.push(+hv);
  if (/^[yz]n/.test(v.replace(/^[A-Z]+/, ''))) out.push(+lv);
  return out;
};
// The voltages of the neutrals a transformer brings out
export const neutralKvs = (type, P) => (type === 'tx3' ? brought(type, P).map(n => +P[n.w]) : neutralOf(P.vector, P.hv, P.lv));
function nerRules(items, foot, nm, add) {
  const txs = items.filter(R => isTx(R.item.type)), zigs = items.filter(R => R.item.type === 'zig');
  const near = (N, L) => L.filter(T => gapBetween(foot(N), foot(T)) <= NEAR_NER);
  for (const N of items) {
    if (N.item.type !== 'ner') continue;
    const by = near(N, [...txs, ...zigs]);
    // (an arc suppression coil earths a whole network and stands where there is room, on a cable from the neutral)
    if (!by.length && isCoil(N.P) && txs.concat(zigs).some(T => (T.item.type === 'zig' ? [+T.P.hv] : [+T.P.hv, +T.P.lv, +T.P.mv]).some(k => Math.abs(k - N.P.un) / N.P.un < 0.15))) continue;
    if (!by.length) { add('warn', 'ner-alone', [N.item.id], nm(N) + ' has no transformer beside it', 'It stands within ' + NEAR_NER + ' m of the transformer whose neutral it earths.'); continue; }
    const kvs = [].concat(...by.map(T => T.item.type === 'zig' ? [+T.P.hv] : neutralKvs(T.item.type, T.P)));
    if (!kvs.length) add('error', 'ner-no-neutral', [N.item.id, by[0].item.id], nm(N) + ' has no neutral to earth', nm(by[0]) + ' is ' + String(by[0].P.vector || 'YNd1') + ': no winding has a neutral point. Change its vector group (YN or yn), or put an earthing transformer on its delta side.');
    else if (!kvs.some(k => Math.abs(k - N.P.un) / N.P.un < 0.15)) add('warn', 'ner-kv', [N.item.id, by[0].item.id], nm(N) + ' is rated for ' + N.P.un + ' kV, the neutral beside it is at ' + kvs[0] + ' kV', 'Set its system voltage to the voltage of the winding whose neutral it earths.');
  }
  for (const Z of zigs) {
    const T = txs.find(t => t.item.et === Z.item.id);
    const kv = T && +T.P[earthedBy(T.item.type, T.P, +Z.P.hv)];
    if (T && Math.abs(kv - Z.P.hv) > 0.15 * kv) add('warn', 'zig-kv', [Z.item.id, T.item.id], nm(Z) + ' is made for ' + Z.P.hv + ' kV, the winding it earths is at ' + kv + ' kV', 'Set its system voltage to that winding\'s.');
    if (T && neutralKvs(T.item.type, T.P).includes(kv)) add('warn', 'zig-two', [Z.item.id, T.item.id], nm(T) + ' has a neutral on its ' + kv + ' kV side already', 'Both would earth that system, and the earth fault current is the sum of the two.');
  }
}

/* Clearances in the air round what stands on the ground: under a conductor, and beside live parts. */
function overheadRules(S, items, foot, nm, add) {
  const segs = [], live = [];
  const ofYard = new Map(S.yards.map(yi => [yi.yard.id, yi]));
  for (const yi of S.yards) {
    const N = yi.sf.N / 1000, H = yi.sf.H / 1000, E = yi.sf.E / 1000;
    const push = (pts, why) => { for (let i = 0; i < pts.length - 1; i++) segs.push({ a: pts[i], b: pts[i + 1], N, H, why }); for (const p of pts) live.push({ p, N, E }); };
    for (const bus of yi.buses) for (const ph of bus.phases) push(ph, bus.bus.name);
  }
  for (const b of S.bays || []) {
    const yi = ofYard.get(b.yardId); if (!yi) continue;
    const N = yi.sf.N / 1000, H = yi.sf.H / 1000, E = yi.sf.E / 1000;
    for (const c of b.conds || []) { for (let i = 0; i < c.pts.length - 1; i++) segs.push({ a: c.pts[i], b: c.pts[i + 1], N, H, why: b.bay.name }); for (const p of c.pts) live.push({ p, N, E }); }
    for (const R of b.placed) for (const t of R.term) for (const v of Object.values(t)) live.push({ p: R.toWorld(v), N, E });
  }
  // A line run by hand to a tower or pole, over the site as far as it goes
  for (const p of S.prims || []) {
    const W = p.k === 'tube' && p.phase != null && !p.only3d && (S.wires || {})[p.o], yi = W && W.ends.some(e => e && e.ext === 'off') && (ofYard.get(p.yardId) || S.yards[0]);
    if (!yi) continue;
    const N = yi.sf.N / 1000, H = yi.sf.H / 1000, E = yi.sf.E / 1000, why = W.item.desig || 'a line';
    for (let i = 1; i < p.pts.length; i++) {
      const a = p.pts[i - 1], b = p.pts[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])));
      segs.push({ a, b, N, H, why });
      for (let k = 0; k < n; k++) live.push({ p: a.map((v, j) => v + (b[j] - v) * k / n), N, E });
    }
  }
  if (!segs.length) return;
  const watch = { kiosk: 'N', bld: 'H', mast: 'N', light: 'N', cctv: 'N', dg: 'N' };
  for (const R of items) {
    const ty = R.item.type;
    if (!watch[ty]) continue;
    const poly = foot(R), xs = poly.map(p => p[0]), ys = poly.map(p => p[1]);
    const bb = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    let top = 0;
    for (const p of (R.out && R.out.prims) || []) if (!p.only2d) top = Math.max(top, topZ(p));
    // Under a conductor: the height of the thing, then the clearance over it (a roof is walked on: H; plant, N; a vehicle on a road: its profile and N)
    let worst = null;
    for (const s of segs) {
      if (Math.max(s.a[0], s.b[0]) < bb[0] || Math.min(s.a[0], s.b[0]) > bb[2] || Math.max(s.a[1], s.b[1]) < bb[1] || Math.min(s.a[1], s.b[1]) > bb[3]) continue;
      const need = top + (ty === 'bld' ? s.H : s.N), L = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]), n = Math.max(1, Math.ceil(L / 0.5));
      for (let k = 0; k <= n; k++) {
        const t = k / n, p = [s.a[0] + (s.b[0] - s.a[0]) * t, s.a[1] + (s.b[1] - s.a[1]) * t], z = s.a[2] + (s.b[2] - s.a[2]) * t;
        if (z < need - 0.005 && inPoly(p, poly) && (!worst || z - need < worst.gap)) worst = { gap: z - need, z, need, why: s.why };
      }
    }
    if (worst) add('warn', 'under-wire', [R.item.id], nm(R) + ' stands under ' + worst.why + ' with too little clearance', 'The conductor is ' + (Math.round(worst.z * 100) / 100) + ' m up over it and ' + (Math.round(worst.need * 100) / 100) + ' m is needed (' + (ty === 'bld' ? 'its roof plus H' : 'its top plus N') + ').', [worst.z, worst.need, 'm']);
    else {
      // Beside live parts: N for plant, E for a building people occupy. A part that gives its
      // plan half-width by height (prof: [z, half] steps, a lightning mast's steel narrowing up
      // from its foundation) is measured at the live part's own height.
      let bad = null;
      const prof = R.out && R.out.prof, sq = hw => [[-hw, -hw], [hw, -hw], [hw, hw], [-hw, hw]].map(p => R.toWorld([p[0], p[1], 0]));
      const hwMax = prof ? Math.max(...prof.map(q => q[1])) : 0, bbL = prof ? (q => [Math.min(...q.map(v => v[0])), Math.min(...q.map(v => v[1])), Math.max(...q.map(v => v[0])), Math.max(...q.map(v => v[1]))])(sq(hwMax)) : bb;
      for (const l of live) {
        if (l.p[0] < bbL[0] - l.E || l.p[0] > bbL[2] + l.E || l.p[1] < bbL[1] - l.E || l.p[1] > bbL[3] + l.E) continue;
        let pg = poly;
        if (prof) { let hw = prof[0][1]; for (const q of prof) if (q[0] <= l.p[2]) hw = q[1]; pg = sq(hw); }
        const dxy = inPoly(l.p, pg) ? 0 : Math.min(...pg.map((q, i) => ptSeg(l.p, q, pg[(i + 1) % pg.length]))), dz = Math.max(0, l.p[2] - top), dd = Math.hypot(dxy, dz), c = ty === 'bld' ? l.E : l.N;
        if (dd < c - 0.005 && (!bad || dd - c < bad.gap)) bad = { gap: dd - c, dd, c };
      }
      if (bad) add('warn', 'live-near', [R.item.id], nm(R) + ' is ' + (Math.round(bad.dd * 100) / 100) + ' m from live parts', 'Keep at least ' + (Math.round(bad.c * 100) / 100) + ' m (' + (ty === 'bld' ? 'the boundary clearance E' : 'the clearance N') + ') between ' + ITEM_RULES[ty].why + ' and anything live.', [bad.dd, bad.c, 'm', ty === 'bld' ? 'E' : 'N']);
    }
  }
}

// The bays whose wiring a kiosk marshals (an indoor switchboard's panels marshal their own, in their low-voltage compartments)
const breakerBays = S => (S.bays || []).filter(b => !b.indoor && b.placed.length && b.strip && b.placed.some(R => isCb(R.el.type)));
export function bareBays(S) {
  const served = new Set(Object.values(S.items).flatMap(R => (R.item.type === 'kiosk' && R.item.bays) || []));
  return breakerBays(S).filter(b => !served.has(b.id));
}
/* The trench and duct network: roots, the control buildings it starts from; reached, what of it
   they reach, and polys their outlines; cutRoutes, the pieces they do not; cut, the plant that
   needs a cable and none of it reaches. */
export function trenchNet(S) {
  const items = Object.values(S.items || {}), foot = R => R.foot || itemFoot(R);
  const isSw = R => R.item.type === 'bld' && /switchgear/i.test(String((R.P && R.P.label) || ''));
  const route = items.filter(R => R.item.type === 'trench' || R.item.type === 'duct'), roots = items.filter(R => R.item.type === 'bld' && !isSw(R));
  const net = roots.concat(route), at = net.map(foot), seen = new Set(roots.map((_, i) => i)), todo = [...seen];
  while (todo.length) { const i = todo.pop(); for (let j = 0; j < net.length; j++) if (!seen.has(j) && !(i < roots.length && j < roots.length) && gapBetween(at[i], at[j]) < LINK_GAP) { seen.add(j); todo.push(j); } }
  const polys = at.filter((_, i) => seen.has(i)), none = !route.length || !roots.length;
  return { roots, reached: net.filter((_, i) => seen.has(i)), polys, none, cutRoutes: net.filter((_, i) => !seen.has(i)),
    cut: none ? [] : items.filter(R => (R.item.type === 'kiosk' || R.item.type === 'syncon' || isTx(R.item.type) || isSw(R)) && !polys.some(p => gapBetween(groundOf(R), p) < LINK_GAP)) };
}

/* The secondary side: a kiosk for every bay, and the cable routes that reach every kiosk,
   transformer and switchgear building from the control building. */
function secondaryRules(S, items, foot, nm, add) {
  const kiosks = items.filter(R => R.item.type === 'kiosk');
  const bays = breakerBays(S);
  if (bays.length && !kiosks.length) add('warn', 'no-kiosk', [bays[0].id], 'No marshalling kiosk serves the bays', 'Bays with a breaker need one for their CT, VT and breaker wiring (' + bays.length + ' have none).');
  else for (const b of bays) {
    const mine = kiosks.filter(K => (K.item.bays || []).includes(b.id));
    if (!mine.length) { add('warn', 'no-kiosk', [b.id], b.bay.name + ' has no marshalling kiosk', 'Add a kiosk and list this bay in its properties.'); continue; }
    const g = Math.min(...mine.map(K => gapBetween(foot(K), b.strip)));
    if (g > KIOSK_REACH) add('warn', 'no-kiosk', [b.id, mine[0].item.id], b.bay.name + ' is ' + Math.round(g) + ' m from its kiosk', 'Keep the kiosk within ' + KIOSK_REACH + ' m of the bay: longer cables overload the CT burden and pick up noise.', [g, KIOSK_REACH, 'm', '', 'max']);
  }
  // Cable routes: from a control building along trenches and ducts
  const { cut, polys: reached, none } = trenchNet(S);
  for (const R of cut) add('warn', 'cut-off', [R.item.id], nm(R) + ' is not reached by a cable trench or duct', 'No trench or duct runs from the control building to it (nearest gap over ' + LINK_GAP + ' m).');
  if (none) return;
  // An indoor switchboard's building, whose relays the control building's cables reach
  for (const yi of S.yards || []) if (yi.house && !reached.some(p => gapBetween(yi.house, p) < LINK_GAP)) add('warn', 'cut-off', [yi.id], 'The ' + yi.yard.name + ' building is not reached by a cable trench or duct', 'No trench or duct runs from the control building to it (nearest gap over ' + LINK_GAP + ' m).');
}

/* Where the lines go (lines.js lineRoutes, for the bays that say where their line comes from):
   a line that has to turn back past its own gantry crosses its own yard to get there; two routes
   that cross outside the fence need one line to go over the other, or the bays in another order. */
const BACK = 100;
function lineRules(S, add) {
  // A cable is buried and can pass under the yard or another line: only overhead lines count here
  const R = (S.routes || []).filter(r => !r.cable);
  for (const r of R) if (r.dev > BACK) add('warn', 'entry-back', [r.el, r.o], r.name + ' turns back over its own yard', 'Its line comes from ' + r.bearing + '°, ' + r.dev + '° off the way the bay faces. Put the bay on the other side of the busbars, or change where the line comes from.');
  const segs = r => r.pts.slice(1).map((p, i) => [r.pts[i], p]);
  // Over another bay or a building: the line would pass over live plant or a roof to get away
  const segPoly = (a, b, pg) => {
    const inP = p => { let c = false; for (let i = 0, j = pg.length - 1; i < pg.length; j = i++) { const [xi, yi] = pg[i], [xj, yj] = pg[j]; if ((yi > p[1]) !== (yj > p[1]) && p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi) c = !c; } return c; };
    for (let k = 1; k < 20; k++) { const t = k / 20; if (inP([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])) return true; }
    return false;
  };
  for (const r of R) {
    const hit = (S.bays || []).find(b => b.id !== r.o && b.strip && b.strip.length > 2 && b.placed && b.placed.length && segs(r).some(([a, e]) => segPoly(a, e, b.strip)));
    if (hit) add('warn', 'entry-over', [r.el, r.o, hit.id], r.name + ' passes over ' + hit.bay.name, 'Put the bay where its line leaves clear of the yard, or change where the line comes from.');
  }
  const cross = (a, b, c, e) => {
    const r = [b[0] - a[0], b[1] - a[1]], s = [e[0] - c[0], e[1] - c[1]], den = r[0] * s[1] - r[1] * s[0];
    if (Math.abs(den) < 1e-9) return false;
    const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den, u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
    const on = v => v >= -1e-6 && v <= 1 + 1e-6, mid = v => v > 0.02 && v < 0.98;
    return on(t) && on(u) && (mid(t) || mid(u));
  };
  for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) {
    if (R[i].el === R[j].el) continue;
    if (segs(R[i]).some(([a, b]) => segs(R[j]).some(([c, e]) => cross(a, b, c, e))))
      add('warn', 'entry-cross', [R[i].el, R[j].el, R[i].o, R[j].o], R[i].name + ' and ' + R[j].name + ' cross outside the fence', 'Swap the two bays along the busbars, or one line crosses the other on taller towers.');
  }
}

/* The cables the trenches carry (cables.js): a power cable with no way along the trenches to where
   it goes (control cables to kiosks, transformers and switchgear say so as cut-off already), and a
   trench with more cables in it than its section holds. */
function cableRules(S, add, d) {
  const C = S.cables;
  if (!C) return;
  // A cable run by hand with no trench round it: past the plant at its two ends, inside the fence
  const fence = S.site ? S.site.fence : null;
  for (const Rw of Object.values(S.wires || {})) {
    if (!inTrench(Rw.P.kind) || Rw.P.lay === 'direct' || !Rw.ends.every(Boolean)) continue;
    const own = [...new Set(Rw.ends.map(e => e.o))].map(o => S.items[o] ? groundOf(S.items[o]) : (S.yards.find(y => y.id === o) || {}).house).filter(pg => pg && pg.length > 2);
    const net = S.trenchNet || (S.trenchNet = network(d)), off = outside(net, Rw.route.map(p => [p[0], p[1]]), p => own.some(pg => sdist(p, pg) > 0) || (Array.isArray(fence) && fence.length > 2 && sdist(p, fence) < 0));
    if (off > 2) add('warn', 'cable-off', [Rw.item.id], (Rw.item.desig || 'A cable') + ' runs outside the cable trenches', Math.round(off) + ' m of it has no trench.');
  }
  for (const c of C.list) if (!c.ok && !c.drawn && c.kind !== 'ctrl')
    add('warn', 'cable-route', [c.from.id, c.to.id], 'The ' + c.why.toLowerCase() + ' from ' + c.from.name + ' to ' + c.to.name + ' have no trench to run in', 'Draw a trench or duct from ' + (c.miss ? c.miss.name : c.from.name) + ' to the network (within ' + REACH + ' m of it).');
  for (const [id, B] of Object.entries(C.byPiece)) if (B.fill > 1 && !B.joint)
    add('warn', 'trench-full', [id], 'The trench holds more cables than it has room for', 'Its ' + B.n + ' cables take ' + Math.round(B.fill * 100) + '% of its clear section. Keep it under ' + Math.round(FULL * 100) + '%.', [B.fill * 100, FULL * 100, '%', '', 'max']);
}

/* ---- What a change newly breaks --------------------------------------------------------------- */
// The block findings in `after` that were not in `before`: the reason to refuse an edit.
export function newBlocks(before, after) {
  const key = f => f.rule + ':' + f.ids.slice().sort().join(',');
  const had = new Set((before || []).filter(f => f.level === 'block').map(key));
  return (after || []).filter(f => f.level === 'block' && !had.has(key(f)));
}

// The findings a change is told of the moment it brings one: kept, but not the usual practice
export const NOTED = new Set(['wrong-bay', 'unusual-bay', 'too-many', 'bus-tie', 'feed-twice', 'feed-kv', 'pst-kv', 'past-end', 'trap-bus-side', 'link-type', 'es-live', 'stands-on', 'in-bay', 'road-over', 'road-live', 'ner-no-neutral', 'spare-holds']);

/* ---- Helpers ------------------------------------------------------------------------------------ */
const isCb = t => t === 'cb' || t === 'cbdt' || t === 'hyb';
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
const bayName = b => b.name || 'This bay';
const PLURAL = { cb: 'circuit breakers', cbdt: 'circuit breakers', hyb: 'hybrid switchgear modules', ds: 'disconnectors', es: 'earthing switches', ct: 'current transformer sets', vt: 'voltage transformer sets', cvt: 'CVT sets', sa: 'surge arrester sets', lt: 'line traps', pi: 'post insulator sets', cse: 'sealing end sets', gantry: 'gantries' };
const plural = t => PLURAL[t] || t;

// An item's plan outline from its primitives, when the layout gives none. A laid-out item never
// changes (each layout makes new ones), so its outline is worked out once: the site rules ask
// for it once for every pair of items.
const FOOT = new WeakMap();
// The ground a piece of plant takes, its oil bund with it
export function groundOf(R) {
  const B = R.out && R.out.bund;
  const [ax, ay] = (B && B.at) || [0, 0];
  return B && B.bx && (!B.at || isTx(R.item.type)) ? [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(v => R.toWorld([ax + v[0] * (B.bx + 0.2), ay + v[1] * (B.by + 0.2), 0])) : itemFoot(R);
}
export function itemFoot(R) {
  let f = FOOT.get(R);
  if (!f) { f = itemFoot0(R); FOOT.set(R, f); }
  return f;
}
function itemFoot0(R) {
  const P = R.P || {}, t = R.item.type;
  let hx, hy, cx = 0, cy = 0;
  const G = R.out && (R.out.stand || R.out.foot);   // (stand: the ground under a tower, whose arms reach further)
  if (G) { hx = G.x; hy = G.y; [cx, cy] = G.at || [0, 0]; }
  else if (['road', 'trench', 'bld', 'kiosk'].includes(t)) { hx = P.L / 2; hy = P.W / 2; }
  else if (t === 'fw') { hx = P.L / 2; hy = P.T / 2; }
  else {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of (R.out && R.out.prims) || []) {
      if (p.m === 'stone' || p.m === 'conc' && p.k === 'box' && p.s && p.s[2] < 0.05) continue;
      const pts = p.k === 'box' ? [[p.c[0] - p.s[0] / 2, p.c[1] - p.s[1] / 2], [p.c[0] + p.s[0] / 2, p.c[1] + p.s[1] / 2]] : p.p ? [[p.p[0] - (p.r || 0), p.p[1] - (p.r || 0)], [p.p[0] + (p.r || 0), p.p[1] + (p.r || 0)]] : p.c ? [[p.c[0] - (p.r || 0), p.c[1] - (p.r || 0)], [p.c[0] + (p.r || 0), p.c[1] + (p.r || 0)]] : [];
      for (const q of pts) { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); }
    }
    if (!isFinite(x0)) { x0 = y0 = -0.5; x1 = y1 = 0.5; }
    hx = (x1 - x0) / 2; hy = (y1 - y0) / 2; cx = (x0 + x1) / 2; cy = (y0 + y1) / 2;
  }
  return [[cx - hx, cy - hy], [cx + hx, cy - hy], [cx + hx, cy + hy], [cx - hx, cy + hy]].map(p => R.toWorld([p[0], p[1], 0]));
}

// Area two convex polygons share (Sutherland-Hodgman clip), in m².
export function overlapArea(A, B) {
  let poly = A.slice();
  const sgn = area(B) >= 0 ? 1 : -1;
  for (let i = 0; i < B.length && poly.length; i++) {
    const a = B[i], b = B[(i + 1) % B.length], inside = p => sgn * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) >= 0;
    const next = [];
    for (let k = 0; k < poly.length; k++) {
      const p = poly[k], q = poly[(k + 1) % poly.length], ip = inside(p), iq = inside(q);
      if (ip) next.push(p);
      if (ip !== iq) {
        const dx = q[0] - p[0], dy = q[1] - p[1], ex = b[0] - a[0], ey = b[1] - a[1];
        const den = dx * ey - dy * ex;
        if (Math.abs(den) > 1e-12) { const t = ((a[0] - p[0]) * ey - (a[1] - p[1]) * ex) / den; next.push([p[0] + t * dx, p[1] + t * dy]); }
      }
    }
    poly = next;
  }
  return poly.length > 2 ? Math.abs(area(poly)) : 0;
}
function inPoly(pt, pg) {
  let ins = false;
  for (let i = 0, j = pg.length - 1; i < pg.length; j = i++) {
    const a = pg[i], b = pg[j];
    if ((a[1] > pt[1]) !== (b[1] > pt[1]) && pt[0] < (b[0] - a[0]) * (pt[1] - a[1]) / (b[1] - a[1]) + a[0]) ins = !ins;
  }
  return ins;
}
function area(P) { let s = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; s += p[0] * q[1] - q[0] * p[1]; } return s / 2; }
export function gapBetween(A, B) {
  if (overlapArea(A, B) > 0) return 0;
  let m = Infinity;
  for (const p of A) for (let i = 0; i < B.length; i++) m = Math.min(m, ptSeg(p, B[i], B[(i + 1) % B.length]));
  for (const p of B) for (let i = 0; i < A.length; i++) m = Math.min(m, ptSeg(p, A[i], A[(i + 1) % A.length]));
  return m;
}
function ptSeg(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
  const t = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
