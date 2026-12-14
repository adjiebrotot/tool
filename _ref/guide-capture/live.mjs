// Records a guide's demos as clips from scripts written for guide-live.js, for a guide that shows
// recordings instead of running the tool in frames (lighter: a short looping video per demo,
// fetched only near the screen, in place of a whole tool per demo). The scripts live in
// <tool>/guides/_capture/live-scenes.js (the format of a live guide's scenes.js); the guide page is
// served to the recorder as a live guide on them.
//
//   node _ref/guide-capture/live.mjs <tool folder> [scene ...] [--theme light|dark]
//
// Each scene plays on the guide page as a reader would see it, its frame filling a 1280 x 800
// window, while Playwright records; the recording is cut from the scene's start (S.begin) to its
// end. Writes <tool>/guides/media/<scene>-<theme>.mp4 and .webp (the poster; for a still scene
// only the .webp), and the times each step lit up in media/manifest.json, as guide-shared.js
// plays them. The guide page then drops data-guide-live and guide-live.js. Re-run after a change
// to the tool that a demo shows. Needs ffmpeg (libx264) on the PATH.
import { readFileSync, writeFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import { pw, serve, sleep, ROOT } from './lib.mjs';

const args = process.argv.slice(2);
const tool = args[0];
const SCENES = join(ROOT, tool || '', 'guides', '_capture', 'live-scenes.js');
if (!tool || !existsSync(SCENES)) {
  console.log('usage: node _ref/guide-capture/live.mjs <tool folder> [scene ...] [--theme light|dark]');
  process.exit(2);
}
const themeArg = args.includes('--theme') ? args[args.indexOf('--theme') + 1] : null;
const names = args.slice(1).filter((a, i, l) => !a.startsWith('--') && l[i - 1] !== '--theme');
const themes = themeArg ? [themeArg] : ['light', 'dark'];
const MEDIA = join(ROOT, tool, 'guides', 'media');
mkdirSync(MEDIA, { recursive: true });
const manifestFile = join(MEDIA, 'manifest.json');
const manifest = existsSync(manifestFile) ? JSON.parse(readFileSync(manifestFile, 'utf8')) : {};
const W = 1280, H = 800, FPS = 15, CRF = 32;
const run = (a) => { const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...a], { stdio: 'inherit' }); if (r.status) throw new Error('ffmpeg failed'); };

const { server, origin } = await serve();
const browser = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let bad = 0;

// The guide page's own demos and scenes, read once
async function openGuide(theme, record) {
  const raw = mkdtempSync(join(os.tmpdir(), 'guide-live-'));
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, colorScheme: theme,
    ...(record ? { recordVideo: { dir: raw, size: { width: W, height: H } } } : {}) });
  // three.js comes from jsDelivr as for a reader; analytics, ads and the rest of the web do not
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, r => /cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com/.test(r.request().url()) ? r.continue() : r.abort());
  // The guide as a live guide on the capture scenes: the page names them and loads guide-live.js
  await ctx.route(new RegExp('/' + tool + '/guides/(index\\.html)?$'), async r => {
    const html = readFileSync(join(ROOT, tool, 'guides', 'index.html'), 'utf8')
      .replace(/<body([^>]*?)>/, '<body$1 data-guide-live="_capture/live-scenes.js">')
      .replace('<script src="../../guide-shared.js"></script>', '<script src="../../guide-live.js"></script>\n<script src="../../guide-shared.js"></script>');
    await r.fulfill({ status: 200, contentType: 'text/html', body: html });
  });
  await ctx.addInitScript(t => {
    window.GuideLiveManual = true;
    if (window.top === window) try { localStorage.setItem('abt-theme', t); localStorage.setItem('abt-consent', 'denied'); } catch (e) {}
  }, theme);
  const t0 = Date.now();
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(origin + '/' + tool + '/guides/');
  await page.evaluate(() => GuideLive.ready);
  return { ctx, page, raw, t0, errors };
}

const probe = await openGuide('light', false);
const scenes = await probe.page.evaluate(() => GuideLive.scenes.SCENES.map(s => ({ name: s.name, still: !!s.still })));
await probe.ctx.close();

