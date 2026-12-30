// Draws the social preview images (1200x630) that og:image and twitter:image point at:
// one per tool, from the tool itself, and one for the home page.
//   python3 -m http.server 8412 &        # from the repository root
//   node _ref/og.mjs                     # writes og/<name>.jpg for every entry in CARDS
//   node _ref/og.mjs borrowingcapacity   # only the cards whose name starts with that
// Pages without a card of their own (guides, the PowerFactory reference, sub-pages) use their
// tool's card: `node _ref/og.mjs --tags [tool]` writes the og:image / twitter tags into every page, or one tool's.
//
// A card is read at about 400 px wide in a chat app's link preview, so it follows the rules the three sites
// share: one subject, at most two or three elements, 2 to 4 punchy words in thick type, strong contrast, the
// subject on a third, and nothing that matters in the bottom-left corner (X lays the domain over it). Here:
// the brand blue, the tool's icon and name, its hook in big type (the last line in yellow), and the tool
// itself, zoomed on a tilted card: the result it gives after a Quick Start, not its empty form.
// Each card's look is one entry in LOOK below:
//   hook:  2 or 3 short lines that spark curiosity (a question, the result, the transformation), never the
//          tool's name again; in the page's language (*word* is set in italics, for a foreign word in
//          Indonesian).
//   click: what to press first, in order (a Quick Start, "Load a sample ..."), as Playwright selectors.
//   shot:  what to zoom into: a CSS selector (the first match), optionally cut to `w` x `h` CSS px from its
//          top-left; or `clip: {x, y, w, h}` on the page; or a list of two of these (shown stacked, as the
//          Cost of Living card's From and To cities). No shot: the tool's icon, big.
//   hide:  a selector of what lies over the shot and would clutter it.
// A new tool gets a CARDS line and a LOOK entry; look at the card it draws before shipping.
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { pathToFileURL, fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
let pw;
try { pw = require('playwright'); } catch { pw = createRequire('/opt/node22/lib/node_modules/')('playwright'); }

// fileURLToPath, not URL.pathname: on Windows the pathname is /D:/... and resolves to D:\D:\...
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://tool.adjiebrotots.com/';
const BASE = process.env.BASE || 'http://localhost:8412';

// [card name, the page it is drawn from]. A page is shown with the card whose page is its
// nearest ancestor (or itself), so a new tool needs one line here.
export const CARDS = [
  ['home', ''],
  ['home-id', 'id/'],
  ['borrowingcapacity', 'borrowingcapacity/'],
  ['cable-designer-simulator', 'cable-designer-simulator/'],
  ['canvasbuilder', 'canvasbuilder/'],
  ['capacity-expansion-planner', 'capacity-expansion-planner/'],
  ['costofliving-comparator', 'costofliving-comparator/'],
  ['costofliving-comparator-map', 'costofliving-comparator/map/'],
  ['dcasimulator', 'dcasimulator/'],
  ['dcasimulator-portfolio', 'dcasimulator/portfolio/'],
  ['dcasimulator-ticker', 'dcasimulator/ticker/'],
  ['ed-uc-simulator', 'ed-uc-simulator/'],
  ['eggprice', 'eggprice/'],
  ['epub-to-pdf-md', 'epub-to-pdf-md/'],
  ['financialfreedom', 'financialfreedom/'],
  ['gantt-chart-maker', 'gantt-chart-maker/'],
  ['financingvscash', 'financingvscash/'],
  ['financingvscash-loan-types', 'financingvscash/loan-types/'],
  ['global-income-tax-calculator', 'global-income-tax-calculator/'],
  ['global-income-tax-calculator-id', 'global-income-tax-calculator/id/'],
  ['graphvisualiser', 'graphvisualiser/'],
  ['jsonvisualiser', 'jsonvisualiser/'],
  ['loadflow-simulator', 'loadflow-simulator/'],
  ['mdtopdf', 'mdtopdf/'],
  ['network-diagram-maker', 'network-diagram-maker/'],
  ['online-3d-viewer', 'online-3d-viewer/'],
  ['organisation-chart-maker', 'organisation-chart-maker/'],
  ['pisahvsgabung', 'pisahvsgabung/'],
  ['pisahvsgabung-id', 'pisahvsgabung/id/'],
  ['powerfactory-scripter', 'powerfactory-scripter/'],
  ['powerfactory-scripter-builder', 'powerfactory-scripter/builder/'],
  ['pscad-scripter', 'pscad-scripter/'],
  ['pscad-scripter-builder', 'pscad-scripter/builder/'],
  ['randompicker', 'randompicker/'],
  ['s-curve-generator', 's-curve-generator/'],
  ['rentvsownhouse', 'rentvsownhouse/'],
  ['rentvsownhouse-id', 'rentvsownhouse/id/'],
  ['rentvsownhouse-sensitivity', 'rentvsownhouse/sensitivity/'],
  ['rentvsownhouse-sensitivity-id', 'rentvsownhouse/sensitivity/id/'],
  ['sankeycreator', 'sankeycreator/'],
  ['solar-farm-optimiser', 'solar-farm-optimiser/'],
  ['substation-designer', 'substation-designer/'],
  ['swimlane-diagram-maker', 'swimlane-diagram-maker/'],
  ['transmission-line-router', 'transmission-line-router/'],
  ['dynamic-line-rating-simulator', 'dynamic-line-rating-simulator/'],
  ['valuateeverything', 'valuateeverything/'],
  ['video-trimmer-captioner', 'video-trimmer-captioner/'],
  ['videotogif', 'videotogif/'],
  ['wemconstraint-checker', 'wemconstraint-checker/'],
  ['wind-farm-optimiser', 'wind-farm-optimiser/'],
  ['worldclock', 'worldclock/'],
];

// The card a page (path from the site root, ending in '/') is shown with.
export function cardFor(p) {
  let best = CARDS[0];
  for (const c of CARDS) if (p.startsWith(c[1]) && c[1].length >= best[1].length) best = c;
  return best;
}

// How each card looks (see the top of this file). Click and shot names come from the tool's own page.
const QS = '.quick-start-btn';
export const LOOK = {
  'home': { hook: ['Free tools,', 'right in', 'your browser.'], shot: { sel: '.tool-grid, .tools, main', w: 1100, h: 760 } },
  'home-id': { hook: ['*Tool* gratis,', 'langsung di', '*browser*-mu.'], shot: { sel: '.tool-grid, .tools, main', w: 1100, h: 760 } },
  'borrowingcapacity': { hook: ['How much', 'will the bank', 'lend you?'], click: [QS], shot: { sel: '#chartCanvas' } },
  'cable-designer-simulator': { hook: ['How many', 'amps before', 'it cooks?'], shot: { sel: '.cdl-ready li:nth-child(3) img' } },
  'canvasbuilder': { hook: ['Your business', 'on one page.', 'Pitch-ready.'], click: ['button:has-text("Sample")'], shot: { sel: '#theCanvas', w: 760, h: 350 } },
  'capacity-expansion-planner': { hook: ['Solar, wind', 'or gas?', 'Least cost wins.'], click: [QS], wait: 6000, shot: { sel: '#capCanvas' } },
  'costofliving-comparator': { hook: ['Same life.', 'New city.', 'What pay?'], click: ['[data-preset="sea"]'], shot: [{ clip: { x: 254, y: 542, w: 218, h: 124 } }, { clip: { x: 696, y: 542, w: 218, h: 136 } }] },
  'costofliving-comparator-map': { hook: ['Your lifestyle,', 'priced in', '500+ cities.'], click: [QS], shot: { sel: '#mapCanvas' } },
  'dcasimulator': { hook: ['Buy a little', 'every month.', 'Does it pay?'], click: [QS], shot: { sel: '#equityCanvas' } },
  'dcasimulator-portfolio': { hook: ['80/20', 'or 60/40?', 'See who wins.'], click: [QS], shot: { sel: '#valueCanvas' } },
  'dcasimulator-ticker': { hook: ['Which', 'ticker code?', 'Look it up.'], shot: { sel: 'table', w: 720, h: 420 } },
  'ed-uc-simulator': { hook: ['Who runs,', 'who waits,', 'at what price?'], click: [QS], wait: 6000, shot: { sel: '#dispCanvas' } },
  'eggprice': { hook: ['Pay for', 'the egg,', 'not the shell.'], shot: { sel: '#eggCanvas', w: 620, h: 260 } },
  'epub-to-pdf-md': { hook: ['Read your EPUB.', 'Keep it as', 'PDF or MD.'], click: ['button:has-text("Load a sample")'], wait: 3000, shot: { sel: '#docView', w: 820, h: 620 } },
  'financialfreedom': { hook: ['When can', 'you stop', 'working?'], click: [QS], shot: { sel: '#ffChart' } },
  'gantt-chart-maker': { hook: ['Plan every task.', 'See the', 'critical path.'], click: [QS], shot: { sel: '#ganttSvg', w: 900, h: 560 } },
  'financingvscash': { hook: ['Pay cash,', 'or borrow', 'and invest?'], click: [QS], shot: { sel: '#chartCanvas' } },
  'financingvscash-loan-types': { hook: ['Seven loans,', 'one formula', 'each.'], shot: { sel: '.shape-grid' } },
  'global-income-tax-calculator': { hook: ['Your salary,', '31 countries.', "What's left?"], click: [QS], shot: { sel: '#chartCanvas' } },
  'global-income-tax-calculator-id': { hook: ['Gajimu,', 'di 31 negara.', 'Sisa berapa?'], click: [QS], shot: { sel: '#chartCanvas' } },
  'graphvisualiser': { hook: ['Data in.', 'Chart out.', 'No code.'], click: [QS], shot: { sel: '.js-plotly-plot' } },
  'jsonvisualiser': { hook: ['Huge JSON?', 'Or TOON?', 'See the tree.'], click: [QS], shot: { sel: '#mainPanel', w: 844, h: 420 } },
  'loadflow-simulator': { hook: ['Draw the grid.', 'Run the', 'load flow.'], click: [QS], wait: 5000, shot: { sel: '#sldSvg' } },
  'dynamic-line-rating-simulator': { hook: ['Same wire.', 'More amps', 'in the wind.'], click: ['.quick-start-btn[data-preset="hunter"]'], wait: 4000, shot: { sel: '#ratingCanvas' } },
  'transmission-line-router': { hook: ['Two substations.', 'Which way', 'is cheapest?'], click: [QS], wait: 7000, shot: { sel: '#mapWrap' } },
  'mdtopdf': { hook: ['Markdown in.', 'Print-ready', 'PDF out.'], click: ['button:has-text("Load a sample")'], wait: 4000, shot: { sel: '#docView', w: 820, h: 620 } },
  'network-diagram-maker': { hook: ['Activities,', 'arrows,', 'critical path.'], click: [QS], shot: { sel: '#arrowSvg', w: 640, h: 311 } },
  'online-3d-viewer': { hook: ['Open any', '3D file.', 'Nothing uploaded.'], click: ['button:has-text("Load a sample")'], wait: 6000, shot: { sel: 'canvas' } },
  'organisation-chart-maker': { hook: ['Who reports', 'to whom,', 'who does what?'], click: [QS], shot: { sel: '#treeStage svg', w: 900, h: 520 } },
  'pisahvsgabung': { hook: ['Married?', 'File jointly', 'or separately?'], click: [QS], shot: { sel: '#chartCanvas' } },
  'pisahvsgabung-id': { hook: ['Suami istri:', 'pisah', 'atau gabung?'], click: [QS], shot: { sel: '#chartCanvas' } },
  'powerfactory-scripter': { hook: ['PowerFactory', 'scripts', 'in minutes.'], shot: { sel: 'svg.pfl-anim' } },
  'powerfactory-scripter-builder': { hook: ['Snap blocks.', 'Get one', 'ready .py file.'], click: ['button:has-text("Headroom study")'], wait: 3000, shot: { sel: '.react-flow', w: 760, h: 600 } },
  'pscad-scripter': { hook: ['PSCAD', 'scripts', 'in minutes.'], shot: { sel: 'svg.pfl-anim' } },
  'pscad-scripter-builder': { hook: ['Build EMT', 'studies', 'from blocks.'], click: ['.wf-example, button:has-text("study"), button:has-text("Fault")'], wait: 3000, shot: { sel: '.react-flow', w: 760, h: 600 } },
  'randompicker': { hook: ["Can't decide?", 'Spin', 'the wheel.'], shot: { sel: '#wheel3dCanvas' } },
  's-curve-generator': { hook: ['On track,', 'or behind?', 'Plot the S-curve.'], click: [QS], shot: { sel: '#chartCanvas' } },
  'rentvsownhouse': { hook: ['Rent', 'or buy?', 'Run the numbers.'], shot: { sel: '#chartCanvas' } },
  'rentvsownhouse-id': { hook: ['Sewa', 'atau beli?', 'Hitung dulu.'], shot: { sel: '#chartCanvas' } },
  'rentvsownhouse-sensitivity': { hook: ['Which', 'assumption', 'matters most?'], shot: { sel: 'table.dt', w: 760, h: 470 } },
  'rentvsownhouse-sensitivity-id': { hook: ['Asumsi mana', 'yang paling', 'menentukan?'], shot: { sel: 'table.dt', w: 760, h: 470 } },
  'sankeycreator': { hook: ['Where does', 'it all', 'flow?'], click: [QS], shot: { sel: '#sankeySvg' } },
  'solar-farm-optimiser': { hook: ['Your land.', 'Every panel', 'placed.'], shot: { clip: { x: 705, y: 106, w: 462, h: 312 } } },
  'substation-designer': { hook: ['Drag in', 'the bays.', 'Walk it in 3D.'], shot: { sel: '.sdl-3d', h: 270 } },
  'swimlane-diagram-maker': { hook: ['Who does', 'what,', 'in which lane?'], click: [QS], shot: { sel: '#slWrap' } },
  'valuateeverything': { hook: ['Is that', 'price', 'fair?'], click: [QS], shot: { sel: '.js-plotly-plot' } },
  'video-trimmer-captioner': { hook: ['Trim.', 'Caption.', 'Export.'], click: ['button:has-text("Load a sample")'], wait: 6000, shot: { sel: 'video, canvas' } },
  'videotogif': { hook: ['Video', 'to GIF.', 'No upload.'], click: ['button:has-text("Load a sample")'], wait: 6000, shot: { sel: 'video, canvas' } },
  'wemconstraint-checker': { hook: ['Every WEM', 'constraint,', 'checked.'] },
  'wind-farm-optimiser': { hook: ['Where does', 'each turbine', 'earn most?'], hide: '.wfl-shot:not(:has([src*="hero-3d"])), .wfl-shot > :not(img), .wfl-chip', shot: { sel: 'img[src="img/hero-3d.webp"]' } },
  'worldclock': { hook: ['What time', 'is it', 'there?'], wait: 3000, shot: { clip: { x: 300, y: 120, w: 760, h: 560 } } },
};

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// *word* in a hook is a foreign word in an Indonesian line: italic.
const hookHtml = line => esc(line).replace(/\*([^*]+)\*/g, '<em>$1</em>');

// One shot of the page, as a PNG data URL (2x, so it stays sharp when zoomed).
async function shoot(page, s) {
  let clip = s.clip;
  if (!clip) {
    const el = await page.$(s.sel);
    if (!el) return null;
    await el.scrollIntoViewIfNeeded().catch(() => {});
    const b = await el.boundingBox();
    if (!b || b.width < 20 || b.height < 20) return null;
    const sy = await page.evaluate(() => scrollY);
    clip = { x: b.x, y: b.y + sy, w: Math.min(b.width, s.w || b.width), h: Math.min(b.height, s.h || b.height) };
  }
  const png = await page.screenshot({ fullPage: true, clip: { x: clip.x, y: clip.y, width: clip.w, height: clip.h } });
  return { src: 'data:image/png;base64,' + png.toString('base64'), w: clip.w, h: clip.h };
}

async function draw(only) {
  const browser = await pw.chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2, colorScheme: 'light', reducedMotion: 'reduce', timezoneId: 'Australia/Perth', locale: 'en-AU' });
  const shot = await ctx.newPage();
  const card = await browser.newPage({ viewport: { width: 1200, height: 630 }, colorScheme: 'light' });
  fs.mkdirSync(path.join(ROOT, 'og'), { recursive: true });
  for (const [name, page] of CARDS) {
    if (only && !name.startsWith(only)) continue;
    const look = LOOK[name];
    if (!look) { console.log(`no LOOK entry for ${name}: add one`); continue; }
    await shot.goto(`${BASE}/${page}`, { waitUntil: 'load' });
    await shot.addStyleTag({ content: '.pf-tour-backdrop,.pf-tour-spotlight,.pf-tour-tooltip,#abtConsent,.abt-consent,#globalTooltip,#bmc-note,.bmc-btn,.bmc-float{display:none!important} *{transition:none!important;animation:none!important}' });
    await shot.waitForTimeout(1500);
    if (look.hide) await shot.addStyleTag({ content: `${look.hide}{visibility:hidden!important}` });
    for (const c of look.click || []) {
      const el = await shot.$(c);
      if (el) await el.click({ timeout: 3000 }).catch(() => {});
      else console.log(`  ${name}: nothing to click for ${c}`);
      await shot.waitForTimeout(400);
    }
    await shot.waitForTimeout(look.wait || 2500);
    const info = await shot.evaluate(() => {
      const h1 = document.querySelector('h1');
      const glyph = document.querySelector('h1 svg') || document.querySelector('.brand-icon svg');
      const meta = n => (document.querySelector(`meta[property="${n}"]`) || {}).content || '';
      return {
        title: (h1 ? h1.textContent : meta('og:title')).replace(/\s+/g, ' ').trim() || meta('og:title'),
        glyph: glyph ? glyph.outerHTML.replace(/stroke="#fff"/g, 'stroke="var(--accent)"') : '',
        lang: document.documentElement.lang || 'en',
      };
    });
    const shots = [];
    for (const s of [].concat(look.shot || [])) { const r = await shoot(shot, s); if (r) shots.push(r); }
    if (look.shot && !shots.length) console.log(`  ${name}: the shot found nothing, the icon stands in`);
    const home = name === 'home' || name === 'home-id';
    const id = info.lang === 'id';
    const title = home ? 'Adjie Brotools' : info.title;
    // one shot: fitted in the right-hand box; two: stacked and overlapping, the second in front
    const BOXW = 540, BOXH = 470;
    let visual;
    if (shots.length === 2) {
      visual = `<div class="c c1" style="width:400px"><img src="${shots[0].src}"></div><div class="arrow">↓</div><div class="c c2" style="width:470px"><img src="${shots[1].src}"></div>`;
    } else if (shots.length === 1) {
      const k = Math.min(BOXW / shots[0].w, BOXH / shots[0].h, 1.6), w = Math.round(shots[0].w * k), h = Math.round(shots[0].h * k);
      visual = `<div class="c one" style="width:${w}px;height:${h}px;left:${640 + (BOXW - w) / 2}px;top:${80 + (BOXH - h) / 2}px"><img src="${shots[0].src}"></div>`;
    } else {
      visual = `<div class="c icon">${info.glyph}</div>`;
    }
    const lines = look.hook;
    await card.goto(`${BASE}/404.html`);
    await card.setContent(`<!DOCTYPE html><html lang="${esc(info.lang)}"><head>
<link rel="stylesheet" href="${BASE}/fonts.css"><link rel="stylesheet" href="${BASE}/light.css">
<style>
  html, body { margin: 0; width: 1200px; height: 630px; overflow: hidden; }
  body { background: #0052CC; color: #fff; font-family: 'DM Sans', system-ui, sans-serif; position: relative; }
  .txt { position: absolute; left: 60px; top: 52px; width: 560px; height: 526px; display: flex; flex-direction: column; }
  .name { display: flex; align-items: center; gap: 14px; font-size: 30px; font-weight: 700; line-height: 1.1; }
  .name svg { width: 46px; height: 46px; flex: none; background: #fff; border-radius: 50%; padding: 5px; color: #0052CC; }
  .name img { width: 46px; height: 46px; flex: none; background: #fff; border-radius: 50%; padding: 4px; }
  h1 { margin: auto 0; padding-bottom: 20px; font-size: 98px; line-height: .98; letter-spacing: -.04em; font-weight: 800; }
  h1 span { display: block; white-space: nowrap; }
  h1 span:last-child { color: #FFD28C; }
  h1 em { font-style: italic; }
  .brand { font-size: 24px; font-weight: 600; opacity: .8; }
  .c { position: absolute; border: 3px solid #14203A; border-radius: 20px; box-shadow: 10px 10px 0 #14203A; overflow: hidden; background: #fff; }
  .c img { display: block; width: 100%; height: 100%; object-fit: cover; object-position: left top; }
  .one { transform: rotate(2deg); }
  .c1 { left: 650px; top: 62px; transform: rotate(-4deg); }
  .c2 { left: 680px; top: 282px; transform: rotate(2deg); }
  .arrow { position: absolute; left: 1070px; top: 170px; font-size: 110px; font-weight: 800; color: #FFD28C; transform: rotate(20deg); }
  .icon { left: 720px; top: 120px; width: 380px; height: 380px; border-radius: 48px; transform: rotate(4deg); display: grid; place-items: center; }
  .icon svg { width: 260px; height: 260px; color: #0052CC; }
</style></head><body class="light">
  <div class="txt">
    <div class="name">${home ? `<img src="${BASE}/logos/logo.svg" alt="">` : info.glyph}${esc(title)}</div>
    <h1>${lines.map(l => `<span>${hookHtml(l)}</span>`).join('')}</h1>
    <div class="brand">${home ? 'tool.adjiebrotots.com' : 'Adjie Brotools · ' + (id ? 'gratis' : 'free')}</div>
  </div>
  ${visual}
<script>
  // the hook as big as fits its column, each line on one line
  const h = document.querySelector('h1'), box = document.querySelector('.txt');
  let size = 98;
  const over = () => [...h.children].some(s => s.scrollWidth > 560) || box.scrollHeight > box.clientHeight;
  while (size > 50 && over()) h.style.fontSize = (size -= 2) + 'px';
</script>
</body></html>`, { waitUntil: 'load' });
    await card.evaluate(() => document.fonts.ready);
    await card.evaluate(() => { const h = document.querySelector('h1'), box = document.querySelector('.txt'); let size = parseFloat(getComputedStyle(h).fontSize); const over = () => [...h.children].some(s => s.scrollWidth > 560) || box.scrollHeight > box.clientHeight; while (size > 50 && over()) h.style.fontSize = (size -= 2) + 'px'; });
    await card.screenshot({ path: path.join(ROOT, 'og', `${name}.jpg`), type: 'jpeg', quality: 86 });
    console.log('wrote og/' + name + '.jpg', '·', lines.join(' ').replace(/\*/g, ''));
  }
  await browser.close();
}

