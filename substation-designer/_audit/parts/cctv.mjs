/* The CCTV camera: what each parameter does, in figures, and that it holds together. */
import { make, solid, box, near, assert, loose } from './lib.mjs';

const mk = (P = {}) => make('cctv', P), of = (o, f) => solid(o).filter(f), plan = o => o.prims.filter(q => q.planOnly);
// A fixed camera's window and shield, a dome's bowl, the infrared lamp's face
const win = o => of(o, q => q.k === 'ext' && q.m === 'glass'), bowl = o => of(o, q => q.k === 'rev' && q.m === 'glass'), ir = o => of(o, q => q.m === 'porc');

// H: the top of its pole, the camera just under it (a dome over it)
for (const H of [2.5, 6, 15]) { near(box(of(mk({ H }), q => q.k === 'ext' && q.flat)).hi[2], H, 1e-6); near(win(mk({ H }))[0].p[2], H, 0.35); near(bowl(mk({ H, cam: 'ptz' }))[0].p[2], H, 0.35); }
// cam and ir: which cameras, and a lamp only with a fixed one; it looks out and down along +x
assert.deepEqual(['fix', 'ptz', 'both'].map(cam => { const o = mk({ cam }); return [win(o).length, bowl(o).length, ir(o).length]; }), [[1, 0, 1], [0, 1, 0], [1, 1, 1]]); assert.equal(ir(mk({ ir: 'no' })).length, 0);
{ const a = win(mk())[0].a; assert.ok(a[0] > 0.9 && a[2] < 0 && Math.abs(a[1]) < 1e-9); }
// low: over 4 m it hinges
assert.deepEqual([3, 6].map(H => mk({ H }).P.low), ['fixed', 'hinge']);
// fov and far, when the plan shows what it covers: a wedge that wide and that long, a full turn for a dome
for (const [fov, far] of [[60, 40], [110, 25], [180, 90]]) { const b = plan(mk({ cover: 'on', fov, far })).at(-1).pts; near(Math.max(...b.map(p => Math.hypot(p[0], p[1]))), far, 1e-6); near(Math.max(...b.filter(p => p[0] || p[1]).map(p => Math.abs(Math.atan2(p[1], p[0])))) * 360 / Math.PI, fov, 1e-6); }
{ const b = box([plan(mk({ cam: 'ptz', cover: 'on', far: 30 })).at(-1)]); near(b.size[0], 60, 0.1); near(b.size[1], 60, 0.1); } assert.equal(plan(mk()).length, 1);
// Earthed once, and nothing hangs in the air
for (const P of [{}, { H: 2.5 }, { cam: 'ptz' }, { cam: 'both', H: 12 }, { low: 'fixed', ir: 'no' }]) { const o = mk(P); assert.equal(of(o, q => q.earthTail).length, 1); assert.deepEqual(loose(of(o, q => !q.earthTail)), [], JSON.stringify(P)); }
