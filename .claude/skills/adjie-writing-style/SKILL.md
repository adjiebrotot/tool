---
name: adjie-writing-style
description: Write, rewrite or review the words on a tool's subpages (guide, learning or reference page, AI page, FAQ, tour, What this assumes, notes and captions) in Adjie's voice, without AI slop. Covers word choice, bold and italic, what an assumptions line may say, and when a visual component earns its place. Use before writing or changing any English prose on tool.adjiebrotots.com beyond a single label, and when auditing pages for slop. Indonesian also loads bahasa-indonesia.
---

# Adjie's voice on tool pages

The blog's `adjie-writing-style` skill (`../blog/.claude/skills/adjie-writing-style/`) is
about posts: a case, an argument, a story. Tool subpages tell no story. They explain what
a tool does, how to drive it and how its numbers work. What carries over is the voice in
the words: a curious engineer explaining something to a friend he respects, plainly and
with confidence. This file is that voice for tool pages, plus the rules Adjie set for them
(December 2026). For Indonesian, load `bahasa-indonesia` (and its `TOOL.md`) as well; this
file decides emphasis, assumptions and layout there too.

Check every page you touched:

```sh
python3 .claude/skills/adjie-writing-style/scripts/check-copy.py <file.html> [...]
python3 .claude/skills/adjie-writing-style/scripts/check-copy.py --js <script.js>   # strings in a renderer
```

No ERROR; read every REVIEW. A clean run is not a verdict: read the page as a reader would.

## The voice

- **Say the thing.** A sentence states what the tool does or what a number is, in the words
  a person would use across a desk. "The loan is repaid over 30 years at 6%", not "The
  tool enables you to seamlessly model your repayment journey".
- **Concrete over general.** A figure, a field name or a real example beats an adjective.
  "Five loads a day, 25 tickers each" beats "generous limits".
- **Confident.** No apology for a model choice, an assumption or a default. A limit is
  written once, where it changes a number or a decision, inside the sentence it limits. No
  scope notes listing what a page does not do. A "general information, not advice" line
  appears at most once on a page, in a guide where the reader acts on money (investing,
  borrowing), as a plain note; never in What this assumes.
- **Short sentences, one idea each; one topic per paragraph.** Lists for parallel items,
  tables for things compared, prose for everything else.
- **A few examples are not the whole set.** Say "four of the most common" unless the list
  is complete.
