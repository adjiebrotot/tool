// Formulas: every .gd-eq on the guides and learning pages.
//
// A formula box (.gd-eq) holds an optional name, the formula in LaTeX between \[ and \] and an
// optional note (<small>); a .gd-where list under it names every symbol, with inline maths
// between \( and \). guide-tex.js draws them with KaTeX. This holds every page that has one to
// "Formulas" in _ref/design-reference.md:
//
//   Q1. PURE LATEX. No <var>, <sub>, <sup>, .gd-frac or .gd-sum inside a formula or its symbol
//       list, and no Unicode stand-in for a command inside the LaTeX (× ÷ − √ Σ ² ≤ … or a Greek
//       letter: \times, \frac, -, \sqrt{}, \sum, ^2, \le, \alpha).
//   Q2. A BIG OPERATOR SAYS WHAT IT RUNS OVER. \sum, \prod, \max and \min over a set carry a
//       subscript (\sum_{i=1}^{n}, \sum_{k}); \sqrt takes its argument in braces.
//   Q3. EVERY SYMBOL IS DEFINED. Each letter a formula uses (by its base letter) is named in a
//       .gd-where list of the same section, in the formula's own name or note, or is what a
//       formula of the section sets (left of its =); indices bound under a \sum or \prod count
//       as named.
//   Q4. KATEX DRAWS IT. Loaded in headless Chromium (KaTeX from its CDN), no formula is left as a
//       KaTeX error or as raw LaTeX.
//   Q5. THE COLUMNS LINE UP. At 1280 px, in each .gd-eqs every formula starts at the same x, and
//       every note too, at least 1.5em clear of the widest formula.
//
// Run: node _ref/eq-check.mjs [tool ...]   (no tool: every page with a .gd-eq)
//      STATIC=1 skips Q4 and Q5 (no browser, no network)
import { readdirSync, statSync, readFileSync, createReadStream, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative, extname, normalize } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const TOOLS = process.argv.slice(2).map(t => t.replace(/\/+$/, ''));
const SKIP = new Set(['node_modules', '_ref', 'logos', 'assets', '_audit', 'audit', 'embed', 'legacy']);

function pages(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name.startsWith('.') || name.startsWith('_') || SKIP.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) pages(p, out);
    else if (name === 'index.html') out.push(p);
  }
  return out;
}
const list = pages(ROOT).map(f => relative(ROOT, f).split('\\').join('/')).filter(rel => {
  if (TOOLS.length && !TOOLS.some(t => rel.startsWith(t + '/'))) return false;
  return /class="gd-eq"/.test(readFileSync(join(ROOT, rel), 'utf8'));
}).sort();

let pass = 0, fail = 0;
const out = [];
const check = (page, name, ok, detail) => {
  if (!ok) out.push('✗ FAIL  ' + page + '  ' + name + (detail ? '  · ' + detail : ''));
  ok ? pass++ : fail++;
};

const decode = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const strip = s => s.replace(/<[^>]+>/g, '');
// The maths in a piece of HTML: [display?, tex]
const maths = html => [...decode(strip(html)).matchAll(/\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)/g)].map(m => m[1] != null ? m[1] : m[2]);

