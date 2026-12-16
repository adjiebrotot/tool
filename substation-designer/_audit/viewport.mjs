// Run against the static server described in README.md. No timing thresholds:
// the camera must be sharp on the next frame, regardless of machine speed.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const errors = [];
  for (const density of [1, 2]) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: density, serviceWorkers: 'block' });
    page.on('pageerror', e => errors.push(e.message));
    await page.route(/^https:/, route => route.fulfill({ body: '', contentType: 'application/javascript' }));
    // Verify both the shipped design and the offline generator fallback.
    if (density === 2) await page.route('**/templates.json', route => route.abort());
    await page.goto(`http://127.0.0.1:${process.env.PORT || 8765}/substation-designer/builder/`);
    await page.waitForSelector('img[data-tpl="dist66"]', { state: 'attached' });
    const result = await page.evaluate(async () => {
      const { generate, TEMPLATES } = await import('./js/generator.js');
      const { normalise } = await import('./js/model.js');
      const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
      const img = document.querySelector('img[data-tpl="dist66"]');
      const name = document.querySelector('.sdb-qb input');
      name.value = 'Custom';
      name.dispatchEvent(new Event('change'));
      if (!img.isConnected) throw Error('Editing the form discarded template images');
      const rev = SDB.rev, start = performance.now();
      img.closest('button').click();
      const load = Math.round(performance.now() - start);
      if (SDB.rev !== rev + 1) throw Error('Expected a single layout revision');
      const template = TEMPLATES.find(t => t.id === 'dist66');
      if (JSON.stringify(SDB.d) !== JSON.stringify(normalise(generate(template.o)))) throw Error('Template mismatch');
      const host = document.getElementById('sdbStage');
      for (const view of ['plan', 'sec', 'sld']) {
        document.querySelector('#sdbViews [data-view="' + view + '"]').click();
        await frame();
        const svg = host.firstElementChild, original = svg.getAttribute('viewBox');
        const w = svg.viewBox.baseVal.width;
        const cursor = new DOMPoint(602, 372);
        const anchor = cursor.matrixTransform(svg.getScreenCTM().inverse());
        let writes = 0;
        const observer = new MutationObserver(records => { writes += records.length; });
        observer.observe(svg, { attributes: true, attributeFilter: ['viewBox'] });
        for (let i = 0; i < 12; i++) {
          host.dispatchEvent(new WheelEvent('wheel', { clientX: cursor.x, clientY: cursor.y, deltaY: -120, cancelable: true }));
        }
        await frame();
        observer.disconnect();
        const point = anchor.matrixTransform(svg.getScreenCTM());
        if (writes !== 1 || svg.style.transform || svg.viewBox.baseVal.width >= w / 8) throw Error(view + ' did not zoom in one vector frame');
        if (Math.hypot(point.x - cursor.x, point.y - cursor.y) > 0.1) throw Error(view + ' zoom drifted');
        SDB.stage.zoom(1.3);
        SDB.stage.fit();
        await frame();
        if (host.firstElementChild !== svg || svg.getAttribute('viewBox') !== original) throw Error(view + ' stale camera after fit');
      }
      return load;
    });
    console.log(`DPR ${density} passed, template click ${result} ms`);
    await page.close();
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
