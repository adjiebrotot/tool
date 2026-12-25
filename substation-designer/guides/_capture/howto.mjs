// Takes the annotated pictures of the Substation Designer's how-to guides
// (guides/<page>/index.html) from the real builder: each substation is built three times, with the
// Quick Builder, from the single line diagram and on the plan, and a picture is taken of each step.
//
//   node substation-designer/guides/_capture/howto.mjs [page ...] [--path qb,sld,plan,done] [--theme light|dark]
//   --dry   builds without taking a picture, and says what each step made
//
// Writes guides/media/<page>/<path>-<n>-<light|dark>.webp, and where each number on a picture
// stands (as percentages of it) in guides/_capture/howto.json, which _build/guide-pages.mjs
// draws over the picture. Run both again after a change to the builder that a picture shows.
// Needs ffmpeg (libwebp) on the PATH, and jsDelivr for the 3D model.
import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync, mkdtempSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import { pw, serve, sleep } from '../../../_ref/guide-capture/lib.mjs';
import { FLOWS as F0, PAGES as P0 } from './howto-flows.mjs';
import { GUIDE, GUIDE_FLOWS } from './guide-flows.mjs';

// The how-to guides' substations, and the basic guide's own pictures
const PAGES = { ...P0, guide: GUIDE }, FLOWS = { ...F0, ...GUIDE_FLOWS };
const HERE = dirname(fileURLToPath(import.meta.url)), MEDIA = join(HERE, '..', 'media'), JSONF = join(HERE, 'howto.json');
const args = process.argv.slice(2);
const opt = k => { const i = args.indexOf('--' + k); return i < 0 ? null : args[i + 1]; };
const pages = args.filter((a, i) => !a.startsWith('--') && !String(args[i - 1] || '').startsWith('--'));
const DRY = args.includes('--dry');
const paths = id => (opt('path') || (PAGES[id].paths || ['qb', 'sld', 'plan', 'done']).join(',')).split(','), themes = opt('theme') ? [opt('theme')] : ['light', 'dark'];
const W = 1200, H = 750, CW = 800, CH = 500, DPR = 1.5;

const { server, origin } = await serve();
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