const UNICODE = /[\u0300-\u036fℓ×÷−–√∑∏Σ²³¹⁰≤≥≈≠±·…∞⌊⌋⌈⌉→∈′α-ωΑ-Ω]/u;
const NAMED = /\\(?:text|textbf|textit|operatorname|mathrm|mathsf|mathtt|mbox)\s*\{(?:[^{}]|\{[^{}]*\})*\}/g;
const GREEK = 'alpha|beta|gamma|delta|epsilon|varepsilon|zeta|eta|theta|vartheta|iota|kappa|lambda|mu|nu|xi|pi|rho|varrho|sigma|tau|upsilon|phi|varphi|chi|psi|omega|Gamma|Delta|Theta|Lambda|Xi|Pi|Sigma|Phi|Psi|Omega';
// Base letters a piece of LaTeX uses outside \text{} (a bare \pi is the number), superscripts' and subscripts' own content kept
// apart: only the symbols themselves, not the indices they carry.
function symbols(tex) {
  let s = tex.replace(NAMED, ' ').replace(/\\(?:begin|end)\s*\{[^{}]*\}/g, ' ').replace(/\\pi(?![A-Za-z])(?!\s*_)/g, ' ').replace(/\\(?:mathit|mathbf|boldsymbol)\s*\{([^{}]*)\}/g, ' @$1@ ');
  // drop sub/superscripts (indices and powers)
  for (let i = 0; i < 4; i++) s = s.replace(/[_^]\s*\{[^{}]*\}/g, ' ').replace(/[_^]\s*(\\[A-Za-z]+|[A-Za-z0-9])/g, ' ');
  const found = new Set();
  for (const m of s.matchAll(new RegExp('@([^@]+)@|\\\\(' + GREEK + ')(?![A-Za-z])|\\\\[A-Za-z]+|([A-Za-z])', 'g'))) {
    if (m[1]) found.add(m[1]); else if (m[2]) found.add('\\' + m[2]); else if (m[3]) found.add(m[3]);
  }
  return found;
}
function bound(tex) {
  const b = new Set();
  for (const m of tex.matchAll(/\\(?:sum|prod|max|min|bigcup|bigcap)\s*_\s*\{([^{}]*)\}/g))
    for (const v of m[1].matchAll(/([A-Za-z])\s*(?:=|\\in)/g)) b.add(v[1]);
  for (const m of tex.matchAll(/\\(?:sum|prod)\s*_\s*([A-Za-z])/g)) b.add(m[1]);
  return b;
}

