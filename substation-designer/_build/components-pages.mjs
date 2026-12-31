/* Writes the component pages: substation-designer/components/ (the library) and
   components/<slug>/ (one piece, its picture, drawing, sizes and downloads), and the count of
   models on the Designer's landing page and in its guide, from
   components-list.mjs (what each page offers), components-content.mjs (its words) and
   components.json (what components-assets.mjs measured in the builder).

     node substation-designer/_build/components-pages.mjs           write the pages and the sitemap entries
     node substation-designer/_build/components-pages.mjs --check   write nothing; fail if a page is out of date

   Re-run after changing any of the three, then node _ref/hreflang.mjs (the sitemap). */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { COMPONENTS, fileBase } from './components-list.mjs';
import { CONTENT } from './components-content.mjs';
import { REVIEW } from '../builder/js/interfaces.js';
import { CLASSES } from '../builder/js/classes.js';
import { CONTENT as GUIDES } from './guide-content.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TOOL = path.join(HERE, '..');
const ROOT = path.join(TOOL, '..');
const SITE = 'https://tool.adjiebrotots.com';
const BASE = `${SITE}/substation-designer/`;
const DATE = '2026-12-22', EDITED = '2026-12-30', BUILDER_EDITED = '2026-12-31', GUIDE_EDITED = '2026-12-31', GUIDES_EDITED = '2026-12-27';   // first out, last changed; the guide's own last change, and the how-to guides' (EDITED in guide-pages.mjs)
const EDITED_WORDS = new Date(EDITED + 'T00:00:00Z').toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
// The width and height a .webp states in its header, for og:image
function webpSize(f) {
  const b = fs.readFileSync(f), kind = b.toString('latin1', 12, 16);
  if (kind === 'VP8X') return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
  if (kind === 'VP8L') { const n = b.readUInt32LE(21); return [(n & 0x3fff) + 1, ((n >> 14) & 0x3fff) + 1]; }
  return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
}
const CHECK = process.argv.includes('--check');
const DATA = JSON.parse(fs.readFileSync(path.join(HERE, 'components.json'), 'utf8'));
const PLACE = JSON.parse(fs.readFileSync(path.join(HERE, 'components-place.json'), 'utf8'));
// The models' licence (the tool's code stays GNU GPL): free with credit for non-commercial
// work, and a commercial licence for the asking, at no cost
const CCBYNC = 'https://creativecommons.org/licenses/by-nc/4.0/';
const LICENCE_HTML = `Free under <a href="${CCBYNC}" rel="license noopener" target="_blank">CC BY-NC 4.0</a>: use them in non-commercial work with credit to adjiebrotot. For commercial work, ask for a commercial licence at <a href="mailto:hi@adjiebrotots.com?subject=Commercial%20licence%20for%20substation%20CAD%20models">hi@adjiebrotots.com</a>; it is free.`;
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const AUTHOR = { '@type': 'Person', '@id': 'https://www.adjiebrotots.com/#person', name: 'Adjie Brotosukmono', url: 'https://www.adjiebrotots.com/' };
const GLYPH = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true" focusable="false" class="tool-glyph" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path stroke="var(--accent)" d="M3 20h18M5 20V9h14v11M5 9l3-4h8l3 4"/><path stroke="var(--accent2)" d="M9 20v-6h6v6M12 9v5"/></svg>';
const GROUPS = ['Switchgear', 'Instrument transformers', 'Protection and line', 'Busbar', 'Structures', 'Transformers and reactive plant', 'Site and buildings'];
const num = v => (Math.round(v * 100) / 100).toLocaleString('en-AU', { maximumFractionDigits: 2 });
const lower = s => (/^[A-Z]{2}/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));   // (CVT and CCTV stay)
const art = s => (/^[aeiou]/i.test(s) ? 'an ' : 'a ') + s;
const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
// What the elevation's callouts call a piece (components-place.mjs NAME), to leave its own out
const NAME_OF = { cb: 'Circuit breaker', cbdt: 'Dead tank breaker', hyb: 'Hybrid module', ds: 'Disconnector', es: 'Earthing switch', ct: 'Current transformer', vt: 'Voltage transformer', cvt: 'CVT', sa: 'Surge arrester', lt: 'Line trap', pi: 'Post insulator', cse: 'Cable sealing end', gab: 'Gas-to-air bushings', gantry: 'Gantry', tx: 'Power transformer', tx3: 'Three-winding transformer', pst: 'Phase-shifting transformer', reactor: 'Shunt reactor', capbank: 'Capacitor bank', hfilter: 'Harmonic filter bank', ner: 'Neutral earthing resistor', aux: 'Auxiliary transformer', bld: 'Control building', kiosk: 'Marshalling kiosk', fw: 'Fire wall', mast: 'Lightning mast', dg: 'Diesel generator' };
NAME_OF.nwall = 'Noise wall';
NAME_OF.statcom = 'STATCOM';
NAME_OF.syncon = 'Synchronous condenser';
// A line under the single line diagram symbol, per type
const SLD_WORDS = {
  cb: 'The IEC 60617 circuit breaker, tagged Q0 in its bay.', cbdt: 'The same IEC 60617 circuit breaker as a live tank one, tagged Q0.',
  hyb: 'The devices it holds, each with its own IEC 60617 symbol and tag, inside a dash-dot line. The key shows the breaker alone.',
  ds: 'The IEC 60617 disconnector, tagged Q1, Q2 or Q9 by where it stands.', es: 'The IEC 60617 earthing switch to earth, tagged Q8.',
  ct: 'The IEC 60617 current transformer on the line, tagged T1.', vt: 'The IEC 60617 voltage transformer to earth, tagged T5.',
  cvt: 'The capacitor voltage transformer to earth, tagged T5.', sa: 'The IEC 60617 surge arrester to earth, tagged F1.',
  lt: 'The line trap in series with the line, tagged L1.', cse: 'The cable sealing end where the cable starts, tagged X1.',
  gab: 'The busduct from the panel and the bushing at its end, tagged GAB1. The line goes on as an arrow.',
  gantry: 'No symbol of its own: the line it holds leaves the bay as an arrow.',
  tx: 'Two windings, with the vector group beside them, tagged TR1.',
  tx3: 'Three windings, the LV beside the other two, with the three ratings, tagged TR1.', reactor: 'The shunt reactor to earth, tagged R1.',
  hfilter: 'The filter\'s capacitor, reactor and resistor as its type connects them, tagged Z1.',
  pst: 'Two windings in line with an arrow through both and φ, its ends marked S and L, tagged PST1.',
  syncon: 'The step-up transformer, the generator breaker and the machine, a circle with MS over a sine, tagged SC1.',
  capbank: 'The capacitor bank to earth, tagged C1.', ner: 'The resistor from the neutral to earth, tagged NER1.',
  aux: 'The auxiliary transformer off the lower voltage busbar, tagged AT1.',
  statcom: 'The coupling transformer, the reactor and the IEC 60617 converter with its capacitor, tagged STC1.',
};

