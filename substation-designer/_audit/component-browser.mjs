// Exercise the actual inspector, switch edit path and the catalogue's CAD tools.
import assert from 'node:assert/strict';
import pw from '/opt/node22/lib/node_modules/playwright/index.js';

const browser = await pw.chromium.launch();
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${process.env.PORT || 8765}/substation-designer/builder/`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.SDB?.S);
  const status = await page.evaluate(async () => {
    const { blankDesign, newYard, newEl } = await import('./js/model.js');
    const { DEFS } = await import('./js/library.js');
    const { REVIEW, terminals } = await import('./js/interfaces.js');
    const app = window.SDB, d = blankDesign(), y = newYard(d, 132);
    const bay = { id: 'b1', name: 'Line', kind: 'line', side: 1, col: 0, eq: [] };
    d.yards.push(y);
    y.bays.push(bay);
    // A fixture with one instance of each type, for inspector coverage only.
    for (const def of Object.values(DEFS)) {
      if (def.kind === 'bay') bay.eq.push(newEl(d, def.type, 5 * (bay.eq.length + 1)));
      else if (def.type === 'wire') (d.wires = d.wires || []).push({ id: 'iwire', type: 'wire', x: 100, y: 80, a: { at: [0, 0] }, b: { at: [8, 0] }, P: {} });
      else d.items.push({ id: 'i' + def.type, type: def.type, x: 60 + d.items.length % 3 * 20, y: 8 + Math.floor(d.items.length / 3) * 15, P: {} });
    }
    app.load(d, 'Component fixture');
    document.getElementById('sdbStart').hidden = true;
    const seen = [];
    for (const R of [...Object.values(app.S.items), ...Object.values(app.S.wires), ...Object.values(app.S.els)]) {
      app.select((R.item || R.el).id);
      const key = R.defn.type;
      if (!document.querySelector('.sdb-insp').textContent.includes(REVIEW[key][0])) throw new Error(key + ' review missing');
      if (document.querySelectorAll('.sdb-terminals tbody tr').length !== terminals(R).length) throw new Error(key + ' terminal count');
      seen.push(key);
    }
    const el = newEl(d, 'ds', 10, { P: { es: 'both', state: 'open', earthB: 'closed' } });
    bay.eq = [el];
    d.items = [];
    app.load(d, 'Switch fixture');
    app.select(el.id);
    const refused = app.toggleSwitch(el.id), retained = app.S.els[el.id].P.state;
    const field = [...document.querySelectorAll('.sdb-insp label')].find(l => l.textContent.includes('Line side earth'));
    const input = document.getElementById(field.htmlFor);
    input.value = 'open';
    input.dispatchEvent(new Event('change', { bubbles: true }));
    const accepted = app.toggleSwitch(el.id);
    return [new Set(seen).size, Object.keys(DEFS).length, refused, retained, accepted?.to,
      document.querySelectorAll('.sdb-terminals tbody tr').length];
  });
  assert.deepEqual(status, [status[1], status[1], null, 'open', 'closed', 6]);
  console.log(status[0], 'inspectors, terminal rows and interlocked edit passed.');
  const cad = await page.evaluate(async () => {
    const { rig, model, dxf3d } = await import('../components/cad.js');
    const p = { variant: 'pg' }, r = await rig('ds', 132, p);
    const poses = [0, 0.5, 1].map(f => {
      const group = r.pose(f), z = [];
      for (const m of group.children) {
        m.geometry.computeBoundingBox();
        z.push(m.geometry.boundingBox.max.z);
      }
      return Math.max(...z);
    });
    const buf = await model('ds', 132, p);
    return { poses, magic: new TextDecoder().decode(buf.slice(0, 4)), faces: dxf3d(buf, 'DS').includes('3DFACE') };
  });
  const [closed, mid, open] = cad.poses;
  assert.ok(closed > mid && mid > open, JSON.stringify(cad.poses));
  assert.equal(cad.magic, 'glTF');
  assert.ok(cad.faces);
  // The exported duct bank must be hollow through the concrete as well
  // as through the PVC. Cast along its axis and then through the surround.
  const hits = await page.evaluate(async () => {
    const { model } = await import('../components/cad.js');
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
    const { Raycaster, Vector3 } = await import('three');
    const buf = await model('duct', 132, { n: 1, d: 0.15, c: 0.75, L: 8 });
    const { scene } = await new GLTFLoader().parseAsync(buf, '');
    scene.updateMatrixWorld(true);
    return [0, 0.071, 0.105].map(offset => {
      const ray = new Raycaster(new Vector3(-5, -0.825, offset), new Vector3(1, 0, 0));
      return ray.intersectObject(scene, true)[0]?.object.material.name || null;
    });
  });
  assert.deepEqual(hits, [null, 'duct', 'trench']);
  assert.deepEqual(errors, []);
  console.log('Pantograph travel, GLB and 3D DXF passed.');
} finally {
  await browser.close();
}
