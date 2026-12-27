# Adjie Brotools

Static, client-side tools at tool.adjiebrotots.com, one folder per tool, named as one simple
word or as hyphen-separated words (`capacity-expansion-planner`, never `capacityexpansion-planner`), and never `id`,
which is the Indonesian home and every page's Indonesian twin. Building a tool:
`.claude/skills/new-tool/SKILL.md`. Design system: `_ref/design-reference.md`.
A tax or social security rule in the Global Income Tax Calculator changed (a rate, a cap, a
reform): `.claude/skills/tax-rule-update/SKILL.md`, which starts from
`node global-income-tax-calculator/_jurisdictions/rules.mjs <country> <figure>`.
A tool's Download Report (the PDF study of its result), for a new tool or an existing one:
`.claude/skills/tool-report/SKILL.md`. A tool that has one (`<tool>/report.js`) keeps it true: a new or
changed input, option, rule or figure goes into the report too, in both languages, a dataset is cited only
while its own figures are in use, and `node _ref/report-check.mjs <tool>` passes.
A button that saves a document or a drawing as a PDF downloads the file: `ToolReport.make` with
`page-pdf/`, never `window.print()`, a print dialog or a picture of the page. See "A document or a
drawing as a PDF" in the design reference; check with `node _ref/pdf-check.mjs [tool]` after a change to
`page-pdf/`, `report/button.js`, or the PDF of Markdown to PDF, EPUB to PDF, the Gantt Chart Maker or the Substation Designer.
Every date a reader enters, in any tool, new or changed, is a date picker: a plain
`<input type="date">` (never a text field with a `yyyy-mm-dd` placeholder), which `SharedDate`
in `shared.js` dresses on its own (a day with its hour: `<input type="datetime-local">`). Every
dressed date (and a tool's own text cell marked `data-date-mask`) is typed in the `DD/MM/YYYY`
mask: each digit fills the next place (`DD/MM/YYYY`, `2D/MM/YYYY`, … `25/05/2027`), never a
free-text box that parses whatever is typed, and never the browser's own segments (their order
follows the browser's language, and a click that opens the calendar leaves nothing to type in).
The calendar opens from its button; on a phone a tap opens the phone's own picker. See "Dates:
one picker" in the design reference; check with `node _ref/date-check.mjs <tool>`.
Every page's day and night toggle is `#themeToggle` with `theme.js` loaded, which flips the
page on any click its own handler leaves unflipped, so it works on every page, a guide's demo
frame and an embed; a table cell coloured on purpose keeps its colour under the row hover.
See "Day and night" in the design reference; check with `node _ref/theme-check.mjs <tool>`
(site-wide after a change to `theme.js`, `shared.css`, `shared.js` or `guide-live.js`).
Every filled button (Run, Simulate, Check, a filled Add) is `.btn-primary`, and one whose result is out of
date gets `.needs-run`, nothing more: `shared.css` draws both, the ring in place of the offset shadow, never
beside it. A tool's stylesheet never sets their fill, shadow, outline or border.
See "A button wears only as much as its job needs" in the design reference; check with
`ONLY=<tool> node _ref/button-check.mjs`.
Fields side by side are a `.field-cols`, one row with one hairline: a field never draws a line of
its own, the box its rows are stacked in does (`.field-group`, `.ctrl-panel`, `.field-stack`). A
group's heading always has its hairline, whatever follows it, and a segmented control, a switch and a
slider keep the shared look: never a private copy in a tool's stylesheet.
See "The hairline belongs to the stack" in the design reference; check with
`node _ref/layout-check.mjs <tool>` after a change to a form's layout or an inline diagram.

## Words on the pages

Every English sentence on a tool's subpages (guide, learning page, AI page, FAQ, tour, notes,
What this assumes) is written under `.claude/skills/adjie-writing-style/` (Adjie's voice for
tool pages, no AI slop): bold only for a focus object (at most one a paragraph, usually none;
never a common-sense control such as Run or Simulate), italic only for a title, a foreign term
on an Indonesian page or a rare stress, never an underline (links are told by colour), What
this assumes built from the reader's own plan with no boilerplate, and a visual component only
where it shows what prose cannot. Before committing, a page you touched passes
`python3 .claude/skills/adjie-writing-style/scripts/check-copy.py <file>` (no ERROR).

**Words inside a tool** (tooltips, titles, descriptions, help lines, notes, toasts, check findings)
are written under `.claude/skills/ui-copy/`: one thought the reader needs and cannot see, 150
characters or fewer, following the standard or option chosen and silent about the others, real hotkeys
only (never how to click, drag or scroll), and no expansion of an abbreviation the tool's readers know
(HV, LV). Load it before writing or changing any. Before committing,
`node .claude/skills/ui-copy/scripts/check-ui-copy.mjs <folder> --changed` reports no error for the
lines you touched; `substation-designer/builder` is held to it whole (run it without `--changed`, and
`node substation-designer/_audit/ui-copy.mjs`, which reads the builder on screen on each clearance
basis). An exception goes in the tool's `ui-copy.json` with its reason, never past 200 characters.

