/* Open data for a site: what the map shows, the ground's heights and the wind, each fetched once and kept in
   the browser's own store (IndexedDB) until the land grows past it. A Quick Start reads stored files instead. */
const FL = window.FarmLand, FH = window.FarmHeights, WF = window.WF;

/* ── The browser's store ── */
let dbp = null;
function db() { return dbp || (dbp = new Promise(ok => { try { const r = indexedDB.open('abt-wind-farm', 1); r.onupgradeneeded = () => r.result.createObjectStore('s'); r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); } catch (e) { ok(null); } })); }
const op = (mode, f) => db().then(d => (d ? new Promise(ok => { try { const t = d.transaction('s', mode), q = f(t.objectStore('s')); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => ok(null); } catch (e) { ok(null); } }) : null));
export const keep = (k, v) => op('readwrite', s => s.put(v, k));
export const kept = k => op('readonly', s => s.get(k));
export const drop = k => op('readwrite', s => s.delete(k));

/* ── OpenStreetMap ── */
const SERVERS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];
let first = 0;
async function timed(url, o, ms) { const c = new AbortController(), t = setTimeout(() => c.abort(), ms); try { const r = await fetch(url, { ...o, signal: c.signal }); if (!r.ok) throw new Error(String(r.status)); return r; } finally { clearTimeout(t); } }
async function mapData(b) {
  const body = 'data=' + encodeURIComponent(FL.query(b)); let last;
  for (let round = 0; round < 2; round++) { for (let i = 0; i < SERVERS.length; i++) { const k = (first + i) % SERVERS.length; try { const r = await timed(SERVERS[k], { method: 'POST', body, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }, 90000), j = await r.json(); if (j.remark && /error|timed out/i.test(j.remark)) throw new Error(j.remark); first = k; return FL.features(j); } catch (e) { last = e; } } await new Promise(r => setTimeout(r, 4000)); }
  throw last;
}

/* ── Heights ── */
async function tile(src, z, t) { const r = await timed(FH.url(src, z, t), {}, 30000), im = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), c = new OffscreenCanvas(im.width, im.height), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); return FH.decode(g.getImageData(0, 0, im.width, im.height).data); }
async function heightGrid(proj, box, cell, zoom) {
  let last; const P = [[box.x0, box.y0], [box.x1, box.y0], [box.x1, box.y1], [box.x0, box.y1]].map(p => proj.inv(...p)), b = [Math.min(...P.map(p => p[0])), Math.min(...P.map(p => p[1])), Math.max(...P.map(p => p[0])), Math.max(...P.map(p => p[1]))];
  for (const src of FH.SOURCES) try { const z = zoom ? Math.min(zoom, src.z) : src.z, list = FH.tiles(b, z), got = {}; await Promise.all(list.map(async t => { got[t[0] + '/' + t[1]] = await tile(src, z, t); })); const G = FH.grid(got, z, src.px, proj, box, cell); G.src = src.name; G.dig = src.dig; return G; } catch (e) { last = e; }
  throw last;
}

/* ── Wind ── */
async function windData(lat, lon) { const r = await timed(WF.powerUrl(lat, lon), {}, 120000); return WF.pack(WF.powerRead(await r.text())); }

