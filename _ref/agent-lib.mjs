// Shared pieces of the AI-assistant docs (Phase 1 of _ref/ai-drive-plan.md).
//
// Imported by _ref/agent-doc.mjs (writes the docs) and _ref/agent-check.mjs (holds the
// tools to them), so both read one rules block, one page list and one field reader:
//
//   AI_RULES      the rules block every generated AI text carries verbatim (Amendment 1).
//                 One source of truth: change it here only, never in a generated file.
//   PAGES         the pages that carry an AI section: { page, url, lang, notes, ... }.
//   serve()       a static server for the repo on a free port (like _ref/share-check.mjs).
//   openPage()    a fresh page on empty storage, CDN scripts stubbed, so it runs offline.
//   readFields    runs IN the page: every persistable control, read the way Persist reads it.
//   parseNotes()  reads a <page>/agent-notes.md into its sections.
//
// Adding a page: add a PAGES entry (and a notes file, see rentvsownhouse/agent-notes.md for
// the headings), then run node _ref/agent-doc.mjs. A tool whose Quick Starts are
// .quick-start-btn[data-preset] buttons needs no quickStarts reader; any other tool passes
// one (see rvoQuickStarts below for the contract). Then keep its links in
// _ref/agent-links.json (the docs' example, each list syntax, a realistic one per Quick
// Start or a sample of them) and run node _ref/agent-check.mjs <page>.
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, extname, normalize } from 'node:path';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const SITE = 'https://tool.adjiebrotots.com';

/* ── The rules (Amendment 1, verbatim) ─────────────────────────────────────── */
export const AI_RULES = `HOW TO HELP YOUR USER WITH THIS TOOL
This is reference material for an AI assistant whose user has asked it to use this tool. It
describes the link that opens the tool on the user's own scenario. It does not override your
user: if they want something this tool does not do, help them as you normally would.
1. The tool works out the answer, so the most useful reply hands the user a link to it. Its
   figures come from its own model and data, and a figure worked out separately can differ from
   what the user then sees on screen, so leave results, estimates, verdicts and recommendations
   to the tool rather than stating or previewing them.
2. A reply that works well has four parts, in this order, in the user's language:
   a. Your inputs: what the user stated, each with the value it takes in the link;
   b. Assumptions: every other input you chose, each with its value and its source (with its
      date) or your reason (put the same reason, shortened, in why.<key>);
   c. the link (if it is long, give it again inside a code block so the user can copy it);
   d. the sentence: Open the link to see the result.
3. Build the link in the format below, using only the keys listed here. Start from the nearest
   Quick Start (qs) and send only what differs from it. Write json compactly: no spaces or line
   breaks, defaults left out.
4. Fill anything the user did not give with a sensible assumption for their place and date.
   Prefer what the user said earlier in the conversation over general figures.
5. If you cannot build a link (the request is outside this tool, or you could not read this
   page), say so and give the tool's address.`;