// Every published page: its og:image is its card, with the size, an alt and the large
// Twitter card. Pages that are moved stubs (noindex) are left alone.
function tags(only = '') {
  const files = [];
  (function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name.startsWith('.') || e.name.startsWith('_') || e.name === 'node_modules' || e.name === 'embed' || e.name === 'audit') continue;
      const f = path.join(d, e.name);
      if (e.isDirectory()) walk(f);
      else if (e.name === 'index.html') files.push(f);
    }
  })(ROOT);
  let n = 0;
  for (const f of files) {
    let h = fs.readFileSync(f, 'utf8');
    if (/<meta name="robots" content="noindex/.test(h) || !/<meta property="og:title"/.test(h)) continue;
    const rel = path.relative(ROOT, path.dirname(f)).split(path.sep).join('/');
    const p = rel ? rel + '/' : '';
    // (the AI pages are written whole, tags included, by _ref/agent-doc.mjs)
    if (!p.startsWith(only) || /(^|\/)ai\/(id\/)?$/.test(p)) continue;
    // (a page with a picture of its own, such as a CAD model or a how-to guide, keeps it: its generator writes the tags)
    const own = h.match(/<meta property="og:image" content="([^"]*)"/);
    if (own && !own[1].startsWith(SITE + 'og/')) continue;
    const [name] = cardFor(p);
    const [, cardPage] = cardFor(p);
    const cardHtml = fs.readFileSync(path.join(ROOT, cardPage, 'index.html'), 'utf8');
    const title = name === 'home' ? 'Adjie Brotools' : (cardHtml.match(/<meta property="og:title" content="([^"]*)"/) || [, 'Adjie Brotools'])[1].replace(/&(?![a-z0-9#]+;)/gi, '&amp;');
    const img = `${SITE}og/${name}.jpg`;
    const indent = (h.match(/\n([ \t]*)<meta property="og:title"/) || [, ''])[1];
    const og = [`<meta property="og:image" content="${img}">`, '<meta property="og:image:width" content="1200">', '<meta property="og:image:height" content="630">', `<meta property="og:image:alt" content="${title}, ${/<html lang="id"/.test(h) ? 'tool gratis di' : 'a free tool on'} Adjie Brotools">`];
    const before = h;
    h = h.replace(/[ \t]*<meta property="og:image(?::[a-z]+)?" content="[^"]*">\n/g, '');
    h = h.replace(/[ \t]*<meta name="twitter:image(?::alt)?" content="[^"]*">\n/g, '');
    h = h.replace(/(<meta property="og:site_name" content="[^"]*">\n|<meta property="og:url" content="[^"]*">\n)(?![\s\S]*<meta property="og:site_name")/, m => m + og.map(t => indent + t).join('\n') + '\n');
    h = h.replace(/<meta name="twitter:card" content="summary">/, '<meta name="twitter:card" content="summary_large_image">');
    h = h.replace(/([ \t]*)(<meta name="twitter:description" content="[^"]*">\n)/, (m, ind, t) => ind + t + ind + `<meta name="twitter:image" content="${img}">\n`);
    if (h !== before) { fs.writeFileSync(f, h); n++; }
  }
  console.log(`tagged ${n} of ${files.length} pages`);
}

const arg = process.argv[2];
// pathToFileURL, not `file://` + the path: on Windows the raw path is D:\... and never matches.
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (arg === '--tags') tags(process.argv[3]); else await draw(arg);
}