/* ---- Shared page parts --------------------------------------------------------------------- */
function head({ title, desc, url, up, ogTitle, image, imageAlt, ld, extra = '' }) {
  const [iw, ih] = webpSize(path.join(ROOT, image.slice(SITE.length)));
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <!-- Written by substation-designer/_build/components-pages.mjs: change the generator or its data, then run it. -->
  <!-- Google tag (gtag.js) -->
  <script async src="https://www.googletagmanager.com/gtag/js?id=G-VYTV157ST0"></script>
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    // Analytics cookies wait for a yes in the EEA, the UK and Switzerland (asked by consent.js); ads there are non-personalised until Google's consent message says otherwise.
    gtag('consent', 'default', {analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', region: ['AT','BE','BG','HR','CY','CZ','DK','EE','FI','FR','DE','GR','HU','IE','IT','LV','LT','LU','MT','NL','PL','PT','RO','SK','SI','ES','SE','IS','LI','NO','GB','CH']});
    gtag('consent', 'default', {analytics_storage: 'granted', ad_storage: 'granted', ad_user_data: 'granted', ad_personalization: 'granted'});
    try { var abtConsent = localStorage.getItem('abt-consent'); if (abtConsent) gtag('consent', 'update', {analytics_storage: abtConsent}); } catch (e) {}
    gtag('js', new Date());
    gtag('config', 'G-VYTV157ST0');
  </script>
  <!-- Google AdSense -->
  <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-8730116101825381"
       crossorigin="anonymous"></script>
  <script src="${up}consent.js" defer></script>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="robots" content="index, follow, max-image-preview:large">
<link rel="canonical" href="${url}">
<link rel="sitemap" type="application/xml" href="${SITE}/sitemap.xml">
<meta property="og:type" content="article">
<meta property="og:title" content="${esc(ogTitle)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:site_name" content="Adjie Brotot Tools">
<meta property="og:locale" content="en_AU">
<meta property="og:image" content="${image}">
<meta property="og:image:width" content="${iw}">
<meta property="og:image:height" content="${ih}">
<meta property="og:image:alt" content="${esc(imageAlt)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(ogTitle)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${image}">
${ld.map(o => `<script type="application/ld+json">\n${JSON.stringify(o, null, 2)}\n</script>`).join('\n')}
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
<link rel="stylesheet" href="${up}substation-designer/components/components.css">
${extra}</head>`;
}

function foot(up, scripts = '', models = false) {
  return `  <footer>
    <p class="footer-collab">A hobby project, open to collaboration. This tool is free to use. If your organisation could use a custom tool or training, <a href="mailto:hi@adjiebrotots.com?subject=Collaboration">let’s talk</a>. Bugs or questions: <a href="mailto:hi@adjiebrotots.com">hi@adjiebrotots.com</a> 🙂</p>
    <p class="footer-links"><a href="${up}disclaimer/">Disclaimer</a> · <a href="${up}privacy/">Privacy Policy</a> · <a href="https://blog.adjiebrotots.com/">Blog</a> · <span class="footer-updated">Updated <time datetime="${EDITED}">${EDITED_WORDS}</time></span></p>
    <div class="gd-made">
      <img loading="lazy" src="${up}logos/australian.png" alt="Australian flag" class="gd-flag">
      <div><img loading="lazy" src="${up}logos/gpl.png" alt="GNU GPL"><span>${models ? `The tool's code is licensed under <a href="https://www.gnu.org/licenses/gpl-3.0.html" target="_blank" rel="noopener">GNU GPL</a>; the CAD models and drawings under <a href="${CCBYNC}" target="_blank" rel="license noopener">CC BY-NC 4.0</a>.` : `Licensed under <a href="https://www.gnu.org/licenses/gpl-3.0.html" target="_blank" rel="noopener">GNU GPL</a>, free to use, modify, and share with source code disclosed.`}</span></div>
      <div><img loading="lazy" src="${up}logos/indonesian.png" alt="Indonesian badge"><span>Made in Australia by <a href="https://www.adjiebrotots.com/about/" rel="author">Adjie Brotosukmono</a>, an Indonesian engineer.</span></div>
    </div>
  </footer>
</div>
<script src="${up}shared.js?v=20261225" defer></script>
<script src="${up}dropdown.js" defer></script>
<script>
  /* The theme toggle (theme.js draws it and saves a reader's pick). */
  document.getElementById('themeToggle').addEventListener('click', function () { document.body.classList.toggle('light'); });
</script>
${scripts}<!--/email_off-->
</body>
</html>
`;
}

const top = (up, back, backLabel) => `<body class="light">
<!--email_off--><!-- Cloudflare: show the email address as written, so readers and crawlers see it -->
<script src="${up}theme.js"></script>
<div class="container gd cmp">
  <nav class="gd-top" aria-label="Site">
    <a class="btn-theme btn-back" href="${back}">← ${backLabel}</a>
    <div class="gd-top-r">
      <a class="btn-primary gd-open gd-open-top" href="${up}substation-designer/builder/">Open Designer</a>
      <button class="btn-theme" id="themeToggle" type="button">🌙 Dark</button>
    </div>
  </nav>
`;

const IMPORTMAP = `<!-- three.js for the 3D view and the GLB, from its CDN, as the Designer loads it; only when asked for -->
<script type="importmap">
{ "imports": { "three": "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js", "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/" } }
</script>
`;

// The picture a card or a page leads with: the main size of the first variant
const mainImg = C => `${fileBase(C, C.variants[0], C.sizes.find(z => z.id === C.main))}`;
const cardsOf = (list, up) => list.map(C => `<li><a href="${up}${C.slug}/"><img src="${up}${C.slug}/img/${mainImg(C)}.webp" alt="" loading="lazy" width="240" height="200"><span>${esc(C.name)}</span></a></li>`).join('\n');

/* ---- One component ------------------------------------------------------------------------- */
function page(C) {
  const T = CONTENT[C.slug], D = DATA[C.slug];
  if (!T || !D) throw new Error('no content or data for ' + C.slug);
  const up = '../../../', url = `${BASE}components/${C.slug}/`;
  const bay = D.kind === 'bay';
  const name = C.name, lname = lower(name);
  const title = `${T.kw}: Free DXF and 3D Download`;
  const range = bay ? `${C.sizes[0].kv} to ${C.sizes[C.sizes.length - 1].kv} kV` : C.sizes.map(z => z.label).join(', ');
  const desc = `Free ${lname} CAD model: plan and elevations as DXF, the 3D model as GLB and 3D DXF, ${bay ? `sized for any voltage class from 33 to 500 kV` : `in ${C.sizes.length > 1 ? 'sizes from ' + C.sizes[0].label + ' to ' + C.sizes[C.sizes.length - 1].label : C.sizes[0].label}`}. ${T.desc}`;
  // What a search result shows, about 160 characters: the long one above is cut there, and stays in the structured data
  const meta = `Free ${lname} CAD model: plan and elevations as DXF, 3D model as GLB and 3D DXF, ${bay ? 'for any voltage class from 33 to 500 kV' : C.sizes.length > 1 ? 'from ' + C.sizes[0].label + ' to ' + C.sizes[C.sizes.length - 1].label : C.sizes[0].label}.`;
  const img = `${BASE}components/${C.slug}/img/${mainImg(C)}.webp`;
  const many = C.variants.length > 1;
  // The sizes a reader can pick: every voltage class for bay equipment, else the list's sizes
  const sizes = bay ? CLASSES.map(c => ({ id: c.kv + 'kv', label: `${c.kv} kV (Um ${c.Um} kV)`, kv: c.kv })) : C.sizes.map(z => ({ id: z.id, label: z.label, P: z.P }));
  const cfg = { type: C.type, slug: C.slug, name, variants: C.variants.map(v => ({ id: v.id, label: v.label || '', P: v.P })), sizes, main: bay ? '132kv' : C.main };
  const mainZ = C.sizes.find(z => z.id === C.main);

  const ld = [
    {
      '@context': 'https://schema.org', '@type': 'CreativeWork', '@id': url + '#model',
      name: `${name} CAD model`, headline: T.kw, description: desc, url, inLanguage: 'en',
      isAccessibleForFree: true, license: CCBYNC, acquireLicensePage: `${BASE}components/#licence`,
      creditText: 'Adjie Brotosukmono (adjiebrotot), tool.adjiebrotots.com', copyrightHolder: { '@id': AUTHOR['@id'] },
      datePublished: C.since || DATE, dateModified: EDITED, image: img,
      encodingFormat: ['image/vnd.dxf', 'model/gltf-binary'],
      keywords: [`${lname} CAD model`, `${lname} DXF`, `${lname} 3D model`, `free ${lname} CAD`, `${lname} GLB`, `substation ${lname}`, ...Object.values(C.variants).filter(v => v.label).map(v => `${v.label.toLowerCase()} ${lname}`)].join(', '),
      isPartOf: { '@type': 'WebApplication', name: 'Substation Designer', url: BASE },
      author: AUTHOR, publisher: { '@id': AUTHOR['@id'] },
    },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Adjie Brotools', item: `${SITE}/` },
      { '@type': 'ListItem', position: 2, name: 'Substation Designer', item: BASE },
      { '@type': 'ListItem', position: 3, name: 'Component CAD models', item: `${BASE}components/` },
      { '@type': 'ListItem', position: 4, name: `${name} CAD model`, item: url },
    ] },
  ];
  const faq = [...(T.faq || []),
    ['Can I use these files in my own drawings?', `Yes, under CC BY-NC 4.0: use them in your own layouts, models and drawings for non-commercial work, with credit to adjiebrotot. They are generic outlines sized from typical catalogue figures, so swap in the maker's drawing for detailed design.`],
    ['Can I use them in commercial work?', `Yes, with a commercial licence, which is free. Write to hi@adjiebrotots.com with the project or the company, and the licence comes back by email.`]];
  ld.push({ '@context': 'https://schema.org', '@type': 'FAQPage', inLanguage: 'en', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) });

  // Size table: overall size and the key parameters, per size of the first variant (every variant when they differ in size)
  const D0 = Object.values(D.files);
  const pdef = k => D.params.find(p => p.k === k);
  const keys = (T.keys || []).filter(k => pdef(k) && !(bay && k === 'variant' && !many && false));
  const val = (P, k) => { const p = pdef(k), v = P[k]; if (p.opts) { const o = p.opts.find(o => o[0] === v); return o ? o[1] : v; } return typeof v === 'number' ? (v === 0 && k === 'A' ? 'one column' : num(v)) : v; };
  const sizeRows = C.variants.map(V => {
    const rows = C.sizes.map(Z => { const f = D.files[fileBase(C, V, Z)]; return f && `<tr><th scope="row">${esc(Z.label)}</th>${bay ? `<td data-l="Um, kV">${CLASSES.find(c => c.kv === Z.kv).Um}</td>` : ''}<td data-l="L × W × H, m">${num(f.dims.L)} × ${num(f.dims.W)} × ${num(f.dims.H)}</td>${keys.map(k => { const p = pdef(k); return `<td data-l="${esc(p.label + (p.unit && !p.opts ? ', ' + p.unit : ''))}">${esc(val(f.P, k))}</td>`; }).join('')}</tr>`; }).filter(Boolean).join('\n');
    return { V, rows };
  });
  const th = `<tr><th scope="col">${bay ? 'Voltage' : 'Size'}</th>${bay ? '<th scope="col">Um <span class="th-unit">kV</span></th>' : ''}<th scope="col">L × W × H <span class="th-unit">m</span></th>${keys.map(k => { const p = pdef(k); return `<th scope="col">${esc(p.label)}${p.unit ? ` <span class="th-unit">${esc(p.unit)}</span>` : ''}</th>`; }).join('')}</tr>`;
  const table = rows => `<div class="gd-table-wrap cmp-scroll"><table class="gd-table cmp-sizes"><thead>${th}</thead><tbody>
${rows}
</tbody></table></div>`;
  // One table per type, all but the first folded
  const tables = many ? sizeRows.map(({ V, rows }, i) => `<details class="cmp-fold"${i ? '' : ' open'}><summary>${esc(V.label)}</summary>\n${table(rows)}\n</details>`).join('\n') : table(sizeRows[0].rows);

  // Parameter list: what the Designer lets you change
  // A choice whose tip explains the selected option in the builder lists every option here
  // as a list of terms, one option to a line, its name first
  const optsTip = p => p.tipOpts && p.opts ? `<dl class="cmp-opts">${p.opts.filter(([v]) => p.tipOpts[v]).map(([v, l]) => `<div><dt>${esc(l)}</dt><dd>${esc(p.tipOpts[v].charAt(0).toUpperCase() + p.tipOpts[v].slice(1))}</dd></div>`).join('')}</dl>` : '';
  const params = D.params.filter(p => !['state', 'label', 'tag', 'cl'].includes(p.k)).map(p => {
    const P0 = D.files[fileBase(C, C.variants[0], mainZ)].P;
    return `<tr><th scope="row">${esc(p.label)}</th><td data-l="Default">${esc(val(P0, p.k))}${p.unit && !p.opts ? ' ' + esc(p.unit) : ''}</td><td>${p.tip ? esc(p.tip) + optsTip(p) : optsTip(p)}</td></tr>`;
  }).join('\n');

  const variantCards = many ? `
      <ul class="cmp-variants">
${C.variants.map(V => `        <li><img src="img/${fileBase(C, V, mainZ)}.webp" alt="${esc(V.label + ' ' + lname + ', 3D model')}" loading="lazy" width="300" height="250"><h3>${esc(V.label)}</h3><p>${esc(T.variants[V.id] || '')}</p></li>`).join('\n')}
      </ul>` : '';

  // Where it stands: a simplified bay in section, the piece in green and what is round it named
  // (components-place.mjs); none for a piece that can stand anywhere in the yard. And the
  // symbol the single line diagram draws it with
  const PL = PLACE[C.slug] || {};
  const near = (PL.named || []).filter(n => n !== name && n !== NAME_OF[C.type]);
  const placeFig = PL.where ? `
      <figure class="cmp-place">
        <div class="cmp-scroll"><img src="img/${C.slug}-in-place.svg" alt="${esc(`Simplified section of ${PL.where}, the ${lname} in green${near.length ? ', with the ' + list(near.map(lower)) + ' named round it' : ''}`)}" loading="lazy"></div>
        <figcaption>Where it usually stands, in green.</figcaption>
      </figure>` : '';
  const sld = PL.sym ? `<svg class="cmp-sld-sym" viewBox="-0.5 -2.6 9 11.2" aria-hidden="true" focusable="false">${PL.sym}</svg>` : '';
  const sldBox = `
        <aside class="cmp-sld" aria-label="Single line diagram symbol">
          <span class="cmp-l">On the single line diagram</span>
          ${sld || '<span class="cmp-sld-none">Not drawn</span>'}
          <p>${esc(SLD_WORDS[C.type] || 'The single line diagram leaves it out: it carries no circuit.')}</p>
        </aside>`;

  // More models: every other one in the page, the same group first; the page shows one row of
  // them, picked at random each visit (component.js), so the first row is what a page without
  // scripts shows
  const others = COMPONENTS.filter(o => o.slug !== C.slug && o.group === C.group).concat(COMPONENTS.filter(o => o.slug !== C.slug && o.group !== C.group));
  const dims0 = (() => { const f = D.files[fileBase(C, C.variants[0], mainZ)]; return `${num(f.dims.L)} × ${num(f.dims.W)} × ${num(f.dims.H)} m (L × W × H)`; })();

  return `${head({ title, desc: meta, url, up, ogTitle: `${T.kw} (free DXF, GLB)`, image: img, imageAlt: `3D model of a ${lname}, drawn by the Substation Designer`, ld, extra: IMPORTMAP })}
${top(up, '../', 'All components')}
  <main>
    <header class="gd-hero cmp-hero">
      <h1>${GLYPH}${esc(T.kw)}</h1>
      <p class="gd-lead">${esc(T.lead)} Free as DXF and 3D GLB.</p>
    </header>

    <section class="card gd-sec" id="what" aria-labelledby="what-h">
      <h2 id="what-h">What it is</h2>
      <div class="cmp-what">
        <div class="cmp-prose">
${T.about.map(p => `          <p>${p}</p>`).join('\n')}
        </div>${sldBox}
      </div>${placeFig}${variantCards}
    </section>

    <section class="card cmp-get" id="download" aria-labelledby="dl-h">
      <div class="cmp-get-top">
        <figure class="cmp-view" id="cmpView">
          <img id="cmpImg" src="img/${mainImg(C)}.webp" alt="${esc(`3D model of a ${C.variants[0].label ? lower(C.variants[0].label) + ' ' : ''}${lname}${bay ? ' at 132 kV' : ''}`)}" width="900" height="760">
          <button class="btn-theme cmp-turn" id="cmpTurn" type="button" aria-label="Turn the model in 3D">⟲ Turn in 3D</button>
        </figure>
        <div class="cmp-panel">
          <h2 id="dl-h">Download</h2>
${many ? `          <div class="cmp-field"><span class="cmp-l" id="cmpVarL">Type</span><div class="seg-group seg-fill cmp-seg" role="group" aria-labelledby="cmpVarL">${C.variants.map((V, i) => `<button type="button" class="seg-btn${i ? '' : ' active'}" data-variant="${V.id}" aria-pressed="${i ? 'false' : 'true'}">${esc(V.label)}</button>`).join('')}</div></div>\n` : ''}          <label class="cmp-field"><span class="cmp-l">${bay ? 'Voltage' : 'Size'}</span><select id="cmpSize">${sizes.map(z => `<option value="${z.id}"${z.id === cfg.main ? ' selected' : ''}>${esc(z.label)}</option>`).join('')}</select></label>
          <p class="cmp-dims" id="cmpDims" aria-live="polite">${dims0}</p>
          <div class="cmp-btns">
            <button class="btn-primary" type="button" data-get="dxf">⬇ DXF drawing</button>
            <button class="btn-theme" type="button" data-get="dxf3d">⬇ 3D DXF</button>
            <button class="btn-theme" type="button" data-get="glb">⬇ GLB</button>
          </div>
          <p class="cmp-note" id="cmpMsg" role="status">Plan and elevations in metres, ready to insert at 1:1, drawn from the Designer's own model.</p>
          <p class="cmp-note cmp-lic">${LICENCE_HTML}</p>
        </div>
      </div>
      <figure class="cmp-sheet" id="drawing" aria-labelledby="drawing-h">
        <h3 id="drawing-h">Outline drawing</h3>
        <div class="cmp-scroll" id="cmpSheet"><img src="img/${mainImg(C)}.svg" alt="${esc(`Plan, front elevation and side elevation of the ${lname}${bay ? ' at 132 kV' : ''}`)}" loading="lazy"></div>
        <figcaption id="cmpSheetCap">${bay ? '132 kV' : esc(mainZ.label)}. Plan dimensions include any footings and swing arcs shown. Heights are measured above finished ground. Dimensions in mm, CAD model in metres.</figcaption>
      </figure>
    </section>

    <section class="card gd-sec" id="sizes" aria-labelledby="sizes-h">
      <h2 id="sizes-h">${bay ? 'Sizes by voltage' : 'Sizes'}</h2>
      <p class="gd-sub">${bay ? 'Overall size of the three phases with their support and foundations, and the figures the defaults follow at each voltage class.' : 'Overall size, foundations and bund included, and the figures it is drawn from.'}</p>
${tables}
    </section>

    <section class="card gd-sec" id="params" aria-labelledby="params-h">
      <h2 id="params-h">Change it in the Designer</h2>
      <p>Review it against ${esc(REVIEW[C.type][0])}. ${esc(REVIEW[C.type][1])} Dimensions are typical. Verify them against the approved outline before construction.</p>
      <p class="gd-sub">The <a href="../../builder/">Substation Designer</a> draws this ${lname} from these figures. Drop it into a layout, click it and change any of them; the plan, the sections, the 3D model and the clearance checks follow. Defaults shown${bay ? ' at 132 kV' : ' for ' + esc(mainZ.label)}.</p>
      <div class="gd-table-wrap cmp-scroll"><table class="gd-table cmp-params"><thead><tr><th scope="col">Figure</th><th scope="col">Default</th><th scope="col">What it does</th></tr></thead><tbody>
${params}
</tbody></table></div>
    </section>

    <section class="card gd-sec" id="files" aria-labelledby="files-h">
      <h2 id="files-h">The files</h2>
      <div class="gd-table-wrap"><table class="gd-table"><thead><tr><th scope="col">File</th><th scope="col">What is in it</th><th scope="col">Opens in</th></tr></thead><tbody>
<tr><th scope="row">DXF drawing</th><td data-l="What is in it">Plan, front and side elevation side by side, in metres, one layer per kind of line (E-EQPT, E-EQPT-INSL, S-STRC, S-FDN, E-COND)</td><td data-l="Opens in">AutoCAD, BricsCAD, DraftSight, LibreCAD, MicroStation, QCAD</td></tr>
<tr><th scope="row">3D DXF</th><td data-l="What is in it">The 3D model as 3DFACE meshes, z up, in metres, a layer per material</td><td data-l="Opens in">AutoCAD, BricsCAD, SketchUp Pro, Revit (Import CAD), Rhino</td></tr>
<tr><th scope="row">GLB</th><td data-l="What is in it">The 3D model as glTF binary, y up, in metres, coloured by material</td><td data-l="Opens in">Blender, Windows 3D Viewer, three.js, Unity, Unreal, most BIM viewers</td></tr>
</tbody></table></div>
      <p class="gd-sub cmp-lic-sec" id="licence">${LICENCE_HTML} Each file names its licence inside: the GLB in its copyright field, a DXF in a comment at its head.</p>
    </section>

    <section class="card gd-sec" id="faq" aria-labelledby="faq-h">
      <h2 id="faq-h">Questions</h2>
      <div class="cmp-faq">
${faq.map(([q, a]) => `        <details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('\n')}
      </div>
    </section>

    <section class="card gd-sec" id="more" aria-labelledby="more-h">
      <h2 id="more-h">More substation CAD models</h2>
      <ul class="cmp-grid cmp-grid-sm cmp-more" id="cmpMore">