- **Each section stands alone.** Point only at what is in the same section ("the chart
  below" only if it is below, in this section), or name a whole section by its heading.
- **Mentor, not salesman.** A tip from someone who has used the tool ("list every ticker
  at once: the data server is shared"), never a pitch ("powerful", "in one click",
  "effortlessly").
- **No em-dashes.** A colon, comma, parentheses or a full stop.
- **Terms of art stay.** Keep the real term (Risk-Free Rate, unit commitment, total float)
  and explain it once, in plain words or in its tooltip.

## Slop to cut

Phrases and habits that mark text as machine-written. `check-copy.py` finds the common ones.

- **Boilerplate the reader never doubted:** "Nothing leaves your browser", "Nothing is
  uploaded", "Everything runs locally", "This guide is general information, not financial
  advice", "Your data stays private". Never in What this assumes, a tour or a bold lead.
  Elsewhere at most once a page, plain, where it is the point: a privacy question in an
  FAQ, the privacy and disclaimer pages, or a data-source note that says where prices
  come from (Yahoo Finance through the site's server) and adds the not-advice line in an
  investment guide. `check-copy.py` lists each as REVIEW and fails a second one.
- **Pitch words:** seamless, effortless, powerful, robust, intuitive, comprehensive,
  cutting-edge, unlock, leverage, dive into, game-changer, at your fingertips, in seconds,
  with one click / one click (say what the click does), simply, just (as a softener),
  at a glance (say what the reader sees).
- **Empty framing:** "Whether you are a ... or a ...", "In today's ...", "It's worth
  noting", "Note that", "Importantly,", "Here's the thing", "Let's dive in", "That's it!",
  "No more ...", a closing line that restates the section.
- **Restating the obvious ("you don't say"):** a sentence that tells the reader what a
  label already says, that a button does what its name says, or how the page is laid out
  when they can see it.
- **Triplets for rhythm:** three adjectives or three parallel clauses where one carries
  the meaning.
- **Bold-lead bullets:** every bullet opening with a bold phrase and a full stop. Write the
  bullet as a sentence.

## Bold, italic, underline

Emphasis marks a focus object: the one thing in a paragraph or step the reader must not
miss. Most paragraphs have none. None has more than one. A page with bold on every other
line has no emphasis at all.

**Bold** (`<strong>`) only for:

1. **A control at a step a reader could get wrong or miss.** A non-obvious control, a
   hidden one, one with a consequence: "Pick a unit and the **Element** tab shows what
   decides when it runs" (a tab the reader would not think to open), "Turn on **Rent then
   buy** before the purchase year". Never a common-sense step: no bold on "Press ▶
   Simulate", "Click Inputs to open it", "press Full screen", Tour or Guide.
2. **A term at the place it is defined, when the rest of the page relies on it.** "The
   first approved version is the **Baseline**. Keep it untouched."
3. **The lead of each line in What this assumes** (the figure the line rests on), the one
   list built to be scanned. See "What this assumes".

Never bold:

- names of Quick Starts, presets, examples, options or tabs listed in a sentence;
- field names mentioned in passing, or several controls in one sentence (the capital
  letters the UI uses already mark a label);
- the lead of a bullet, a note box (`.gd-note`, "Watch out:"), a table cell, a caption, a
  timeline entry or a card: the box, the column or the layout is already the emphasis. The
  one exception is a note that defines a term the page relies on ("**Marginal rate** is the
  tax on your next unit of pay"): rule 2 applies there as anywhere;
- a clause or a whole sentence as "the takeaway": if something must stand out, it is a
  term, and usually nothing needs to;
- a number in running prose.

Structural labels drawn by a component's CSS (a card title, a table header, a symbol key
`<var>μ</var> Return`, the year of a timeline) are headings, not emphasis. They are judged
by whether the component earns its place (see "Visual layout"), and get no second bold
inside them.

**Italic** (`<em>`) only for:

1. Foreign terms on an Indonesian page (*browser*, *load flow*), as `bahasa-indonesia` says.
2. Titles of published works (*PMBOK Guide*, *Men at Arms*).
3. A spoken stress that changes the meaning without it ("each tool keeps its *own* last
   project"), at most once a page.

Never on a UI label, a whole sentence, a caption or a note, and never for decoration.

**Underline: never.** Not for emphasis and not for links: a link is told by its colour.
`<u>` and `<ins>` do not appear in page copy, and no subpage stylesheet underlines a link,
on hover either. (The dashed line under an `<abbr>` is the glossary's affordance, not
emphasis.)

## What this assumes

The `.assumes-card` is built in code (`renderAssumptions` or the tool's equivalent) on every
redraw, so it must be **about the reader's own plan**. `financialfreedom/script.js` is the
model. The design reference's rule ("Only what this plan uses", "The figure, not the fact",
"Nothing obvious", "Short") applies; Adjie's additions:

- **Dynamic.** Every line comes from a figure the reader entered, a choice they made, or a
  rule that changed their numbers. Change an input and the line changes or disappears. A
  line that reads the same for every plan is suspect: keep it only if it is a model rule the
  reader could doubt and that moves the answer (no tax is modelled; resources are checked,
  not levelled).
- **Technical, not boilerplate.** Never privacy ("Nothing leaves your browser"), never
  advice disclaimers, never how the page or a diagram is drawn.
- **No "you don't say".** Drop a line that restates what an input is ("Links are as entered
  (FS, SS)"), defines a term the field already names ("A Deadline is a target, not a planned
  date"), describes a display convention ("The diagrams count time from D0"), or names the
  textbook method the tool is named after ("The critical path is found with the CPM").
- **Lead with the figure in bold, then one sentence.** "**Inflation is 2.5% a year,** working
  or retired, and figures are in today's money." The reason goes in an (i) tip.

## Visual layout

Adjie prefers a visual page to a wall of text, but every visual element must show something
prose cannot. Clutter is worse than text.

- **A component earns its place** when it shows a comparison side by side, an order of steps
  or a flow, a figure, or a table the reader scans. Four one-line points in four cards are a
  paragraph or a short list.
- **Reuse before inventing.** Use what the page already has (prose, a table, `gd-steps`, a
  figure) before adding a new component type. A two-column "when to use A / when to use B" is
  a table if the page already has tables.
- **One visual per point.** Each visual in a section (or `###` subsection) carries its own
  point; two components never say the same thing, and a section that stacks three different
  component types (cards, then tick lists, then a timeline) is restructured: keep the ones that
  carry a point prose cannot, make the rest prose.
- **Consistent.** The same kind of content looks the same across a tool's pages, and across
  the guides.
- **No caption under a self-explanatory picture.** A caption says what the picture cannot
  (a source, a date, what to notice).

## Page types

- **Guide** (`<tool>/guides/`): steps say what to do and what happens, in the order a first
  visit meets them. A step's `<h3>` names it; its paragraph is one or two sentences. No
  privacy or advice note. A finance guide's second part (formulas, field tables, worked
  examples) is reference: plain sentences, no bold in table cells.
- **Learning page** (an article beside a tool, such as `network-diagram-maker/activity-on-node/`):
  explains a concept with one worked example drawn by the tool. Prose first; a figure or a
  table where it shows the point; history told in a few sentences or one timeline.
- **AI page** (`<tool>/ai/`, written by `_ref/agent-doc.mjs` from `<tool>/agent-notes.md`):
  change the generator or the notes, never the page, then regenerate.
- **Generated reference pages** (pscad-scripter, powerfactory-scripter, the tax calculator's
  country pages): fix the template or the data that writes them, then regenerate.
- **FAQ** (`faq.json`): the design reference's rules; answers in plain text, no bold.
- **Tour steps:** at most one bold term a step, and only under the bold rule above.
- **Notes** (`.gd-note`, `.gd-note-warn`): one fact the reader would otherwise get wrong,
  in a plain sentence. The box is the emphasis; no bold lead.

## Before and after (from the site, December 2026)

- Before: "Four worked examples: the **PJM 5-bus** system over a day, **Three units** on one
  bus, a **Solar and battery** system, and **Two areas** joined by an HVDC link over three
  days." After: no bold. They are names in a list, not focus objects.
- Before: "A unit's rating, minimum, **marginal cost** and commitment limits; a load's peak
  and **profile**. The **Dispatch** tab sets the problem and the horizon." After: only
  **Dispatch** may stay, as the tab the reader goes to next.
- Before: "Press **▶ Simulate**." After: "Press ▶ Simulate." A reader does not miss the run
  button.
- Before: "**Nothing is uploaded.** Prices come from Yahoo Finance through the site's own
  server…" After: the same note without the bold lead; the data source is worth a line in
  an investment guide.
- Before (What this assumes): "Links are as entered (FS, SS), with lags and leads counted in
  working days." "Nothing leaves your browser." After: deleted. "Durations, lags and float
  are **working days**: Saturday and Sunday are the weekend, and the 12 holidays in the
  calendar are days off." stays: it comes from the reader's calendar.
- Before: four `.lx-uses` cards (Sequence, Length, Critical path, Gantt chart), each with one
  line. After: one paragraph.
- Before: a two-card `ft-two` ("Fill it in Excel when" / "Fill it in the Table when").
  After: a table, the page's existing component.
