# Adjie Brotools

Static, client-side tools at tool.adjiebrotots.com, one folder per tool, named as one simple
word or as hyphen-separated words (`capacity-expansion-planner`, never `capacityexpansion-planner`), and never `id`,
which is the Indonesian home and every page's Indonesian twin. Building a tool:
`.claude/skills/new-tool/SKILL.md`. Design system: `_ref/design-reference.md`.
A tax or social security rule in the Global Income Tax Calculator changed (a rate, a cap, a
reform): `.claude/skills/tax-rule-update/SKILL.md`, which starts from
`node global-income-tax-calculator/_jurisdictions/rules.mjs <country> <figure>`.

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
where none does. Indonesian copy follows the blog's `bahasa-indonesia` skill (saya and kamu).

## What search engines crawl

Every address Google has met keeps answering, and no link makes a second address for a page.
`node _ref/crawl-check.mjs` checks it the way GitHub Pages answers (run it before shipping, and
after any generator that writes the sitemap; `--check` writes nothing):

- **A page that moves or goes leaves its address behind.** Add `"old": "new"` to `stubs` in
  `_ref/moved-pages.json` and run `node _ref/moved-pages.mjs`, which writes a noindex page there
  that sends readers on with their query and hash. A page removed for good goes under `gone`.
  `_ref/known-urls.txt` lists every address the sitemap ever had (crawl-check adds new ones);
  both files are frozen like `share-links.json`.
- **What a page should open on rides in the hash, never the query.** A crawlable
  `href="…?qs=…"` is a new address to Google, which files it as "Alternative page" or, when
  the tool then tidies the address, "Page with redirect". Write `#qs=…` and keep reading the
  old `?qs=` for links already out there (`rentvsownhouse/script.js`).
- **Link folders with their trailing slash, never `…/index.html`**, and name no bare folder
  path in an inline script (`'../logos/'`): Google tries such strings as addresses.
- **`.nojekyll` stays.** Without it GitHub Pages runs Jekyll, which turns a `.md` with front
  matter (every `ai/skill/SKILL.md`) into `.html` and the `.md` link 404s.

A guide's demo frame (`<tool>/?demo`) is the one query by design: its canonical names the tool,
so Search Console lists it under "Alternative page with proper canonical tag", which is correct.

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

Before shipping a change to a tool's inputs, run `node _ref/share-check.mjs` (its kept-links
checks, F1 and F2, fail when a field an old link names is gone), `node _ref/scenario-check.mjs`
and `node _ref/agent-check.mjs` (its A2 fails the same way for a kept AI link), and regenerate
the AI docs (each tool's skill and AI page under `<tool>/ai/`) with `node _ref/agent-doc.mjs`. When a field does fail F2 or A2, fix the tool so
the old name still loads. Don't edit the kept link.

A tool with a live guide (`<tool>/guides/scenes.js`) is driven by scripts that name its parts:
after changing the tool or its guide, run `node _ref/guide-check.mjs <tool>`, and fix the scene
when a step it plays has moved.

After changing an optimiser tool's solver (`capacity-expansion-planner/cx-core.js`, `ed-uc-simulator/ed-core.js`,
their workers or `ed-uc-simulator/engine/`), run `node _ref/presolve.mjs` so its pre-solved Quick Starts
match again (`--check` says whether they do; until then the tool just solves as before).
