/* Writes the part pages (components/ and components/<slug>/), the parts on the main page, and this
   tool's lines in sitemap.xml, from the parts themselves (builder/js/parts/), their shapes
   (components/shapes.js), their words (parts-content.mjs) and a new design's defaults (builder/js/state.js).
     node wind-farm-optimiser/_build/pages.mjs            writes what changed
     node wind-farm-optimiser/_build/pages.mjs --check    fails when a page is out of date */
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
import { CATS, svg as icon } from '../builder/js/parts/index.js'; import { fresh } from '../builder/js/state.js';
import * as S from '../components/shapes.js'; import { WORDS } from './parts-content.mjs'; import { place, mark } from './parts-place.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url)), TOOL = path.join(HERE, '..'), ROOT = path.join(TOOL, '..'), CHECK = process.argv.includes('--check'), FE = createRequire(import.meta.url)('../../farm-kit/earthworks.js');
export const EDITED = '2026-12-30', BASE = 'https://tool.adjiebrotots.com/wind-farm-optimiser/';
const cat = JSON.parse(fs.readFileSync(path.join(TOOL, 'turbines.json'))).turbines, esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'), day = new Date(EDITED + 'T00:00:00Z').toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const D = fresh(), at = k => (k === 'tech.type' ? cat.find(t => t.id === D.tech.type).name : k.split('.').reduce((o, q) => o[q], D)), fill = s => s.replace(/\{([\w.]+)\}/g, (m, k) => { const v = at(k); if (v == null) throw new Error('no default for ' + k); return typeof v === 'number' ? v.toLocaleString('en-AU') : v; });
const ALL = CATS.flatMap(c => c.parts.map(p => ({ ...p, cat: c.id }))), of = id => ALL.find(p => p.id === id);
const PERSON = { '@type': 'Person', '@id': 'https://www.adjiebrotots.com/#person', name: 'Adjie Brotosukmono', url: 'https://www.adjiebrotots.com/' };
// The analytics, consent and ads lines are the builder's own
const SNIP = up => { const s = fs.readFileSync(path.join(TOOL, 'builder/index.html'), 'utf8'); return s.slice(s.indexOf('  <!-- Google tag'), s.indexOf('consent.js" defer></script>') + 27).replace('../../consent.js', up + 'consent.js'); };
const ld = o => `<script type="application/ld+json">\n${JSON.stringify({ '@context': 'https://schema.org', ...o }, null, 2)}\n</script>`;