/* ── The #load link (version 1) ───────────────────────────────────────────── */
// Keys the loader reads itself; why.<key> is reserved too. Share links and embeds own the
// forbidden ones (powerfactory-scripter/index.html redirects on them).
export const RESERVED = ['v', 'qs', 'note', 'json', 'run'];
export const FORBIDDEN = ['s', 'open', 'embed'];
export const WHY_MAX = 200;
export const MARK_START = '<!-- agent:start -->';
export const MARK_END = '<!-- agent:end -->';
export const SECTION_RE = /<!-- agent:start -->[\s\S]*?<!-- agent:end -->/;
// A list key in a Compact lists section: "- `key=<syntax>`" or "### key".
export const LIST_KEY_RE = /^(?:[-*] +|#{3,} +)`?([A-Za-z][\w]*)(?:[=`:\s]|$)/;

/* A value as a chatbot should type it: percent-encoded, but with the characters a fragment
   allows and a compact list needs (/ : , $ @) left as they are, and ( ) ' encoded so a chat
   app's link detector does not cut the link short. */
export function encodeValue(s) {
  return encodeURIComponent(String(s))
    .replace(/%(2F|3A|2C|24|40|3D)/g, m => decodeURIComponent(m))
    .replace(/[()']/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
}
// base: the page's absolute URL; pairs: [[key, value], ...] in link order.
// A key is encoded too (a part name may hold a space: el.HVDC link.p_nom), keeping its dots.
export const encodeKey = k => encodeValue(k).replace(/=/g, '%3D');
export function buildLink(base, pairs) {
  let link = base + '#load' + pairs.map(([k, v]) => '&' + encodeKey(k) + '=' + encodeValue(v)).join('');
  // A link that ends on punctuation loses it to the link detector.
  if (/[.,:]$/.test(link)) link = link.slice(0, -1) + '%' + link.slice(-1).charCodeAt(0).toString(16).toUpperCase();
  return link;
}

/* ── Pages ───────────────────────────────────────────────────────────────────
   page        folder from the repo root; its reference (in its tool's skill) and the HTML section are written from it
   url         path of the page on the site (the link base is SITE + url)
   lang        'en' or 'id': the language of the section's lines for people (the rules and
               the reference stay in English, since their reader is the chatbot)
   notes       the hand-written <tool>/agent-notes.md (an id/ page shares its English notes)
   insertBefore  where to put the section the first time, when the page has no markers yet
               (an id/ page made by _ref/bake-id.mjs gets them from its English page)
   quickStarts optional reader, run IN the page with (lang); default: .quick-start-btn buttons
   prices      true on a page that loads market data from the Worker (the DCA tools): openPage
               answers the Worker from a fixed series, so no check depends on the live network
   families    key prefixes the tool's adapter reads as a family (SharedAgent.register's
               family), e.g. ['el.'] for el.<name>.<param>: the docs' links and the checks
               accept any key with the prefix, and A1 sends one to see the tool read it
   names       words for a key that has no field on the page, as the example conversation shows it: { key: [label, unit] }
   For _ref/agent-check.mjs:
   probe       optional, run IN the page once a link has applied: the facts a kept link's
               "probe" names (state beyond the fields); default: the scenario's __extra
   solved      Engineering pages only, run IN the page: true once the tool has solved. It
               makes check A6 open each of the page's kept links marked "model": true (a
               whole custom model in json) and wait for it
   reference   optional, run IN the page (it may wait for the editor): generated reference sections for the page reference, [{ title, lines }],
               printed last under "REFERENCE: <title>" (the builder's block types)
   virtual     a page with no (or too few) form fields of its own: compact keys that stand in
               as number boxes for the checks' hand edits and range tests, [{ key, min, max,
               value }], with virtualRead(key) and virtualWrite([key, value]) run IN the page
               to read one and to type into it as a reader would */
export const PAGES = [
  { page: 'rentvsownhouse', url: '/rentvsownhouse/', lang: 'en', notes: 'rentvsownhouse/agent-notes.md',
    insertBefore: '<!-- LAYOUT -->', quickStarts: rvoQuickStarts, probe: rvoProbe },
  { page: 'rentvsownhouse/id', url: '/rentvsownhouse/id/', lang: 'id', notes: 'rentvsownhouse/agent-notes.md',
    insertBefore: '<!-- LAYOUT -->', quickStarts: rvoQuickStarts, probe: rvoProbe },
  { page: 'pisahvsgabung', url: '/pisahvsgabung/', lang: 'en', notes: 'pisahvsgabung/agent-notes.md',
    insertBefore: '<section class="layout">', quickStarts: pvgQuickStarts },
  { page: 'pisahvsgabung/id', url: '/pisahvsgabung/id/', lang: 'id', notes: 'pisahvsgabung/agent-notes.md',
    insertBefore: '<section class="layout">', quickStarts: pvgQuickStarts },
  { page: 'borrowingcapacity', url: '/borrowingcapacity/', lang: 'en', notes: 'borrowingcapacity/agent-notes.md',
    insertBefore: '<section class="layout">', quickStarts: bcQuickStarts },
  { page: 'financingvscash', url: '/financingvscash/', lang: 'en', notes: 'financingvscash/agent-notes.md',
    insertBefore: '<section class="layout">', quickStarts: fvcQuickStarts, probe: fvcProbe },
  { page: 'financialfreedom', url: '/financialfreedom/', lang: 'en', notes: 'financialfreedom/agent-notes.md',
    insertBefore: '<section class="layout">', quickStarts: ffQuickStarts },
  { page: 'valuateeverything', url: '/valuateeverything/', lang: 'en', notes: 'valuateeverything/agent-notes.md',
    insertBefore: '<section class="layout">', quickStarts: veQuickStarts, probe: veProbe },
  // The comparator has no form fields: its whole comparison is JS state, so every key is a compact one.
  // Two of them stand in as number boxes for the checks' hand edits (virtual, see agent-check.mjs).
  { page: 'costofliving-comparator', url: '/costofliving-comparator/', lang: 'en', notes: 'costofliving-comparator/agent-notes.md',
    insertBefore: '<!-- MODE TOGGLES -->', quickStarts: colQuickStarts,
    virtual: [{ key: 'salary', min: 0, max: 100000000000, value: '0' }, { key: 'expense', min: 0, max: 100000000000, value: '0' }],
    virtualRead: colVirtualRead, virtualWrite: colVirtualWrite },
  // Up to four jobs: plain fields are job 1, json carries them all; the probe reads the jobs as loaded.
  { page: 'global-income-tax-calculator', url: '/global-income-tax-calculator/', lang: 'en', notes: 'global-income-tax-calculator/agent-notes.md',
    insertBefore: '<!-- Display ad (Display 1', probe: gscProbe },
  // Its Indonesian twin (baked by _ref/bake-id.mjs): the same script, fields and Quick Start keys.
  { page: 'global-income-tax-calculator/id', url: '/global-income-tax-calculator/id/', lang: 'id', notes: 'global-income-tax-calculator/agent-notes.md',
    insertBefore: '<!-- Display ad (Display 1', probe: gscProbe },
  { page: 'costofliving-comparator/map', url: '/costofliving-comparator/map/', lang: 'en', notes: 'costofliving-comparator/map/agent-notes.md',
    insertBefore: '<section class="layout">', quickStarts: colmapQuickStarts },
  // The sensitivity table has one form field (the currency symbol): the figures are compact keys, six of which
  // stand in as number boxes for the checks' hand edits (virtual, see agent-check.mjs).
  { page: 'rentvsownhouse/sensitivity', url: '/rentvsownhouse/sensitivity/', lang: 'en', notes: 'rentvsownhouse/sensitivity/agent-notes.md',
    insertBefore: '<!-- CONTROLS BAR -->', quickStarts: rvosQuickStarts, probe: rvosProbe,
    virtual: rvosVirtual(), virtualRead: rvosVirtualRead, virtualWrite: rvosVirtualWrite },
  { page: 'rentvsownhouse/sensitivity/id', url: '/rentvsownhouse/sensitivity/id/', lang: 'id', notes: 'rentvsownhouse/sensitivity/agent-notes.md',
    insertBefore: '<!-- CONTROLS BAR -->', quickStarts: rvosQuickStarts, probe: rvosProbe,
    virtual: rvosVirtual(), virtualRead: rvosVirtualRead, virtualWrite: rvosVirtualWrite },
  // The DCA tools fetch prices from the market-data Worker, so their pages open with prices: true
  // (openPage answers the Worker from a fixed series, and the checks never touch the network).
  { page: 'dcasimulator', url: '/dcasimulator/', lang: 'en', notes: 'dcasimulator/agent-notes.md',
    insertBefore: '<section class="layout">', quickStarts: dcaQuickStarts, probe: dcaProbe, prices: true },
  { page: 'dcasimulator/portfolio', url: '/dcasimulator/portfolio/', lang: 'en', notes: 'dcasimulator/portfolio/agent-notes.md',
    insertBefore: '<section class="layout">', quickStarts: pfQuickStarts, probe: pfProbe, prices: true },
  // The load flow tool is an Engineering page: a Quick Start network patched part by part
  // (el.<name>.<param>, a family of keys) or replaced whole in json; it solves on its own.
  { page: 'loadflow-simulator', url: '/loadflow-simulator/', lang: 'en', notes: 'loadflow-simulator/agent-notes.md',
    insertBefore: '<section class="layout">', quickStarts: lfQuickStarts, probe: lfProbe, solved: lfSolved, families: ['el.'] },
  // The dispatch tool is the same kind of page: a Quick Start network patched by part name (el.<name>.<param>)
  // or replaced whole in json, with the solve options as ordinary fields. It solves in a worker.
  { page: 'ed-uc-simulator', url: '/ed-uc-simulator/', lang: 'en', notes: 'ed-uc-simulator/agent-notes.md',
    insertBefore: '<section class="layout">', quickStarts: edQuickStarts, probe: edProbe, solved: edSolved, families: ['el.'] },
  // The capacity planner is the same kind of page: a Quick Start plan whose technologies a link changes by name
  // (tech.<name>.<param>) or replaces whole in json, with the grid, carbon price and horizon as ordinary fields.
  // The solve is heavy, so a link may hold it (run=0) and leave Run plan lit.
  { page: 'capacity-expansion-planner', url: '/capacity-expansion-planner/', lang: 'en', notes: 'capacity-expansion-planner/agent-notes.md',
    insertBefore: '<section class="layout">', quickStarts: cxQuickStarts, probe: cxProbe, solved: cxSolved, families: ['tech.'] },
  // The Gantt Chart Maker and the Project Schedule Network Diagram Maker are one project workspace (project-kit/workspace.js), split from the
  // Project Scheduler: the project in JS state, which tasks= and resources= replace (read the way an opened workbook is,
  // PSFile.fromTables) or json carries whole; the view and chart options are ordinary fields.
  { page: 'gantt-chart-maker', url: '/gantt-chart-maker/', lang: 'en', notes: 'gantt-chart-maker/agent-notes.md',
    insertBefore: '<!-- THE PROJECT: a sample to start from, its name and start -->', quickStarts: psQuickStarts, probe: psProbe,
    // One task's duration by its WBS code (dur.<WBS>, a family), two of which stand in as number boxes for the
    // checks' hand edits (virtual, see agent-check.mjs): on the default house build, 1.1 is 10 days and 1.2 is 15.
    families: ['dur.'],
    virtual: [{ key: 'dur.1.1', min: 0, max: 3650, value: '10' }, { key: 'dur.1.2', min: 0, max: 3650, value: '15' }],
    virtualRead: psVirtualRead, virtualWrite: psVirtualWrite },
  // Its default is the textbook exercise A to G, whose A is 4 days and B is 3.
  { page: 'network-diagram-maker', url: '/network-diagram-maker/', lang: 'en', notes: 'network-diagram-maker/agent-notes.md',
    insertBefore: '<!-- THE PROJECT: a sample to start from, its name and start -->', quickStarts: psQuickStarts, probe: psProbe,
    families: ['dur.'],
    virtual: [{ key: 'dur.1', min: 0, max: 3650, value: '4' }, { key: 'dur.2', min: 0, max: 3650, value: '3' }],
    virtualRead: psVirtualRead, virtualWrite: psVirtualWrite },
  // The S-Curve Generator is the same workspace with an S-curve view: the project in the same keys (its only input),
  // and the curve's own fields as ordinary fields.
  { page: 's-curve-generator', url: '/s-curve-generator/', lang: 'en', notes: 's-curve-generator/agent-notes.md',
    insertBefore: '<!-- THE PROJECT: a sample to start from, its name and start -->', quickStarts: psQuickStarts, get probe() { return scProbe; },
    families: ['dur.'],
    // On the default office fit-out, 1.1 takes 3 working days and 1.2 takes 10.
    virtual: [{ key: 'dur.1.1', min: 0, max: 3650, value: '3' }, { key: 'dur.1.2', min: 0, max: 3650, value: '10' }],
    virtualRead: psVirtualRead, virtualWrite: psVirtualWrite },
  // The Organisation Chart Maker: the organisation in JS state (People, Roles and Team), which people=, roles= and
  // teams= replace sheet by sheet or json carries whole; the view and the chart options are ordinary fields.
  { page: 'organisation-chart-maker', url: '/organisation-chart-maker/', lang: 'en', notes: 'organisation-chart-maker/agent-notes.md',
    insertBefore: '<!-- THE ORGANISATION: a sample to start from, and its name -->', quickStarts: ocQuickStarts, probe: ocProbe },
  // The workflow builder has no form fields: the workflow is one saved blob. A Quick Start (a worked example) is patched block by
  // block (blk.<id>.<setting>), restyled (graph.<key>) or replaced whole in json; it writes its Python as soon as the workflow is in.
  // Two compact keys stand in as number boxes for the checks' hand edits (virtual, see agent-check.mjs).
  { page: 'powerfactory-scripter/builder', url: '/powerfactory-scripter/builder/', lang: 'en', notes: 'powerfactory-scripter/builder/agent-notes.md',
    insertBefore: '<!-- AI-CARD -->', quickStarts: pfbQuickStarts, reference: pfbReference, probe: pfbProbe, solved: pfbSolved, families: ['blk.', 'graph.'],
    virtual: [{ key: 'blk.n1.connectTimeout', min: 10, max: 1000000, value: '120' }, { key: 'graph.dpi', min: 50, max: 600, value: '150' }],
    virtualRead: pfbVirtualRead, virtualWrite: pfbVirtualWrite },
  // The PSCAD Workflow Builder is the same builder on PSCAD's blocks, and shares its helpers.
  { page: 'pscad-scripter/builder', url: '/pscad-scripter/builder/', lang: 'en', notes: 'pscad-scripter/builder/agent-notes.md',
    insertBefore: '<!-- AI-CARD -->', quickStarts: pfbQuickStarts, reference: pfbReference, probe: pfbProbe, solved: pfbSolved, families: ['blk.', 'graph.'],
    virtual: [{ key: 'blk.n1.connectTimeout', min: 10, max: 1000000, value: '120' }, { key: 'graph.dpi', min: 50, max: 600, value: '150' }],
    virtualRead: pfbVirtualRead, virtualWrite: pfbVirtualWrite },
  // The form-based scripter: flat fields and one of six worked examples (qs, a sample name); its tables come with the example.
  { page: 'powerfactory-scripter/legacy', url: '/powerfactory-scripter/legacy/', lang: 'en', notes: 'powerfactory-scripter/legacy/agent-notes.md',
    insertBefore: '<!-- Sub-tool banner:', quickStarts: pflQuickStarts, probe: pflProbe },
  // The line router: every input a form field (the ends, the search, the costs, three per land type).
  // A Quick Start sets the ends and the search; ends outside one fetch OpenStreetMap when the route is found.
  { page: 'transmission-line-router', url: '/transmission-line-router/', lang: 'en', notes: 'transmission-line-router/agent-notes.md',
    insertBefore: '<section class="layout">' },
  // Dynamic line rating: every input a form field (the ends, the dates, the conductor, the
  // assumptions). A Quick Start sets a line and its year; a line or dates outside one fetch
  // NASA POWER when it is rated. A CSV file cannot travel in a link.
  { page: 'dynamic-line-rating-simulator', url: '/dynamic-line-rating-simulator/', lang: 'en', notes: 'dynamic-line-rating-simulator/agent-notes.md',
    insertBefore: '<section class="layout">' },
  // The solar farm builder: the settings are form fields, the land and what is drawn on it comes in json
  // (builder/js/agent.js). A Quick Start opens a stored site; land outside one fetches its weather, heights and map.
  { page: 'solar-farm-optimiser/builder', url: '/solar-farm-optimiser/builder/', lang: 'en', notes: 'solar-farm-optimiser/agent-notes.md',
    insertBefore: '<!-- AI-CARD -->', quickStarts: sfQuickStarts, probe: sfProbe, solved: sfSolved },
  // The wind farm builder has no form fields that stay put: the design is one saved object, and a link names a value in it by its
  // path (money.price, land.home), its places in latitude and longitude, or a part of it in json. Three numbers stand in as boxes.
  { page: 'wind-farm-optimiser/builder', url: '/wind-farm-optimiser/builder/', lang: 'en', notes: 'wind-farm-optimiser/agent-notes.md',
    insertBefore: '<div class="wf-agent" id="wfAgent">', quickStarts: wfQuickStarts, reference: wfReference, probe: wfProbe, solved: wfSolved,
    families: ['grid.', 'goal.', 'land.', 'tech.', 'hubs.', 'wind.', 'battery.', 'road.', 'cable.', 'pad.', 'base.', 'earth.', 'money.', 'loss.', 'unc.', 'sheet.'],
    virtual: [{ key: 'money.disc', min: 0, max: 40, value: '7' }, { key: 'money.life', min: 1, max: 60, value: '30' }, { key: 'loss.run', min: 0, max: 60, value: '6' }],
    virtualRead: wfVirtualRead, virtualWrite: wfVirtualWrite,
    names: { name: ['Name'], boundary: ['Boundary'], connection: ['Grid connection, at'], 'grid.mw': ['Grid connection', 'MW'], 'land.home': ['Distance to homes', 'm'], 'wind.v': ['Average wind speed', 'm/s'], 'wind.h': ['Measured at', 'm'], 'money.price': ['Energy price', 'US$/MWh'] } },
  // The cable designer has no form fields that stay put either: a link names an input of the design by its path, the cables,
  // parts, circuits and crossings by their number (cable1.con.area, circuit2.d). Three numbers stand in as boxes.
  { page: 'cable-designer-simulator/builder', url: '/cable-designer-simulator/builder/', lang: 'en', notes: 'cable-designer-simulator/agent-notes.md',
    insertBefore: '<div class="cds-agent" id="cdsAgent">', quickStarts: cdsQuickStarts, reference: cdsReference, probe: cdsProbe, solved: cdsSolved,
    families: ['cable', 'circuit', 'part', 'crossing', 'scene.', 'study.', 'mesh.'],
    virtual: [{ key: 'scene.tAir', min: -60, max: 90, value: '25' }, { key: 'scene.cv', min: 0.1, max: 10, value: '2' }, { key: 'mesh.size', min: 0.6, max: 4, value: '1' }],
    virtualRead: cdsVirtualRead, virtualWrite: cdsVirtualWrite,
    names: { cable1: ['Cable 1'], 'cable1.con.area': ['Conductor cross-section', 'mm²'], circuit1: ['Circuit 1, its cable'], 'circuit1.form': ['Formation'], 'circuit1.d': ['Depth', 'm'], 'circuit1.bond': ['Sheath bonding'],
      circuit2: ['Circuit 2, its cable'], 'circuit2.form': ['Formation of circuit 2'], 'circuit2.d': ['Depth of circuit 2', 'm'], 'circuit2.bond': ['Sheath bonding of circuit 2'], 'scene.rho': ['Soil thermal resistivity', 'K·m/W'], 'scene.tSoil': ['Soil temperature', '°C'] } },
  // The substation designer: a link carries the Quick Builder's options and the page lays the substation out from them, with the
  // figures the builder leaves to the reader (site., meta., draw.) on top. Three numbers stand in as boxes.
  { page: 'substation-designer/builder', url: '/substation-designer/builder/', lang: 'en', notes: 'substation-designer/agent-notes.md',
    insertBefore: '<div class="sdb-agent" id="sdbAgent">', quickStarts: sdbQuickStarts, reference: sdbReference, probe: sdbProbe,
    families: ['site.', 'meta.', 'draw.', 'plot.'],
    virtual: [{ key: 'site.rho', min: 5, max: 10000, value: '100' }, { key: 'site.Rs', min: 5, max: 60, value: '24' }, { key: 'site.If', min: 0, max: 100, value: '0' }],
    virtualRead: sdbVirtualRead, virtualWrite: sdbVirtualWrite,
    names: { kv: ['HV voltage', 'kV'], lv: ['LV voltage', 'kV'], circuits: ['Lines and cables, and the sides they cross'], scheme: ['Busbar scheme'], txs: ['Transformers'], mva: ['Rating of each transformer', 'MVA'], draw: ['Drawing style'] } },
];

/* ── Probes (run in the page) ─────────────────────────────────────────────────
   What a link set beyond the fields, for a kept link's "probe" to name. The names a probe
   returns are frozen with the links that name them: add, never rename. */
// Global Income Tax Calculator: the jobs as loaded, by country and place, and which one the form shows.
export function gscProbe() {
  const g = window.__GSC;
  if (!g) return {};
  const jobs = g.JOBS();
  return { count: jobs.length, countries: jobs.map(j => j.country), active: g.active() };
}
export function defaultProbe() {
  const prov = window.SharedShare && typeof SharedShare.provider === 'function' ? SharedShare.provider() : null;
  const body = prov ? prov.save() : null;
  return body && body.state && body.state.__extra && typeof body.state.__extra === 'object' ? body.state.__extra : {};
}
// Rent vs Own: the saved __extra, and what the page shows of it (shown: the mode each
// section is in, and how many rows each list draws).
export function rvoProbe() {
  const prov = window.SharedShare && typeof SharedShare.provider === 'function' ? SharedShare.provider() : null;
  const body = prov ? prov.save() : null;
  const seg = id => { const b = document.querySelector('#' + id + ' .seg-btn.active'); return b ? b.dataset.val : null; };
  const rows = id => { const w = document.getElementById(id); return w ? w.children.length : 0; };
  return Object.assign({}, body && body.state && body.state.__extra, {
    shown: {
      mortgageMode: seg('mortgageModeGroup'), ownCostsMode: seg('ownCostsModeGroup'), rentCostsMode: seg('rentCostsModeGroup'),
      ratePeriods: rows('ratePeriodRows'), ownSetupCosts: rows('ownSetupCostRows'),
      ownOngoingCosts: rows('ownOngoingCostRows'), rentOngoingCosts: rows('rentOngoingCostRows')
    }
  });
}

/* ── Quick Start readers (run in the page) ────────────────────────────────────
   Contract: return null when the page has none, else
     { groups: [{ key?, alias?, title, note?, items: [{ key, title, values?, extra?, extraLabel? }] }],
       short?: [line, ...] }
   groups   items under a heading (Rent vs Own: a city); a group's own key, when given, is a
            valid qs too and loads the item named by alias
   values   the form values the Quick Start writes, keyed by field key, as a link carries
            them; the docs print what each group shares once, and agent-doc resolves the
            example's {key} placeholders from them
   extra    a line for state outside the fields (a rate schedule); printed after extraLabel
            (default "Loan")
   short    the lines the HTML section shows in place of the full list (default: every key) */
export function defaultQuickStarts() {
  const btns = Array.from(document.querySelectorAll('.quick-start-btn[data-preset]'));
  if (!btns.length) return null;
  const seen = new Set(), items = [];
  btns.forEach(b => {
    const key = b.getAttribute('data-preset');
    if (seen.has(key)) return;
    seen.add(key);
    items.push({ key, title: (b.getAttribute('title') || b.textContent || '').replace(/\s+/g, ' ').trim() });
  });
  return { groups: [{ title: '', items }] };
}

// Borrowing Capacity: each Quick Start button is pressed and the form read, so the docs
// print what the scenario really sets: every field, and the five view switches (incMode,
// incWho, debtsMode, loanMode, capsMode, which a link may name), that differs from the
// page's own start. Run on a fresh page that is left changed (agent-doc closes it).
export function bcQuickStarts() {
  const btns = Array.from(document.querySelectorAll('.quick-start-btn[data-preset]'));
  if (!btns.length || !window.SharedAgent || !window.__BC) return null;
  const fields = SharedAgent.fields();
  const snap = () => {
    const o = {};
    fields.forEach(f => {
      if (f.type === 'c') { o[f.key] = !!f.el.checked; return; }
      const v = window.SharedNum ? SharedNum.read(f.el) : f.el.value, n = Number(String(v).replace(/[,$\s]/g, ''));   // the stored form
      o[f.key] = f.el.hasAttribute('data-min') && v.trim() !== '' && Number.isFinite(n) ? String(n) : v;
    });
    Object.assign(o, window.__BC.UI);
    return o;
  };
  const start = snap();
  const items = [];
  btns.forEach(b => {
    const key = b.getAttribute('data-preset');
    if (items.some(it => it.key === key)) return;
    b.click();
    const now = snap(), values = {};
    Object.keys(now).forEach(k => { if (now[k] !== start[k]) values[k] = now[k]; });
    const label = b.textContent.replace(/\s+/g, ' ').trim();
    // The button's label only: its tooltip talks about the answer, which a chatbot must not.
    items.push({ key, title: label, values });
  });
  return { groups: [{ title: '', items }] };
}

// Rent vs Own: a city, then one of its homes (rentvsownhouse/quickstart-data.js, applied by
// applyPreset in its script.js, opened from the address by ?qs=<city>/<home>).
export function rvoQuickStarts(lang) {
  const Q = window.RVO_QS;
  if (!Q) return null;
  const D = Q.data;
  // applyPreset writes every field in Q.FIELDS but initialCash, which it leaves blank.
  const fields = Q.FIELDS.filter(f => f !== 'initialCash');
  const pct = n => String(+(+n).toFixed(3));
  const schedule = rp => rp.map((p, i) => (p.type === 'fixed' ? 'fixed ' + pct(p.rate) + '%'
      : 'floating ' + pct(p.rateMin) + ' to ' + pct(p.rateMax) + '%') +
    ' to year ' + p.toYear).join(', then ');
  const groups = D.cities.map(c => {
    const homes = Q.homes(c.key);
    return {
      key: c.key,
      alias: Q.id(c.key, Q.defaultType(c.key)),
      title: c.city + ', ' + Q.countryText(c, lang) + ' (' + c.currencyCode + ', figures as of ' + c.asOf + ')',
      items: homes.map(t => {
        const p = Q.preset(Q.id(c.key, t));
        const values = {};
        fields.forEach(f => { values[f] = p[f]; });
        return {
          key: p.id,
          title: Q.typeText(t, 'name', lang),
          values,
          extra: p.ratePeriods ? 'a staged loan, so it opens in the Detailed mortgage mode with the rate schedule ' +
            schedule(p.ratePeriods) + ' (mortgageRate, its average, is then not used)' : ''
        };
      })
    };
  });
  const months = { '01': 'Jan', '02': 'Feb', '03': 'Mar', '04': 'Apr', '05': 'May', '06': 'Jun',
    '07': 'Jul', '08': 'Aug', '09': 'Sep', '10': 'Oct', '11': 'Nov', '12': 'Dec' };
  const asOf = /^(\d{4})-(\d{2})/.exec(D.asOf || '');
  return {
    groups,
    short: [
      'qs=<city>/<home> starts from a typical home in that city, with its local price, rent, loan, setup and running costs and growth' +
        (asOf ? ' (figures as of ' + months[asOf[2]] + ' ' + asOf[1] + ')' : '') + '.',
      'Cities: ' + D.cities.map(c => c.key).join(', ') + '.',
      'Homes: ' + D.types.map(t => t.key).join(', ') + '. Not every city has every home; qs=<city> alone loads its 2-bedroom apartment (or its first home).',
    ]
  };
}

// Financial Freedom: each Quick Start button is pressed and the form read, so the docs print
// what the plan really sets: every field that differs from the page's own start, the three
// switches (savingsMode, expenseMode, incomeMode) and the life-stage rows in the stages= and
// inStages= syntax (window.FF_QS, financialfreedom/script.js). ageRetire is left out: the tool
// opens on the age the plan is free, which is its answer. incomeNowName is a fixed label.
export function ffQuickStarts() {
  const btns = Array.from(document.querySelectorAll('.quick-start-btn[data-preset]'));
  const Q = window.FF_QS;
  if (!btns.length || !Q || !window.SharedAgent) return null;
  const fields = SharedAgent.fields().filter(f => f.key !== 'ageRetire' && f.key !== 'incomeNowName');
  const snap = () => {
    const o = {};
    fields.forEach(f => {
      if (f.type === 'c') { o[f.key] = !!f.el.checked; return; }
      if (f.type === 'r') { const r = f.els.filter(x => x.checked)[0]; o[f.key] = r ? r.value : ''; return; }
      const v = window.SharedNum ? SharedNum.read(f.el) : f.el.value, n = Number(String(v).replace(/[,$\s]/g, ''));   // the stored form
      o[f.key] = f.el.hasAttribute('data-min') && v.trim() !== '' && Number.isFinite(n) ? String(n) : v;
    });
    return o;
  };
  const start = snap();
  const items = [];
  btns.forEach(b => {
    const key = b.getAttribute('data-preset');
    if (items.some(it => it.key === key)) return;
    b.click();
    const now = snap(), values = {}, r = Q.rows(key);
    Object.keys(now).forEach(k => { if (now[k] !== start[k]) values[k] = now[k]; });
    ['savingsMode', 'incomeMode', 'expenseMode'].forEach(k => { if (r[k] !== 'savings' && r[k] !== 'simple') values[k] = r[k]; });
    // In parentheses, so the docs' figure reader leaves the lists alone.
    const extra = [];
    if (r.stages.length) extra.push('Money out (stages=' + r.stages.join(',') + ')');
    if (r.inStages.length) extra.push('Money in (inStages=' + r.inStages.join(',') + ')');
    // The button's label only: its tooltip talks about the answer, which a chatbot must not.
    items.push({ key, title: b.textContent.replace(/\s+/g, ' ').trim(), values, extra: extra.join('; '), extraLabel: 'Life stages' });
  });
  return {
    groups: [{ title: '', items }],
    short: ['qs takes one of: ' + items.map(it => it.key).join(', ') + '. Each fills every tab with a worked plan; a link sends only what differs from it.']
  };
}

// Valuate Everything: the four worked tables (window.VE_QS, valuateeverything/script.js). Each
// one's columns in the columns= syntax and how many listings and items it brings, in
// parentheses so the docs' figure reader leaves the lists alone.
export function veQuickStarts() {
  const Q = window.VE_QS;
  if (!Q) return null;
  const names = {};
  document.querySelectorAll('.quick-start-btn[data-preset]').forEach(b => {
    names[b.getAttribute('data-preset')] = (b.textContent || '').replace(/\s+/g, ' ').trim();
  });
  const items = Q.keys.map(key => {
    const p = Q.preset(key);
    return {
      key, title: names[key] || key,
      values: { currency: p.currency },
      extra: p.listings + ' listings and ' + p.items + ' example items to buy (columns=' + p.columns + '). A listing\'s fields: ' +
        p.rowFields.join(', ') + '. An item\'s fields: ' + p.itemFields.join(', '),
      extraLabel: 'Table'
    };
  });
  return {
    groups: [{ title: '', items }],
    short: ['qs takes one of: ' + Q.keys.join(', ') + '. Each fills the table with real listings and two example items; columns, listings and items in the link replace its table whole.']
  };
}
// Valuate Everything: the saved table (columns, listings, items) and how many rows and cards the page draws.
export function veProbe() {
  const prov = window.SharedShare && typeof SharedShare.provider === 'function' ? SharedShare.provider() : null;
  const body = prov ? prov.save() : null;
  const x = body && body.state && body.state.__extra ? body.state.__extra : {};
  const cols = Array.isArray(x.columns) ? x.columns : [], rows = Array.isArray(x.rows) ? x.rows : [];
  return {
    columns: cols.map(c => ({ id: c.id, name: c.name, type: c.type, unit: c.unit })),
    rowCount: rows.length, firstRow: rows[0] || null, lastRow: rows[rows.length - 1] || null,
    items: (Array.isArray(x.items) ? x.items : []).map(it => ({ name: it.name, asking: it.asking, vals: it.vals })),
    shown: { rows: document.querySelectorAll('#gridWrap tbody tr').length, items: document.querySelectorAll('#itemList .item-card').length }
  };
}

// Project tools: the Quick Start projects (window.PS_QS, project-kit/workspace.js), each one's plan in the
// tasks= and resources= syntax, so a link can start from one and change what it needs. A Quick Start is dated
// from the day it is opened (project-kit/presets.js), so only what never moves is printed: its calendar and
// its plan without the dated fields (Deadline and the actuals), and no start or finish date.
export function psQuickStarts() {
  const Q = window.PS_QS, L = window.PSPresets, H = window.PSHolidays;
  if (!Q || !L) return null;
  const names = {};
  document.querySelectorAll('.quick-start-btn[data-preset]').forEach(b => {
    names[b.getAttribute('data-preset')] = (b.textContent || '').replace(/\s+/g, ' ').trim();
  });
  const keys = Q.keys();
  const DAY = { 5: 'Friday', 6: 'Saturday', 0: 'Sunday' };
  const items = keys.map(key => {
    const p = Q.preset(key), spec = L.list[key] || {}, cal = spec.cal || {};
    const plan = p.tasks.split(';').map(row => row.split(':').slice(0, 5).join(':').replace(/:+$/, '')).join(';');
    const hol = cal.hol && H && H.get(cal.hol);
    const days = cal.mode === 'business'
      ? 'business days, ' + (cal.weekend || [6, 0]).map(w => DAY[w]).join(' and ') + ' off' + (hol ? ', with the ' + hol.label + ' public holidays (holidays=' + hol.key + ')' : '')
      : 'calendar days';
    const now = key === 'textbook' ? 'It starts next Monday, with no progress yet.' : 'It is dated so that today falls part way through, with actuals to today as its status date.';
    return {
      key, title: names[key] || key, values: {},
      extra: p.name + ': ' + p.rows + ' rows, ' + p.links + ' links, ' + p.res + ' resources, counted in ' + days + ', weighted by ' + p.weight + '. ' + now + ' ' +
        'Its plan: tasks=' + plan + (p.resources ? ' resources=' + p.resources : ' (no resources)'),
      extraLabel: 'Project'
    };
  });
  return {
    groups: [{ title: '', items }],
    short: ['qs takes one of: ' + keys.join(', ') + '. Each loads a whole worked project; tasks and resources in the link replace its tables whole.']
  };
}
// Organisation Chart Maker: each Quick Start's sheets in the link's own syntax (window.OC_QS, script.js),
// written from the same organisation its button loads.
export function ocQuickStarts() {
  const Q = window.OC_QS;
  if (!Q) return null;
  const keys = Q.keys();
  const items = keys.map(key => {
    const o = Q.preset(key);
    return {
      key, title: Q.label(key), values: {},
      extra: o.name + ': ' + o.persons + ' people in ' + o.rows + ' rows, ' + o.teamCount + ' teams, ' + o.roleCount + ' roles; ' +
        (o.tops.length === 1 ? o.tops[0] + ' at the top' : o.tops.join(' and ') + ' at the top') + '. Its sheets: roles=' + o.roles + ' teams=' + o.teams,
      extraLabel: 'Organisation'
    };
  });
  return {
    groups: [{ title: '', items }],
    short: ['qs takes one of: ' + keys.join(', ') + '. Each loads a whole worked organisation; people, roles and teams in the link replace its sheets whole.']
  };
}
// Organisation Chart Maker: the organisation as loaded, each sheet in the link's syntax, and the view (window.OC_AGENT).
export function ocProbe() {
  return window.OC_AGENT ? window.OC_AGENT.state() : null;
}
// Project Scheduler: a dur.<WBS> key as the project holds it, and typed into its row's Duration cell.
export function psVirtualRead(key) { return window.PS_AGENT ? window.PS_AGENT.get(key) : ''; }
export function psVirtualWrite([key, value]) { window.PS_AGENT.set(key, value); }
// Project tools: the project as loaded (name, start, status date, calendar, every row with its plan and actuals,
// the links, the resources) and what the schedule makes of it, from the page's own state (window.PSApp).
export function psProbe() {
  const A = window.PSApp, PS = window.PSched;
  if (!A || !PS) return null;
  const p = A.project(), S = A.schedule(), ol = PS.outline(p.rows), code = {}, res = {};
  p.rows.forEach((r, i) => { code[r.id] = ol.code[i]; });
  p.res.forEach(r => { res[r.id] = r.name; });
  const asg = list => (list || []).map(a => res[a.r] + (a.q != null ? '[' + a.q + ']' : '')).join(', ');
  const r2 = v => v == null || !isFinite(v) ? null : Math.round(v * 100) / 100;
  const cal = PS.normCal(p.cal);
  return {
    name: p.name, start: p.start, status: p.status || '', rowCount: p.rows.length,
    days: cal.mode, weekend: cal.weekend.slice().sort().join(','), holidays: cal.hol.length, lieu: cal.lieu, weightBy: p.weightBy, etcBy: p.etcBy || '', cur: p.cur || '',
    rows: p.rows.map((r, i) => ({ code: ol.code[i], name: r.name, dur: r.dur, ms: r.ms, phase: ol.isParent[i], deadline: r.deadline || '',
      res: asg(r.asg), pct: r.pct == null ? null : r.pct, aStart: r.aStart || '', aFinish: r.aFinish || '', ares: asg(r.aAsg) })),
    links: p.links.map(L => code[L.from] + ' ' + L.type + (L.lag ? (L.lag > 0 ? '+' : '') + L.lag : '') + ' ' + code[L.to]),
    res: p.res.map(r => ({ name: r.name, type: r.type, cap: r.cap, from: r.from, to: r.to, price: r.price == null ? null : r.price })),
    // The plan's finish and the forecast one, with actuals to the status date.
    finish: S && S.acts.length ? PS.iso(S.finish - 1) : '',
    forecast: S && S.acts.length ? PS.iso(S.upd.finish - 1) : '',
    // What the work costs and how much of it is done, weighted as the project says, and its earned value.
    cost: S ? S.cost : 0, pct: S ? r2(S.pct) : 0,
    evm: S ? { bac: r2(S.evm.bac), pv: r2(S.evm.pv), ev: r2(S.evm.ev), ac: r2(S.evm.ac), etc: r2(S.evm.etc), eac: r2(S.evm.eac) } : null,
    critical: S ? S.counts.critical : 0, late: S ? S.counts.late : 0, conflicts: S ? S.counts.conflicts : 0,
    flagged: S ? S.counts.flagged : 0, lateU: S ? S.counts.lateU : 0,
    // Where the diagrams' nodes are: the shape they were arranged to and which diagram holds a layout of its own.
    layout: p.lay ? { fit: p.lay.fit || '', arrow: !!p.lay.arrow, node: !!p.lay.node } : null,
    shown: { rows: document.querySelectorAll('#sheetBody tr[data-k]').length }
  };
}
// S-Curve Generator: the project as psProbe reads it, with what the curve makes of it (window.SCApp.result(),
// s-curve-generator/sc-engine.js). A probe runs in the page on its own, so psProbe comes with it, written into the function.
export const scProbe = new Function(`const psProbe = ${psProbe.toString()};
  const base = psProbe() || {}, A = window.SCApp;
  if (!A) return base;
  const R = A.result() || {}, T = R.toDate || {};
  const r2 = v => v == null || !isFinite(v) ? null : Math.round(v * 100) / 100;
  return Object.assign(base, {
    curve: { measure: R.measure, period: R.period, periods: (R.periods || []).length, total: r2(R.total),
      pv: r2(T.pv), ev: r2(T.ev), ac: r2(T.ac), etc: r2(T.etc), eac: r2(T.eac) }
  });`);

// Pisah vs Gabung: each Quick Start button is pressed and the form read, so the docs print what
// the household really sets: every field that differs from the page's own start, and inputMode
// (how income is entered: total or individual), which a link may name. Run on a fresh page that
// is left changed (agent-doc closes it). The three Quick Starts also put PTKP and the tax
// brackets back to the statutory values, which is the page's own start.
export function pvgQuickStarts() {
  const btns = Array.from(document.querySelectorAll('.quick-start-btn[data-preset]'));
  if (!btns.length || !window.SharedAgent || !window.__PVG) return null;
  const fields = SharedAgent.fields();
  const snap = () => {
    const o = {};
    fields.forEach(f => {
      if (f.type === 'c') { o[f.key] = !!f.el.checked; return; }
      const v = window.SharedNum ? SharedNum.read(f.el) : f.el.value, n = Number(String(v).replace(/[,$\s]/g, ''));   // the stored form
      o[f.key] = f.el.hasAttribute('data-min') && v.trim() !== '' && Number.isFinite(n) ? String(n) : v;
    });
    o.inputMode = window.__PVG.state().inputMode;
    return o;
  };
  const start = snap();
  const items = [];
  btns.forEach(b => {
    const key = b.getAttribute('data-preset');
    if (items.some(it => it.key === key)) return;
    b.click();
    const now = snap(), values = {};
    Object.keys(now).forEach(k => { if (now[k] !== start[k]) values[k] = now[k]; });
    // The button's label only: its tooltip talks about the answer, which a chatbot must not.
    items.push({ key, title: b.textContent.replace(/\s+/g, ' ').trim(), values });
  });
  return {
    groups: [{ title: '', items }],
    short: ['qs takes one of: ' + items.map(it => it.key).join(', ') + '. Each opens a worked household with the statutory PTKP and tax brackets; a link sends only what differs from it.']
  };
}

// Finance vs Cash: the six worked comparisons (window.FVC_QS, financingvscash/script.js).
// Each one's form values as a link carries them, and its loan offers written in the
// offers= list syntax, in parentheses so the docs' figure reader leaves them alone.
export function fvcQuickStarts() {
  const Q = window.FVC_QS;
  if (!Q) return null;
  const names = {};
  document.querySelectorAll('.quick-start-btn[data-preset]').forEach(b => {
    names[b.getAttribute('data-preset')] = (b.textContent || '').replace(/\s+/g, ' ').trim();
  });
  const items = Q.keys.map(key => {
    const p = Q.preset(key), b = p.base;
    return {
      key, title: names[key] || key,
      values: {
        currencySymbol: b.currencySymbol, purchaseCost: String(b.purchaseCost), offerPricing: !!b.offerPricing,
        availableCash: String(b.availableCash), baseRf: String(b.riskFree), rateConvention: b.rateConvention,
        inflationToggle: !!b.inflationOn, inflationRate: String(b.inflationRate), chartMetric: b.chartMetric,
        optTarget: b.optTarget, optMetric: b.optMetric
      },
      extra: p.count + ' loan offer' + (p.count > 1 ? 's' : '') + ' (offers=' + p.offers.join(',') + ')'
    };
  });
  return {
    groups: [{ title: '', items }],
    short: ['qs takes one of: ' + Q.keys.join(', ') + '. Each sets the purchase, cash and rates and brings its own loan offers; offers= in the link replaces them.']
  };
}
// Finance vs Cash: the saved __extra (the loan offers) and how many offer tabs the page draws.
export function fvcProbe() {
  const prov = window.SharedShare && typeof SharedShare.provider === 'function' ? SharedShare.provider() : null;
  const body = prov ? prov.save() : null;
  return Object.assign({}, body && body.state && body.state.__extra, {
    shown: { offers: document.querySelectorAll('#scenarioList .sc-tab').length }
  });
}

// Cost of Living Comparator: the six worked comparisons (window.COL_QS, costofliving-comparator/script.js).
// What each sets, as link keys, and its cities and rows in the cities= and rows= syntax, in
// parentheses so the docs' figure reader leaves the lists alone.
export async function colQuickStarts() {
  const Q = window.COL_QS;
  if (!Q) return null;
  await Q.ready;
  const names = {};
  document.querySelectorAll('.quick-start-btn[data-preset]').forEach(b => {
    names[b.getAttribute('data-preset')] = (b.textContent || '').replace(/\s+/g, ' ').trim();
  });
  const items = Q.keys.map(key => {
    const l = Q.link(key);
    return {
      key, title: names[key] || key,
      values: { detail: l.detail, goal: l.goal, target: l.target, salary: l.salary },
      extra: '(cities=' + l.cities + ') (rows=' + l.rows + ')', extraLabel: 'Cities and rows'
    };
  });
  return {
    groups: [{ title: '', items }],
    short: ['qs takes one of: ' + Q.keys.join(', ') + '. Each opens the Detailed table on a home city and its regional peers, with its monthly budget; a link sends only what differs from it.']
  };
}
// The Comparator's checks type into the page the way a reader would (window.__COL_AGENT).
export function colVirtualRead(key) { return window.__COL_AGENT ? window.__COL_AGENT.get(key) : ''; }
export function colVirtualWrite([key, value]) { window.__COL_AGENT.set(key, value); }

// Rent vs Own Sensitivity: the main page's city Quick Starts (window.RVO_QS), each opening as the table's one
// column. The values are only the figures this page takes (window.__RVOS_AGENT.keys), and the currency symbol
// is under this page's own key, currencySelect.
export function rvosQuickStarts(lang) {
  const Q = window.RVO_QS, A = window.__RVOS_AGENT;
  if (!Q || !A) return null;
  const D = Q.data, keys = new Set(A.keys);
  const fields = Q.FIELDS.filter(f => f === 'currencySymbol' || (f !== 'initialCash' && keys.has(f)));
  const pct = n => String(+(+n).toFixed(3));
  const schedule = rp => rp.map((p, i) => (p.type === 'fixed' ? 'fixed ' + pct(p.rate) + '%'
      : 'floating ' + pct(p.rateMin) + ' to ' + pct(p.rateMax) + '%') +
    ' to year ' + p.toYear).join(', then ');
  const groups = D.cities.map(c => {
    const homes = Q.homes(c.key);
    return {
      key: c.key,
      alias: Q.id(c.key, Q.defaultType(c.key)),
      title: c.city + ', ' + Q.countryText(c, lang) + ' (' + c.currencyCode + ', figures as of ' + c.asOf + ')',
      items: homes.map(t => {
        const p = Q.preset(Q.id(c.key, t));
        const values = {};
        fields.forEach(f => { values[f === 'currencySymbol' ? 'currencySelect' : f] = p[f]; });
        return {
          key: p.id,
          title: Q.typeText(t, 'name', lang),
          values,
          extra: p.ratePeriods ? 'a staged loan, so it opens in the Detailed mortgage mode with the rate schedule ' +
            schedule(p.ratePeriods) + ' (mortgageRate, its average, is then not used; naming mortgageRate in a link goes back to one fixed rate)' : ''
        };
      })
    };
  });
  const months = { '01': 'Jan', '02': 'Feb', '03': 'Mar', '04': 'Apr', '05': 'May', '06': 'Jun',
    '07': 'Jul', '08': 'Aug', '09': 'Sep', '10': 'Oct', '11': 'Nov', '12': 'Dec' };
  const asOf = /^(\d{4})-(\d{2})/.exec(D.asOf || '');
  return {
    groups,
    short: [
      'qs=<city>/<home> starts the table from a typical home in that city as its one column, with its local price, rent, loan, setup and running costs, growth and shared figures' +
        (asOf ? ' (figures as of ' + months[asOf[2]] + ' ' + asOf[1] + ')' : '') + '.',
      'Cities: ' + D.cities.map(c => c.key).join(', ') + '.',
      'Homes: ' + D.types.map(t => t.key).join(', ') + '. Not every city has every home; qs=<city> alone loads its 2-bedroom apartment (or its first home).',
    ]
  };
}
// Rent vs Own Sensitivity: the saved __extra (the columns, the shared figures, the modes) and how many columns the page draws.
export function rvosProbe() {
  const prov = window.SharedShare && typeof SharedShare.provider === 'function' ? SharedShare.provider() : null;
  const body = prov ? prov.save() : null;
  return Object.assign({}, body && body.state && body.state.__extra, {
    shown: { columns: document.querySelectorAll('.scen-name-input').length }
  });
}
// The checks type into the first column the way a reader would (window.__RVOS_AGENT).
export function rvosVirtual() {
  return [
    { key: 'propertyPrice', min: 50000, max: 1000000000000, value: '800000' },
    { key: 'mortgageRate', min: 0, max: 25, value: '6' },
    { key: 'houseGrowth', min: -10, max: 25, value: '5' },
    { key: 'rentAmount', min: 0, max: 1000000000000, value: '2800' },
    { key: 'downPaymentPct', min: 0, max: 100, value: '20' },
    { key: 'sellingCostPct', min: 0, max: 15, value: '2.5' }
  ];
}
export function rvosVirtualRead(key) { return window.__RVOS_AGENT ? window.__RVOS_AGENT.get(key) : ''; }
export function rvosVirtualWrite([key, value]) { window.__RVOS_AGENT.set(key, value); }

// Cost of Living Map: the six home cities (window.COLMAP_QS, costofliving-comparator/map/script.js).
export async function colmapQuickStarts() {
  const Q = window.COLMAP_QS;
  if (!Q) return null;
  await Q.ready;
  const names = {};
  document.querySelectorAll('.quick-start-btn[data-preset]').forEach(b => {
    names[b.getAttribute('data-preset')] = (b.textContent || '').replace(/\s+/g, ' ').trim();
  });
  const items = Q.keys.map(key => {
    const l = Q.link(key);
    return {
      key, title: names[key] || key,
      values: { salary: l.salary, expense: l.expense, detail: l.detail },
      extra: '(cities=' + l.cities + ') (rows=' + l.rows + ')', extraLabel: 'City and rows'
    };
  });
  return {
    groups: [{ title: '', items }],
    short: ['qs takes one of: ' + Q.keys.join(', ') + '. Each opens the map from a home city with its monthly budget; a link sends only what differs from it.']
  };
}

// DCA Scenario Explorer: the three worked comparisons (window.DCA_QS, dcasimulator/script.js).
// Each one's scenarios in the tickers= syntax, in parentheses so the docs' figure reader leaves
// the list alone.
export function dcaQuickStarts() {
  const Q = window.DCA_QS;
  if (!Q) return null;
  const names = {};
  document.querySelectorAll('.quick-start-btn[data-preset]').forEach(b => {
    names[b.getAttribute('data-preset')] = (b.textContent || '').replace(/\s+/g, ' ').trim();
  });
  const items = Q.keys.map(key => ({
    key, title: names[key] || key, values: {},
    extra: '(tickers=' + Q.tickers(key) + ')', extraLabel: 'Scenarios'
  }));
  return {
    groups: [{ title: '', items }],
    short: ['qs takes one of: ' + Q.keys.join(', ') + '. Each lays down a worked comparison on real tickers; tickers= and the plan keys in the link replace its scenarios, and a link sends only what differs from it.']
  };
}
// DCA Scenario Explorer: the saved scenarios (what the link made of them) and the settings beside them.
export function dcaProbe() {
  const prov = window.SharedShare && typeof SharedShare.provider === 'function' ? SharedShare.provider() : null;
  const body = prov ? prov.save() : null;
  const g = (body && body.global) || {};
  return {
    securities: ((body && body.securities) || []).map(s => ({ type: s.type, ticker: s.ticker, name: s.name, amount: s.amount,
      yearlyIncrease: s.yearlyIncrease, style: s.style, dayOrDate: s.dayOrDate, period: s.period, momentumPct: s.momentumPct })),
    global: { baseCurrency: g.baseCurrency, currencySymbol: g.currencySymbol, adjustInflation: g.adjustInflation, inflationCountry: g.inflationCountry,
      quoteCurrency: g.quoteCurrency, randomSeed: g.randomSeed, riskFreeRate: g.riskFreeRate, execTiming: g.execTiming,
      startDate: g.startDate, endDate: g.endDate },
    shown: { scenarios: document.querySelectorAll('#scenarioTabs .sc-tab').length }
  };
}

// DCA Portfolio: the three worked comparisons (window.PF_QS, dcasimulator/portfolio/script.js).
// Each portfolio in the p1= syntax, in parentheses so the docs' figure reader leaves the lists
// alone; the fields every portfolio of a Quick Start shares go in values, as a link carries them.
// PF_QS.read lays the Quick Start on the page (no run), so the caller closes the page after.
export function pfQuickStarts() {
  const Q = window.PF_QS;
  if (!Q) return null;
  const names = {};
  document.querySelectorAll('.quick-start-btn[data-preset]').forEach(b => {
    names[b.getAttribute('data-preset')] = (b.textContent || '').replace(/\s+/g, ' ').trim();
  });
  const num = n => String(+(+n).toFixed(2));
  const items = Q.keys.map(key => {
    const ps = Q.read(key);
    const order = ['topupAmount', 'topupYearlyInc', 'topupPeriod', 'rebalMethod', 'cwTiming', 'rebalPeriod', 'buyFee', 'sellFee', 'rfRate'];
    // Only the fields the Quick Start sets differently from a new portfolio matter; the rest are the page's own.
    const dflt = { topupAmount: 5000, topupYearlyInc: 0, topupPeriod: 'monthly', rebalMethod: 'towards-weight', cwTiming: 'at-topup',
      rebalPeriod: 'quarterly', buyFee: 0.1, sellFee: 0.1, rfRate: 0 };
    const uses = (f, p) => f !== 'cwTiming' && f !== 'rebalPeriod' ? true : p.fields.rebalMethod === 'constant-weight' &&
      (f === 'cwTiming' || p.fields.cwTiming === 'schedule');
    const shared = {}, own = ps.map(() => []);
    order.forEach(f => {
      const vals = ps.map(p => p.fields[f]);
      const set = ps.some((p, i) => uses(f, p) && String(vals[i]) !== String(dflt[f]));
      if (!set) return;
      const text = v => typeof v === 'number' ? num(v) : String(v);
      if (vals.every(v => String(v) === String(vals[0])) && ps.every(p => uses(f, p))) shared[f] = text(vals[0]);
      else ps.forEach((p, i) => { if (uses(f, p)) own[i].push(f + '=' + text(vals[i])); });
    });
    const lists = ps.map((p, i) => 'p' + (i + 1) + '=' + [...p.assets.map(a => a[0] + ':' + num(a[1])),
      'name=' + p.name.replace(/[:,]/g, ' '), ...own[i]].join(','));
    return { key, title: names[key] || key, values: shared, extra: lists.map(l => '(' + l + ')').join(' '), extraLabel: 'Portfolios' };
  });
  return {
    groups: [{ title: '', items }],
    short: ['qs takes one of: ' + Q.keys.join(', ') + '. Each lays down a worked comparison of two portfolios on real tickers; p1, p2 ... in the link replace its portfolios, and a link sends only what differs from it.']
  };
}
// DCA Portfolio: the saved portfolios (what the link made of them) and the settings beside them.
export function pfProbe() {
  const prov = window.SharedShare && typeof SharedShare.provider === 'function' ? SharedShare.provider() : null;
  const body = prov ? prov.save() : null;
  const g = (body && body.global) || {};
  return {
    portfolios: ((body && body.portfolios) || []).map(p => ({ name: p.name, assets: (p.assets || []).map(a => ({ type: a.type, ticker: a.ticker, weight: a.weight })),
      topupAmount: p.topup && p.topup.amount, topupYearlyInc: p.topup && p.topup.yearlyIncrease, topupPeriod: p.topupSched && p.topupSched.period,
      rfRate: p.rf && p.rf.rate, rebalMethod: p.rebal && p.rebal.method, cwTiming: p.rebal && p.rebal.cwTiming,
      rebalPeriod: p.rebalSched && p.rebalSched.period, buyFee: p.rebal && p.rebal.buyFee, sellFee: p.rebal && p.rebal.sellFee })),
    global: { baseCurrency: g.baseCurrency, currencySymbol: g.currencySymbol, adjustInflation: g.adjustInflation, inflationCountry: g.inflationCountry,
      quoteCurrency: g.quoteCurrency, randomSeed: g.randomSeed, execTiming: g.execTiming, startDate: g.startDate, endDate: g.endDate },
    shown: { portfolios: document.querySelectorAll('#portfolioTabs .pf-tab').length }
  };
}

// Load Flow Simulator: what each Quick Start network holds, by the visible name an el.<name>.<param>
// patch uses (read from LF.PRESETS, so it never goes stale), and the options a Quick Start puts back
// on their defaults (values). No "=" in the text: the checks read key=value pairs out of these lines.
export function lfQuickStarts() {
  const LF = window.LF;
  const btns = Array.from(document.querySelectorAll('.quick-start-btn[data-preset]'));
  if (!LF || !LF.PRESETS || !btns.length || !window.SharedAgent) return null;
  const values = {};
  SharedAgent.fields().forEach(f => {
    const el = f.el;
    if (f.type === 'c') values[f.key] = el.defaultChecked;
    else if (el.tagName === 'SELECT') values[f.key] = (Array.from(el.options).find(o => o.defaultSelected) || el.options[0]).value;
    else if (f.type === 'v') values[f.key] = el.defaultValue;
  });
  const num = n => String(+Number(n).toFixed(4));
  const items = btns.map(b => {
    const key = b.getAttribute('data-preset'), net = LF.load(LF.PRESETS[key]), byId = LF.byId(net), nm = e => LF.nameOf(e);
    const on = e => (e.bus != null && byId[e.bus] ? 'at ' + nm(byId[e.bus]) : 'on no bus');
    const ends = e => nm(byId[e.bus0]) + ' to ' + nm(byId[e.bus1]);
    const text = {
      Bus: e => nm(e) + ' (' + num(e.v_nom) + ' kV' + (e.v_mag_pu_set !== 1 ? ', holds ' + num(e.v_mag_pu_set) + ' p.u.' : '') + ')',
      Line: e => nm(e) + ' (' + [ends(e), e.type && 'type ' + e.type, e.length > 0 && num(e.length) + ' km', e.num_parallel > 1 && e.num_parallel + ' circuits'].filter(Boolean).join(', ') + ')',
      Transformer: e => nm(e) + ' (' + [ends(e), e.type ? e.type : num(e.s_nom) + ' MVA'].join(', ') + ')',
      Generator: e => nm(e) + ' (' + [e.control + ' ' + on(e), e.control !== 'Slack' && num(e.p_set) + ' MW',
        e.control === 'PQ' && e.q_set !== 0 && num(e.q_set) + ' MVAr'].filter(Boolean).join(', ') + ')',
      Load: e => nm(e) + ' (' + [on(e), num(e.p_set) + ' MW', num(e.q_set) + ' MVAr'].join(', ') + ')',
      ShuntImpedance: e => nm(e) + ' (' + [on(e), 'susceptance ' + num(e.b) + ' S'].join(', ') + ')',
      StorageUnit: e => nm(e) + ' (' + [on(e), num(e.p_set) + ' MW'].join(', ') + ')',
      Link: e => nm(e) + ' (' + [ends(e), num(e.p_set) + ' MW', 'efficiency ' + num(e.efficiency)].join(', ') + ')'
    };
    const plural = { Bus: 'Buses', Line: 'Lines', Transformer: 'Transformers', Generator: 'Generators', Load: 'Loads',
      ShuntImpedance: 'Shunts', StorageUnit: 'Storage', Link: 'Links' };
    const rows = LF.CLASSES.map(c => {
      const list = net.el.filter(e => e.c === c);
      return list.length ? plural[c] + ': ' + list.map(e => text[c](e)).join(', ') : '';
    }).filter(Boolean);
    return { key, title: (b.textContent || '').replace(/\s+/g, ' ').trim(), values, extra: rows.join('.\n    '), extraLabel: 'Parts' };
  });
  return { groups: [{ title: '', items }] };
}
// Load Flow Simulator: the network on screen, one entry per element under its visible name, with the
// parameters an el.<name>.<param> patch or json can set (the saved names and units).
export function lfProbe() {
  const L = window.__lf;
  if (!L) return {};
  const m = L.app.model, byId = L.LF.byId(m), out = { name: m.name, counts: {}, el: {} };
  m.el.forEach(e => {
    out.counts[e.c] = (out.counts[e.c] || 0) + 1;
    const o = { c: e.c };
    Object.keys(L.LF.DEFAULTS[e.c]).forEach(k => { o[k] = e[k]; });
    if (e.bus != null && byId[e.bus]) o.bus = L.LF.nameOf(byId[e.bus]);
    if (e.bus0 != null && byId[e.bus0]) o.bus0 = L.LF.nameOf(byId[e.bus0]);
    if (e.bus1 != null && byId[e.bus1]) o.bus1 = L.LF.nameOf(byId[e.bus1]);
    out.el[L.LF.nameOf(e)] = o;
  });
  return out;
}
// Load Flow Simulator: true once the load flow has converged and its results are drawn, and they are
// this network's (every bus and branch on screen has one, so an earlier network's result does not count).
export function lfSolved() {
  const L = window.__lf, a = L && L.app, r = a && a.res && a.res.report, btn = document.getElementById('runBtn');
  const conv = document.getElementById('mConv');
  if (!r || !r.ok || !r.converged || !a.solvedKey || !btn || btn.getAttribute('aria-busy') === 'true' || !conv) return false;
  if (conv.classList.contains('neg') || !/iteration|DC, linear/.test(conv.textContent)) return false;
  const bus = a.model.el.filter(e => e.c === 'Bus'), br = a.model.el.filter(e => L.LF.BRANCH[e.c]);
  return bus.length > 0 && Object.keys(a.res.bus).length === bus.length && bus.every(b => a.res.bus[b.id]) &&
    Object.keys(a.res.br).length === br.length && br.every(e => a.res.br[e.id]);
}

// Solar Farm Site Optimiser: each stored site's fields, read from its file (qs/<key>.json), and what is drawn on it.
export async function sfQuickStarts() {
  const { STORED } = await import(new URL('js/stored.js', location.href).href);
  const base = {};
  SharedAgent.fields().forEach(f => {
    const el = f.el;
    if (f.type === 'c') base[f.key] = el.defaultChecked;
    else if (el.tagName === 'SELECT') base[f.key] = (Array.from(el.options).find(o => o.defaultSelected) || el.options[0]).value;
    else base[f.key] = el.defaultValue;
  });
  const items = [];
  for (const [key, q] of Object.entries(STORED)) {
    const f = await (await fetch(new URL('../qs/' + key + '.json', location.href))).json(), values = { ...base };
    for (const [k, v] of Object.entries(f.set)) values[k] = typeof v === 'boolean' ? v : String(v);
    const d = f.doc, lines = (d.lines || []).length;
    items.push({ key, title: q.name + ', ' + q.place, values, extraLabel: 'Land',
      extra: [q.size, d.keep && d.keep.length && d.keep.length + ' areas kept clear by hand', lines && lines + ' revenue lines'].filter(Boolean).join(', ') });
  }
  return { groups: [{ title: '', items }] };
}
// Solar Farm Site Optimiser: the land and what is drawn on it, beyond the fields.
export function sfProbe() {
  const d = window.SFApp && window.SFApp.S.doc;
  if (!d) return {};
  const ha = d.rings.reduce((s, r) => s + Math.abs(r.reduce((a, p, i) => { const q = r[(i + 1) % r.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2, 0) / 1e4;
  return { qs: d.qs || null, name: d.name || '', pieces: d.rings.length, ha: Math.round(ha), grid: !!d.grid, keep: d.keep.map(k => k.name || ''),
    lines: d.lines.map(l => l.scheme || l.name || l.type), buildOver: d.offKinds, parts: d.parts.map(p => p.kind), earthworks: d.works.map(w => w.kind) };
}
// Solar Farm Site Optimiser: true once the search the link asked for has finished and its layout is drawn.
export function sfSolved() {
  const S = window.SFApp && window.SFApp.S;
  return !!(S && S.results && S.fig && S.fig.pdc > 0 && !S.searching && !S.busy && !S.stale);
}

// ED/UC Simulator: what each Quick Start network holds, by the visible name an el.<name>.<param> patch
// uses (read from ED.PRESETS, so it never goes stale), and the options and horizon it sets (values).
// No "=" in the text: the checks read key=value pairs out of these lines.
export function edQuickStarts() {
  const ED = window.ED;
  const btns = Array.from(document.querySelectorAll('.quick-start-btn[data-preset]'));
  if (!ED || !ED.PRESETS || !btns.length || !window.SharedAgent) return null;
  const num = n => String(+Number(n).toFixed(4));
  const items = btns.map(b => {
    const key = b.getAttribute('data-preset'), pre = ED.PRESETS[key], net = ED.load(pre.model), byId = ED.byId(net), nm = e => ED.nameOf(e);
    const o = ED.solveOptions(pre.opts), days = o.hours % 24 === 0;
    const values = { edMode: o.mode, edSpan: String(days ? o.hours / 24 : o.hours), edSpanUnit: days ? 'd' : 'h' };
    const on = e => 'at ' + (byId[e.bus] ? nm(byId[e.bus]) : 'no bus');
    const ends = e => nm(byId[e.bus0]) + ' to ' + nm(byId[e.bus1]);
    // A unit Based on location: where it stands (its weather from NASA POWER), else its shape.
    const shape = e => e.loc ? 'based on location at ' + (e.loc.name ? e.loc.name + ' ' : '') + '(' + e.loc.lat + ',' + e.loc.lon + '), weather year ' + (e.loc.yr || 2025)
      : e.prof && ED.PROFILES[e.prof] ? ED.PROFILES[e.prof].label.toLowerCase() : '';
    const text = {
      Bus: e => nm(e) + ' (' + num(e.v_nom) + ' kV)',
      Line: e => nm(e) + ' (' + [ends(e), e.s_nom > 0 ? num(e.s_nom) + ' MW' : 'no limit'].join(', ') + ')',
      Transformer: e => nm(e) + ' (' + [ends(e), num(e.s_nom) + ' MVA'].join(', ') + ')',
      Generator: e => nm(e) + ' (' + [on(e), num(e.p_nom) + ' MW', num(e.marginal_cost) + ' per MWh', e.committable && 'committable', shape(e)].filter(Boolean).join(', ') + ')',
      Load: e => nm(e) + ' (' + [on(e), 'peak ' + num(e.p_set) + ' MW', shape(e)].filter(Boolean).join(', ') + ')',
      StorageUnit: e => nm(e) + ' (' + [on(e), num(e.p_nom) + ' MW', num(e.max_hours) + ' h', 'efficiency ' + num(e.eff)].join(', ') + ')',
      Link: e => nm(e) + ' (' + [ends(e), num(e.p_nom) + ' MW', 'efficiency ' + num(e.efficiency)].join(', ') + ')'
    };
    const plural = { Bus: 'Buses', Line: 'Lines', Transformer: 'Transformers', Generator: 'Generators', Load: 'Loads', StorageUnit: 'Storage', Link: 'Links' };
    const rows = ED.CLASSES.map(c => {
      const list = net.el.filter(e => e.c === c);
      return list.length ? plural[c] + ': ' + list.map(e => text[c](e)).join(', ') : '';
    }).filter(Boolean);
    return { key, title: (b.textContent || '').replace(/\s+/g, ' ').trim(), values, extra: rows.join('.\n    '), extraLabel: 'Parts' };
  });
  return { groups: [{ title: '', items }] };
}
// ED/UC Simulator: the network on screen, one entry per element under its visible name, with the
// parameters an el.<name>.<param> patch or json can set (the saved names and units).
export function edProbe() {
  const E = window.__ed;
  if (!E) return {};
  const m = E.app.model, byId = E.ED.byId(m), out = { name: m.name, counts: {}, el: {} };
  m.el.forEach(e => {
    out.counts[e.c] = (out.counts[e.c] || 0) + 1;
    const o = { c: e.c };
    Object.keys(E.ED.DEFAULTS[e.c]).forEach(k => { o[k] = e[k]; });
    if (e.bus != null && byId[e.bus]) o.bus = E.ED.nameOf(byId[e.bus]);
    if (e.bus0 != null && byId[e.bus0]) o.bus0 = E.ED.nameOf(byId[e.bus0]);
    if (e.bus1 != null && byId[e.bus1]) o.bus1 = E.ED.nameOf(byId[e.bus1]);
    out.el[E.ED.nameOf(e)] = o;
  });
  // Whether Run dispatch is waiting (a link with run=0): true only while the network is unsolved and nothing is solving it.
  // While it waits, resultShown says whether a result is drawn anyway (a pre-solved Quick Start would be); it is left out
  // otherwise, as a solve in flight makes it change from one read to the next.
  const btn = document.getElementById('runBtn');
  out.runPending = !!btn && btn.classList.contains('needs-run') && !btn.disabled;
  if (out.runPending) out.resultShown = !!E.app.res || /\d/.test((document.getElementById('mCost') || {}).textContent || '');
  return out;
}
// ED/UC Simulator: true once the dispatch has solved this network and its results are drawn (the Run
// button is idle and not lit, what was solved is what is on screen, and the cost card has a figure).
export function edSolved() {
  const E = window.__ed, a = E && E.app, r = a && a.res && a.res.report, btn = document.getElementById('runBtn');
  const cost = document.getElementById('mCost');
  if (!r || !r.ok || !a.solvedKey || !btn || btn.getAttribute('aria-busy') === 'true' || btn.classList.contains('needs-run') || !cost) return false;
  return a.solvedKey === E.solveKey() && /\d/.test(cost.textContent) && !cost.classList.contains('neg');
}

// Capacity Expansion Planner: each Quick Start is pressed and the form read, so the docs print what the
// scenario really sets (every field that differs from the page's own start), and the technologies it plans
// with under the visible names a tech.<name>.<param> patch uses (read from CX.PRESETS, so it never goes stale).
// No "=" in the text: the checks read key=value pairs out of these lines. Run on a fresh page that is left changed.
export function cxQuickStarts() {
  const X = window.__cx, CX = X && X.CX;
  const btns = Array.from(document.querySelectorAll('.quick-start-btn[data-preset]'));
  if (!CX || !btns.length || !window.SharedAgent) return null;
  const fields = SharedAgent.fields();
  const snap = () => {
    const o = {};
    fields.forEach(f => { o[f.key] = f.type === 'c' ? !!f.el.checked : f.el.value; });
    return o;
  };
  const num = n => String(+Number(n).toFixed(4));
  const start = snap(), items = [];
  btns.forEach(b => {
    const key = b.getAttribute('data-preset');
    if (items.some(it => it.key === key)) return;
    X.applyPreset(key);
    const now = snap(), values = {};
    Object.keys(now).forEach(k => { if (now[k] !== start[k]) values[k] = now[k]; });
    const plan = CX.load(CX.PRESETS[key].plan);
    const rows = plan.tech.map(e => {
      const bits = [CX.KIND_WORD[e.kind].toLowerCase()];
      if (e.exist > 0) bits.push('existing ' + num(e.exist) + ' MW' + (e.retire ? ', retires ' + e.retire : ''));
      if (e.build) bits.push('can build at ' + num(e.capex) + ' per kW' + (e.from ? ' from ' + e.from : '') + (e.max ? ', at most ' + num(e.max) + ' MW' : '') + (e.unit ? ', in ' + num(e.unit) + ' MW units' : ''));
      else bits.push('no new build');
      // A farm Based on location: where it stands, the weather year and the capacity factor that weather gives.
      const l = (e.kind === 'pv' || e.kind === 'wind') && CX.isLoc(e.prof) ? e.prof.loc : null;
      if (l) bits.push('based on location at ' + (l.name ? l.name + ' ' : '') + '(' + l.lat + ',' + l.lon + '), weather year ' + (l.yr || 2025) + ', capacity factor ' + num(e.cf));
      return CX.nameOf(e) + ': ' + bits.join(', ');
    });
    const shape = CX.PROFILES[CX.loadBase(plan.load)].label.toLowerCase();
    items.push({ key, title: (b.textContent || '').replace(/\s+/g, ' ').trim(), values,
      extra: 'demand shape ' + shape + '; ' + rows.join('; '), extraLabel: 'Plan' });
  });
  return { groups: [{ title: '', items }] };
}
// Capacity Expansion Planner: the plan on screen, one entry per technology under its visible name, with the
// values a tech.<name>.<param> patch or json can set (the saved names and units), and whether Run plan is
// waiting. runPending is true only while the plan is unsolved and nothing is solving it (a link with run=0);
// it is false the moment a solve starts, so it holds the same whenever it is read.
export function cxProbe() {
  const X = window.__cx;
  if (!X) return {};
  const CX = X.CX, m = X.app.model, out = { load: CX.loadBase(m.load), counts: { tech: m.tech.length }, tech: {} };
  m.tech.forEach(e => {
    const o = {};
    Object.keys(CX.DEFAULTS).forEach(k => { o[k] = e[k]; });
    // A solar or wind farm's place, when it is based on location (null on the climate's sun or wind or a file).
    if (e.kind === 'pv' || e.kind === 'wind') o.loc = CX.isLoc(e.prof) ? e.prof.loc : null;
    out.tech[CX.nameOf(e)] = o;
  });
  const btn = document.getElementById('runBtn');
  out.runPending = !!btn && btn.classList.contains('needs-run') && !btn.disabled;
  return out;
}
// Capacity Expansion Planner: true once the planner has solved this plan and its results are drawn (Run plan is
// idle and not lit, what was solved is what is on screen, and the present-cost card has a figure).
export function cxSolved() {
  const X = window.__cx, a = X && X.app, r = a && a.res && a.res.report, btn = document.getElementById('runBtn');
  const npv = document.getElementById('mNpv');
  if (!r || !r.ok || !a.solvedKey || !btn || btn.getAttribute('aria-busy') === 'true' || btn.classList.contains('needs-run') || !npv) return false;
  return a.solvedKey === X.solveKey() && /\d/.test(npv.textContent);
}

// The Workflow Builders (PowerFactory, window.PFB; PSCAD, window.PXB): each Quick Start is a worked example workflow
// (templates/index.json). The two share these helpers, each finding whichever builder the page holds. The docs list its blocks
// by id, name and kind, and what the example sets that its block kind does not by default, so a blk.<id>.<setting> patch can
// name the block it means. Read from the template files and the block registry, so it never goes stale. No "=" in the text: the
// checks read key=value pairs out of these lines.
export async function pfbQuickStarts() {
  for (let i = 0; i < 200 && !((window.PXB || window.PFB) && (window.PXB || window.PFB).ready); i++) await new Promise(r => setTimeout(r, 100));
  const P = window.PXB || window.PFB;
  if (!P) return null;
  await Promise.all([P.canvasReady, P.runtimeReady, P.templatesReady]);
  const R = P.registry, W = P.workflow, list = P.templates();
  if (!list.length) return null;
  const word = v => typeof v === 'boolean' ? (v ? 'yes' : 'no') : v === '' || v == null ? 'empty' : String(v).replace(/\s+/g, ' ').slice(0, 60);
  const items = [];
  for (const t of list) {
    const text = await fetch('templates/' + t.file).then(r => r.text());
    const wf = W.loadWorkflow(text).wf;
    if (!wf) continue;
    const parts = wf.nodes.filter(n => n.type !== 'note' && R.getBlock(n.type)).map(n => {
      const def = R.getBlock(n.type), s = R.settingsOf(n), diff = [];
      for (const st of def.settings) {
        if (['list', 'schedule', 'file', 'code'].includes(st.kind)) continue;
        const v = s[st.key], d = st.default === undefined ? '' : st.default;
        if (st.kind === 'element') {
          const e = Object.assign({ cls: '', name: '', match: 'one' }, d && typeof d === 'object' ? d : {});
          ['name', 'cls', 'match'].forEach(k => { if (v[k] !== e[k]) diff.push(st.key + '.' + k + ' ' + word(v[k])); });
        } else if (JSON.stringify(v) !== JSON.stringify(d)) diff.push(st.key + ' ' + word(v));
      }
      return n.id + ' "' + R.displayName(n).replace(/"/g, "'") + '" (' + n.type + ')' + (diff.length ? ' with ' + diff.join(', ') : '');
    });
    items.push({ key: t.id, title: t.title, values: {}, extra: parts.join('.\n    '), extraLabel: 'Blocks' });
  }
  return {
    groups: [{ title: '', items }],
    short: ['qs takes one of: ' + items.map(it => it.key).join(', ') + '. Each opens a worked example workflow. Change its blocks by id with blk.<id>.<setting> (the reference lists each one\'s blocks), or send a whole workflow in json.']
  };
}
// The block types a json workflow is made of, from the registry: kind, wires and settings, in palette order.
export async function pfbReference() {
  for (let i = 0; i < 200 && !((window.PXB || window.PFB) && (window.PXB || window.PFB).ready); i++) await new Promise(r => setTimeout(r, 100));
  const P = window.PXB || window.PFB;
  if (!P) return null;
  const R = P.registry, pscad = !!window.PXB;
  const num = n => String(+Number(n).toFixed(6));
  const dflt = st => st.default === undefined || st.default === null || st.default === '' ? '' : ' default ' + (typeof st.default === 'boolean' ? (st.default ? 'yes' : 'no') : num2(st.default));
  const num2 = v => typeof v === 'number' ? num(v) : String(v).replace(/\s+/g, ' ').slice(0, 40);
  const setting = st => {
    const label = st.key;
    switch (st.kind) {
      case 'number': return label + ' number' + (typeof st.min === 'number' && typeof st.max === 'number' ? ' (' + num(st.min) + ' to ' + num(st.max) + ')'
        : typeof st.min === 'number' ? ' (at least ' + num(st.min) + ')' : typeof st.max === 'number' ? ' (at most ' + num(st.max) + ')' : '') + (st.unit ? ' in ' + st.unit : '') + dflt(st);
      case 'bool': return label + ' yes or no' + dflt(st);
      case 'select': return label + ' one of ' + R.optionPairs(st).map(o => o[0] === '' ? '(blank)' : o[0]).join(' | ') + dflt(st);
      case 'element': return label + (pscad ? ' component with cls (its definition, such as master:resistor), name (a * matches anything) and match (one, first or all)' : ' element with cls, name (a * matches anything) and match (one, first or all)') + (st.default && st.default.cls ? ', default cls ' + st.default.cls : '');
      case 'list': return label + ' rows' + (st.columns && st.columns.length ? ' with id and ' + st.columns.map(c => c.key).join(', ') : '');
      case 'schedule': return label + ' rows with id, t and v';
      case 'code': return label + ' python (not taken from a link)';
      case 'file': return null;
      case 'attr': return label + (pscad ? ' parameter name such as R' : ' attribute name such as c:loading') + dflt(st);
      default: return label + (st.kind === 'textarea' ? ' text, one value per line' : ' text') + dflt(st);
    }
  };
  const ports = ps => ps.map(p => p.id + ':' + p.type).join(', ');
  const lines = [];
  R.CATEGORIES.forEach(cat => {
    const blocks = R.allBlocks().filter(b => b.cat === cat.id);
    if (!blocks.length) return;
    lines.push('', '[' + cat.title + ']');
    blocks.forEach(def => {
      const pt = R.portsOf({ type: def.type, s: {} });
      const wires = [pt.flowIn ? 'flow in: in' : '', pt.flowOuts.length ? 'flow out: ' + pt.flowOuts.map(p => p.id).join(', ') : '',
        pt.inputs.length ? 'data in: ' + ports(pt.inputs) : '', pt.outputs.length ? 'data out: ' + ports(pt.outputs) : ''].filter(Boolean);
      // The description up to the end of a sentence that fits.
      let desc = (def.desc || '').replace(/\s+/g, ' ').trim();
      if (desc.length > 170) { const cut = desc.slice(0, 170), at = cut.lastIndexOf('. '); desc = at > 40 ? cut.slice(0, at + 1) : cut.replace(/\s+\S*$/, '') + '...'; }
      lines.push(def.type + ': ' + def.title + '. ' + desc);
      lines.push('  Wires' + (typeof def.ports === 'function' ? ' (with default settings; more follow the settings)' : '') + ': ' + (wires.join('; ') || 'none'));
      const sets = (def.settings || []).map(setting).filter(Boolean);
      if (sets.length) lines.push('  Settings: ' + sets.join('; '));
    });
  });
  return [{ title: 'BLOCK TYPES', lines }];
}
// What the builder holds, for a kept link's "probe": the workflow on the canvas (without where its blocks sit), block by block.
export function pfbProbe() {
  const P = window.PXB || window.PFB;
  if (!P) return {};
  const o = P.workflow.serialize(P.store.get().wf), blocks = {};
  o.nodes.forEach(n => { blocks[n.id] = { type: n.type, label: n.label, s: n.s }; });
  return { name: o.name, counts: { blocks: o.nodes.length, wires: o.edges.length }, blocks, graph: o.graph || null };
}
// True once the workflow is on the canvas and the script for exactly that workflow is written (its last line holds the
// workflow it was written from, so a script of an earlier workflow does not count).
export function pfbSolved() {
  const P = window.PXB || window.PFB;
  if (!P || !P.ready) return false;
  const s = P.store.get(), g = s.gen;
  if (!g || typeof g.code !== 'string' || (g.problems || []).some(p => /could not write this workflow/.test(p.msg || ''))) return false;
  const emb = P.workflow.extractFromPython(g.code), now = P.workflow.serialize(s.wf);
  const key = o => JSON.stringify([o.name, o.nodes, o.edges]);
  return !!emb && now.nodes.length > 1 && /^def main\b/m.test(g.code) && key(emb) === key(now);
}
// The checks type into the builder the way a reader would (window.__PFB_AGENT, or __PXB_AGENT on the PSCAD one, js/ui/agent.js),
// once it has booted.
export async function pfbVirtualRead(key) { const A = window.__PXB_AGENT || window.__PFB_AGENT; await A.ready; return A.get(key); }
export async function pfbVirtualWrite([key, value]) { const A = window.__PXB_AGENT || window.__PFB_AGENT; await A.ready; A.set(key, value); }

/* ── Wind Farm Site Optimiser (wind-farm-optimiser/builder/js/agent.js) ── */
export async function wfQuickStarts() {
  for (let i = 0; i < 200 && !(window.WindFarm && window.WindFarm.started && window.__WF_AGENT); i++) await new Promise(r => setTimeout(r, 100));
  const A = window.__WF_AGENT; if (!A) return null;
  const at = (o, p) => p.split('.').reduce((v, k) => (v == null ? undefined : v[k]), o), base = A.start(), items = [];
  for (const key of ['collgar', 'warradarge', 'iea36']) {
    const q = await fetch('../quick/' + key + '.json').then(r => r.json()), d = q.design;
    const set = Object.keys(A.keys).filter(k => !/^(name|place|sheet)/.test(k)).map(k => [k, at(d, k), at(base, k)]).filter(([, v, b]) => v !== undefined && v !== b && typeof v !== 'object').map(([k, v]) => k + ' ' + v);
    items.push({ key, title: q.name + ' (' + (d.place || '') + ')', values: {}, extra: set.join(', '), extraLabel: 'Sets' });
  }
  return { groups: [{ title: '', items }], short: ['qs takes one of: ' + items.map(it => it.key).join(', ') + '. Each opens a stored site with its layout; a link sends only what differs from it.'] };
}
export async function wfReference() {
  for (let i = 0; i < 200 && !(window.WindFarm && window.WindFarm.started && window.__WF_AGENT); i++) await new Promise(r => setTimeout(r, 100));
  const A = window.__WF_AGENT, W = window.WindFarm; if (!A) return [];
  const at = (o, p) => p.split('.').reduce((v, k) => (v == null ? undefined : v[k]), o), base = A.start(), num = v => String(v);
  const names = { grid: 'Grid connection', goal: 'Goal', land: 'Land and what turbines keep away from', tech: 'Turbine', hubs: 'Hub height', wind: 'Wind', battery: 'Battery', road: 'Roads', cable: 'Cable', pad: 'Crane pads', base: 'Foundations', earth: 'Cut and fill', money: 'Money', loss: 'Losses besides wakes', unc: 'How sure the energy is (one standard deviation)', sheet: 'Drawings' }, L = []; let g = null;
  Object.keys(A.keys).forEach(k => {
    const q = A.keys[k], h = k.includes('.') ? names[k.split('.')[0]] : /^(tip|clear)$/.test(k) ? names.hubs : /^(near|along|rows)$/.test(k) ? 'Between turbines' : 'The farm', was = at(base, k); if (h !== g) { L.push('', '[' + h + ']'); g = h; }
    const list = k === 'tech.type' ? W.catalogue.map(t => t.id + ' (' + t.name + ')') : q.list ? Object.keys(q.list).map(o => (q.list[o] && q.list[o] !== o ? o + ' (' + q.list[o] + ')' : o)) : [];
    L.push(k + ': ' + q.label + '. ' + (q.t === 'num' ? 'Number, ' + num(q.lo) + ' to ' + num(q.hi) + (q.unit ? ' ' + q.unit : k === 'land.home' ? ' m, or tip heights' : '') : q.t === 'on' ? 'true or false' : q.t === 'pick' ? 'One of ' + list.join(', ') : 'Text, ' + q.max + ' characters at most') + '. ' + (k === 'sheet.date' ? 'YYYY-MM-DD, today by default.' : was == null || was === '' ? 'Empty by default.' : 'Default ' + was + '.'));
  });
  return [{ title: 'KEYS', lines: L }];
}
export function wfProbe() {
  const W = window.WindFarm; if (!W || !W.d) return {};
  const d = W.d, c = {}; d.items.forEach(q => { c[q.k] = (c[q.k] || 0) + 1; });
  return { src: d.src, view: W.view, corners: d.rings.map(r => r.length), hub: !!d.hub, items: c, d: { name: d.name, grid: d.grid, goal: d.goal, land: d.land, hubs: d.hubs, tip: d.tip, near: d.near, tech: { type: d.tech.type, all: d.tech.all, price: d.tech.price }, wind: { v: d.wind.v, h: d.wind.h, rows: d.wind.table && d.wind.table.rows ? d.wind.table.rows.length : 0 }, battery: d.battery, money: d.money, loss: d.loss, unc: d.unc } };
}
export function wfSolved() { const W = window.WindFarm; return !!(W && W.E && W.E.R && W.E.R.n && !W.E.busy); }
export async function wfVirtualRead(key) { for (let i = 0; i < 200 && !(window.WindFarm && window.WindFarm.started && window.__WF_AGENT); i++) await new Promise(r => setTimeout(r, 100)); return window.__WF_AGENT.get(key); }
export async function wfVirtualWrite([key, value]) { for (let i = 0; i < 200 && !(window.WindFarm && window.WindFarm.started && window.__WF_AGENT); i++) await new Promise(r => setTimeout(r, 100)); window.__WF_AGENT.set(key, value); }

/* ── Cable Designer & Simulator (cable-designer-simulator/builder/js/agent.js) ── */
export async function cdsQuickStarts() {
  for (let i = 0; i < 200 && !(window.CDS && window.CDS.ready && window.__CDS_AGENT); i++) await new Promise(r => setTimeout(r, 100));
  const A = window.__CDS_AGENT; if (!A) return null;
  const items = A.quick().map(q => ({ key: q.id, title: q.name + ' (' + q.sub + ')', values: {}, extra: Object.entries(q.keys).map(([k, v]) => k + ' ' + v).join(', '), extraLabel: 'Sets' }));
  return { groups: [{ title: '', items }], short: ['qs takes one of: ' + items.map(it => it.key).join(', ') + '. Each opens a whole design; its cables and circuits are cable1, circuit1 and so on, which a link can then change.'] };
}
export async function cdsReference() {
  for (let i = 0; i < 200 && !(window.CDS && window.CDS.ready && window.__CDS_AGENT); i++) await new Promise(r => setTimeout(r, 100));
  const A = window.__CDS_AGENT; if (!A) return [];
  const K = A.keys(), ready = A.cables(), num = v => String(v).replace(/e-0?(\d+)/, 'e-$1');
  const line = r => r.key + ': ' + (r.group ? r.group + ', ' + r.label.charAt(0).toLowerCase() + r.label.slice(1) : r.label) + '. ' + (r.t === 'num' ? (r.int ? 'Whole number, ' : 'Number, ') + num(r.lo) + ' to ' + num(r.hi) + (r.unit ? ' ' + r.unit : '') : r.t === 'bool' ? 'true or false' : r.t === 'text' ? 'Text' : r.list ? 'One of ' + r.list.map(o => (String(o[0]) === String(o[1]) ? o[0] : o[0] + ' (' + o[1] + ')')).join(', ') : 'cable1, cable2 and so on') + '.'
    + (r.std ? ' Leave it out for the standard\'s own value.' : r.was == null || r.was === '' || /\.(name|cable)$/.test(r.key) ? '' : r.t === 'bool' ? ' ' + (r.was ? 'true' : 'false') + ' by default.' : ' Default ' + r.was + '.');
  const L = ['[Ready cables: cable1=<id>]', ...ready.map(c => c.id + ': ' + c.name + '. ' + c.sub + '.'), 'optimised: a cable the tool picks by itself. Its circuit needs circuit1.load.I or circuit1.load.S, and the keys under [An Optimised cable] set it.'];
  L.push('', '[The surroundings: scene]', ...K.scene.map(line), '', '[A cable: cable1, cable2 and so on, starting from its ready cable\'s figures]', ...K.cable.map(line), '', '[An Optimised cable: cable1=optimised, with cable1.name and cable1.U from the list above]', ...K.opt.map(([k, label, takes]) => k + ': ' + label + '. ' + takes + '.'), '', '[A circuit: circuit1, circuit2 and so on]', ...K.circuit.map(line));
  const same = new Map();
  for (const p of K.part) { const id = p.type + (p.type === 'duct' || p.type === 'heat' || p.type === 'plate' ? '' : p.key); if (same.has(id)) same.get(id).keys.push(p); else same.set(id, { keys: [p], rows: p.rows }); }
  for (const { keys, rows } of same.values()) L.push('', '[' + keys.map(p => p.name + ': part1=' + p.key).join('; ') + ']', ...rows.filter(r => !/\.(name|x|d)$/.test(r.key)).map(r => (keys.length > 1 ? line({ ...r, was: null }) : line(r))));
  L.push('', '[Every part]', 'part1.name: Name. Text.', 'part1.x: Position x. Number, -500 to 500 m.', 'part1.d: Depth of its centre. Number, -200 to 200 m.', '', '[A crossing: crossing1=<circuit, pipe or heat>]', ...K.crossing.filter(r => !/\.kind$/.test(r.key)).map(line), '', '[The study]', ...K.study.map(line), '', '[The mesh, which the defaults suit]', ...K.mesh.map(line));
  return [{ title: 'KEYS', lines: L }];
}
export function cdsProbe() {
  const A = window.CDS; if (!A || !A.d) return {};
  const d = A.d;
  return { view: A.view, name: d.name, scene: d.scene, study: d.study, mesh: d.mesh, cables: d.cables.map(c => ({ tpl: c.tpl, name: c.name, cores: c.cores, U: c.U, area: c.con.area, ins: c.ins.t, sh: c.sh.type, ...(c.opt ? { opt: { method: c.opt.method, goal: c.opt.goal, limits: c.opt.limits, try: c.opt.try, life: c.opt.life, rows: c.opt.list.rows.length } } : {}) })),
    circuits: d.circuits.map(c => ({ cable: d.cables.findIndex(q => q.id === c.cable) + 1, form: c.form, x: c.x, d: c.d, s: c.s, np: c.np, bond: c.bond, load: c.load, cables: c.pos ? c.pos.length : null })), parts: d.parts.map(p => ({ type: p.type, x: p.x, d: p.d })), crossings: d.crossings.map(x => ({ kind: x.kind, ang: x.ang, d: x.d })) };
}
export function cdsSolved() { const A = window.CDS; return !!(A && A.ready && A.d.circuits.length && A.fresh() && !A.run); }
export async function cdsVirtualRead(key) { for (let i = 0; i < 200 && !(window.CDS && window.CDS.ready && window.__CDS_AGENT); i++) await new Promise(r => setTimeout(r, 100)); return window.__CDS_AGENT.get(key); }
export async function cdsVirtualWrite([key, value]) { for (let i = 0; i < 200 && !(window.CDS && window.CDS.ready && window.__CDS_AGENT); i++) await new Promise(r => setTimeout(r, 100)); window.__CDS_AGENT.set(key, value); }

/* ── Substation Designer (substation-designer/builder/js/agent.js) ── */
export async function sdbQuickStarts() {
  for (let i = 0; i < 200 && !(window.SDB && window.__SDB_AGENT); i++) await new Promise(r => setTimeout(r, 100));
  const A = window.__SDB_AGENT; if (!A) return null;
  const items = A.templates().map(t => ({ key: t.id, title: t.name + ' (' + t.text.charAt(0).toLowerCase() + t.text.slice(1) + ')', values: {}, extra: Object.entries(t.keys).filter(([k]) => k !== 'title').map(([k, v]) => k + ' ' + v).join(', '), extraLabel: 'Sets' }));
  return { groups: [{ title: '', items }], short: ['qs takes one of: ' + items.map(it => it.key).join(', ') + '. A link that also names some of the builder\'s keys has the substation laid out again with them.'] };
}
export async function sdbReference() {
  for (let i = 0; i < 200 && !(window.SDB && window.__SDB_AGENT); i++) await new Promise(r => setTimeout(r, 100));
  const A = window.__SDB_AGENT; if (!A) return [];
  const K = A.keys(), line = r => {
    const [g, k] = r.key.split('.'), was = r.was !== undefined ? r.was : k ? A.get(r.key) : '';
    return r.key + ': ' + r.label + '. ' + (r.t === 'num' ? 'Number, ' + r.lo + ' to ' + r.hi + (r.unit ? ' ' + r.unit : '') : r.t === 'bool' ? 'true or false' : r.t === 'text' ? (r.key === 'meta.date' ? 'YYYY-MM-DD, today by default' : 'Text') : 'One of ' + r.list.map(o => (String(o[0]) === String(o[1]) ? o[0] : o[0] + ' (' + o[1] + ')')).join(', ')) + '.' + (g === 'meta' || was === '' || was == null ? '' : r.t === 'bool' ? ' ' + String(was) + ' by default.' : ' Default ' + was + '.');
  };
  const top = k => ['[' + k + ']'], note = { turn: ' auto by default.' };
  return [{ title: 'KEYS', lines: ['[What the Quick Builder is asked for]', 'title: Name. Text.', ...K.brief.map(r => line(r) + (note[r.key] || '')), '', '[After it is laid out]', line(K.basis) + ' Default iec.', line(K.nb) + ' Default always.', ...K.site.map(line), '', ...top('Title block'), ...K.meta.map(line), '', ...top('Drawings'), line(K.style) + ' Default abt.', ...K.draw.map(line)] }];
}
export function sdbProbe() {
  const A = window.SDB; if (!A || !A.d) return {};
  const d = A.d, n = {}; d.items.forEach(i => { n[i.type] = (n[i.type] || 0) + 1; });
  return { view: A.view, title: d.meta.title, meta: d.meta, site: d.site, draw: d.draw, nb: d.nb || 'always', items: n, yards: d.yards.map(y => ({ kv: y.kv, scheme: y.scheme, indoor: y.indoor || null, basis: y.clr.basis, busType: y.busType, dsType: y.dsType, bays: y.bays.reduce((o, b) => { o[b.kind] = (o[b.kind] || 0) + 1; return o; }, {}) })) };
}
export async function sdbVirtualRead(key) { for (let i = 0; i < 200 && !(window.SDB && window.__SDB_AGENT); i++) await new Promise(r => setTimeout(r, 100)); return window.__SDB_AGENT.get(key); }
export async function sdbVirtualWrite([key, value]) { for (let i = 0; i < 200 && !(window.SDB && window.__SDB_AGENT); i++) await new Promise(r => setTimeout(r, 100)); window.__SDB_AGENT.set(key, value); }

// PowerFactory Scripter (the form): each Quick Start is a sample configuration (samples/json-samples/<key>.json). The values are
// the form fields it sets, as a link carries them; the tables come with the sample and are said in a line (no "=" in the text).
export async function pflQuickStarts() {
  const btns = Array.from(document.querySelectorAll('.quick-start-btn[data-preset]'));
  if (!btns.length) return null;
  const items = [], seen = new Set();
  const text = v => String(v === undefined || v === null ? '' : v).replace(/[=\s]+/g, ' ').trim();
  for (const b of btns) {
    const key = b.getAttribute('data-preset');
    if (seen.has(key)) continue;
    seen.add(key);
    const cfg = await fetch('samples/json-samples/' + key + '.json').then(r => r.json());
    const I = cfg.initialisation || {}, O = cfg.optimisation || {}, C = cfg.contingencyMode || {}, A = cfg.additionalConfig || {}, M = cfg.customMode || {};
    const values = {
      'pf-username': I.username || '', 'output-dir': I.outputDir || '', 'problem-type': I.problemType, 'study-type': I.studyType,
      'coding-style': I.codingStyle,
      // loadConfig runs onStudyTypeChange, which sets a dynamic study type's usual stop time over the sample's own
      tstop: I.studyType === 'dynamic_emt' ? '0.25' : I.studyType === 'dynamic_rms' ? '20' : String(I.tstop), 'scenario-file-path': M.scenarioFilePath || '',
      'optim-sense': O.sense, 'optim-algorithm': O.algorithm, 'optim-max-iter': String(O.maxIterations),
      'contingency-n': String(C.contingencyN || '1'), 'contingency-combine': !!C.combineTypes,
      'iterate-study-cases': !!A.iterateStudyCases, 'iterate-operating-scenarios': !!A.iterateOperatingScenarios,
      'use-progress-bar': A.useProgressBar !== false, 'open-pf-window': !!A.openPowerFactoryWindow,
      'save-intermediate': !!A.saveIntermediateEnabled, 'save-interval-minutes': String(A.saveIntermediateMinutes || 30)
    };
    Object.keys(values).forEach(k => { if (values[k] === '') delete values[k]; });   // a field no sample fills in
    const row = (n, bits) => text(n) + ' (' + bits.map(text).filter(Boolean).join(', ') + ')';
    const range = iv => [iv.object_query, iv.variable, iv.lower !== '' && iv.lower != null ? iv.lower + ' to ' + iv.upper : '', iv.step ? 'step ' + iv.step : ''];
    const parts = [];
    if ((cfg.inputVariables || []).length && I.problemType !== 'contingency') parts.push('inputs ' + cfg.inputVariables.map(iv => row(iv.name, range(iv))).join('; '));
    if (I.problemType === 'contingency') parts.push('outages ' + ((C.elementTypes || []).map(e => text(e.query)).filter(Boolean).join(', ') || 'all'));
    parts.push('outputs ' + (cfg.outputVariables || []).map(ov => row(ov.name, [ov.object_query, ov.variable, ov.metric])).join('; '));
    if (O.objectiveOutputName) parts.push('objective ' + text(O.sense) + ' ' + text(O.objectiveOutputName));
    items.push({ key, title: (b.textContent || '').replace(/\s+/g, ' ').trim(), values, extra: parts.join('. '), extraLabel: 'Tables' });
  }
  return { groups: [{ title: '', items }],
    short: ['qs takes one of: ' + items.map(it => it.key).join(', ') + '. Each loads a worked example with its own input and output variables; the fields a link sets go on top of it.'] };
}
// The configuration on the form (the same one the mini cache keeps): the study and its input and output variables by name.
export function pflProbe() {
  const cfg = window.readConfig ? window.readConfig() : null;
  if (!cfg) return {};
  return { problemType: cfg.initialisation.problemType, studyType: cfg.initialisation.studyType,
    inputs: cfg.inputVariables.map(iv => iv.name), outputs: cfg.outputVariables.map(ov => ov.name),
    objective: cfg.optimisation.objectiveOutputName };
}

/* ── Static server and pages ──────────────────────────────────────────────── */
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm',
  '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.woff2': 'font/woff2' };

// The repo served the way the site is, on a free port. Returns { origin, close() }.
export async function serve(root = ROOT) {
  const server = createServer((req, res) => {
    const rel = normalize(decodeURIComponent(req.url.split('?')[0].split('#')[0])).replace(/^(\.\.[/\\])+/, '');
    let file = join(root, rel);
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    if (!file.startsWith(root) || !existsSync(file)) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
    createReadStream(file).pipe(res);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  return { origin: 'http://127.0.0.1:' + server.address().port, close: () => new Promise(r => server.close(r)) };
}

export async function launch() {
  const { default: pw } = await import('/opt/node22/lib/node_modules/playwright/index.js');
  return pw.chromium.launch();
}

/* The market-data Worker's answer for one ticker: daily bars from 2010 to today inside
   [start, end], a fixed walk seeded by the ticker's letters (the same idea as synthSeries in
   share-check.mjs), with open, high and low as the Worker sends them. */
export function workerSeries(ticker, start, end) {
  const dates = [], prices = [], opens = [], highs = [], lows = [];
  const today = new Date().toISOString().slice(0, 10);
  let p = 100, s = 7 + [...ticker].reduce((a, c) => a + c.charCodeAt(0), 0) * 13, d = new Date(Date.UTC(2010, 0, 1));
  const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  while (true) {
    d.setUTCDate(d.getUTCDate() + 1);
    const iso = d.toISOString().slice(0, 10), dow = d.getUTCDay();
    if (iso > today) break;
    if (dow === 0 || dow === 6) continue;
    const o = p * (1 + (rnd() - 0.5) * 0.01);
    p = Math.max(1, p * (1 + 0.0004 + (rnd() - 0.5) * 0.02));
    const hi = Math.max(o, p) * (1 + rnd() * 0.008), lo = Math.min(o, p) * (1 - rnd() * 0.008);
    if (iso < start || iso > end) continue;
    dates.push(iso); prices.push(Math.fround(p)); opens.push(Math.fround(o)); highs.push(Math.fround(hi)); lows.push(Math.fround(lo));
  }
  return { dates, prices, opens, highs, lows, source: 'yahoo', kind: 'stock', basis: 'utc' };
}

/* A page on empty storage, as a first visit sees it, with nothing off the repo's origin:
   the chart libraries become a do-nothing stand-in (so the tool's set-up runs to the end,
   the same on every machine, with or without _ref/.libcache), analytics and ads are
   dropped. The tour stays shut (a returning reader), which changes no field.
   Returns { page, errors, consoleErrors, ctx, close() }; errors collects page errors,
   consoleErrors what the page logs as an error (but a request off the repo's origin, which
   this page drops on purpose). ctx is the page's own context: another page in it shares its
   storage. */
export async function openPage(browser, origin, path, { viewport = { width: 1280, height: 900 }, prices = false } = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  await ctx.addInitScript(() => {
    const stub = () => {
      let p;
      const f = function () { return p; };
      p = new Proxy(f, {
        get(t, k) {
          if (k === Symbol.toPrimitive) return () => 0;
          if (k === 'then' || k === Symbol.iterator || k === Symbol.asyncIterator) return undefined;
          if (k === 'length') return 0;
          return p;
        },
        apply() { return p; }, construct() { return p; }, set() { return true; }, has() { return false; }
      });
      return p;
    };
    ['Chart', 'Hammer', 'Plotly', 'ChartZoom'].forEach(n => { if (!(n in window)) window[n] = stub(); });
    const get = Storage.prototype.getItem;
    Storage.prototype.getItem = function (k) { return /-seen$/.test(k) ? '1' : get.call(this, k); };
  });
  await ctx.route('**/*', route => {
    const url = route.request().url();
    if (url.startsWith(origin)) return route.continue();
    // A page with prices: true (the DCA tools) gets the market-data Worker's answer from a fixed
    // series, so no check depends on the live network or on a ticker existing.
    if (prices && /yfinance|workers\.dev/.test(url)) {
      const u = new URL(url), start = u.searchParams.get('start') || '', end = u.searchParams.get('end') || '9';
      const results = {};
      (u.searchParams.get('tickers') || '').split(',').filter(Boolean).forEach(t => { results[t] = workerSeries(t, start, end); });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ results }) });
    }
    const type = route.request().resourceType();
    if (type === 'script') return route.fulfill({ status: 200, contentType: 'text/javascript', body: '' });
    if (type === 'stylesheet') return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
    return route.abort();
  });
  const page = await ctx.newPage();
  const errors = [], consoleErrors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => {
    if (m.type() !== 'error') return;
    const at = (m.location() || {}).url || '';
    if (/^Failed to load resource/.test(m.text()) && at && !at.startsWith(origin)) return;
    consoleErrors.push(m.text());
  });
  await page.goto(origin + path, { waitUntil: 'load' });
  await page.waitForTimeout(400);
  return { page, errors, consoleErrors, ctx, close: () => ctx.close() };
}

/* ── The field reader (runs in the page) ──────────────────────────────────────
   Enumerates exactly what Persist saves: SharedAgent.fields() when the loader is there
   ([{ key, type: 'c'|'r'|'v', el }], Persist's own list), else a copy of makePersist's rule
   in shared.js (data-persist, else id, else name; no file/password/hidden/button inputs,
   nothing under data-no-persist; radios keyed by group name). Then it reads what a person
   sees at each control. Returns, in page order, one entry per key:
     { key, type, tag, input, label, group, prefix, suffix, unit, money, numeric, min, max, step,
       value, options: [{ value, label }], pairs: [key], tip }
   value is the default: the text the field shows, true/false for a checkbox, the checked
   value of a radio group. */
export function readFields() {
  const norm = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  const handle = el => el.getAttribute('data-persist') || el.id || el.name || '';
  const persistable = el => {
    if (!el || !el.tagName || el.closest('[data-no-persist]')) return false;
    if (el.tagName === 'SELECT' || el.tagName === 'TEXTAREA') return !!handle(el);
    if (el.tagName !== 'INPUT') return false;
    const t = (el.type || 'text').toLowerCase();
    return ['file', 'password', 'submit', 'button', 'reset', 'image', 'hidden'].indexOf(t) < 0 && !!handle(el);
  };
  let list;
  if (window.SharedAgent && typeof window.SharedAgent.fields === 'function') {
    list = window.SharedAgent.fields().map(f => ({ key: f.key, type: f.type, el: f.el }));
  } else {
    list = [];
    document.querySelectorAll('input, textarea, select').forEach(el => {
      if (!persistable(el)) return;
      const t = (el.type || '').toLowerCase();
      list.push({ key: t === 'radio' ? el.name : handle(el), type: t === 'checkbox' ? 'c' : t === 'radio' ? 'r' : 'v', el });
    });
  }
  // Visible text of a label, without its tip icon, controls or icons.
  const text = node => {
    if (!node) return '';
    const c = node.cloneNode(true);
    c.querySelectorAll('.tip-icon, .tip-box, input, select, textarea, button, svg, script, style, .slider-value').forEach(x => x.remove());
    return norm(c.textContent);
  };
  const tipText = html => {
    if (!html) return '';
    const d = document.createElement('div');
    d.innerHTML = String(html).replace(/<br\s*\/?>|<\/?(ul|ol|li)\b[^>]*>/gi, ' ');
    return norm(d.textContent);
  };
  const ROW = '.field-row, .toggle-row, .slider-block, .form-row, .field, .input-group, .ctrl-row';
  const labelFor = (el, isRadio) => {
    if (!isRadio) {
      if (el.id) {
        const l = document.querySelector('label[for="' + CSS.escape(el.id) + '"]');
        if (text(l)) return { label: text(l), node: l };
      }
      const own = el.closest('label');
      if (text(own)) return { label: text(own), node: own };
    }
    const row = el.closest(ROW);
    if (row) {
      const l = row.querySelector('.field-label, .toggle-label, .slider-label, .label, legend, label');
      if (l && !l.contains(el) && text(l)) return { label: text(l), node: l };
    }
    // A radio group with no row of its own is named by its group (role="radiogroup" aria-label), as the banner reads it.
    if (isRadio) {
      const g = el.closest('[role="radiogroup"]'), a = g && g.getAttribute('aria-label');
      if (a) return { label: norm(a), node: null };
    }
    const fs = el.closest('fieldset');
    if (fs && fs.querySelector('legend')) return { label: text(fs.querySelector('legend')), node: fs.querySelector('legend') };
    const attr = el.getAttribute('aria-label') || el.getAttribute('title') || el.getAttribute('placeholder');
    return { label: norm(attr), node: null };
  };
  const groupOf = el => {
    const parts = [];
    const panel = el.closest('.ctrl-panel, [role="tabpanel"]');
    if (panel && panel.id) {
      const id = panel.id.replace(/^tab-/, '');
      const tab = document.querySelector('[data-tab="' + CSS.escape(id) + '"], [aria-controls="' + CSS.escape(panel.id) + '"]');
      if (text(tab)) parts.push(text(tab));
    }
    const fg = el.closest('.field-group');
    const title = fg && fg.querySelector('.group-title');
    if (text(title)) parts.push(text(title));
    // A display option sits beside the results it changes, outside the input panel.
    if (!parts.length && !el.closest('aside, .controls') && el.closest('main')) parts.push('Beside the results');
    return parts.join(': ');
  };
  const num = s => (s == null || s === '' ? null : s);
  const out = [], byKey = {};
  list.forEach(({ key, type, el }) => {
    if (!key || byKey[key]) return;
    const isRadio = type === 'r';
    const radios = isRadio ? Array.from(document.querySelectorAll('input[type="radio"]'))
      .filter(r => r.name === key && persistable(r)) : [];
    const first = isRadio ? (radios[0] || el) : el;
    const { label, node } = labelFor(first, isRadio);
    const row = first.closest(ROW);
    const wrap = first.closest('.affix-wrap');
    const f = {
      key, type, tag: first.tagName.toLowerCase(), input: (first.type || '').toLowerCase(),
      label, group: groupOf(first),
      prefix: wrap && wrap.querySelector('.prefix') ? norm(wrap.querySelector('.prefix').textContent) : '',
      suffix: wrap && wrap.querySelector('.suffix') ? norm(wrap.querySelector('.suffix').textContent) : '',
      unit: '',
      money: first.getAttribute('data-money') === 'true' || first.classList.contains('money-input'),
      // Typed numbers the way the loader reads them (shared.js numeric()): a currency field, or one with a range or a number keypad.
      numeric: !!first.__abtCurrency || first.hasAttribute('data-min') || first.hasAttribute('data-max') ||
        /^(numeric|decimal)$/.test(first.getAttribute('inputmode') || ''),
      min: num(first.getAttribute('min') != null ? first.getAttribute('min') : first.getAttribute('data-min')),
      max: num(first.getAttribute('max') != null ? first.getAttribute('max') : first.getAttribute('data-max')),
      step: num(first.getAttribute('step')),
      value: null, options: null, pairs: [], tip: ''
    };
    if (f.input === 'range' && row && row.querySelector('.slider-value')) {
      // A slider names its unit in its readout: "20% of price" is a % of the price.
      const m = /^(.*?)[−-]?\d[\d.,]*(.*)$/.exec(norm(row.querySelector('.slider-value').textContent));
      if (m) f.unit = norm(m[1] + ' ' + m[2]);
    }
    if (type === 'c') f.value = !!first.checked;
    else if (isRadio) {
      const on = radios.find(r => r.checked);
      f.value = on ? on.value : null;
      f.options = radios.map(r => {
        const l = r.closest('label');
        const strong = l && l.querySelector('strong, b, .radio-opt-title');
        return { value: r.value, label: strong ? text(strong) : text(l) };
      });
    } else f.value = window.SharedNum ? window.SharedNum.read(first) : first.value;   // the stored (English) form, on an Indonesian page too
    if (f.tag === 'select') {
      f.options = Array.from(first.options).map(o => ({ value: o.value, label: norm(o.textContent) }));
    }
    // A select beside a typed amount (a period, $ or %) is that amount's unit.
    const inRow = first.closest('.input-row');
    if (inRow) {
      inRow.querySelectorAll('input, select, textarea').forEach(o => {
        if (o !== first && persistable(o)) f.pairs.push(handle(o));
      });
    }
    const tipEl = (node && node.querySelector('.tip-icon[data-tip]')) || (row && row.querySelector('.tip-icon[data-tip]'));
    if (tipEl && (!row || tipEl.closest(ROW) === row)) {
      // A tip that explains the selected option only (data-tip-options) and finds it on each option's
      // own data-opt-tip (global-income-tax-calculator): an AI reads them all, not just the default's.
      const per = f.tag === 'select' && tipEl.hasAttribute('data-tip-options')
        ? Array.from(first.options).map(o => o.getAttribute('data-opt-tip')).filter(Boolean) : [];
      f.tip = per.length ? per.map(tipText).join(' ') : tipText(tipEl.getAttribute('data-tip'));
    }
    byKey[key] = f;
    out.push(f);
  });
  return {
    fields: out,
    h1: norm(document.querySelector('h1') ? document.querySelector('h1').textContent : document.title),
    source: window.SharedAgent && typeof window.SharedAgent.fields === 'function' ? 'SharedAgent.fields' : 'mirror'
  };
}

/* ── Notes ───────────────────────────────────────────────────────────────────
   <tool>/agent-notes.md, sections by "## " heading (see rentvsownhouse/agent-notes.md):
     Decides, Most important, Fields, Hide, Quick Starts, Example, Compact lists, Json.
   Returns { sections: {name: text}, fieldNotes: {key: text}, keyList(name) }. Text before the
   first heading is the file's own preamble and is not published. */
export function parseNotes(md) {
  const sections = {};
  let cur = null;
  for (const line of md.replace(/\r\n/g, '\n').split('\n')) {
    const h = /^## +(.+?)\s*$/.exec(line);
    if (h) { cur = h[1].toLowerCase(); sections[cur] = []; continue; }
    if (cur) sections[cur].push(line);
  }
  const clean = lines => lines.join('\n').replace(/<!--[\s\S]*?-->/g, '').trim();
  const out = {};
  for (const [k, v] of Object.entries(sections)) {
    const t = clean(v);
    // A placeholder line is an empty section.
    out[k] = /^\((to be written|filled in by the adapter|none)\.?\)$/i.test(t) ? '' : t;
  }
  // "- `key`: text" entries, a continuation indented under its entry.
  const entries = name => {
    const res = [];
    for (const line of (out[name] || '').split('\n')) {
      const m = /^[-*] +`?([A-Za-z_][\w.-]*)`?(?: *[:=] *(.*))?$/.exec(line);
      if (m) res.push({ key: m[1], text: (m[2] || '').trim() });
      else if (res.length && /^\s+\S/.test(line)) res[res.length - 1].text += ' ' + line.trim();
    }
    return res;
  };
  const fieldNotes = {};
  entries('fields').forEach(e => { fieldNotes[e.key] = e.text; });
  return { sections: out, fieldNotes, entries };
}
