# Guide: writing a tool's PDF report

How to give one tool its Download Report: the code. The order of work, the rules for the words and the sources, and
the review are in the skill `.claude/skills/tool-report/`. What a report holds, tool by tool, is in
[`report-plan.md`](report-plan.md): read part A and your tool's entry in part B (a new tool writes its own first).
This file is all you need to know about the shared code: `report/` need not be read, and nothing in it is changed for
one tool.

## 1. The files

| File | What it is |
| --- | --- |
| `<tool>/report.js` | the tool's words, tables and figures. Loaded on the click, never with the page |
| `<tool>/report-eq.json` | its formulas in LaTeX, by name; a symbol explained under one is `s_<name>` |
| `<tool>/report-eq.js` | written from it: `MATHJAX=<…/node_modules> node _ref/report-eq.mjs <tool>` |
| `<tool>/report-id.js` | the Indonesian report, for a tool with an `id/` page |
| `_ref/report-check/<tool>.mjs` | what the check needs to know (a folder in a folder: `dcasimulator-portfolio.mjs` with `tool: 'dcasimulator/portfolio'`) |

## 2. The page

```html
<link rel="stylesheet" href="../report/button.css?v=20261225">      <!-- after shared.css, the same ?v= -->
<button type="button" class="report-link" id="reportBtn" hidden>Download Report</button>
<script src="../report/button.js?v=20261225"></script>              <!-- after shared.js, before script.js, the same ?v= -->
```

A tool with a run button has it inside the run button's row (`.btn-row`), after that button. A tool that answers
live has it in a `.btn-row` of its own at the foot of the panel, after `.ctrl-scroll`, so it stays in view on every tab. Then in `script.js`:

```js
var report = window.ToolReport && !EMBED ? ToolReport.attach({
  tool: 'loadflow-simulator', button: $('reportBtn'), files: ['report-eq.js', 'report.js'],
  staleTitle: 'The network changed. Run it again to report on it.',        // 150 characters at most
  state: function(){ return 'ready'; },     // 'none' no answer (hidden) · 'busy' · 'stale' an input moved · 'ready'
  data: function(){ return { … }; }          // read once, at the click: the result and the inputs it was run on
}) : null;
report.sync();                              // call it wherever the state may have changed
```

On an Indonesian page add `lang: 'id'` and put `report-id.js` in `files`.