/* A site's data: { key, box, feats, G ground, wide, wind (packed), rough }. Loads what is missing and says how it goes. */
export function createData(app) {
  const S = { feats: null, G: null, wide: null, round: null, pack: null, box: null, busy: {}, bad: {}, quick: null, survey: null, own: null, osmDate: null, states: null, law: null, windAt: null }; let run = 0;
  const say = () => app.onData();
  function whole(b, m) { return { x0: Math.floor((b.x0 - m) / 100) * 100, y0: Math.floor((b.y0 - m) / 100) * 100, x1: Math.ceil((b.x1 + m) / 100) * 100, y1: Math.ceil((b.y1 + m) / 100) * 100 }; }
  const holds = (a, b) => a && a.x0 <= b.x0 && a.y0 <= b.y0 && a.x1 >= b.x1 && a.y1 >= b.y1;
  const S2 = {
    S,
    clear() { run++; Object.assign(S, { feats: null, G: null, wide: null, round: null, pack: null, box: null, busy: {}, bad: {}, quick: null, survey: null, own: null, osmDate: null, states: null, law: null, windAt: null }); },
    // The ground with the reader's own survey laid over it
    ground() { if (!S.G) return null; if (!S.survey) return S.G; if (S.mixOf !== S.G || S.mixBy !== S.survey) { S.mix = FH.patch(S.G, S.survey); S.mixOf = S.G; S.mixBy = S.survey; } return S.mix; },
    rough() { if (!S.G) return null; if (S.roughOf !== S.G || S.roughBy !== S.wide) { S.roughOf = S.G; S.roughBy = S.wide; const B = FL.box(app.d.rings.length ? app.d.rings : [[[S.G.x0, S.G.y0], [S.G.x0 + S.G.nx * S.G.cell, S.G.y0 + S.G.ny * S.G.cell]]]); S.roughIs = FH.rough(S.G, S.wide, B); } return S.roughIs; },
    get loading() { return Object.keys(S.busy).filter(k => S.busy[k]); },
    /* After the boundary, the grid connection or the place changed */
    async need(force) {
      const d = app.d; if (!d.at || !d.rings.length) return; const proj = app.proj, B = FL.box(d.rings.concat(d.hub ? [[[d.hub.x, d.hub.y]]] : []));
      if (FL.box(d.rings).x1 - FL.box(d.rings).x0 > 60000 || FL.box(d.rings).y1 - FL.box(d.rings).y0 > 60000) return;
      const near = whole(B, 600), far = whole(B, 1500), my = ++run, key = [d.zone, d.at[0] < 0 ? 's' : 'n'].join('');
      async function part(name, has, id, get, put) {
        if (has && force !== name) return; if (S.busy[name] === id) return; S.busy[name] = id; S.bad[name] = null; say();
        try { let v = force === name ? null : await kept(id); if (!v) { v = await get(); keep(id, v); } if (S.busy[name] === id) { put(v); } } catch (e) { if (S.busy[name] === id) S.bad[name] = e && e.message ? e.message : 'no answer'; }
        if (S.busy[name] === id) { S.busy[name] = null; say(); }
      }
      if (!S.quick || !holds(S.box, B)) {
        const P = [[far.x0, far.y0], [far.x1, far.y0], [far.x1, far.y1], [far.x0, far.y1]].map(p => proj.inv(...p)), ll = [Math.min(...P.map(p => p[0])), Math.min(...P.map(p => p[1])), Math.max(...P.map(p => p[0])), Math.max(...P.map(p => p[1]))].map(v => +v.toFixed(4)), c = proj.inv((B.x0 + B.x1) / 2, (B.y0 + B.y1) / 2), la = c[0].toFixed(2), lo = c[1].toFixed(2);
        const cell = Math.max(25, Math.ceil(Math.sqrt((near.x1 - near.x0) * (near.y1 - near.y0) / 900000) / 5) * 5);
        void my; if (!holds(S.box, B)) { S.box = null; }
        const same = !!S.box && !S.quick, j = v => JSON.stringify(v);
        const fresh = { ...near };
        await Promise.all([
          part('map', same && S.feats, 'map2 ' + j(ll), () => mapData(ll).then(f => ({ f, on: new Date().toISOString().slice(0, 10) })), v => { S.feats = v.f; S.osmDate = v.on; }),
          part('heights', same && S.G, 'h1 ' + key + j(near) + cell, () => heightGrid(proj, near, cell), v => { S.G = v; }),
          part('wide', same && S.wide, 'w1 ' + key + la + lo, () => { const x = Math.round((B.x0 + B.x1) / 2), y = Math.round((B.y0 + B.y1) / 2); return heightGrid(proj, { x0: x - 25000, y0: y - 25000, x1: x + 25000, y1: y + 25000 }, 1000, 7); }, v => { S.wide = v; }),
          part('round', same && S.round, 'r1 ' + key + j(near), () => heightGrid(proj, whole(B, 10000), Math.max(120, Math.round((near.x1 - near.x0) / 120)), 9), v => { S.round = v; }),
          part('wind', same && S.pack && S.windAt === la + lo, 'p1 ' + la + ',' + lo, () => windData(+la, +lo), v => { S.pack = v; S.windAt = la + lo; }),
        ]);
        S.box = fresh; S.quick = null; say();
      }
    },
    /* A Quick Start's stored files */
    async quick(key) {
      S2.clear(); const my = run, base = new URL('../../quick/', import.meta.url).href;
      const q = await (await timed(base + key + '.json', {}, 60000)).json();
      const bin = async n => new Uint8Array(await new Response((await timed(base + key + '-' + n + '.bin', {}, 60000)).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
      const [w, g, r] = await Promise.all([q.wind ? bin('wind') : null, q.ground ? bin('ground') : null, q.round ? bin('round') : null]); if (my !== run) return null;
      if (w) { S.pack = { ...q.wind, bytes: w }; } if (g) { S.G = FH.unpack({ ...q.ground, q: new Int16Array(g.buffer) }); S.G.dig = true; S.box = { x0: S.G.x0, y0: S.G.y0, x1: S.G.x0 + (S.G.nx - 1) * S.G.cell, y1: S.G.y0 + (S.G.ny - 1) * S.G.cell }; }
      if (r) S.round = FH.unpack({ ...q.round, q: new Int16Array(r.buffer) });
      S.wide = q.wide ? { ...q.wide, z: Float32Array.from(q.wide.z) } : null; S.feats = q.feats || []; S.osmDate = q.osmDate || null; S.quick = key; S.states = q.states || null; S.law = q.law || null; return q;
    },
  };
  return S2;
}