async function open(theme) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DPR, colorScheme: theme, serviceWorkers: 'block' });
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, r => /cdn\.jsdelivr\.net/.test(r.request().url()) ? r.continue() : r.abort());
  await ctx.addInitScript(t => { try { localStorage.setItem('abt-theme', t); localStorage.setItem('abt-consent', 'denied'); } catch (e) { /* private mode */ } }, theme);
  const page = await ctx.newPage();
  page.on('pageerror', e => console.log('  page error', e.message));
  await page.goto(origin + '/substation-designer/builder/');
  await page.waitForFunction(() => window.SDB && SDB.S);
  // The advert, the coffee button and the toasts are not what a picture is about
  await page.addStyleTag({ content: '#sdbAd,#bmc-wbtn,.bmc-btn-container,#bmcTip,[id^=bmc],.sdb-foot,#sdbFoot,footer,#sdbCanvasMsg{display:none!important} #sdbToasts{visibility:hidden!important} *{caret-color:transparent!important}' });
  await page.evaluate(async () => {
    const { dragging, PART_MIME } = await import('./js/ui/stage.js');
    const P = await import('./js/ui/palette.js');
    const host = document.querySelector('#sdbStage'), nap = t => new Promise(r => setTimeout(r, t));
    const G = window.G = { nap };
    G.part = k => (SDB.view === 'sld' ? P.sldEntries() : P.entries()).find(e => e.key === k).part;
    // a point of the drawing (metres on the plan, the diagram's own units on the SLD) on the screen
    G.scr = (mx, my) => { const q = SDB.stage.map.toPaper(mx, my), m = host.querySelector('svg').getScreenCTM(); return { x: q[0] * m.a + m.e, y: q[1] * m.d + m.f }; };
    G.idle = async () => { for (let i = 0, ok = 0; i < 3000 && ok < 6; i++) { await nap(8); ok = SDB.busy() ? 0 : ok + 1; } };
    const ev = (t, part, p) => { const dt = new DataTransfer(); dt.setData(PART_MIME, JSON.stringify(part)); dragging.part = part; host.dispatchEvent(new DragEvent(t, { clientX: p.x, clientY: p.y, dataTransfer: dt, bubbles: true, cancelable: true })); };
    G.over = async (key, p) => { const part = G.part(key); for (let i = 0; i < 3; i++) { ev('dragover', part, p); await nap(350); } await G.idle(); await nap(200); };
    G.drop = async (key, p) => { const part = G.part(key); ev('dragover', part, p); await nap(60); ev('drop', part, p); dragging.part = null; await G.idle(); await nap(80); return SDB.sel; };
    G.wheel = (o, x, y) => host.dispatchEvent(new WheelEvent('wheel', Object.assign({ clientX: x, clientY: y, bubbles: true, cancelable: true }, o)));
    // the drawing's rectangle (x0, y0) to (x1, y1) into the screen rectangle a = [x, y, w, h]
    G.frame = async (x0, y0, x1, y1, a) => {
      for (let i = 0; i < 4; i++) {
        const p = G.scr(x0, y0), q = G.scr(x1, y1), w = Math.abs(q.x - p.x), h = Math.abs(q.y - p.y), f = Math.min(a[2] / w, a[3] / h), cx = (p.x + q.x) / 2, cy = (p.y + q.y) / 2;
        G.wheel({ deltaY: -Math.log(f) / 0.0015 }, cx, cy); await nap(60);
        const p2 = G.scr(x0, y0), q2 = G.scr(x1, y1), dx = (p2.x + q2.x) / 2 - a[0] - a[2] / 2, dy = (p2.y + q2.y) / 2 - a[1] - a[3] / 2;
        if (Math.abs(dx) + Math.abs(dy) > 2) G.wheel({ deltaX: Math.abs(dx) < 1.5 ? 1.5 : dx, deltaY: dy }, 600, 400);
        await nap(60);
      }
      await G.idle(); await nap(250);
    };
    G.hit = () => SDB.stage.map.sld;
    G.band = i => G.hit().bands[i];
    G.onBus = (i, x, dy = 0, row = 0) => { const b = G.band(i); return G.scr(x, b.rows[row].y + dy); };
    G.term = (item, w) => G.hit().terms.find(e => e.item === item && e.w === w);
    G.label = t => [...document.querySelectorAll('#sdbInspector .field-label')].find(x => x.textContent.trim().replace(/\?$/, '').trim() === t);
    G.field = t => { const l = G.label(t); return l ? (l.htmlFor && document.getElementById(l.htmlFor)) || (l.closest('.field-row, .field') || l.parentElement).querySelector('input,select,button') : null; };
    G.set = async (t, v) => { const e = G.field(t); if (!e) throw new Error('no field ' + t); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); await G.idle(); await nap(100); };
    G.button = (t, root = '#sdbInspector') => [...document.querySelectorAll(root + ' button')].find(b => t.test(b.textContent));
    G.bus = (i, off = -3, dy = 0, row = 0) => { const b = G.band(i); return G.scr(b.x1 + off, b.rows[row].y + dy); };
    G.fsld = async (a, pad = [6, 6, 6, 6]) => { const B = G.hit().bands; await G.frame(Math.min(...B.map(b => b.x0)) - pad[3], Math.min(...B.map(b => b.top)) - pad[0], Math.max(...B.map(b => b.x1)) + pad[1], Math.max(...B.map(b => b.bottom)) + pad[2], a); };
    G.ext = () => { const B = G.hit().bands; return [Math.min(...B.map(b => b.x0)), Math.min(...B.map(b => b.top)), Math.max(...B.map(b => b.x1)), Math.max(...B.map(b => b.bottom))]; };
    // Properties scrolled so that a field shows
    G.see = async t => { const e = typeof t === 'string' ? G.field(t) : t; e.scrollIntoView({ block: 'center' }); await nap(120); };
    G.toast = () => ([...document.querySelectorAll('#sdbToasts > *')].map(x => x.textContent).pop() || '').replace('↶ Undo', '');
    G.rect = e => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; };
  });
  await page.waitForTimeout(400);
  return { ctx, page };
}

