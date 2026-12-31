// Serve the checkout on localhost:8123, then run node farm-kit/_audit/view3d.mjs.
// THREE may point at an offline three@0.170.0 installation.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const base = process.env.BASE || 'http://localhost:8123';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--enable-unsafe-swiftshader'] });
const errors = [];
async function page(farm, query) {
  const p = await browser.newPage({ viewport: { width: 1240, height: 800 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
  p.on('pageerror', err => errors.push(err.message));
  p.on('console', msg => { if (/THREE\.|WebGL.*INVALID/.test(msg.text())) errors.push(msg.text()); });
  await p.route(url => url.origin !== new URL(base).origin, route => {
    const file = route.request().url().split('three@0.170.0/')[1];
    if (!file) return route.abort();
    return process.env.THREE ? route.fulfill({ path: join(process.env.THREE, file), contentType: 'text/javascript',
      headers: { 'Access-Control-Allow-Origin': '*' } }) : route.continue();
  });
  await p.goto(base + '/' + farm + '-farm-optimiser/builder/?' + query);
  return p;
}

// Count work instead of assuming a particular GPU or refresh rate.
async function overview(p, label) {
  const { calls, triangles } = await p.evaluate(() => {
    const r = window.SFApp?.v3.view.r || WindFarm.v3.S.R;
    return r.info.render;
  });
  console.log(label, { calls, triangles });
  assert(calls > 0 && calls < 45);
  assert(triangles > 1000 && triangles < 200000);
}

async function solar() {
  const p = await page('solar', 'qs=merredin');
  await p.waitForFunction(() => window.SFApp?.S.fig?.T.n && !SFApp.S.fig.quick);
  await p.evaluate(() => SFApp.view('3d'));
  await p.waitForFunction(() => SFApp.v3?.view?.r.info.render.frame);
  await overview(p, 'Merredin');
  const result = await p.evaluate(async () => {
    const v = SFApp.v3.view, count = () => v.supports.filter(m => m.visible).length;
    const far = count(), n = v.m.fig.T.n;
    const faces = v.parts.children.find(m => m.isInstancedMesh && m.count === n);
    const point = v.at(v.m.fig.T.x[0], v.m.fig.T.y[0], v.level(v.m.fig.T.x[0], v.m.fig.T.y[0]));
    v.cam.position.copy(point).add(point.clone().set(15, 15, 20));
    v.cam.lookAt(point);
    v.draw();
    const near = count();
    const stages = [0, 1, 2].map(k => {
      v.show(k);
      v.draw();
      return [v.parts.visible, v.context.visible, v.wall[k ? 1 : 0].geometry.attributes.position.count > 0];
    });
    const start = v.r.info.render.frame;
    for (let j = 0; j < 5; j++) SFApp.v3.zoom(1.05);
    await new Promise(requestAnimationFrame);
    const frames = v.r.info.render.frame - start;
    const image = SFApp.v3.picture();
    const renderer = v.r, lift = document.getElementById('lift3d');
    lift.value = '1';
    lift.dispatchEvent(new Event('change', { bubbles: true }));
    await new Promise(requestAnimationFrame);
    const reused = SFApp.v3.view.r === renderer && SFApp.v3.view.R === 1;
    return { far, near, stages, frames, tables: faces?.count === n, width: image.width, context: v.context.children.length, reused };
  });
  assert.equal(result.far, 0);
  assert(result.near > 0 && result.tables && result.context > 0);
  assert.deepEqual(result.stages, [[false, true, true], [false, false, true], [true, true, true]]);
  assert.equal(result.frames, 1);
  assert.equal(result.width, 2480);
  assert(result.reused);
  // Check a second mounting in a separate close-up, with
  // the east-west pair which has two glass faces per table.
  assert(await p.evaluate(async () => {
    const { FarmView } = await import('/solar-farm-optimiser/builder/js/view3d.js');
    const m = SFApp.v3.view.m, x = m.fig.T.x[0], y = m.fig.T.y[0];
    const model = { ...m, kindOf: () => ({ ...m.kindOf(0), mount: 'ew', tilt: 10 }) };
    const v = new FarmView(document.createElement('canvas'), model, {
      win: [x - 40, y - 40, x + 40, y + 40], pixels: 256, cells: 40,
    });
    try {
      v.size(320, 240);
      v.frame([1, 1, 1]);
      v.show(2);
      v.draw();
      return v.parts.children[0].geometry.index.count === 12 && v.supports.some(o => o.visible);
    } finally { v.dispose(); }
  }));
  await p.close();
}

async function wind() {
  const p = await page('wind', 'demo');
  await p.waitForFunction(() => window.WindFarm?.started);
  await p.evaluate(() => WindFarm.openQuick('collgar', true));
  await p.waitForFunction(() => WindFarm.E.R && !WindFarm.E.busy && !WindFarm.E.due);
  await p.evaluate(() => WindFarm.show('3d'));
  // (its sky is drawn once before the farm, whose shaders are still being made ready)
  await p.waitForFunction(() => WindFarm.v3?.S.R.info.render.triangles > 1000);
  await overview(p, 'Collgar');
  const result = await p.evaluate(async () => {
    const v = WindFarm.v3, S = v.S, id = WindFarm.d.items.find(q => q.k === 'wt').id;
    const frame = () => new Promise(requestAnimationFrame);
    const meshes = () => S.world.children.filter(o => o.isInstancedMesh && o.visible).length;
    const far = meshes();
    v.near(id, 470);
    await frame();
    const near = meshes(), visible = S.visibleRotor, f = S.R.info.render.frame;
    await frame(); await frame(); await frame();
    const idle = f === S.R.info.render.frame;
    const camera = S.cam.position.clone();
    const images = [0, 1, 2].map(k => {
      const image = v.shoot(k, k === 1 ? 'farm' : 'near', 480, 300, id).c;
      return image.toDataURL().length;
    });
    await frame();
    return { near, far, visible, idle, images, restored: S.cam.position.distanceTo(camera) < 0.001 && WindFarm.ui.step === 2 };
  });
  assert(result.near > result.far && result.visible && result.idle && result.restored);
  assert(result.images.every(size => size > 10000));
  await p.emulateMedia({ reducedMotion: 'no-preference' });
  await p.waitForFunction(() => WindFarm.v3.last > 0.35);
  assert(await p.evaluate(async () => {
    const S = WindFarm.v3.S, target = S.ctl.target.clone().set(20000, 20000, 0);
    S.look(target.clone().setZ(200), target);
    await new Promise(requestAnimationFrame);
    const f = S.R.info.render.frame;
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    return !S.visibleRotor && S.R.info.render.frame === f;
  }));
  await p.evaluate(() => WindFarm.show('plan'));
  assert(await p.evaluate(async () => {
    const S = WindFarm.v3.S, f = S.R.info.render.frame;
    await new Promise(requestAnimationFrame);
    return !S.live && S.R.info.render.frame === f;
  }));
  await p.close();
}

try {
  await solar();
  await wind();
  assert.deepEqual(errors, []);
  console.log('Farm 3D checks passed');
} finally { await browser.close(); }
