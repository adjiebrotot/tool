/* Writes the five "How to design a ... substation" guides, substation-designer/guides/<slug>/index.html:
   - the words from guide-content.mjs and the small diagrams from guide-figs.mjs,
   - the pictures and where each number stands on them from guides/_capture/howto.json, taken from
     the real builder by guides/_capture/howto.mjs,
   - guides/howto.css and guides/howto.js draw the numbers and switch the pathways.

     node substation-designer/_build/guide-pages.mjs           write the pages (and the numbers on the basic guide's pictures)
     node substation-designer/_build/guide-pages.mjs --check   write nothing; fail if one is out of date

   A new guide: its words in guide-content.mjs, its design in guides/_capture/howto-flows.mjs, its
   pictures, then this, then components-pages.mjs (the sitemap) and node _ref/hreflang.mjs. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONTENT, PATHS, COMPARE, steps } from './guide-content.mjs';
import { FIGS } from './guide-figs.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), GUIDES = path.join(HERE, '..', 'guides');
const SITE = 'https://tool.adjiebrotots.com', BASE = `${SITE}/substation-designer/`;
const DATE = '2026-12-24', EDITED = '2026-12-27', DATE_WORDS = '27 December 2026';   // published, last changed (GUIDES_EDITED in components-pages.mjs is the same day)
const CHECK = process.argv.includes('--check');
const SHOTS = JSON.parse(fs.readFileSync(path.join(GUIDES, '_capture', 'howto.json'), 'utf8'));
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// [[slug|words]] is a link to another of the guides
const rich = s => esc(s).replace(/\[\[([^|\]]+)\|([^\]]+)\]\]/g, (m, to, w) => `<a href="../${to}/">${w}</a>`);
const bare = s => String(s).replace(/\[\[([^|\]]+)\|([^\]]+)\]\]/g, '$2');
const AUTHOR = { '@type': 'Person', '@id': 'https://www.adjiebrotots.com/#person', name: 'Adjie Brotosukmono', url: 'https://www.adjiebrotots.com/' };
const GLYPH = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true" focusable="false" class="tool-glyph" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path stroke="var(--accent)" d="M3 20h18M5 20V9h14v11M5 9l3-4h8l3 4"/><path stroke="var(--accent2)" d="M9 20v-6h6v6M12 9v5"/></svg>';

/* ---- A numbered picture ---- */
export function shot(src, S, alt, o = {}) {
  const W = S.w, H = S.h, box = S.marks.map(m => ({ n: m.n, x: m.r[0] / 100 * W, y: m.r[1] / 100 * H, w: m.r[2] / 100 * W, h: m.r[3] / 100 * H }));
  const at = p => { if (Array.isArray(p)) return { x: p[0] / 100 * W, y: p[1] / 100 * H, w: 0, h: 0 }; return box.find(b => b.n === p); };
  const f = v => Math.round(v);
  const arrows = (S.arrows || []).map(([a, b]) => {
    const p = at(a), q = at(b); if (!p || !q) return '';
    const x0 = p.x + p.w, y0 = p.y + p.h / 2, x1 = q.x, y1 = q.y + q.h / 2, L = Math.hypot(x1 - x0, y1 - y0) || 1, u = [(x1 - x0) / L, (y1 - y0) / L];
    const s = p.w ? 8 : 16, e = 34, A = [x0 + u[0] * s, y0 + u[1] * s], B = [x1 - u[0] * e, y1 - u[1] * e];
    if (L < s + e + 20) return '';
    const n = [-u[1], u[0]], hd = k => `${f(B[0] - u[0] * 20 + n[0] * 12 * k)} ${f(B[1] - u[1] * 20 + n[1] * 12 * k)}`;
    const d = `M${f(A[0])} ${f(A[1])}L${f(B[0])} ${f(B[1])}M${hd(1)}L${f(B[0])} ${f(B[1])}L${hd(-1)}`;
    return `<path class="is-halo" d="${d}"/><path d="${d}"/>`;
  }).join('');
  // A number stands on the top right corner of its box, or over its middle where the next box starts there
  const crowd = m => S.marks.some(o => { if (o === m || !o.r[2]) return false; const dx = o.r[0] - m.r[0] - m.r[2], y = m.r[1]; return dx > -1 && dx < 3 && y > o.r[1] - 4 && y < o.r[1] + o.r[3] + 2; });
  const marks = S.marks.map(m => {
    const [x, y, w, h] = m.r, pt = !w && !h;
    if (pt) return `<span class="ht-mark is-pt" style="--x:${x}%;--y:${y}%">${(S.arrows || []).some(a => a[0] === m.n) ? '<i></i>' : ''}<span class="ht-b">${m.n}</span></span>`;
    const x0 = Math.max(.4, x - .5), y0 = Math.max(.6, y - .7), x1 = Math.min(99.6, x + w + .5), y1 = Math.min(99.4, y + h + .7);
    return `<span class="ht-mark${x1 > 97 ? ' at-l' : crowd(m) ? ' at-c' : ''}" style="--x:${+x0.toFixed(2)}%;--y:${+y0.toFixed(2)}%;--w:${+(x1 - x0).toFixed(2)}%;--h:${+(y1 - y0).toFixed(2)}%"><span class="ht-b">${m.n}</span></span>`;
  }).join('');
  return `<a class="ht-shot" data-full href="${src}-light.webp"${o.title ? ` title="${esc(o.title)}"` : ''}><img src="${src}-light.webp" data-shot="${src}" alt="${esc(alt)}" width="${W}" height="${H}" loading="lazy" decoding="async">${arrows ? `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true">${arrows}</svg>` : ''}${marks}</a>`;
}

