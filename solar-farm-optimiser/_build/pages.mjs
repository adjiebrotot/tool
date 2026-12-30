/* Writes the part pages: components/index.html and components/<slug>/index.html, from the builder's own parts
 * (builder/js/parts/), their outlines (components/outline.js), where they stand (scenes.mjs) and the words
 * (parts-words.mjs).
 *   node solar-farm-optimiser/_build/pages.mjs           write them
 *   node solar-farm-optimiser/_build/pages.mjs --check   write nothing; fail if one is out of date */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'; import { dirname, join } from 'node:path'; import { fileURLToPath } from 'node:url';
import { PARTS, GROUPS } from '../builder/js/parts/index.js'; import { icon } from '../../farm-kit/icons.js'; import { PICKS, drawingOf, sizeText, picture } from '../components/outline.js';
import { WORDS } from './parts-words.mjs'; import { planOf, placeOf } from './scenes.mjs'; import { HOME, SITE, TOOL, DATE, PERSON, GLYPH, esc, ld, crumbs, faqLd, head, top, foot } from './shell.mjs';
const DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'components'), CHECK = process.argv.includes('--check'); let stale = 0;
/* title for search, and the note beside the coffee button */
const META = {
  track: ['Solar tracker table: size, row spacing and DXF', 'This page follows the sun. I follow the coffee.'], fixed: ['Fixed tilt solar table: tilt, spacing and DXF', 'No moving parts, apart from the coffee cup.'], ew: ['East-west solar table: layout, output and DXF', 'East side for the morning coffee, west side for the next one.'],
  block: ['Block of solar tables: rows, spacing and DXF', 'Buy a block of tables? A coffee is cheaper.'], station: ['Central inverter station: size, spacing and DXF', '5 MW out, one coffee in.'], string: ['String inverter: tables per inverter and DXF', 'Many small inverters, one small coffee.'],
  transformer: ['Solar farm transformer station: size and DXF', 'Steps 800 V up to 33 kV. Coffee does the same for me.'], battery: ['Battery at an inverter station: size and DXF', 'My battery runs on coffee. Round trip efficiency unknown.'], yard: ['Battery yard at the grid connection: size and DXF', '100 MWh stored here. Mine empties by 3 pm.'],
  grid: ['Solar farm grid connection: pad, limit and DXF', 'Connected to the grid and to the kettle.'], switching: ['Solar farm switching station: when to use one, DXF', 'All circuits meet here. So do coffee drinkers.'], cable: ['Solar farm medium voltage cable: sizes and routes', '12 km of cable, one short coffee break.'],
  road: ['Solar farm access road: width, spacing and DXF', 'Long road, short black.'], fence: ['Solar farm security fence: setback, gate and DXF', 'The gate is open for coffee.'], weather: ['Solar farm weather station: plot, sensors and DXF', 'Forecast: sunny, with a chance of coffee.']
};
const tile = (p, up) => `<li class="sfp-g-${p.group}"><a href="${up}${p.page}/">${icon(p.kind)}<span>${esc(p.name)}</span></a></li>`;
const OG = 'og/solar-farm-optimiser.jpg';
function write(rel, html) { const f = join(DIR, rel, 'index.html'), old = existsSync(f) ? readFileSync(f, 'utf8') : ''; if (old === html) return; if (CHECK) { console.log('out of date: solar-farm-optimiser/components/' + rel); stale++; return; } mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, html); console.log('wrote solar-farm-optimiser/components/' + (rel ? rel + '/' : '') + 'index.html'); }