for (const sc of scenes.filter(s => !names.length || names.includes(s.name))) {
  for (const theme of themes) {
    const G = await openGuide(theme, !sc.still);
    const { page } = G;
    try {
      // The demo's frame fills the window, nothing else on show
      const sel = sc.still ? `.gd-shot-frame[data-shot="${sc.name}"]` : `.gd-demo[data-demo="${sc.name}"] .gd-view`;
      await page.addStyleTag({ content: `${sel} { position: fixed !important; inset: 0 !important; width: ${W}px !important; height: ${H}px !important; max-width: none !important; aspect-ratio: auto !important; margin: 0 !important; border: 0 !important; border-radius: 0 !important; z-index: 2147483000 !important; }
        ${sel} .gd-box { display: none !important; }
        html, body { overflow: hidden !important; } #bmc-wbtn, .bmc-btn-container { display: none !important; }` });
      // When the scene shows itself (its veil lifts) and when each step lights, by the clock
      await page.evaluate(([n, still]) => {
        const d = GuideLive.demos.find(x => x.name === n);
        const rec = window.__rec = { begin: 0, marks: [] };
        const veil = d.root.querySelector('.gd-veil');
        new MutationObserver(() => { if (!rec.begin && veil.classList.contains('is-off')) rec.begin = Date.now(); }).observe(veil, { attributes: true, attributeFilter: ['class'] });
        if (!still) [...d.root.querySelectorAll('.gd-steps > li')].forEach((li, i) => new MutationObserver(() => {
          if (li.classList.contains('is-active') && rec.marks.length === i) rec.marks.push(Date.now());
        }).observe(li, { attributes: true, attributeFilter: ['class'] }));
      }, [sc.name, sc.still]);
      const r = await page.evaluate(([n, still]) => GuideLive.run(n, { fast: still, keep: true }), [sc.name, sc.still]);
      if (r.error) throw new Error(r.error);
      const end = Date.now();
      const rec = await page.evaluate(() => window.__rec);
      const out = join(MEDIA, `${sc.name}-${theme}`);
      if (sc.still) {
        await sleep(400);
        const png = join(G.raw, 'still.png');
        await page.screenshot({ path: png });
        run(['-i', png, '-c:v', 'libwebp', '-quality', '82', out + '.webp']);
        await G.ctx.close();
        (manifest[sc.name] = manifest[sc.name] || {})[theme] = { name: sc.name, theme, errors: r.errors || [] };
        console.log(sc.name, theme, 'still');
      } else {
        await sleep(1200);   // the last step stays on screen a moment
        const vid = page.video();
        await G.ctx.close();
        const raw = await vid.path();
        const begin = rec.begin || G.t0, lead = (begin - G.t0) / 1000, dur = (end - begin) / 1000 + 1.2;
        const vf = `fps=${FPS},format=yuv420p`;
        run(['-ss', lead.toFixed(2), '-t', dur.toFixed(2), '-i', raw, '-vf', vf, '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', String(CRF), '-movflags', '+faststart', out + '.mp4']);
        run(['-ss', (lead + Math.max(0, dur - 1.5)).toFixed(2), '-i', raw, '-frames:v', '1', '-c:v', 'libwebp', '-quality', '80', out + '.webp']);
        const marks = rec.marks.map((t, i) => ({ t: Math.max(0, +((t - begin) / 1000).toFixed(2)), label: 'step ' + (i + 1) }));
        (manifest[sc.name] = manifest[sc.name] || {})[theme] = { name: sc.name, theme, duration: +dur.toFixed(2), marks, width: W, height: H, errors: r.errors || [] };
        console.log(sc.name, theme, dur.toFixed(1) + ' s', marks.length + ' marks', Math.round(statSync(out + '.mp4').size / 1024) + ' KB');
      }
    } catch (e) {
      console.log('FAILED', sc.name, theme, e.message);
      bad++;
      await G.ctx.close().catch(() => {});
    }
    rmSync(G.raw, { recursive: true, force: true });
    if (G.errors.length) console.log('  page errors:', G.errors.slice(0, 3).join(' | '));
  }
}
writeFileSync(manifestFile, JSON.stringify(manifest, null, 1) + '\n');
await browser.close();
server.close();
process.exit(bad ? 1 : 0);
