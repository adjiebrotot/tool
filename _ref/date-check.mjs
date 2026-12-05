// Dates: site-wide check.
//
// Every date a reader enters is the browser's date picker, dressed by
// SharedDate in shared.js (see _ref/design-reference.md, "Dates: one picker").
// This loads every shipped page in headless Chromium (CDN libraries are
// stubbed, so it runs offline) and holds its real DOM, after the tool has
// drawn its default state, to that:
//
//   1. NO DATE IS TYPED AS TEXT. A text field whose placeholder shows a date
//      (2027-01-04, yyyy-mm-dd, dd/mm/yyyy, 4 Jan 2027) or whose handle or
//      label names a date (statusDate, start-date, "Date of reading") is an
//      <input type="date"> instead.
//   2. EVERY DATE FIELD IS DRESSED. Each <input type="date"> sits in the
//      shared .sdate wrapper (or a tool's own .dpick, the Project Scheduler's),
//      and one holding a day shows it as the site writes dates (4 Jan 2027),
//      in its face span or, for a field that also takes a typed date
//      (data-date-typed), in its text face.
//   3. OLD VALUES STILL MEAN THE SAME DAY. On each page, the first dressed
//      field given "4 Jan 2027" (a value saved before it was a picker) holds
//      2027-01-04 and shows 4 Jan 2027, and given "23/4/2027" holds 2027-04-23.
//   4. HALF A YEAR NEVER REACHES THE TOOL. While a year is still being typed
//      (0020-01-04) the field's input event stops before the tool's own
//      listener, and leaving the field puts back the last whole date.
//   5. A TYPED DATE IS TYPED IN THE MASK, NEVER AS FREE TEXT. Every date is
//      typed as well as picked: every text box that takes a typed date (the
//      face SharedDate gives each date field, a tool's own .dpick cell)
//      is marked data-date-mask, and the first one on view, typed in with the
//      real keyboard, goes DD/MM/YYYY, 2D/MM/YYYY, 25/MM/YYYY ... 25/05/2027,
//      a letter typed is refused, and leaving it shows 25 May 2027.
//   6. ON A PHONE A TAP OPENS THE PHONE'S PICKER (below, in a Pixel 7).
//
// Run: node _ref/date-check.mjs           (ONLY=<path fragment> for one page)
import pw from '/opt/node22/lib/node_modules/playwright/index.js';
import { readdirSync, statSync, createReadStream, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative, extname, normalize } from 'node:path';

const { chromium } = pw;
const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const ONLY = process.env.ONLY || process.argv[2] || '';

function pages(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name.startsWith('.') || name === 'node_modules' || name === '_ref' || name === 'logos' ||
        name === 'assets' || name === '_audit' || name === 'audit' || name === 'skill') continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) pages(p, out);
    else if (name === 'index.html') out.push(p);
  }
  return out;
}

let pass = 0, fail = 0;
const check = (name, ok, detail) => {
  if (!ok || process.env.VERBOSE) console.log((ok ? '  PASS  ' : '✗ FAIL  ') + name + (detail ? '  · ' + detail : ''));
  ok ? pass++ : fail++;
};

const MIME = { '.html':'text/html', '.js':'text/javascript', '.mjs':'text/javascript', '.wasm':'application/wasm',
               '.css':'text/css', '.json':'application/json', '.svg':'image/svg+xml',
               '.png':'image/png', '.jpg':'image/jpeg', '.xml':'application/xml', '.txt':'text/plain' };
const server = createServer((req, res) => {
  const rel = normalize(decodeURIComponent(req.url.split('?')[0])).replace(/^(\.\.[/\\])+/, '');
  let file = join(ROOT, rel);
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!file.startsWith(ROOT) || !existsSync(file)) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
  createReadStream(file).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const ORIGIN = 'http://127.0.0.1:' + server.address().port;
const urlFor = file => ORIGIN + '/' + relative(ROOT, file).split('\\').join('/');

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'en-US' });
await ctx.route('**', route => {
  const url = route.request().url();
  if (url.startsWith(ORIGIN)) return route.continue();
  const type = route.request().resourceType();
  if (type === 'script') return route.fulfill({ status: 200, contentType: 'text/javascript', body: '' });
  if (type === 'stylesheet') return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
  return route.abort();
});
await ctx.addInitScript(() => {
  const stub = name => {
    const target = function () {};
    const proxy = new Proxy(target, {
      get: (t, p) => (p === Symbol.toPrimitive ? () => name : p === 'then' ? undefined : p === 'toString' ? () => name : proxy),
      apply: () => proxy, construct: () => proxy, has: () => true
    });
    return proxy;
  };
  for (const name of ['Chart', 'd3', 'Plotly', 'XLSX', 'marked', 'DOMPurify', 'hljs', 'mermaid', 'katex',
                      'renderMathInElement', 'html2canvas', 'Papa', 'THREE', 'ace', 'Hammer', 'ChartZoom', 'gtag'])
    if (!(name in window)) window[name] = stub(name);
  try { localStorage.clear(); } catch (e) {}
  try { localStorage.setItem('abt:ctrl:' + location.pathname.replace(/index\.html?$/, ''), '1'); } catch (e) {}
});