/* ---- The steps of one pathway ---- */
function pathOf(slug, key) {
  const words = steps(slug)[key], S = SHOTS[slug][key], name = CONTENT[slug].name, volts = CONTENT[slug].volts;
  return S.map((s, i) => {
    const w = words[s.say]; if (!w) throw new Error(`no words for "${s.say}" (${slug} ${key})`);
    const k = w.fix ? s.marks.map(m => w.fix(m.says)) : w.k;
    if (k.length !== s.marks.length) throw new Error(`${slug} ${key} "${s.say}": ${k.length} lines for ${s.marks.length} numbers`);
    return { t: w.t, p: w.p || '', k, img: s, src: `../media/${slug}/${s.img}`, alt: `${PATHS[key].name}, step ${i + 1} of a ${volts} ${name}: ${w.alt}`, url: `${BASE}guides/${slug}/#${PATHS[key].id}` };
  });
}
const stepHtml = s => `          <li class="ht-step">
            ${shot(s.src, s.img, s.alt)}
            <div>
              <h4>${esc(s.t)}</h4>
              ${s.p ? `<p>${rich(s.p)}</p>\n              ` : ''}<ol class="ht-key">${s.k.map((t, i) => `<li><span class="ht-b" aria-hidden="true">${s.img.marks[i].n}</span><span>${rich(t)}</span></li>`).join('')}</ol>
            </div>
          </li>`;