for (const p of PARTS) {
  const w = WORDS[p.kind], [title, bmc] = META[p.kind], up = '../../../', url = `${HOME}components/${p.page}/`, [label, opts] = PICKS[p.kind], o = drawingOf(p.kind), pic = picture(o), i = PARTS.indexOf(p), more = [...PARTS.slice(i + 1), ...PARTS.slice(0, i)].slice(0, 6), low = p.name.toLowerCase(), svg = `<svg class="sfp-draw" viewBox="0 0 ${pic.w} ${pic.h}" role="img" aria-label="Outline of the ${esc(low)}, ${esc(o.pick)}">${pic.inner}</svg>`;
  const data = [ld({ '@type': 'TechArticle', '@id': url + '#part', name: `${p.name} in a solar farm`, headline: title, description: w.lead, url, inLanguage: 'en', isAccessibleForFree: true, datePublished: DATE, dateModified: DATE, image: SITE + OG, isPartOf: { '@type': 'WebApplication', name: TOOL, url: HOME }, author: PERSON, publisher: { '@id': PERSON['@id'] } }), crumbs([['Parts', HOME + 'components/'], [p.name, url]]), faqLd(w.faq)].join('\n');
  write(p.page, head({ up, title, desc: w.lead, url, data, css: [`${up}guide-shared.css`, `${up}substation-designer/components/components.css`, '../parts.css'] }) + `<div class="container gd cmp sfp">
${top('../', 'All parts', '../../builder/')}
  <main>
    <header class="gd-hero cmp-hero">
      <h1>${GLYPH}${esc(p.name)}</h1>
      <p class="gd-lead">${esc(w.lead)}</p>
    </header>

    <section class="card gd-sec" id="what" aria-labelledby="what-h">
      <h2 id="what-h">What it is</h2>
      <div class="cmp-what">
        <div class="cmp-prose">
${w.what.map(t => `          <p>${esc(t)}</p>`).join('\n')}
        </div>
        <aside class="cmp-sld" aria-label="On the plan">
          <span class="cmp-l">On the plan</span>
          ${planOf(p.kind)}
          <p>${esc(w.plan)}</p>
        </aside>
      </div>
      <figure class="cmp-place">
        <div class="cmp-scroll" tabindex="0">${placeOf(p.kind, esc(w.place))}</div>
        <figcaption>${esc(w.place)}.</figcaption>
      </figure>
    </section>

    <section class="card cmp-get sfp-get" id="outline" aria-label="Its outline and the file">
      <div class="sfp-out">
        <h2>Its outline</h2>
        <div class="cmp-scroll" id="partSheet" tabindex="0">${svg}</div>
      </div>
      <div class="cmp-panel">
        <h2>Take the drawing</h2>
        <label class="cmp-field"><span class="cmp-l">${esc(label)}</span><select id="partPick">${opts.map(([v, n], j) => `<option value="${v}"${j ? '' : ' selected'}>${esc(n)}</option>`).join('')}</select></label>
        <p class="cmp-dims" id="partSize" aria-live="polite">${esc(sizeText(o))}</p>
        <div class="cmp-btns"><button class="btn-primary" type="button" id="partDxf">⬇ DXF drawing</button></div>
        <p class="cmp-note">Plan and elevations in metres, to insert at 1:1. Dimensions are typical. Check them against the maker’s own drawing.</p>
      </div>
    </section>

    <section class="card gd-sec" id="settings" aria-labelledby="set-h">
      <h2 id="set-h">What you can set</h2>
      <div class="gd-table-wrap cmp-scroll"><table class="gd-table cmp-params"><thead><tr><th scope="col">Figure</th><th scope="col">Default</th><th scope="col">What it does</th></tr></thead><tbody>
${w.set.map(([a, b, c]) => `<tr><th scope="row">${esc(a)}</th><td data-l="Default">${esc(b)}</td><td data-l="What it does">${esc(c)}</td></tr>`).join('\n')}
      </tbody></table></div>
    </section>

    <section class="card gd-sec cmp-faq" id="questions" aria-labelledby="faq-h">
      <h2 id="faq-h">Questions</h2>
${w.faq.map(([q, a]) => `      <details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('\n')}
    </section>

    <section class="card gd-sec" aria-labelledby="more-h">
      <h2 id="more-h">More parts</h2>
      <ul class="sfp-tiles sfp-more">
${more.map(q => tile(q, '../')).join('\n')}
      </ul>
      <p class="cmp-all"><a href="../">All ${PARTS.length} parts</a></p>
    </section>
  </main>
` + foot({ up, abbr: '../../abbr.js', bmc, more: `<script type="application/json" id="partData">${JSON.stringify({ kind: p.kind, name: p.name, slug: p.page })}</script>\n<script type="module" src="../part.js"></script>` }));
}
{
  const up = '../../', url = HOME + 'components/', lead = `The ${PARTS.length} parts of a solar farm that the builder places: what each one does, its size, what it costs in the tool and an outline to download as DXF.`, title = 'Parts of a solar farm: sizes, spacing and free DXF';
  const data = [ld({ '@type': 'CollectionPage', name: 'Parts of a solar farm', url, description: lead, inLanguage: 'en', dateModified: DATE, isPartOf: { '@type': 'WebApplication', name: TOOL, url: HOME }, hasPart: PARTS.map(p => ({ '@type': 'TechArticle', name: p.name, url: `${url}${p.page}/` })), author: PERSON, publisher: { '@id': PERSON['@id'] } }), crumbs([['Parts', url]])].join('\n');
  write('', head({ up, title, desc: lead, url, type: 'website', data, css: [`${up}guide-shared.css`, `${up}substation-designer/components/components.css`, 'parts.css'] }) + `<div class="container gd cmp sfp">
${top('../', TOOL, '../builder/')}
  <main>
    <header class="gd-hero cmp-hero">
      <h1>${GLYPH}Parts of a solar farm</h1>
      <p class="gd-lead">${esc(lead)}</p>
    </header>
    <section class="card gd-sec cmp-lib" aria-label="Parts">
${GROUPS.map(g => `      <h2 id="${g.key}">${esc(g.name)}</h2>
      <ul class="sfp-tiles">
${PARTS.filter(p => p.group === g.key).map(p => tile(p, '')).join('\n')}
      </ul>`).join('\n')}
    </section>
  </main>
` + foot({ up, abbr: '../abbr.js', bmc: 'All the parts of a solar farm. The coffee is sold separately.' }));
}
/* ── The sitemap: every page of the tool in one block, where the paths sort (home first, then by path) ── */
{
  const at = join(dirname(fileURLToPath(import.meta.url)), '../../sitemap.xml'), was = readFileSync(at, 'utf8'), START = '  <!-- solar-farm-optimiser:start (written by solar-farm-optimiser/_build/pages.mjs) -->', END = '  <!-- solar-farm-optimiser:end -->';
  const urls = [['', 0.8], ['builder/', 0.7], ['guides/', 0.7], ['ai/', 0.6], ['components/', 0.7], ...PARTS.map(p => [`components/${p.page}/`, 0.6])];
  const block = `${START}\n${urls.map(([u, r]) => `  <url>\n    <loc>${HOME}${u}</loc>\n    <lastmod>${DATE}</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>${r}</priority>\n  </url>`).join('\n')}\n${END}`;
  let now = was; const i = was.indexOf(START), next = was.indexOf('  <!-- substation-designer:start'); if (i < 0 && next < 0) throw new Error('no place for solar-farm-optimiser in sitemap.xml');
  now = i >= 0 ? was.slice(0, i) + block + was.slice(was.indexOf(END) + END.length) : was.slice(0, next) + block + '\n' + was.slice(next);
  if (now !== was) { if (CHECK) { console.log('out of date: sitemap.xml'); stale++; } else { writeFileSync(at, now); console.log('wrote sitemap.xml'); } }
}
if (CHECK && !stale) console.log('part pages up to date'); process.exit(stale ? 1 : 0);