// What the page holds once its tool has drawn its default state.
const READ = () => {
  const SHOWN = /^\d{1,2} [A-Z][a-z]{2} \d{4}$/;
  // A field that takes a typed date shows it in its text face; the others in their face span.
  const shownOf = el => { const f = el.parentElement.querySelector('.sdate-face'), sh = el.parentElement.querySelector('.sdate-show'); return ((f ? f.value : sh ? sh.textContent : '') || '').trim(); };
  const DATE_PH = /\b(yyyy|dd[-/.]mm|mm[-/.]dd)\b|\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}[-/.]\d{1,2}[-/.]\d{4}\b|\b\d{1,2} (jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* \d{4}\b/i;
  const DATE_HANDLE = /(^|[_-])date|Date/;
  const labelOf = el => (el.getAttribute('aria-label') || (el.labels && el.labels[0] && el.labels[0].textContent) || '').trim();
  const typed = [...document.querySelectorAll('input')].filter(el => {
    const t = (el.getAttribute('type') || 'text').toLowerCase();
    if (t !== 'text' && t !== 'search' && t !== '') return false;
    if (el.closest('[data-date-text]')) return false;   // a field that takes free text that may hold a date (a search box)
    const h = el.getAttribute('data-persist') || el.id || el.name || '';
    return DATE_PH.test(el.getAttribute('placeholder') || '') || DATE_HANDLE.test(h) || /\bdate\b/i.test(labelOf(el));
  }).map(el => el.id || el.name || el.getAttribute('aria-label') || el.outerHTML.slice(0, 80));
  const dates = [...document.querySelectorAll('input[type="date" i]')].filter(el => !el.hasAttribute('data-date-native'));
  const undressed = dates.filter(el => !el.parentElement.classList.contains('sdate') && !el.closest('.dpick')).map(el => el.id || el.outerHTML.slice(0, 80));
  const badShow = dates.filter(el => el.parentElement.classList.contains('sdate') && el.value).filter(el => {
    return !SHOWN.test(shownOf(el));
  }).map(el => (el.id || '?') + ' shows "' + shownOf(el) + '"');
  return { typed, count: dates.length, undressed, badShow, ours: dates.filter(el => el.parentElement.classList.contains('sdate')).length };
};

// The first dressed field: old values, then half a year typed.
const PROBE = () => {
  const el = document.querySelector('.sdate > input[type="date" i]');
  if (!el) return null;
  const was = el.value, out = {};
  const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  el.value = '4 Jan 2027';
  const face = el.parentElement.querySelector('.sdate-face');
  out.old1 = el.value; out.show1 = face ? face.value : el.parentElement.querySelector('.sdate-show').textContent;
  el.value = '23/4/2027';
  out.old2 = el.value;
  let heard = [];
  const spy = e => heard.push(e.target.value);
  el.addEventListener('input', spy);
  // Focus events are sent, not taken, so a field in a closed panel is tried too.
  el.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
  desc.set.call(el, '0020-01-04');
  el.dispatchEvent(new Event('input', { bubbles: true }));
  desc.set.call(el, '2028-01-04');
  el.dispatchEvent(new Event('input', { bubbles: true }));
  desc.set.call(el, '0202-01-04');
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
  el.removeEventListener('input', spy);
  out.heard = heard; out.after = el.value;
  el.value = was;
  return out;
};