## Indonesian pages

Search engines learn the site is also in Indonesian from its pairs: a page and its `id/` twin
name each other with `hreflang`, and the sitemap repeats it. The Indonesian home `id/` is
generated from `index.html` by `node _ref/bake-home-id.mjs` and lists every tool, Indonesian or
not: after changing a card on the home page, give it its Indonesian words there and run it.
`node _ref/hreflang.mjs` checks every pair and writes the sitemap's `xhtml:link` lines; run it
after any generator that writes a paired page or the sitemap (`bake-id.mjs`, `bake-home-id.mjs`,
`jurisdiction-pages.mjs`), and `--check` before shipping. A tool with an `id/` page also has its
guide and AI page in Indonesian: `<tool>/guides/id/` (written by hand, its demos replayed on the
`id/` page through `guides/id/scenes.js` and `guide-id.js`; change it with the English guide) and
`<tool>/ai/id/` (written by `_ref/agent-doc.mjs`), plus the hub `ai/id/`. An Indonesian page links back to
Indonesian pages (the home `id/`, the blog's `id/`) where one exists, and to the English tool
where none does.

**Every Indonesian word is reviewed.** Load the `bahasa-indonesia` skill
(`.claude/skills/bahasa-indonesia/`, the blog's skill copied whole, with `TOOL.md` adapting it
to tool pages) before writing or changing any Indonesian, even one word: an `id/` page, a card
description or group lede in `bake-home-id.mjs`, a label, tooltip, FAQ, guide or AI page
example. Write it from the meaning, never sentence by sentence from the English; saya and kamu.
Before committing, it passes `python3 .claude/skills/bahasa-indonesia/scripts/cek-tool.py <file>`
(no ERROR) and the `bahasa-indonesia-reviewer` agent (`.claude/agents/`), given the Indonesian
alone, never the English, until it says LULUS.

## Change an existing tool with the least damage

A reader's work outlives the version of the tool it was made on. It lives in four places:
the mini cache (`Persist`, in their browser), scenario files they saved and Share as link
URLs, all three carrying the same saved state, and embeds on other sites, which carry the
chart drawn from it (below). Every one of them has to keep opening, and keep meaning what
it meant, after any change. Upgrades here are nearly
always additive (a new input, a new option) or a merge of inputs that were redundant, so
write each change as that.

- **Rename the label, not the handle.** A field's `id`, `name` and `data-persist`, the
  `Persist` namespace, the keys in `extra` and in a custom save format, select option
  `value`s, preset names and chart ids are what saved state is keyed on. Change the words a
  reader sees and leave those alone, even when they no longer match the label. If an `id`
  truly has to change, give the field `data-persist="<old id>"` so saved values still find
  it (Persist reads `data-persist` before `id`).
- **An added input defaults to the old behaviour.** State saved before it existed has no
  value for it, so its default must reproduce what the tool computed before (a new cost
  defaults to 0, a new option to the way it worked until now). A new option in a select is
  added beside the old values, never in place of one.
- **Merged inputs keep reading both.** If two inputs become one (a risk-free rate and a
  Fed rate become one risk-free rate), state that carries the old key still loads: use it
  for the new input when the new key is missing, and ignore whatever no longer applies. If
  one input becomes two, fill both from the old value. Migrate in the tool's load, the way
  `financialfreedom/script.js` does (`migrateRetireMultiplier` and `migrateCurrencyCode`, called
  from `Persist.init`'s `onRestore`), so the cache, a file and a link all take the same path.
- **Missing or unknown never errors.** A key that is absent takes its default, a key the
  tool no longer knows is skipped, and a select value that is gone maps to its nearest
  option. Old state never throws or leaves a blank field.
- **A changed meaning gets a new key.** If a value changes units or meaning (a percentage
  becomes an amount), save it under a new key and convert the old one in the load. Reusing
  the key would make every old link quietly compute something else.
- **An embed keeps the names it was drawn with.** An embed is the chart written down as data
  and drawn by the embed viewer (`embed/`) without the tool, so a change to a tool's inputs
  or model never reaches it. What it is keyed on is the snapshot's format (`v: 1`, read by
  `embed/embed.js`), every `ChartKit` name and Chart.js plugin id it carries (`chart-kit.js`,
  `<tool>/chart-kit.js`) and the `data-embed-mode` views' order in a card. Rename the words,
  never those names; a piece that changes what it takes registers a new name beside the old;
  a new snapshot shape is a new `v`, with the viewer still reading `v: 1`.
- **Never edit or delete what old links need.** `share-dict-*.txt` and the entries in
  `_ref/share-links.json` are frozen: add, never change. A better Share dictionary is the
  next letter (`_ref/share-dict.mjs`).
- **An AI link is kept like a Share link.** A `#load` link a chatbot wrote names fields by
  their Persist handles (and a tool's list keys and Quick Start keys), so a renamed handle
  must still load from an old AI link. `_ref/agent-links.json` is frozen the same way.
- **Every input a reader can set travels in the link.** A new input or feature (an option, a
  frequency, a mode, a row) is saved by the mini cache, a scenario file and a Share link, and
  is a key an AI link can name: describe it in `<tool>/agent-notes.md`, regenerate the AI docs
  and add a kept link that uses it. A link or saved state without the new key opens as before.

Before shipping a change to a tool's inputs, run `ONLY=<tool> node _ref/share-check.mjs` (its
kept-links checks, F1 and F2, fail when a field an old link names is gone),
`node _ref/scenario-check.mjs <tool>` and `node _ref/agent-check.mjs <tool>` (its A2 fails the
same way for a kept AI link), each for the tools you changed only (see "Check only what you
touched" below), and regenerate
the AI docs (each tool's skill and AI page under `<tool>/ai/`) with `node _ref/agent-doc.mjs`. When a field does fail F2 or A2, fix the tool so
the old name still loads. Don't edit the kept link.

**When `agent-check.mjs` is needed.** It drives every page in headless Chromium and takes many
minutes, so run it only when a change can break an AI link. When you do run it, name the tool
(`node _ref/agent-check.mjs <tool>`) unless the change is shared by many tools.

- **Run it** when a change touches what an AI link names or how it is applied: a field's `id`,
  `name` or `data-persist`, a select's option `value`s, a min/max/step, a Quick Start or preset
  name, list keys or a custom save format, the tool's `SharedAgent` adapter, its load or
  migration code (`Persist.init`, `onRestore`), `<tool>/agent-notes.md`'s keys, an added or
  removed input, a new or renamed page, `_ref/agent-links.json`, or the shared code that applies
  a link (`shared.js`'s `SharedAgent` or `Persist`, `_ref/agent-lib.mjs`, `_ref/ai-skill.mjs`).
- **Skip it** for changes that leave all of that alone: CSS, layout and other UI/UX polish,
  rewording labels, help text, tooltips, FAQ, guides or a tool's displayed name, chart styling,
  new or reworded prose on the home page, `README.md`, `llms.txt` prose, and calculation fixes
  that change no input (a tax rate, a formula). If the wording you changed is printed in the
  AI docs (a label, a tool's name, `agent-notes.md` prose), run `node _ref/agent-doc.mjs` and
  then `node _ref/agent-doc.mjs --check` (about 20 seconds, the same as its A5) in its place.
- **Unsure?** Run it for the one tool you changed, not the whole site.

A tool with a live guide (`<tool>/guides/scenes.js`) is driven by scripts that name its parts:
after changing the tool or its guide, run `node _ref/guide-check.mjs <tool>`, and fix the scene
when a step it plays has moved.

After changing an optimiser tool's solver (`capacity-expansion-planner/cx-core.js`, `ed-uc-simulator/ed-core.js`,
their workers or `ed-uc-simulator/engine/`), run `node _ref/presolve.mjs` so its pre-solved Quick Starts
match again (`--check` says whether they do; until then the tool just solves as before).

## Check only what you touched

A check tells you about the code it reads, nothing more. Code the change did not touch cannot have
changed, so checking it costs many minutes and finds nothing new. Before running anything, read
`git diff --name-only` and work out which tools those paths reach: a tool's own folder reaches
that tool; a shared folder reaches the tools that load it (`project-kit/` reaches
`gantt-chart-maker`, `network-diagram-maker` and `s-curve-generator`). Then:

- **Narrow every check to those tools.** `ONLY=<tool> node _ref/share-check.mjs`,
  `node _ref/scenario-check.mjs <tool>`, `node _ref/date-check.mjs <tool>`,
  `node _ref/guide-check.mjs <tool>`, `node _ref/report-check.mjs <tool>`, `node _ref/agent-check.mjs <tool>` and the tool's own
  `<tool>/_audit/run.mjs` (only the sections the change can reach, where it takes section names).
  The other `_ref/*-check.mjs` take `ONLY=<tool>` (`tip-check.mjs` takes the tool as its argument).
  Never run a check across the whole site "to be safe".
- **Skip a check the change cannot reach.** No date field changed: no date-check. No input, link or
  Quick Start changed: no share-check or scenario-check. No guide or the parts a guide names
  changed: no guide-check. No input, model, label or report file of a tool with a report changed: no
  report-check. The quick ones (`agent-doc.mjs --check`, `hreflang.mjs --check`) run
  only when you changed what they read (AI-docs wording, a paired page or the sitemap).
- **Site-wide only for site-wide code.** Run a check across every tool only when the change is in
  code every page loads (`shared.js`, `shared.css`, `chart-kit.js`, `embed/`) or in the check
  script itself, and even then prefer a few pages that use the changed piece.
- **A failure in a tool you did not touch is not yours.** Say so in one line (in the summary or
  the PR), and do not rerun it, investigate it or wait on it. The work is done when the checks for
  the tools you touched pass.