${cardsOf(others, '../')}
      </ul>
      <p class="cmp-all"><a href="../">All ${COMPONENTS.length} components</a></p>
    </section>
  </main>

${foot(up, `<script type="application/json" id="cmpData">${JSON.stringify(Object.assign(cfg, { dims: Object.fromEntries(Object.entries(D.files).map(([k, f]) => [k, f.dims])) }))}</script>
<script type="module" src="../component.js"></script>
`, true)}`;
}

/* ---- The library ---------------------------------------------------------------------------- */
function hub() {
  const up = '../../', url = `${BASE}components/`;
  const title = 'Free Substation Equipment CAD Models: DXF and 3D | Substation Designer';
  const desc = `Free CAD models of ${COMPONENTS.length} pieces of substation equipment: breakers, disconnectors, transformers, gantries and more, as DXF, 3D DXF and GLB, for 33 to 500 kV.`;
  const ld = [
    { '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'Substation equipment CAD models', description: desc, url, inLanguage: 'en', isAccessibleForFree: true,
      isPartOf: { '@type': 'WebApplication', name: 'Substation Designer', url: BASE },
      hasPart: COMPONENTS.map(C => ({ '@type': 'CreativeWork', name: `${C.name} CAD model`, url: `${url}${C.slug}/` })),
      author: AUTHOR, publisher: { '@id': AUTHOR['@id'] } },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Adjie Brotools', item: `${SITE}/` },
      { '@type': 'ListItem', position: 2, name: 'Substation Designer', item: BASE },
      { '@type': 'ListItem', position: 3, name: 'Component CAD models', item: url },
    ] },
  ];
  const groups = GROUPS.map(g => ({ g, list: COMPONENTS.filter(C => C.group === g) })).filter(x => x.list.length);
  return `${head({ title, desc, url, up, ogTitle: 'Free substation equipment CAD models', image: `${url}${COMPONENTS[2].slug}/img/${mainImg(COMPONENTS[2])}.webp`, imageAlt: '3D model of a centre break disconnector, drawn by the Substation Designer', ld })}