const raw = mkdtempSync(join(os.tmpdir(), 'howto-'));
const store = {};
let bad = 0;

async function job(id, path, theme) {
  const X = await open(theme), { page } = X, t0 = Date.now(), out = [], label = [id, path, theme].join(' ');
  mkdirSync(join(MEDIA, id), { recursive: true });
  const ev = (f, a) => page.evaluate(f, a);
  let n = 0;
  const S = {
    page, ev, spec: PAGES[id], W, H, CW, CH,
    size: async (w, h) => { S.W = w; S.H = h; await page.setViewportSize({ width: w, height: h }); await sleep(300); },
    log: (...a) => { if (theme === themes[0]) console.log('  ' + label + ':', ...a.map(x => typeof x === 'string' ? x : JSON.stringify(x))); },
    drop: (key, x, y) => ev(async ([k, x, y]) => { const s = await G.drop(k, G.scr(x, y)); return [s, G.toast()]; }, [key, x, y]),
    // Components scrolled so that a part shows
    pal: key => ev(async k => { const e = document.querySelector('#sdbPalList [data-part="' + k + '"]'); if (!e) throw new Error('no part ' + k); e.scrollIntoView({ block: 'center' }); await G.nap(80); return G.rect(e); }, key),
    click: async sel => { await page.click(sel); await ev(() => G.idle()); await sleep(250); },
    view: async v => { await S.click(`#sdbViews [data-view="${v}"]`); await sleep(350); },
    drag: async (a, b, o = {}) => {
      await page.mouse.move(a.x, a.y); await sleep(100); await page.mouse.down();
      await page.mouse.move(a.x + (b.x - a.x) * .3, a.y + (b.y - a.y) * .3, { steps: 4 }); await page.mouse.move(b.x, b.y, { steps: 8 }); await sleep(o.hold || 900);
      if (o.during) await o.during();
      await page.mouse.up(); await ev(() => G.idle()); await sleep(300);
    },
    union: sels => ev(sels => { const rs = sels.map(s => document.querySelector(s)).filter(Boolean).map(G.rect), x = Math.min(...rs.map(r => r[0])), y = Math.min(...rs.map(r => r[1])); return [x, y, Math.max(...rs.map(r => r[0] + r[2])) - x, Math.max(...rs.map(r => r[1] + r[3])) - y]; }, sels),
    // A part held over a place: a picture of where it will land, its arrow from Components
    ghost: async (key, p, o = {}) => {
      if (DRY || S.mute) return;
      await S.pal(key); await ev(async ([k, p]) => { await G.over(k, p); }, [key, p]);
      await S.shot(Object.assign({ marks: [{ n: 1, part: key }, { n: 2, at: p }], arrows: [[1, 2]] }, o));
    },
    /* A part put in its place on the diagram, pictured on its way there: placed once to see how much
       room the result takes, undone, and placed again over the drawing framed for it. */
    place: async (key, where, area, o) => {
      const at = async () => typeof where === 'function' ? where() : where;
      if (o && !DRY && !S.mute) {
        await S.dropAt(key, await at()); const e = await ev(() => G.ext());
        await ev(async () => { SDB.undoIt ? SDB.undoIt() : document.querySelector('#sdbUndo').click(); await G.idle(); await G.nap(150); });
        await ev(async ([e, a, m]) => G.frame(e[0] - m[3], e[1] - m[0], e[2] + m[1], e[3] + m[2], a), [e, area, o.pad || [4, 6, 4, 34]]);
        await S.ghost(key, await at(), o);
      } else await ev(async a => G.fsld(a, [4, 6, 60, 34]), area);
      const r = await S.dropAt(key, await at()); S.log(key, r); return r[0];
    },
    dropAt: (key, p) => ev(async ([k, p]) => { const s = await G.drop(k, p); return [s, G.toast()]; }, [key, p]),
    tab: async t => { await S.click(`#sdbSide [data-tab="${t}"]`); await sleep(700); },
    findings: () => ev(() => [...document.querySelectorAll('#sdbChecks > *')].map(x => x.textContent.slice(0, 160))),
    /* The site on the plan beside the Checks panel. What Checks can put right is pictured first,
       its buttons numbered (fix: true, where it has any), then pressed in turn until none is left. */
    result: async (fix) => {
      await S.size(W, H);
      await ev(async () => { SDB.select(null); await G.idle(); });
      await S.tab('checks');
      const site = () => ev(async () => { const s = SDB.d.site; await G.frame(0, 0, s.W, s.D, [412, 132, 394, 414]); document.querySelector('#sdbChecks').scrollTop = 0; });
      const FIX = '#sdbChecks .sdb-chk-acts button:not(.sdb-link)', left = () => ev(sel => [...document.querySelectorAll(sel)].map(b => b.textContent), FIX);
      await site(); const todo = await left(); S.log('Checks offers', todo);
      if (fix && todo.length) await S.shot({ crop: [400, 60], say: 'to put right', marks: await ev(sel => { const seen = {}; return [...document.querySelectorAll(sel)].filter(b => G.rect(b)[1] + G.rect(b)[3] < 556 && !/ to it$/.test(b.textContent) && !seen[b.textContent] && (seen[b.textContent] = 1)).map((b, i) => ({ n: i + 1, rect: G.rect(b), says: b.textContent })); }, FIX) });
      for (let i = 0; i < 12; i++) {
        const did = await ev(async sel => { const all = [...document.querySelectorAll(sel)], b = all.find(b => /to all/.test(b.textContent)) || all[0]; if (!b) return ''; const t = b.textContent; b.click(); await G.idle(); await G.nap(500); return t; }, FIX);
        if (!did) break; S.log('pressed', did);
      }
      // A mast put too near a conductor is moved clear of it with the arrow keys, as the page says
      for (let k = 0; k < 24; k++) {
        const near = () => ev(() => [...document.querySelectorAll('#sdbChecks .sdb-lv-warn, #sdbChecks .sdb-lv-error')].map(x => (/(LM\d+) (?:is [\d.]+ m from live|stands on)/.exec(x.textContent) || [])[1]).filter(Boolean));
        await sleep(400); let was = await near(); if (!was.length) { await sleep(3000); was = await near(); }   // (the slower checks come in a moment later)
        const m = was[0]; if (!m) break;
        let clear = false;
        for (const key of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) {
          await ev(async m => { SDB.select(SDB.d.items.find(i => i.desig === m).id); document.activeElement.blur(); await G.nap(100); }, m);
          for (let n = 1; n <= 5 && !clear; n++) {
            await page.keyboard.press(key); await ev(() => G.idle()); await sleep(250); await S.tab('checks');
            const now = await near(); clear = !now.includes(m) && now.length < was.length && !(await left()).length;
            if (clear) S.log('moved', m, key, n);
          }
          if (clear) break;
          for (let n = 0; n < 5; n++) await ev(async () => { document.querySelector('#sdbUndo').click(); await G.idle(); await G.nap(80); });
        }
        if (!clear) { S.log('could not clear', m); break; }
      }
      await site(); S.log('left', await S.findings(), await ev(() => [SDB.d.site.W, SDB.d.site.D]));
      await S.shot({ crop: [400, 60], say: 'result', marks: [{ n: 1, sel: '#sdbSide [data-tab="checks"]' }] });
    },
    /* A picture: crop [x, y] of the window's CW x CH part (or [x, y, w, h], same shape), marks
       { n, sel | rect | at } numbered as the page's text numbers them, arrows [from, to] by number
       or by point. */
    shot: async (o = {}) => {
      if (DRY || S.mute) return;
      const c = o.crop || [0, 60], w = c[2] || CW, h = c[3] || CH;
      if (!o.keep) await page.mouse.move(1, 1);
      await sleep(o.wait || 150);
      const png = join(raw, [id, path, theme, ++n].join('-') + '.png'), name = `${path}-${n}`;
      await page.screenshot({ path: png, clip: { x: c[0], y: c[1], width: w, height: h } });
      const marks = [];
      for (const m of o.marks || []) {
        let r = m.rect || (m.at ? [m.at.x, m.at.y, 0, 0] : null);
        if (m.field) r = await ev(l => { const e = G.field(l), row = e.closest('.field-row, .field') || e; return G.rect(row); }, m.field);
        if (m.part) r = await ev(k => G.rect(document.querySelector('#sdbPalList [data-part="' + k + '"]')), m.part);
        if (m.btn) r = await ev(([t, root]) => G.rect(G.button(new RegExp(t), root)), [m.btn, m.in || '#sdbInspector']);
        if (m.sel) r = await ev(([sel, i]) => { const e = document.querySelectorAll(sel)[i || 0]; if (!e) throw new Error('no ' + sel); return G.rect(e); }, [m.sel, m.i]);
        if (m.pad) r = [r[0] - m.pad, r[1] - m.pad, r[2] + 2 * m.pad, r[3] + 2 * m.pad];
        marks.push({ n: m.n, r: [(r[0] - c[0]) / w, (r[1] - c[1]) / h, r[2] / w, r[3] / h].map(v => +(v * 100).toFixed(2)), ...(m.says ? { says: m.says } : {}) });
      }
      const pt = p => typeof p === 'number' ? p : [(p.x - c[0]) / w, (p.y - c[1]) / h].map(v => +(v * 100).toFixed(2));
      const file = join(MEDIA, id, `${name}-${theme}.webp`), px = o.px || CW * DPR;
      const q = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', png, '-vf', `scale=${px}:-2:flags=lanczos`, '-c:v', 'libwebp', '-quality', String(o.q || 80), '-compression_level', '6', file], { stdio: 'inherit' });
      if (q.status) throw new Error('ffmpeg failed');
      rmSync(png);
      out.push({ say: o.say || '', img: name, w: px, h: Math.round(px * h / w), marks, arrows: (o.arrows || []).map(a => a.map(pt)) });
      S.log(name, o.say || '', Math.round(statSync(file).size / 1024) + ' KB');
    },
  };
  try {
    await FLOWS[path](S);
    if (theme === themes[0] && !DRY) (store[id] = store[id] || {})[path] = out;
    console.log('done', label, out.length + ' pictures', Math.round((Date.now() - t0) / 1000) + ' s');
  } catch (e) { bad++; console.log('FAILED', label, e.message.split('\n')[0]); await page.screenshot({ path: join(raw, 'failed.png') }).catch(() => {}); console.log('  see', join(raw, 'failed.png')); }
  await X.ctx.close();
}

const jobs = [];
for (const id of pages.length ? pages : Object.keys(PAGES)) for (const p of paths(id)) for (const t of themes) jobs.push([id, p, t]);
await Promise.all(Array.from({ length: Math.min(+opt('jobs') || 3, jobs.length) }, async () => { for (let j; (j = jobs.shift());) await job(...j); }));
// (what other pages' pictures say is kept as it stands now)
const all = existsSync(JSONF) ? JSON.parse(readFileSync(JSONF, 'utf8')) : {};
for (const id of Object.keys(store)) all[id] = Object.assign({}, all[id], store[id]);
if (!DRY) writeFileSync(JSONF, JSON.stringify(all, null, 1).replace(/\[\s+([-\d.,\s]+?)\s+\]/g, (m, a) => '[' + a.replace(/\s+/g, ' ') + ']') + '\n');
await browser.close(); server.close();
if (!bad) rmSync(raw, { recursive: true, force: true });
process.exit(bad ? 1 : 0);
