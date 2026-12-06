/* Writes the diagrams on the Learn pages (activity-on-node/, activity-on-arrow/) with the tool's
   own engine and drawing (project-kit/engine.js, draw.js), so a page shows exactly what the tool
   draws. Colours become the theme's CSS variables, so a diagram follows light and dark.
     node network-diagram-maker/_learn/diagrams.cjs        # rewrites the <!--diagram:NAME--> blocks
     node network-diagram-maker/_learn/diagrams.cjs --print aon-house   # one diagram's SVG
   in both pages' index.html. Run it after changing the engine's drawing or the examples below. */
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
global.PS_PAGE = { tool: 'network-diagram-maker' };
const PS = require(path.join(ROOT, 'project-kit/engine.js')); global.PSched = PS;
const PR = require(path.join(ROOT, 'project-kit/presets.js'));
require(path.join(ROOT, 'project-kit/draw.js')); const D = globalThis.PSDraw;

const TOK = ['text', 'muted', 'border', 'panel', 'bg', 'card-bg', 'input-bg', 'line-a', 'gold', 'negative', 'negative-em',
  'positive-em', 'warning-text', 'warning-bg', 'chart-grid', 'chart-text', 'accent', 'accent-strong', 'text-inv', 'bg-subtle'];
const C = {}, BACK = {};
TOK.forEach((t, i) => { const hex = '#0000' + (i + 16).toString(16).padStart(2, '0'); C[t] = hex; BACK[hex] = t; });
C.dark = false;

// A project from a Quick Start, or from rows [name, duration, predecessors by row number].
function project(spec) {
  if (typeof spec === 'string') return PR.build(spec);
  const p = { v: 3, name: spec.name, start: '', status: '', cal: { mode: 'calendar' }, weightBy: 'duration', cur: '', rows: [], links: [], res: [], nextId: 1 };
  spec.rows.forEach((r, i) => p.rows.push({ id: i + 1, lvl: 0, name: r[0], deadline: '', dur: r[1], ms: false, asg: [], col: false }));
  spec.rows.forEach((r, i) => String(r[2] || '').split(',').filter(Boolean).forEach(k => p.links.push({ from: +k, to: i + 1, type: 'FS', lag: 0 })));
  p.nextId = spec.rows.length + 1;
  return p;
}

// One element's colour attributes become one style, so the drawing takes the theme's colours.
function themed(svg, label) {
  svg = svg.replace(/<(\w+)([^>]*?)(\/?)>/g, (m, tag, attrs, close) => {
    const st = [];
    attrs = attrs.replace(/\s(fill|stroke)="(#0000[0-9a-f]{2})"/g, (x, a, hex) => { st.push(a + ':var(--' + BACK[hex] + ')'); return ''; });
    attrs = attrs.replace(/\s(data-k|class)="[^"]*"/g, '');
    return '<' + tag + attrs + (st.length ? ' style="' + st.join(';') + '"' : '') + close + '>';
  });
  return svg.replace(/^<svg ([^>]*?) width="[^"]*" height="[^"]*"/, '<svg $1 class="lx-svg" role="img" aria-label="' + label + '"');
}

function draw(spec, kind, label) {
  if (process.env.PASSES) { const S0 = PS.schedule(project(spec)); console.error(S0.rows.map(r => [r.name, r.es - S0.startW, r.ef - S0.startW, r.ls - S0.startW, r.lf - S0.startW, r.tf].join(' ')).join('\n')); }
  const proj = project(spec), S = PS.schedule(proj), A = kind === 'arrow' ? PS.aoa(S) : PS.aon(S);
  // A page is read any day: the key names D0 as the first day, not a date, and shows no status date.
  S.ddW = null;
  const fmt = PS.fmt; PS.fmt = () => 'Start of day 1';
  let out;
  try { out = kind === 'arrow' ? D.arrow(A, S, proj, { gran: 'day' }, C) : D.node(A, S, proj, { gran: 'day' }, C); }
  finally { PS.fmt = fmt; }
  return themed(D.toSvg(out.scene || out, { page: true }), label);
}

// The worked example of both pages: a small prefabricated house, the logic of the textbook A to G
// exercise with real work (keep it in step with the pages' tables and their #load links).
const HOUSE = { name: 'Small house build', rows: [['Foundations', 4], ['Prefab frames', 3], ['Site services', 5, '1'],
  ['Frame and roof', 6, '1,2'], ['Driveway', 3, '3'], ['Fit-out', 3, '3,4'], ['Handover', 2, '5,6']] };
// Four activities that need one dummy on arrows and none on nodes.
const SMALL = { name: 'Dummy example', rows: [['Foundations', 3], ['Order windows', 2], ['Lay drains', 4, '1'], ['Build walls', 2, '1,2']] };
const ALL = {
  'aoa-house': () => draw(HOUSE, 'arrow', 'Activity on arrow diagram of a small house build: 7 events, 2 dummies, critical path Foundations, Frame and roof, Fit-out, Handover in 15 days'),
  'aon-house': () => draw(HOUSE, 'node', 'Activity on node diagram of a small house build: a box per activity, critical path Foundations, Frame and roof, Fit-out, Handover in 15 days'),
  'aoa-dummy': () => draw(SMALL, 'arrow', 'A dummy activity: Lay drains waits for Foundations only, Build walls waits for Foundations and Order windows'),
  'aon-dummy': () => draw(SMALL, 'node', 'The same four activities on nodes: no dummy needed'),
};

if (process.argv[2] === '--print') { console.log(ALL[process.argv[3]]()); process.exit(0); }
for (const page of ['activity-on-node', 'activity-on-arrow']) {
  const file = path.join(ROOT, 'network-diagram-maker', page, 'index.html');
  if (!fs.existsSync(file)) continue;
  let html = fs.readFileSync(file, 'utf8');
  html = html.replace(/<!--diagram:([\w-]+)-->[\s\S]*?<!--\/diagram-->/g, (m, name) => {
    if (!ALL[name]) throw new Error(page + ': no diagram named ' + name);
    return '<!--diagram:' + name + '-->' + ALL[name]() + '<!--/diagram-->';
  });
  fs.writeFileSync(file, html);
  console.log('wrote', page);
}