function page({ up, url, title, desc, name, graph, body, part, coffee, back, backWords, script }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
${SNIP(up)}
<!-- Written by wind-farm-optimiser/_build/pages.mjs: change the words in parts-content.mjs, then run it. -->
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="robots" content="index, follow, max-image-preview:large">
<link rel="canonical" href="${url}">
<link rel="sitemap" type="application/xml" href="https://tool.adjiebrotots.com/sitemap.xml">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:site_name" content="Adjie Brotot Tools">
<meta property="og:image" content="https://tool.adjiebrotots.com/og/wind-farm-optimiser.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Wind Farm Site Optimiser, a free tool on Adjie Brotools">
<meta property="og:locale" content="en_AU">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="https://tool.adjiebrotots.com/og/wind-farm-optimiser.jpg">
${graph.map(ld).join('\n')}
<link rel="icon" type="image/svg+xml" href="${up}logos/logo.svg">
<link rel="manifest" href="${up}manifest.webmanifest">
<link rel="apple-touch-icon" href="${up}logos/apple-touch-icon.png">
<script src="${up}pwa.js" defer></script>
<link rel="preload" href="${up}assets/fonts/dm-sans.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${up}fonts.css">
<link rel="stylesheet" href="${up}dark.css">
<link rel="stylesheet" href="${up}light.css">
<link rel="stylesheet" href="${up}shared.css?v=20261227">
<link rel="stylesheet" href="${up}guide-shared.css">
<link rel="stylesheet" href="${up}wind-farm-optimiser/components/components.css">
</head>
<body class="light"${part ? ` data-part="${part}"` : ''}>
<!--email_off--><!-- Cloudflare: show the email address as written, so readers and crawlers see it -->
<script src="${up}theme.js"></script>
<div class="container gd wp${name.cat ? ' wp-' + name.cat : ''}">
  <nav class="gd-top" aria-label="Site">
    <a class="btn-theme btn-back" href="${back}">← ${backWords}</a>
    <div class="gd-top-r">
      <a class="btn-primary gd-open gd-open-top" href="${up}wind-farm-optimiser/builder/">Open Builder</a>
      <button class="btn-theme" id="themeToggle" type="button">🌙 Dark</button>
    </div>
  </nav>

${body}

  <footer>
    <p class="footer-collab">A hobby project, open to collaboration. This tool is free to use. If your organisation could use a custom tool or training, <a href="mailto:hi@adjiebrotots.com?subject=Collaboration">let’s talk</a>. Bugs or questions: <a href="mailto:hi@adjiebrotots.com">hi@adjiebrotots.com</a> 🙂</p>
    <p class="footer-links"><a href="${up}disclaimer/">Disclaimer</a> · <a href="${up}privacy/">Privacy Policy</a> · <a href="https://blog.adjiebrotots.com/">Blog</a> · <span class="footer-updated">Updated <time datetime="${EDITED}">${day}</time></span></p>
    <div class="gd-made">
      <img loading="lazy" src="${up}logos/australian.png" alt="Australian flag" class="gd-flag">
      <div><img loading="lazy" src="${up}logos/gpl.png" alt="GNU GPL"><span>Licensed under <a href="https://www.gnu.org/licenses/gpl-3.0.html" target="_blank" rel="noopener">GNU GPL</a>, free to use, modify, and share with source code disclosed.</span></div>
      <div><img loading="lazy" src="${up}logos/indonesian.png" alt="Indonesian badge"><span>Made in Australia by <a href="https://www.adjiebrotots.com/about/" rel="author">Adjie Brotosukmono</a>, an Indonesian engineer.</span></div>
    </div>
  </footer>
</div>
<script src="${up}dropdown.js" defer></script>
<script src="${up}shared.js?v=20261225" defer></script>
<script src="${up}wind-farm-optimiser/abbr.js" defer></script>
${script}
<!--/email_off-->
<script src="${up}bmc.js" defer></script>
<script data-name="BMC-Widget" data-cfasync="false" src="https://cdnjs.buymeacoffee.com/1.0.0/widget.prod.min.js" data-id="adjiebrotot" data-description="Support me on Buy me a coffee!" data-message="${esc(coffee)}" data-color="#FF813F" data-position="Right" data-x_margin="16" data-y_margin="16"></script>
</body>
</html>
`;
}
const crumbs = (...l) => ({ '@type': 'BreadcrumbList', itemListElement: [['Adjie Brotools', 'https://tool.adjiebrotots.com/'], ['Wind Farm Site Optimiser', BASE], ...l].map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })) });
const tile = (p, up) => `        <li><a class="wp-${p.cat}" href="${up}${p.id}/"><span class="wp-ic">${icon(p)}</span><b>${esc(p.name)}</b></a></li>`;
const COFFEE = { turb: 'One turbine placed. One coffee keeps the next page turning!', grid: 'Power goes out, coffee comes in!', batt: 'Batteries charge on wind. I charge on coffee!', earth: 'Cut, fill, and maybe refill my cup?', site: 'Small parts, big help. So is a coffee!' };

// A pad on an even slope, worked out by the tool's own earthworks: turned both ways, with its side slopes
function soil() {
  const n = v => Math.round(v).toLocaleString('en-AU'), rows = [2, 5, 10].map(s => { const g = x => 100 + s / 100 * x, a = FE.pad(g, 0, 0, 0, FE.DEF), b = FE.pad(g, 0, 0, 90, FE.DEF); return `            <tr><th scope="row">${s}%</th><td data-l="Long side along the slope">${n(a.cut)} m³</td><td data-l="Long side across it">${n(b.cut)} m³</td></tr>`; });
  return `
      <div class="wp-soil">
        <h3>What one pad digs out</h3>
        <div class="gd-table-wrap"><table class="gd-table">
          <thead><tr><th>Slope of the ground</th><th>Long side along the slope</th><th>Long side across it</th></tr></thead>
          <tbody>
${rows.join('\n')}
          </tbody>
        </table></div>
        <p class="gd-sub">A pad of 60 × 40 m with its side slopes, at the level where the cut, once compacted, fills the low side.</p>
      </div>`;
}

const out = {};
for (const p of ALL) {
  const w = WORDS[p.id], P = S.PARTS[p.id]; if (!w || !P) throw new Error('no words or shapes for ' + p.id); const picks = P.pick(cat), o = Object.fromEntries(picks.map(q => [q.id, q.at])), url = `${BASE}components/${p.id}/`, turbine = p.id === 'wind-turbine';
  const drawing = S.svg(P.views(o, cat), { label: 'Outline of the ' + p.name.toLowerCase(), w: turbine ? 430 : 680, h: turbine ? 350 : 400 });
  out[`components/${p.id}/index.html`] = page({
    up: '../../../', url, title: w.seo[0], desc: w.seo[1], name: p, part: p.id, back: '../', backWords: 'All parts', coffee: COFFEE[p.cat], script: `<script type="module" src="../component.js"></script>`,
    graph: [{ '@type': 'WebPage', name: w.seo[0], url, description: w.seo[1], inLanguage: 'en', dateModified: EDITED, isPartOf: { '@type': 'WebApplication', name: 'Wind Farm Site Optimiser', url: BASE }, author: PERSON, publisher: { '@id': PERSON['@id'] } }, crumbs(['Parts', BASE + 'components/'], [p.name, url]), { '@type': 'FAQPage', inLanguage: 'en', mainEntity: w.ask.map(q => ({ '@type': 'Question', name: q[0], acceptedAnswer: { '@type': 'Answer', text: q[1] } })) }],
    body: `  <main>
    <header class="gd-hero wp-hero">
      <h1>${icon(p)}${esc(p.name)}</h1>
      <p class="gd-lead">${esc(w.lead)}</p>
    </header>

    <section class="card gd-sec" id="what" aria-labelledby="what-h">
      <h2 id="what-h">What it is</h2>
      <div class="wp-what">
        <div class="wp-prose">
${w.what.map(t => `          <p>${esc(t)}</p>`).join('\n')}
        </div>
        <aside class="wp-onplan" aria-label="On the plan">
          <span class="wp-l">On the plan</span>
          ${mark(p.id)}
          <p>${esc(w.plan)}</p>
        </aside>
      </div>
      <figure class="wp-fig">
        <div class="wp-frame">${place(p.id, esc(p.name))}</div>
        <figcaption>Where it stands, in green. The turbines are to scale; what stands on the ground is drawn larger.</figcaption>
      </figure>
    </section>

    <section class="card wp-out" id="outline" aria-labelledby="out-h">
      <div>
        <h2 id="out-h">Its outline</h2>
        <div class="wp-pair${turbine ? ' has-curve' : ''}">
          <div class="wp-drawbox" id="wpDraw">${drawing}</div>${turbine ? `\n          <div class="wp-curvebox" id="wpCurve">${S.curve(cat.find(t => t.id === o.type))}<span class="wp-read" id="wpRead" hidden></span></div>` : ''}
        </div>
      </div>
      <div class="wp-get">
        <h2>Take the drawing</h2>
${picks.map(q => `        <label class="wp-field"><span class="wp-l">${esc(q.label)}</span><select data-pick="${q.id}">${q.of.map(v => `<option value="${esc(v[0])}"${v[0] === q.at ? ' selected' : ''}>${esc(v[1])}</option>`).join('')}</select></label>`).join('\n')}${picks.length ? '\n' : ''}        <p class="wp-dims" id="wpDims" aria-live="polite">${esc(P.size(o, cat))}</p>
        <button class="btn-primary" type="button" id="wpDxf">⬇ DXF drawing</button>
        <p class="wp-note" id="wpMsg" role="status">${turbine ? 'Plan and elevations in metres, to insert at 1:1.' : 'In metres, to insert at 1:1.'} Dimensions are typical. Check them against the maker’s own drawing.</p>
      </div>
    </section>

    <section class="card gd-sec" id="set" aria-labelledby="set-h">
      <h2 id="set-h">What you can set</h2>
      <div class="gd-table-wrap"><table class="gd-table wp-set">
        <thead><tr><th>Figure</th><th>Default</th><th>What it does</th></tr></thead>
        <tbody>
${w.set.map(r => `          <tr><th scope="row">${esc(r[0])}</th><td data-l="Default">${esc(fill(r[1]))}</td><td data-l="What it does">${esc(r[2])}</td></tr>`).join('\n')}
        </tbody>
      </table></div>${w.soil ? soil() : ''}
    </section>

    <section class="wp-faq" aria-labelledby="faq-h">
      <h2 id="faq-h">Questions</h2>
${w.ask.map(q => `      <details><summary><h3>${esc(q[0])}</h3></summary><p>${esc(q[1])}</p></details>`).join('\n')}
    </section>

    <section class="wp-more" aria-labelledby="more-h">
      <h2 id="more-h">More parts</h2>
      <ul class="wp-tiles">
${w.more.map(k => tile(of(k), '../')).join('\n')}
      </ul>
    </section>
  </main>`,
  });
}
const lib = ['Wind Farm Parts: Turbines, Pads, Roads, Cable and Batteries as DXF', `${ALL.length} parts of a wind farm, each with what it is, its outline as a free DXF drawing and what can be set: turbines, crane pads, foundations, roads, cable, grid parts and batteries.`];
out['components/index.html'] = page({
  up: '../../', url: BASE + 'components/', title: lib[0], desc: lib[1], name: {}, back: '../', backWords: 'Wind Farm Site Optimiser', coffee: 'Parts are free. The coffee is optional!', script: `<script>document.getElementById('themeToggle').addEventListener('click', function () { document.body.classList.toggle('light'); });</script>`,
  graph: [{ '@type': 'CollectionPage', name: lib[0], url: BASE + 'components/', description: lib[1], inLanguage: 'en', dateModified: EDITED, isPartOf: { '@type': 'WebApplication', name: 'Wind Farm Site Optimiser', url: BASE }, hasPart: ALL.map(p => ({ '@type': 'WebPage', name: p.name, url: `${BASE}components/${p.id}/` })), author: PERSON, publisher: { '@id': PERSON['@id'] } }, crumbs(['Parts', BASE + 'components/'])],
  body: `  <main>
    <header class="gd-hero wp-hero">
      <h1>${icon(of('wind-turbine'))}The parts of a wind farm</h1>
      <p class="gd-lead">The ${ALL.length} parts the builder places, each with what it is, what you can set, and its outline as a DXF drawing.</p>
    </header>

    <section class="card gd-sec wp-lib" aria-label="All parts">
${CATS.map(c => `      <h2>${esc(c.name)}</h2>\n      <ul class="wp-tiles">\n${c.parts.map(p => tile({ ...p, cat: c.id }, '')).join('\n')}\n      </ul>`).join('\n')}
    </section>
  </main>`,
});

/* ── Written, or compared ── */
let stale = 0; const put = (f, s) => { const at = path.join(TOOL, f); if (fs.existsSync(at) && fs.readFileSync(at, 'utf8') === s) return; if (CHECK) { stale++; console.log('out of date: wind-farm-optimiser/' + f); return; } fs.mkdirSync(path.dirname(at), { recursive: true }); fs.writeFileSync(at, s); console.log('wrote ' + f); };
for (const f in out) put(f, out[f]);
const main = path.join(TOOL, 'index.html'); if (fs.existsSync(main)) put('index.html', fs.readFileSync(main, 'utf8').replace(/All \d+ parts →/, `All ${ALL.length} parts →`).replace(/<!-- parts:start -->[\s\S]*?<!-- parts:end -->/, `<!-- parts:start -->\n      <ul class="wfl-parts">\n${ALL.map(p => `        <li><a class="is-${p.cat}" href="components/${p.id}/"><span class="wfl-ic">${icon(p)}</span><b>${esc(p.name)}</b></a></li>`).join('\n')}\n      </ul>\n      <!-- parts:end -->`));
const urls = [['', '0.8'], ['builder/', '0.7'], ['guides/', '0.7'], ['ai/', '0.5'], ['components/', '0.7'], ...ALL.map(p => [`components/${p.id}/`, '0.6'])], SM = path.join(ROOT, 'sitemap.xml'), START = '  <!-- wind-farm-optimiser:start (written by wind-farm-optimiser/_build/pages.mjs) -->', END = '  <!-- wind-farm-optimiser:end -->'; let sm = fs.readFileSync(SM, 'utf8');
const want = `${START}\n${urls.map(([u, pr]) => `  <url>\n    <loc>${BASE}${u}</loc>\n    <lastmod>${EDITED}</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>${pr}</priority>\n  </url>`).join('\n')}\n${END}`, i0 = sm.indexOf(START);
if (i0 >= 0) sm = sm.slice(0, i0) + want + sm.slice(sm.indexOf(END) + END.length);
else { const re = /  <url>\s*<loc>https:\/\/tool\.adjiebrotots\.com\/([^<]*)<\/loc>/g; let q, i = -1; while ((q = re.exec(sm))) if (q[1] > 'wind-farm-optimiser/') { i = q.index; break; } if (i < 0) i = sm.indexOf('</urlset>'); sm = sm.slice(0, i) + want + '\n' + sm.slice(i); }
if (sm !== fs.readFileSync(SM, 'utf8')) { if (CHECK) { stale++; console.log('out of date: sitemap.xml'); } else { fs.writeFileSync(SM, sm); console.log('wrote sitemap.xml'); } }
if (CHECK && stale) process.exit(1);