function page(slug) {
  const C = CONTENT[slug], up = '../../../', url = `${BASE}guides/${slug}/`, img = `${BASE}guides/media/${slug}/done-1-light.webp`;
  const P = Object.fromEntries(Object.keys(PATHS).map(k => [k, pathOf(slug, k)])), done = SHOTS[slug].done;
  const others = Object.keys(CONTENT).filter(s => s !== slug);
  const ld = [{
    '@context': 'https://schema.org', '@type': 'HowTo', name: C.h1.replace(/^How/, 'How'), description: C.desc, url, inLanguage: 'en',
    image: { '@type': 'ImageObject', url: img, width: done[0].w, height: done[0].h }, keywords: C.keywords, datePublished: DATE, dateModified: EDITED,
    about: [{ '@type': 'Thing', name: C.short }, { '@type': 'Thing', name: 'Substation design' }],
    tool: { '@type': 'HowToTool', name: 'Substation Designer', url: BASE },
    step: Object.keys(PATHS).map((k, i) => ({
      '@type': 'HowToSection', position: i + 1, name: PATHS[k].h, url: `${url}#${PATHS[k].id}`,
      itemListElement: P[k].map((s, j) => ({ '@type': 'HowToStep', position: j + 1, name: s.t, text: [s.p, ...s.k].filter(Boolean).map(bare).join(' '), image: `${BASE}guides/media/${slug}/${s.img.img}-light.webp`, url: s.url })),
    })),
    isPartOf: { '@type': 'WebApplication', name: 'Substation Designer', url: BASE }, author: AUTHOR, publisher: { '@id': AUTHOR['@id'] },
  }, {
    '@context': 'https://schema.org', '@type': 'FAQPage', url, mainEntity: C.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
  }, {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [['Adjie Brotools', SITE + '/'], ['Substation Designer', BASE], ['Guide', BASE + 'guides/'], [C.short, url]].map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })),
  }];
  const list = a => `<ul>${a.map(x => `<li>${rich(x)}</li>`).join('')}</ul>`;
  const compare = C.compare ? `
    <section class="gd-sec card ht-compare" id="compare" aria-labelledby="compare-h">
      <h2 id="compare-h">Compared with other busbar schemes</h2>
      <p class="gd-sub">What each scheme loses to a fault on a busbar and to taking one breaker out, for n circuits.</p>
      <div class="gd-table-wrap"><table class="gd-table">
        <thead><tr><th scope="col">Scheme</th><th scope="col">Breakers</th><th scope="col">Lost to a busbar fault</th><th scope="col">Lost while a breaker is out</th><th scope="col">Usual place</th></tr></thead>
        <tbody>
${COMPARE.map(([k, n, b, bf, bo, w, to]) => `          <tr${k === C.compare ? ' class="is-here"' : ''}><th scope="row">${to && to !== slug ? `<a href="../${to}/">${esc(n)}</a>` : esc(n)}</th><td data-l="Breakers">${b}</td><td data-l="Lost to a busbar fault">${esc(bf)}</td><td data-l="Lost while a breaker is out">${esc(bo)}</td><td data-l="Usual place">${esc(w)}</td></tr>`).join('\n')}
        </tbody>
      </table></div>
    </section>
` : '';
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <!-- Written by substation-designer/_build/guide-pages.mjs: change guide-content.mjs or the pictures, then run it. -->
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
<title>${esc(C.title)}</title>
<meta name="description" content="${esc(C.desc)}">
<meta name="keywords" content="${esc(C.keywords)}">
<meta name="author" content="Adjie Brotosukmono">
<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">
<link rel="canonical" href="${url}">
<link rel="sitemap" type="application/xml" href="${SITE}/sitemap.xml">
<meta property="og:type" content="article">
<meta property="og:title" content="${esc(C.h1)}">
<meta property="og:description" content="${esc(C.og)}">
<meta property="og:url" content="${url}">
<meta property="og:site_name" content="Adjie Brotot Tools">
<meta property="og:locale" content="en_AU">
<meta property="og:image" content="${img}">
<meta property="og:image:width" content="${done[0].w}">
<meta property="og:image:height" content="${done[0].h}">
<meta property="og:image:alt" content="${esc(C.heroAlt)}">
<meta property="article:published_time" content="${DATE}">
<meta property="article:modified_time" content="${EDITED}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(C.h1)}">
<meta name="twitter:description" content="${esc(C.og)}">
<meta name="twitter:image" content="${img}">
${ld.map(o => `<script type="application/ld+json">\n${JSON.stringify(o, null, 1).replace(/</g, '\\u003c')}\n</script>`).join('\n')}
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
<link rel="stylesheet" href="../../components/components.css">
<link rel="stylesheet" href="../howto.css">
</head>
<body class="light">
<!--email_off--><!-- Cloudflare: show the email address as written, so readers and crawlers see it -->
<script src="${up}theme.js"></script>
<div class="container gd ht">

  <nav class="gd-top" aria-label="Site">
    <a class="btn-theme btn-back" href="../">← Guide</a>
    <div class="gd-top-r">
      <a class="btn-primary gd-open gd-open-top" href="../../builder/">Open Designer</a>
      <button class="btn-theme" id="themeToggle" type="button">🌙 Dark</button>
    </div>
  </nav>

  <main>
    <header class="ht-hero">
      <div>
        <h1>${GLYPH}${esc(C.h1)}</h1>
        <p class="gd-lead">${esc(C.lead)}</p>
        <div class="gd-hero-btns">
          <a class="btn-primary gd-open" href="#design">See the steps</a>
          <a class="gd-skip" href="../../builder/">Open the Substation Designer</a>
        </div>
        <p class="ht-by">By <a href="https://www.adjiebrotots.com/about/" rel="author">Adjie Brotosukmono</a>. Updated <time datetime="${EDITED}">${DATE_WORDS}</time>.</p>
      </div>
      <figure class="ht-pic">
        <img src="../media/${slug}/done-1-light.webp" data-shot="../media/${slug}/done-1" alt="${esc(C.heroAlt)}" width="${done[0].w}" height="${done[0].h}" fetchpriority="high" decoding="async">
        <figcaption>What this guide builds: ${esc(C.volts)}, seen in the Designer’s 3D view.</figcaption>
      </figure>
    </header>

    <section class="gd-sec card" id="what" aria-labelledby="what-h">
      <h2 id="what-h">${esc(C.whatH)}</h2>
      <div class="ht-prose">${C.what.map(p => `<p>${rich(p)}</p>`).join('')}</div>