const list = pages(ROOT).filter(f => !ONLY || relative(ROOT, f).includes(ONLY)).sort();
let withDates = 0;
const dated = [];
for (const file of list) {
  const name = relative(ROOT, file).replace(/index\.html$/, '') || '/';
  const page = await ctx.newPage();
  try {
    await page.goto(urlFor(file), { waitUntil: 'load', timeout: 20000 });
    await page.waitForTimeout(400);
    const r = await page.evaluate(READ);
    check(name + ': no date typed as text', !r.typed.length, r.typed.join(', '));
    if (!r.count) { await page.close(); continue; }
    withDates++;
    dated.push(file);
    check(name + ': every date field is dressed (' + r.count + ')', !r.undressed.length, r.undressed.join(', '));
    check(name + ': dates show as 4 Jan 2027', !r.badShow.length, r.badShow.join('; '));
    if (r.ours) {
      const p = await page.evaluate(PROBE);
      check(name + ': an old "4 Jan 2027" holds 2027-01-04', p.old1 === '2027-01-04' && p.show1 === '4 Jan 2027', JSON.stringify([p.old1, p.show1]));
      check(name + ': an old "23/4/2027" holds 2027-04-23', p.old2 === '2027-04-23', p.old2);
      check(name + ': a half-typed year never reaches the tool', p.heard.length === 1 && p.heard[0] === '2028-01-04', JSON.stringify(p.heard));
      check(name + ': leaving a half-typed year puts back the last whole date', p.after === '2028-01-04', p.after);
    }
    // 5. The mask, typed with the keyboard, as a reader types it.
    const unmasked = await page.evaluate(() => [...document.querySelectorAll('.sdate-face, .dpick input[type="text" i], .dpick input:not([type])')]
      .filter(el => !el.hasAttribute('data-date-mask')).map(el => el.id || el.getAttribute('aria-label') || el.outerHTML.slice(0, 80)));
    check(name + ': every typed date is masked (data-date-mask)', !unmasked.length, unmasked.join(', '));
    const at = await page.evaluate(() => {
      const el = [...document.querySelectorAll('input[data-date-mask=""]')].find(e => e.offsetParent && !e.disabled && !e.readOnly);
      if (!el) return null;
      el.setAttribute('data-mask-probe', '');
      el.focus();
      el.setSelectionRange(0, el.value.length);
      return el.value;
    });
    if (at != null) {
      const box = page.locator('[data-mask-probe]');
      check(name + ': a typed date takes the focus as DD/MM/YYYY', /^(DD\/MM\/YYYY|\d\d\/\d\d\/\d{4})$/.test(at), at);
      const seen = [];
      for (const ch of '2x5052027') { await page.keyboard.type(ch); seen.push(await box.inputValue()); }
      const want = ['2D/MM/YYYY', '2D/MM/YYYY', '25/MM/YYYY', '25/0M/YYYY', '25/05/YYYY', '25/05/2YYY', '25/05/20YY', '25/05/202Y', '25/05/2027'];
      check(name + ': typed digit by digit into DD/MM/YYYY', seen.join() === want.join(), seen.join(' | '));
      await box.evaluate(el => el.blur());
      const left = await box.inputValue();
      check(name + ': leaving it shows 25 May 2027', left === '25 May 2027', left);
    }
  } catch (e) {
    check(name + ': loads', false, e.message.split('\n')[0]);
  }
  await page.close();
}

// 6. ON A TOUCH SCREEN A TAP OPENS THE PHONE'S OWN PICKER. On a phone the
//    date field lies over its typing box, so a tap at the box's middle lands
//    on the <input type="date"> (or datetime-local) itself, not on the box
//    that would bring up a keyboard.
const phone = await browser.newContext({ ...pw.devices['Pixel 7'], locale: 'en-US' });
await phone.route('**', route => route.request().url().startsWith(ORIGIN) ? route.continue() : route.abort());
for (const file of dated) {
  const name = relative(ROOT, file).replace(/index\.html$/, '') || '/';
  const page = await phone.newPage();
  try {
    await page.goto(urlFor(file), { waitUntil: 'load', timeout: 20000 });
    await page.waitForTimeout(400);
    const r = await page.evaluate(() => {
      const box = [...document.querySelectorAll('input[data-date-mask]')].find(e => { const b = e.getBoundingClientRect(); return b.width && b.height && b.bottom > 0 && b.top < innerHeight; });
      if (!box) return null;
      const b = box.getBoundingClientRect(), hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
      return { box: box.getAttribute('aria-label') || box.id, hit: hit ? hit.tagName.toLowerCase() + (hit.type ? '[type=' + hit.type + ']' : '') : 'nothing' };
    });
    if (r) check(name + ': on a phone a tap on a date lands on the date picker', /^input\[type=(date|datetime-local)\]$/.test(r.hit), r.box + ' → ' + r.hit);
  } catch (e) {
    check(name + ': loads on a phone', false, e.message.split('\n')[0]);
  }
  await page.close();
}

await browser.close();
server.close();
console.log(`\n${list.length} pages, ${withDates} with date fields. ${pass} passed, ${fail} failed.`);
process.exit(fail ? 1 : 0);