${top(up, '../', 'Substation Designer')}
  <main>
    <header class="gd-hero cmp-hero">
      <h1>${GLYPH}Substation equipment CAD models</h1>
      <p class="gd-lead">${COMPONENTS.length} pieces of outdoor substation equipment as DXF drawings and 3D models, free, at any voltage from 33 to 500 kV. The same pieces the Substation Designer lays out.</p>
    </header>
    <section class="card gd-sec cmp-lib" aria-label="Components">
${groups.map(({ g, list }) => `      <h2 id="${g.toLowerCase().replace(/[^a-z]+/g, '-')}">${esc(g)}</h2>
      <ul class="cmp-grid">
${cardsOf(list, '')}
      </ul>`).join('\n')}
    </section>

    <section class="card gd-sec" aria-labelledby="files-h">
      <h2 id="files-h">The files</h2>
      <p class="gd-sub">Each page makes three files when you ask for them: a DXF drawing (plan, front and side elevation, in metres), a 3D DXF of the model for AutoCAD, Revit or SketchUp, and a GLB for Blender and 3D viewers. They are generic outlines sized from typical catalogue figures, close enough for a concept layout; for detailed design, use the maker's drawing.</p>
    </section>

    <section class="card gd-sec" id="licence" aria-labelledby="licence-h">
      <h2 id="licence-h">Licence</h2>
      <p class="gd-sub">${LICENCE_HTML}</p>
      <p class="gd-sub">Credit reads "CAD model by adjiebrotot, tool.adjiebrotots.com". The models carry a small maker's plate with the same words; keep it on. The Substation Designer itself, its code, stays under GNU GPL.</p>
    </section>
  </main>