${C.chain ? `      <ol class="ht-chain" aria-label="From the power station to the customer">${C.chain.map(([n, v, h]) => `<li${h ? ' class="is-here"' : ''}>${esc(n)}<span>${esc(v)}</span></li>`).join('')}</ol>\n` : ''}      <h3 class="ht-h3">${esc(C.ideaH)}</h3>
${C.idea ? `      <div class="ht-prose">${C.idea.map(p => `<p>${rich(p)}</p>`).join('')}</div>\n` : ''}      <div class="ht-figs">
${C.figs.map(k => { const [svg, h, cap] = FIGS[k]; return `        <figure class="ht-fig">${svg}<figcaption><b>${esc(h)}</b>${esc(cap)}</figcaption></figure>`; }).join('\n')}
      </div>
      <ul class="ht-legend" aria-label="Key"><li class="is-live"><i></i>Live</li><li class="is-dead"><i></i>Dead</li>${/sect|mtb|bh/.test(C.figs[0]) ? '<li class="is-fault"><i></i>Faulted busbar</li>' : ''}<li class="is-shut"><i></i>Breaker closed</li><li class="is-open"><i></i>Breaker open</li></ul>
    </section>

    <section class="gd-sec card" id="where" aria-labelledby="where-h">
      <h2 id="where-h">${esc(C.whereH)}</h2>
      <div class="ht-prose">${list(C.where)}</div>
${C.costs ? `      <h3 class="ht-h3">What to watch for</h3>\n      <div class="ht-prose">${list(C.costs)}</div>\n` : ''}    </section>
${compare}
    <!-- In-article ad: between cards, away from the pictures and buttons (.ad-slot in shared.css) -->
    <div class="ad-slot">
      <ins class="adsbygoogle" style="display:block; text-align:center;" data-ad-layout="in-article" data-ad-format="fluid" data-ad-client="ca-pub-8730116101825381" data-ad-slot="1433722275"></ins>
      <script>(adsbygoogle = window.adsbygoogle || []).push({});</script>
    </div>

    <section class="gd-sec card" id="choices" aria-labelledby="choices-h">
      <h2 id="choices-h">What you will build</h2>
      <div class="gd-table-wrap"><table class="gd-table">
        <thead><tr><th scope="col">Part</th><th scope="col">This design</th><th scope="col">Why</th></tr></thead>
        <tbody>
