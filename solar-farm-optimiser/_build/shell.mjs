/* What every page the tool's generator writes shares: the head, the top bar and the footer. */
export const SITE = 'https://tool.adjiebrotots.com/', HOME = SITE + 'solar-farm-optimiser/', TOOL = 'Solar Farm Site Optimiser', DATE = '2026-12-30';
export const esc = s => String(s).replace(/&(?!\w+;|#\d+;)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const attr = s => esc(s).replace(/"/g, '&quot;');
export const GLYPH = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true" focusable="false" class="tool-glyph" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path stroke="var(--accent)" d="M3.5 15.8 20.5 7.6"/><path stroke="var(--accent2)" d="M12 11.7V20"/></svg>';
export const PERSON = { '@type': 'Person', '@id': 'https://www.adjiebrotots.com/#person', name: 'Adjie Brotosukmono', url: 'https://www.adjiebrotots.com/' };
export const ld = o => `<script type="application/ld+json">\n${JSON.stringify({ '@context': 'https://schema.org', ...o }, null, 2)}\n</script>`;
export const crumbs = l => ld({ '@type': 'BreadcrumbList', itemListElement: [['Adjie Brotools', SITE], [TOOL, HOME], ...l].map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })) });
export const faqLd = l => ld({ '@type': 'FAQPage', inLanguage: 'en', mainEntity: l.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) });
/* up: the way back to the site's root, "../../../". css: the page's own stylesheets. */
export function head({ up, title, og = title, desc, url, type = 'article', css = [], data = '', more = '', by = '_build/pages.mjs' }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <!-- Written by solar-farm-optimiser/${by}: change the generator or its words, then run it. -->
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
<meta name="description" content="${attr(desc)}">
<meta name="robots" content="index, follow, max-image-preview:large">
<link rel="canonical" href="${url}">
<link rel="sitemap" type="application/xml" href="${SITE}sitemap.xml">
<meta property="og:type" content="${type}">
<meta property="og:title" content="${attr(og)}">
<meta property="og:description" content="${attr(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:site_name" content="Adjie Brotot Tools">
<meta property="og:locale" content="en_AU">
<meta property="og:image" content="${SITE}og/solar-farm-optimiser.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${TOOL}: the rows of a solar farm on its land, drawn by the tool">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${attr(og)}">
<meta name="twitter:description" content="${attr(desc)}">
<meta name="twitter:image" content="${SITE}og/solar-farm-optimiser.jpg">
${data}
<link rel="icon" type="image/svg+xml" href="${up}logos/logo.svg">
<link rel="manifest" href="${up}manifest.webmanifest">
<link rel="apple-touch-icon" href="${up}logos/apple-touch-icon.png">
<script src="${up}pwa.js" defer></script>
<link rel="preload" href="${up}assets/fonts/dm-sans.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${up}fonts.css">
<link rel="stylesheet" href="${up}dark.css">
<link rel="stylesheet" href="${up}light.css">
<link rel="stylesheet" href="${up}shared.css?v=20261227">
${css.map(c => `<link rel="stylesheet" href="${c}">`).join('\n')}${more ? '\n' + more : ''}
</head>
<body class="light">
<!--email_off--><!-- Cloudflare: show the email address as written, so readers and crawlers see it -->
<script src="${up}theme.js"></script>
`;
}
export const top = (back, words, open) => `  <nav class="gd-top" aria-label="Site">
    <a class="btn-theme btn-back" href="${back}">← ${words}</a>
    <div class="gd-top-r">
      <a class="btn-primary gd-open gd-open-top" href="${open}">Open Builder</a>
      <button class="btn-theme" id="themeToggle" type="button">🌙 Dark</button>
    </div>
  </nav>
`;
export function foot({ up, abbr, bmc, more = '', made = 'gd' }) {
  const day = new Date(DATE + 'T00:00:00Z').toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  return `
  <footer>
    <p class="footer-collab">A hobby project, open to collaboration. This tool is free to use. If your organisation could use a custom tool or training, <a href="mailto:hi@adjiebrotots.com?subject=Collaboration">let’s talk</a>. Bugs or questions: <a href="mailto:hi@adjiebrotots.com">hi@adjiebrotots.com</a> 🙂</p>
    <p class="footer-links"><a href="${up}disclaimer/">Disclaimer</a> · <a href="${up}privacy/">Privacy Policy</a> · <a href="https://blog.adjiebrotots.com/">Blog</a> · <span class="footer-updated">Updated <time datetime="${DATE}">${day}</time></span></p>
    <div class="${made}-made">
      <img loading="lazy" src="${up}logos/australian.png" alt="Australian flag" class="${made}-flag">
      <div><img loading="lazy" src="${up}logos/gpl.png" alt="GNU GPL"><span>Licensed under <a href="https://www.gnu.org/licenses/gpl-3.0.html" target="_blank" rel="noopener">GNU GPL</a>, free to use, modify, and share with source code disclosed.</span></div>
      <div><img loading="lazy" src="${up}logos/indonesian.png" alt="Indonesian badge"><span>Made in Australia by <a href="https://www.adjiebrotots.com/about/" rel="author">Adjie Brotosukmono</a>, an Indonesian engineer.</span></div>
    </div>
  </footer>
</div>
<script src="${up}shared.js?v=20261225" defer></script>
<script src="${abbr}" defer></script>
<script src="${up}dropdown.js" defer></script>
<script>
  /* The theme toggle (theme.js draws it and saves a reader's pick). */
  document.getElementById('themeToggle').addEventListener('click', function () { document.body.classList.toggle('light'); });
</script>${more ? '\n' + more : ''}
<!--/email_off-->
<script src="${up}bmc.js" defer></script>
<script data-name="BMC-Widget" data-cfasync="false" src="https://cdnjs.buymeacoffee.com/1.0.0/widget.prod.min.js" data-id="adjiebrotot" data-description="Support me on Buy me a coffee!" data-message="${attr(bmc)}" data-color="#FF813F" data-position="Right" data-x_margin="16" data-y_margin="16"></script>
</body>
</html>
`;
}