for (const rel of list) {
  const html = readFileSync(join(ROOT, rel), 'utf8');
  // Q1: no HTML maths inside a formula or its list
  const eqs = [...html.matchAll(/<div class="gd-eq">((?:(?!<\/div>)[\s\S])*)<\/div>/g)].map(m => m[1]);
  const wheres = [...html.matchAll(/<ul class="gd-where">([\s\S]*?)<\/ul>/g)].map(m => m[1]);
  const htmlMath = [...eqs, ...wheres].filter(h => /<(?:var|sub|sup)\b|gd-frac|gd-sum/.test(h));
  check(rel, 'Q1 written in LaTeX, not HTML', !htmlMath.length, htmlMath.slice(0, 2).map(h => strip(h).slice(0, 70)).join(' | '));
  const texes = [...eqs, ...wheres].flatMap(maths);
  const uni = texes.filter(t => UNICODE.test(t));
  check(rel, 'Q1 no Unicode stand-in for a LaTeX command', !uni.length, uni.slice(0, 3).join(' | '));
  const noDisplay = eqs.filter(h => !/\\\[[\s\S]+\\\]/.test(decode(h)));
  check(rel, 'Q1 each .gd-eq has its formula between \\[ \\]', !noDisplay.length, noDisplay.slice(0, 2).map(h => strip(h).slice(0, 70)).join(' | '));
  // Q2: big operators with limits, \sqrt with braces
  const bare = texes.filter(t => /\\(?:sum|prod)(?![A-Za-z])(?!\s*_)/.test(t) || /\\sqrt(?![A-Za-z])(?!\s*[[{])/.test(t));
  check(rel, 'Q2 \\sum and \\prod say what they run over, \\sqrt takes braces', !bare.length, bare.slice(0, 3).join(' | '));
  // Q3: symbols defined, section by section
  const sections = html.split(/<(?=section\b|h2\b|div class="gd-part")/);
  const undefinedSyms = [];
  for (const sec of sections) {
    const sEqs = [...sec.matchAll(/<div class="gd-eq">((?:(?!<\/div>)[\s\S])*)<\/div>/g)].map(m => m[1]);
    if (!sEqs.length) continue;
    const defined = new Set();
    for (const w of sec.matchAll(/<ul class="gd-where">([\s\S]*?)<\/ul>/g))
      for (const li of w[1].split(/<li\b/)) for (const t of maths(li)) symbols(t).forEach(x => defined.add(x));
    // What a formula sets (left of its first = or \le) is named by the formula itself, for the
    // whole section.
    for (const e of sEqs) {
      const disp = (decode(strip(e)).match(/\\\[([\s\S]+?)\\\]/) || [, ''])[1];
      for (const part of disp.split(/\\quad|\\qquad|\\\\/)) {
        const lhs = part.split(/=|\\le\b|\\ge\b|\\in\b|\\leftarrow|\\approx/)[0];
        if (lhs !== part) symbols(lhs).forEach(x => defined.add(x));
      }
    }
    for (const e of sEqs) {
      const note = (e.match(/<small>([\s\S]*?)<\/small>/) || [, ''])[1];
      const label = (e.match(/<span class="gd-eq-l">([\s\S]*?)<\/span>/) || [, ''])[1];
      const local = new Set();
      maths(note).forEach(t => { symbols(t).forEach(x => local.add(x)); });
      maths(label).forEach(t => symbols(t).forEach(x => local.add(x)));
      const disp = (decode(strip(e)).match(/\\\[([\s\S]+?)\\\]/) || [, ''])[1];
      const b = bound(disp);
      for (const s of symbols(disp)) {
        if (b.has(s) || defined.has(s) || local.has(s) || s === 'e') continue;
        undefinedSyms.push(s + ' in ' + disp.trim().slice(0, 50));
      }
    }
  }
  check(rel, 'Q3 every symbol is named in a .gd-where list of its section', !undefinedSyms.length, undefinedSyms.slice(0, 6).join(' | '));
}

if (!process.env.STATIC && list.length) {
  const pw = (await import('/opt/node22/lib/node_modules/playwright/index.js')).default;
  const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };
  const server = createServer((req, res) => {
    const r = normalize(decodeURIComponent(req.url.split('?')[0].split('#')[0])).replace(/^(\.\.[/\\])+/, '');
    let file = join(ROOT, r);
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    if (!file.startsWith(ROOT) || !existsSync(file)) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
    createReadStream(file).pipe(res);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const ORIGIN = 'http://127.0.0.1:' + server.address().port;
  const browser = await pw.chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  // Only the page itself and KaTeX: no ads, analytics or the live tool's frame.
  await ctx.route('**', route => {
    const url = route.request().url();
    if (url.startsWith(ORIGIN) && !/scenes\.js|guide-live\.js/.test(url)) return route.continue();
    if (url.startsWith('https://cdn.jsdelivr.net/npm/katex@')) return route.continue();
    return route.abort();
  });
  for (const rel of list) {
    const p = await ctx.newPage();
    await p.goto(ORIGIN + '/' + rel, { waitUntil: 'load' });
    await p.evaluate(() => document.fonts.ready);
    const r = await p.evaluate(() => {
      const res = { katex: !!window.katex, errors: [], raw: [], misaligned: [] };
      document.querySelectorAll('.gd-eq .katex-error, .gd-where .katex-error').forEach(e => res.errors.push(e.getAttribute('title') || e.textContent));
      document.querySelectorAll('.gd-eq, .gd-where').forEach(e => { if (/\\\[|\\\(/.test(e.textContent)) res.raw.push(e.textContent.trim().slice(0, 60)); });
      document.querySelectorAll('.gd-eqs').forEach(g => {
        if (!g.offsetParent) return;
        const m = [...g.querySelectorAll(':scope > .gd-eq > .gd-eq-m')].map(e => e.getBoundingClientRect());
        const s = [...g.querySelectorAll(':scope > .gd-eq > small')].map(e => e.getBoundingClientRect().left + parseFloat(getComputedStyle(e).paddingLeft));
        const mx = new Set(m.map(b => Math.round(b.left))), sx = new Set(s.map(Math.round));
        const right = Math.max(...m.map(b => b.right));
        const em = parseFloat(getComputedStyle(g.querySelector('.gd-eq')).fontSize);
        if (mx.size > 1 || sx.size > 1 || (s.length && Math.min(...s) - right < 1.5 * em))
          res.misaligned.push(g.textContent.trim().slice(0, 50));
      });
      return res;
    });
    check(rel, 'Q4 KaTeX loaded', r.katex, 'no window.katex (offline?)');
    check(rel, 'Q4 every formula drawn without a KaTeX error', !r.errors.length && !r.raw.length, [...r.errors, ...r.raw].slice(0, 3).join(' | '));
    check(rel, 'Q5 formulas and notes line up in each .gd-eqs', !r.misaligned.length, r.misaligned.slice(0, 3).join(' | '));
    await p.close();
  }
  await browser.close();
  server.close();
}

out.forEach(l => console.log(l));
console.log(`\n${list.length} page(s) · ${pass} passed · ${fail} failed`);
process.exit(fail ? 1 : 0);