${C.choices.map(([a, b, c]) => `          <tr><th scope="row">${esc(a)}</th><td>${esc(b)}</td><td>${esc(c)}</td></tr>`).join('\n')}
        </tbody>
      </table></div>
    </section>

    <section class="gd-sec card" id="design" aria-labelledby="design-h">
      <h2 id="design-h">${esc(C.h1)}, step by step</h2>
      <p class="gd-sub">Three ways to build it in the <a href="../../">Substation Designer</a>. Pick the one that matches what you have. Click a picture to see it full size.</p>
      <div class="ht-switch" hidden>
        <div class="seg-group" role="group" aria-label="Way to design it">
${Object.values(PATHS).map((p, i) => `          <button class="seg-btn${i ? '' : ' active'}" type="button" data-path="${p.id}" aria-pressed="${i ? 'false' : 'true'}" aria-controls="${p.id}">${p.name}</button>`).join('\n')}
        </div>
      </div>
${Object.keys(PATHS).map(k => `      <div class="ht-path" id="${PATHS[k].id}">
        <h3>${PATHS[k].h}</h3>
        <p>${esc(PATHS[k].lead)}</p>
        <ol class="ht-steps">
${P[k].map(stepHtml).join('\n')}
        </ol>
      </div>`).join('\n')}
    </section>

    <section class="gd-sec card" id="after" aria-labelledby="after-h">
      <h2 id="after-h">Then look at it from the ground and export it</h2>
      <div class="ht-after">
        <figure class="ht-pic"><img src="../media/${slug}/done-2-light.webp" data-shot="../media/${slug}/done-2" alt="${esc(C.closeAlt)}" width="${done[1].w}" height="${done[1].h}" loading="lazy" decoding="async"></figure>
        <div class="ht-prose">
          <ul>
            <li>Section (key 3) cuts through a bay and shows how high each live part stands.</li>
            <li>3D (key 4) turns the whole yard. Walk puts you in it at eye height.</li>
            <li>Checks lists every clearance, fire and rating finding against IEC 61936-1. Fix it, or accept it with a reason that prints on the drawing.</li>
            <li>Export gives SVG, PNG, PDF or DXF sheets, a GLB 3D model and the reports: the schedule, the lightning protection report and a fact sheet.</li>
          </ul>
          <p style="margin-top:14px"><a href="../">Everything the Designer can do</a></p>
        </div>
      </div>
    </section>

    <section class="gd-sec card" id="faq" aria-labelledby="faq-h">
      <h2 id="faq-h">Questions</h2>
      <div class="cmp-faq">
${C.faq.map(([q, a, to]) => `        <details><summary>${esc(q)}</summary><p>${esc(a)}${to ? ` <a href="../${to}/">${esc(CONTENT[to].h1)}</a>.` : ''}</p></details>`).join('\n')}
      </div>
      <h3 class="ht-h3">Standards and further reading</h3>
      <div class="ht-prose"><ul>
        <li>IEC 61936-1, <cite>Power installations exceeding 1 kV AC and 1,5 kV DC</cite>: clearances, fire separation and layout.</li>
        <li>IEEE 998 for direct lightning stroke shielding, and IEEE 80 for the earth grid.</li>
        <li>RUS Bulletin 1724E-300, <a href="https://www.rd.usda.gov/files/UEP_Bulletin_1724E-300.pdf" rel="noopener" target="_blank"><cite>Design Guide for Rural Substations</cite></a>: a free guide that compares the busbar schemes.</li>
      </ul></div>
    </section>

    <section class="gd-sec card" id="more" aria-labelledby="more-h">
      <h2 id="more-h">Design another substation</h2>
      <ul class="ht-cards">
