/* What is built already, kept. An edit changes one or two pieces of a substation and leaves the
   hundreds round them as they were, so each piece is built once for what it is (its type, its
   parameters, its yard's figures) and where it stands, and the next layout takes it from here.

   Two things follow, and the rest of the tool rests on them:
     the same piece is the same primitives, the very same objects, from one layout to the next.
       The drawings keep what they projected (project.js) and the 3D view what it meshed
       (view3d.js) by the object, so neither works out again what did not change;
     a primitive a layout has handed out is never written to. What changes one makes a copy.
   _audit/incremental.mjs holds both: the layouts of a long run of edits against ones made from
   nothing, with every kept primitive frozen.

   What is kept is let go oldest first once it passes MAX primitives (a few large designs). */

const MAX = 260000;

class Store {
  constructor(max) { this.max = max; this.n = 0; this.m = new Map(); }
  get(k) {
    const e = this.m.get(k);
    if (e) { this.m.delete(k); this.m.set(k, e); }   // (the last used is the last let go)
    return e;
  }
  set(k, e, n) {
    const old = this.m.get(k);
    if (old) { this.n -= old.n; this.m.delete(k); }
    e.n = n; this.n += n;
    this.m.set(k, e);
    for (const [q, v] of this.m) { if (this.n <= this.max || v === e) break; this.m.delete(q); this.n -= v.n; }
    return e;
  }
}
const builds = new Store(MAX), places = new Store(MAX);
let on = true;
// (the audit's way to lay out from nothing: what is kept is neither used nor added to until it is on again)
export function keeping(v) { on = v; }

// The figures of a yard or a bay as a short name, so a piece's own does not carry them whole
const names = new Map(), named = new WeakMap();
export function nameOf(o) {
  if (!o || typeof o !== 'object') return String(o);
  let n = named.get(o);
  if (n == null) {
    const s = JSON.stringify(o);
    n = names.get(s);
    if (n == null) { if (names.size > 5000) names.clear(); names.set(s, n = 'n' + (serial++)); }
    named.set(o, n);
  }
  return n;
}
let serial = 1;

/* A piece as its component builds it. key: everything the build reads. make() builds it and gives
   { out, live }. legs: where its build asks which of its columns are its own to draw (a gantry
   shares them with the one beside it), the asking recorded: { peek } answers without taking the
   column, { take } takes it. It is the same piece only where the answers are the same. */
export function built(key, make, legs) {
  if (!on) return make(legs && legs.take);
  const e = builds.get(key);
  if (!legs) { if (e) return e; const v = entry(make()); return builds.set(key, v, v.out.prims.length); }
  const was = e && e.any.find(v => v.asked.every(a => legs.peek(...a.q) === a.r));
  if (was) { for (const a of was.asked) if (a.r) legs.take(...a.q); return was.made; }
  const asked = [], made = entry(make((...q) => { const r = legs.take(...q); asked.push({ q, r }); return r; }));
  const any = e ? e.any.slice(-11) : [];
  builds.set(key, { any: [...any, { asked, made }] }, (any.length + 1) * made.out.prims.length);
  return made;
}
const entry = v => { v.id = 'b' + (serial++); return v; };

/* The piece where it stands: b what built() gave, at where it is put (a string), put() placing it. */
export function placed(b, at, put) {
  if (!on || !b.id) return put();
  const k = b.id + at, e = places.get(k);
  if (e) return e.prims;
  const prims = put();
  for (const p of prims) KEPT.add(p);
  return places.set(k, { prims }, prims.length + 4).prims;
}
const KEPT = new WeakSet();
/* A few primitives made where they stand (a conductor and its end fittings): key all that make()
   reads, their owner included. */
export function kept(key, make) {
  if (!on) return make();
  const e = places.get(key);
  if (e) return e.prims;
  const prims = make();
  for (const p of prims) KEPT.add(p);
  return places.set(key, { prims }, prims.length + 4).prims;
}

/* The rest of a layout (busbars, the bays' conductors, the ground, the earth grid) is worked out
   afresh each time, since each hangs on everything round it, and compared with the last: where a
   primitive came out as it was, the last one stands in for it. */
let last = new Map();
function same(a, b) {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return a !== a && b !== b;
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!same(a[i], b[i])) return false;
    return true;
  }
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return false;
  for (const k of ka) if (!same(a[k], b[k])) return false;
  return true;
}
export function again(prims) {
  if (!on) return;
  const now = new Map(), at = new Map();
  for (let i = 0; i < prims.length; i++) {
    let p = prims[i];
    if (KEPT.has(p)) continue;
    const k = p.o + '|' + p.L + '|' + p.k + p.m, was = last.get(k);
    if (was) {
      // (a few on from the one before it: something of its kind may have come or gone between them)
      const j = at.get(k) || 0;
      for (let n = j; n < was.length && n < j + 6; n++) if (same(was[n], p)) { p = prims[i] = was[n]; at.set(k, n + 1); break; }
    }
    const l = now.get(k);
    if (l) l.push(p); else now.set(k, [p]);
  }
  last = now;
}