${foot(up, '', true)}`;
}

/* ---- Write ---------------------------------------------------------------------------------- */
const out = [[path.join(TOOL, 'components', 'index.html'), hub()], ...COMPONENTS.map(C => [path.join(TOOL, 'components', C.slug, 'index.html'), page(C)])];
let stale = 0;
for (const [f, html] of out) {
  const old = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
  if (old === html) continue;
  if (CHECK) { console.log('out of date:', path.relative(ROOT, f)); stale++; continue; }
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, html);
  console.log('wrote', path.relative(ROOT, f));
}

// The landing page and the guide count the models in their links to the library, so a new one in
// components-list.mjs shows there on the next run, and --check fails while a count is behind
for (const [rel, link] of [['index.html', /(<a href="components\/">Free CAD models of all )\d+( →<\/a>)/], ['index.html', /(")\d+( kinds of parametric equipment,)/], ['guides/index.html', /(<a href="..\/components\/">All )\d+( components<\/a>)/]]) {
  const f = path.join(TOOL, rel), was = fs.readFileSync(f, 'utf8');
  if (!link.test(was)) throw new Error('no count of the models (' + link + ') in substation-designer/' + rel);
  const now = was.replace(link, `$1${COMPONENTS.length}$2`);
  if (now === was) continue;
  if (CHECK) { console.log('out of date: substation-designer/' + rel + ' (the count of models)'); stale++; } else { fs.writeFileSync(f, now); console.log('wrote substation-designer/' + rel + ' (' + COMPONENTS.length + ' models)'); }
}

// The sitemap: the Designer, its canvas, its guide, the how-to guides, the library and every component page, in one block
// where the paths sort (the sitemap runs home first, then by path)
const SM = path.join(ROOT, 'sitemap.xml');
let sm = fs.readFileSync(SM, 'utf8');
const urls = [[BASE, '0.8'], [`${BASE}builder/`, '0.7', BUILDER_EDITED], [`${BASE}guides/`, '0.7', GUIDE_EDITED], [`${BASE}ai/`, '0.5', '2026-12-31'], ...Object.keys(GUIDES).map(k => [`${BASE}guides/${k}/`, '0.7', GUIDES_EDITED]), [`${BASE}components/`, '0.7'], ...COMPONENTS.map(C => [`${BASE}components/${C.slug}/`, '0.6'])];
const block = urls.map(([u, pr, day]) => `  <url>\n    <loc>${u}</loc>\n    <lastmod>${day || EDITED}</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>${pr}</priority>\n  </url>`).join('\n');
const START = '  <!-- substation-designer:start (written by substation-designer/_build/components-pages.mjs) -->', END = '  <!-- substation-designer:end -->';
const wanted = `${START}\n${block}\n${END}`;
const at0 = sm.indexOf(START);
if (at0 >= 0) sm = sm.slice(0, at0) + wanted + sm.slice(sm.indexOf(END) + END.length);
else {
  const re = /  <url>\s*<loc>https:\/\/tool\.adjiebrotots\.com\/([^<]*)<\/loc>/g;
  let m, at = -1;
  while ((m = re.exec(sm))) if (m[1] && m[1] > 'substation-designer/') { at = m.index; break; }
  if (at < 0) throw new Error('no place for substation-designer in sitemap.xml');
  sm = sm.slice(0, at) + wanted + '\n' + sm.slice(at);
}
if (sm !== fs.readFileSync(SM, 'utf8')) {
  if (CHECK) { console.log('out of date: sitemap.xml'); stale++; } else { fs.writeFileSync(SM, sm); console.log('wrote sitemap.xml'); }
}
if (CHECK && stale) process.exit(1);