**The run button** (tools that have one) goes off when the result on screen is for the inputs on screen, and on
again once an input moves; put back to what was run, it goes off again. So compare a key of the inputs with the
key that was run, not a "touched" flag; what only changes how a result reads (chart metric, zoom, colours, a name,
today's money) is not part of the key. It stays on after a failure that is not the inputs' fault (weather or
prices did not load). While the tool works it is off and says `aria-busy="true"`, else `aria-busy="false"`.
Ctrl+Enter follows it. Scripts that took "the run button is on" for "it has finished", or that press it on a
fresh result, have to change: look for its id in your tool's `guides/scenes.js`, `_audit/`, and the lines about
your tool in `_ref/*.mjs`, and wait on `aria-busy` instead. No run button is ever added.

**Nothing saved changes**: no id, name, `data-persist`, option value or key. No new input.

**More than one report on a page** (the Substation Designer): one `attach` for each, with `report: 'substation-fact-sheet'` (the name its
file takes; it is defined as `'<folder>#substation-fact-sheet'`) and `label: false`, which keeps the words the button has on the
page. `prepare: input => …` may return a promise: what takes a while to draw (a 3D view) is put on `input` there, before `write`.
`prepare: (input, at) => …` with many pictures calls `at(0…1)` after each: the bar moves, and the dialog knows that the work goes on (after a
minute without a step it lets the reader close it).

## 3. `report.js`

```js
(function(global){
  'use strict';
  function write(d, input, R){
    var x = facts(input, R);                 // work everything out once, in plain numbers, then write
    d.cover({ title: 'Loan Study', subtitle: 'Three ways to pay for a $640,000 purchase', of: ['Case', '30 years, monthly'] });
    d.section('Executive Summary');          // the six titles are fixed: Executive Summary, Methodology, Assumptions, Input Data, Results
    d.p('A sentence.', x.tie && 'A sentence only some runs have.', 'Another.');   // one paragraph; false and '' are skipped
    d.section('Methodology');
    d.h('Repayments'); d.p('Each repayment is the same size.'); d.math('pay'); d.where([['P', 'amount borrowed'], ['r', 'rate per period']]);
    d.section('Assumptions'); d.p('…'); d.h('The loan'); d.bullets(['…', cond && '…']);
    d.section('Input Data'); d.p('…'); d.h('Purchase'); d.pairs([['Price', '$640,000'], cond && ['Deposit', '20%']]);
    d.table('offers', { caption: 'The loan offers', cols: [{ head: 'Offer', left: true }, { head: 'Rate\n(a year)' }], rows: [['Fixed', '5.90%']], total: 0, note: '' });
    d.section('Results');
    d.metrics([{ label: 'Total interest', value: '$512,300', sub: 'over 30 years' }]);          // up to four
    d.h('Wealth'); d.p('{fig:wealth} shows …'); d.fig('wealth', pics.wealth, 'Wealth over time'); d.p('What it shows …');
  }                                          // References (where a source was cited) and the disclaimer are added after it
  global.ToolReport.define('financingvscash', { name: 'Finance vs Cash Simulator', advice: 'financial, credit or tax', disclaimer: '…the tool’s own part, plan A6…', write: write });
})(window);
```

- `d.cards([{ no, pic, title, sub, text }], 3)` sets pictures side by side, 2 (or 3) to a row, each with its own title and
  words under it, for things that are told apart by looking at them. They are not numbered as figures; `no` is a thing's
  number in a drawing of the same things. Only `title` has to be there. `substation-designer/builder/report-facts.js` has both.
- `d.h3('Amortizing loan')` is a part within the part above it (2.3.1 under 2.3), for the few places where one has
  parts of its own; `{sub:Amortizing loan}` becomes its number, 2.3.1. The contents list it where the cover has room.
- `{fig:key}`, `{tab:key}` and `{sec:Assumptions}` become "Figure 2", "Table 3", "Section 3" in any text. A name
  that points at nothing throws.
- **Sources**: a standard, a rule of law or a dataset this run really rests on is cited where it is used.
  `d.source('ieee', 'IEEE, *Standard 738-2023*, …', 'https://…')` first (who, *what*, which edition or period; its
  own address, opened and read), then `{ref:ieee}` or `{ref:ieee,cigre}` before the full stop of the sentence, or
  in a table's cell. They print as [1], [1, 2] or [1–4] in the order of citing, and the References section makes
  itself; without a citation there is none. A dataset or a rule is cited only while its own figure is in use: an
  edited rate, a typed grid or a price the reader changed is theirs, and its source goes. A source that covers
  another home, place or option than this one's is not cited either. `cites` in the tool's check file names runs
  with what each must cite and must not, one of them a Quick Start with a figure changed.
- **Table**: a column's width is worked out from what it holds; `left: true` for words; `\n` in a head breaks it;
  `total: n` sets the last n rows as totals; `note` prints small under it. More than about ten number columns do
  not fit: split it and give the second part `more: true` (same number, "continued"). A long table keeps the rows
  that matter and its note says how many are left out.
- **Words in several columns**: `wrap: true` on a column lets its cells break over lines, and such columns share the width the others
  leave. Without it only the first column of words breaks.
- `d.cover({ …, pic })` puts a picture (`R.picture`) under the title. The contents then list the sections alone.
- `define(…, { basis: '…' })` replaces the disclaimer's sentence on what the results follow from, for a report without the six sections.
- A figure or a short table follows a sentence that brings it in, and its insights come right after it.
- **R**: `list(['a','b','c'])` "a, b and c" · `count(3)` "three" · `group(1234.5, 1)` "1,234.5" · `about(4409)`
  "about 4,400" · `near(x)` the rounded number · `money(4.8e9, '$')` "$4.8 billion" · `pct(0.123)` "12%" ·
  `part(0.34)` "about a third" · `an('800')` "an 800" · `cap(s)` · `verb(name, 'gives', 'give')` for a name the
  reader typed · `shape(series, slack)` → `{ is: 'flat' | 'up' | 'down' | 'dip' | 'hump' | 'mixed', at }` · `sum`,
  `argmax`, `argmin`.
- **A chart** is drawn again on a hidden stage, in the light theme, at full range, with every series showing, and
  the page is left as it was. Use the tool's own drawing code pointed at the stage's canvas:

  ```js
  var pics = R.stage(700, { wealth: 340, debt: 300 }, function(els){      // width and heights in px; synchronous
    new Chart(els.wealth.canvas, config);                                 // animation: false, responsive: false or the stage's size
    return { wealth: R.picture(els.wealth.canvas, key) };                 // destroy the chart before returning
  });
  ```

  `key` (optional) draws the legend under the canvas: `{ rows: [{ items, width }], row(g, row, x, y, k){} }`, in
  canvas pixels, `k` pixels to one. A legend Chart.js draws itself needs none. No title, watermark, hover, pinned
  readout or zoom in a printed chart. Letters should come out near 8 pt: 700 px prints at 479 pt wide.
- **Letters**: the typeface holds Latin with its accents, Greek, digits, maths and currency signs. A name typed in
  another script (Cyrillic, Vietnamese's stacked accents, Arabic, Devanagari, Thai, Chinese, Japanese, Korean) prints
  as empty boxes in the text, though a chart's own canvas shows it. `_ref/report-font.py` makes the typeface.
- **Something from the internet** (a map's tiles, a file of borders) is fetched by `prepare: function(input){ return
  promise; }` in `ToolReport.attach`, after the click and before `write`, and left on `input`. It never rejects for a
  missing picture: it leaves the piece out, with a time limit of its own, and `write` says only what is drawn
  (`transmission-line-router/report-map.js`).
- **A diagram or a map that is an SVG** goes in as one: `R.vector(textOrElement)` returns the picture (`maxH`, in
  points, limits its height). Give it the light theme's colours.

## 4. The words

Load the skill `adjie-writing-style` first. Third person, plain, exact; never "you"; no em dash; nothing about the
engine, the browser or the tool's screen ("click", "slider"). An assumption is there because it bears on this run.
Judges read the first report four times. What they kept finding, so have it right from the start:

1. **A sentence is a claim, and some run makes it false.** Before writing a template, name the inputs that break it:
   one item only, a tie or a near tie, zero, none, all of it, a flat line, a line that turns, the first year equal
   to the last, an item that is there but gives nothing, a loss where a gain is usual, a name in the plural or 60
   characters long. Give each its own wording or leave the sentence out. This matters more than any style rule.
2. **No cause the model does not hold.** "Because" and "so" only where the code has that step.
3. **The Executive Summary is an account** (plan A3): the situation and the question, the answer, what it changes,
   what it costs or is worth, how to read it. Two or three rounded figures a paragraph at most. An opening or a
   bridge carries a fact of this run; one that could be cut without loss is filler.
4. **Figures agree.** The same quantity rounds the same way everywhere; parts that are said to make a whole add up;
   "about" only where rounding changed it; a share, a difference and the table it comes from tell one story.
5. **Say it once.** The summary, the insight and the table do not repeat one sentence in three places.
6. **Compare like with like**: same year, same money (today's or nominal), same unit, and say which.
7. **Turning points** (a crossover, a peak, a breakeven) are found in the drawn series, told with their year, and
   checked to be lasting: "passes it for good in year 3" is false if it crosses back in year 9.
8. **Grammar follows the number**: one year, two years; "the largest is" and "the largest are".

## 5. The check

`_ref/report-check/<tool>.mjs` is described at the top of `_ref/report-check.mjs`, and
`_ref/report-check/capacity-expansion-planner.mjs` is one written out. Its `runs` are every Quick Start and six to
ten unusual ones, chosen to break the sentences (rule 1). Its `facts` work the main figures out again from the
tool's result, by code of their own.

```sh
node _ref/report-check.mjs <tool> --keep=<folder> --pages       # PDFs, words as .txt, a picture of each page
node _ref/report-check.mjs <tool> --runs=grow,nz --keep=<folder>
```

A page with several reports has a check file for each (`tool: 'its/folder#report'`); what they share goes in a file whose name
opens with `_`, as `_substation.mjs`. `node _ref/report-check.mjs substation-designer/builder` runs all three.

Read every `.txt` you made, sections 1, 3 and 5 word for word, and look at the pages of two runs: nothing cut off,
no table past the margin, no page holding two lines, figures legible.