${others.map(s => `        <li><a href="../${s}/"><img src="../media/${s}/done-1-light.webp" data-shot="../media/${s}/done-1" alt="" width="640" height="400" loading="lazy" decoding="async"><b>${esc(CONTENT[s].short)}</b><span>${esc(CONTENT[s].volts)}</span></a></li>`).join('\n')}
      </ul>
    </section>

    <section class="gd-end">
      <p>Ready to design yours?</p>
      <a class="btn-primary gd-open" href="../../builder/">Open Designer</a>
    </section>
  </main>

  <footer>
    <p class="footer-collab">A hobby project, open to collaboration. This tool is free to use. If your organisation could use a custom tool or training, <a href="mailto:hi@adjiebrotots.com?subject=Collaboration">let’s talk</a>. Bugs or questions: <a href="mailto:hi@adjiebrotots.com">hi@adjiebrotots.com</a> 🙂</p>
    <p class="footer-links"><a href="${up}disclaimer/">Disclaimer</a> · <a href="${up}privacy/">Privacy Policy</a> · <a href="https://blog.adjiebrotots.com/">Blog</a></p>
    <div class="gd-made">
      <img loading="lazy" src="${up}logos/australian.png" alt="Australian flag" class="gd-flag">
      <div><img loading="lazy" src="${up}logos/gpl.png" alt="GNU GPL"><span>Licensed under <a href="https://www.gnu.org/licenses/gpl-3.0.html" target="_blank" rel="noopener">GNU GPL</a>, free to use, modify, and share with source code disclosed.</span></div>
      <div><img loading="lazy" src="${up}logos/indonesian.png" alt="Indonesian badge"><span>Made in Australia by <a href="https://www.adjiebrotots.com/about/" rel="author">Adjie Brotosukmono</a>, an Indonesian engineer.</span></div>
    </div>
  </footer>
</div>
<!-- Deferred: the page paints without them. They add the abbreviation tooltips (DXF, GLB, CVT...). -->
<script src="${up}shared.js?v=20261225" defer></script>
<script src="../../abbr.js" defer></script>
<script src="../howto.js"></script>
<script>
  /* The theme toggle (theme.js draws it and saves a reader's pick). */
  document.getElementById('themeToggle').addEventListener('click', function () { document.body.classList.toggle('light'); });
</script>
<!--/email_off-->
<script src="${up}bmc.js" defer></script>
<script data-name="BMC-Widget" data-cfasync="false" src="https://cdnjs.buymeacoffee.com/1.0.0/widget.prod.min.js" data-id="adjiebrotot" data-description="Support me on Buy me a coffee!" data-message="Saved you a day of layout sketches? Buy me a coffee!" data-color="#FF813F" data-position="Right" data-x_margin="16" data-y_margin="16"></script>
</body>
</html>
`;
}

/* The basic guide (guides/index.html) is written by hand; its numbered pictures, between
   <!-- shot page/name --> and <!-- /shot -->, get their numbers here. The words beside them are its own. */
function basic(html) {
  return html.replace(/( *)<!-- shot ([\w-]+)\/([\w-]+) -->[\s\S]*?<!-- \/shot -->/g, (m, pad, pg, name) => {
    const S = SHOTS[pg] && SHOTS[pg][name] && SHOTS[pg][name][0], alt = /alt="([^"]*)"/.exec(m)[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&');
    if (!S) throw new Error(`no picture ${pg}/${name}`);
    return `${pad}<!-- shot ${pg}/${name} -->\n${pad}${shot(`media/${pg}/${S.img}`, S, alt)}\n${pad}<!-- /shot -->`;
  });
}

let stale = 0;
for (const slug of Object.keys(CONTENT)) {
  const f = path.join(GUIDES, slug, 'index.html'), html = page(slug), was = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
  if (was === html) continue;
  if (CHECK) { console.log('out of date: substation-designer/guides/' + slug + '/'); stale++; continue; }
  fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, html); console.log('wrote substation-designer/guides/' + slug + '/', Math.round(html.length / 1024) + ' KB');
}
{
  const f = path.join(GUIDES, 'index.html'), was = fs.readFileSync(f, 'utf8'), html = basic(was);
  if (was !== html) { if (CHECK) { console.log('out of date: the pictures of substation-designer/guides/'); stale++; } else { fs.writeFileSync(f, html); console.log('wrote the pictures of substation-designer/guides/'); } }
}
if (stale) process.exit(1);
