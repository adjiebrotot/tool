---
name: tool-report
description: Give a tool on tool.adjiebrotots.com its Download Report, the PDF study a reader downloads from their own result (executive summary, methodology, assumptions, input data, results with charts and insights, references, disclaimer), built like the reports the Engineering and Finance tools already have. Use when a new or existing tool should have a report, a PDF export, "Unduh Laporan" or an Indonesian report, when a report's words, figures, tables, sources or layout have to change, and after a change to the inputs or the model of a tool that has a report, so that the report still tells the truth.
---

# A tool's PDF report

A report is a program that writes: it takes the result on screen and produces a study of it, for whatever inputs
a reader happens to have. So the work is mostly in the sentences, and in the runs that would make them false.

| Read | For |
| --- | --- |
| `_ref/report-guide.md`, all of it | the code: files, the page, `ToolReport.attach`, the `d.` and `R.` calls, the check |
| `_ref/report-plan.md`, part A, and part B's entry for the nearest tool | what each section holds, and how it sounds |
| the nearest tool's `report.js` and `_ref/report-check/<tool>.mjs` | one that works, to copy |

The shared engine in `report/` lays out the pages, numbers everything, and writes the cover, contents, header,
footer, date and time, references and the common part of the disclaimer. A tool adds words, tables and figures.
Do not change `report/` for one tool; a change there reaches every report, so it is checked on several.

## Which one to copy

| The new tool | Copy |
| --- | --- |
| answers live, no run button | `borrowingcapacity` (the smallest whole example) |
| has a run button | `financialfreedom`, or `dynamic-line-rating-simulator` where data is fetched |
| draws a diagram or a map as SVG | `loadflow-simulator`, `transmission-line-router` (`R.vector`) |
| compares scenarios in columns | `rentvsownhouse/sensitivity` |
| has several pages or modes sharing a model | `dcasimulator` with `dcasimulator/portfolio` (`report-shared.js`) |
| has an Indonesian page | `rentvsownhouse` (`report-facts.js` works the run out once, `report.js` and `report-id.js` only write) |

## The order of work

1. **Plan it.** Write the tool's entry in part B of `_ref/report-plan.md`, in the shape of its neighbours: a
   sample summary for one Quick Start, what each section holds, each figure with the insights that can be read
   off it, the sources, and what a run may lack. Most mistakes are cheaper to find here than in code.
2. **The page.** The stylesheet, the hidden button, the script and `ToolReport.attach`, then `report.sync()`
   wherever the state may move (guide, section 2). Nothing else of the report loads before the click. Nothing
   saved changes: no id, key, option value or new input.
3. **The formulas**, `report-eq.json`, if the method has any worth printing.
4. **The facts, then the words.** Work every number out once, in plain numbers, before writing a sentence.
5. **The check file**, `_ref/report-check/<tool>.mjs`, with its runs chosen to break the sentences, and `cites`.
6. **The review**, below, until it finds nothing false. Then the Indonesian report, if there is an `id/` page.

## What it says

Six sections, each starting on a new page, as long as the content needs and no longer. No page limit, and no
padding to look thorough.

- **Executive Summary.** An account someone enjoys reading who has never seen the tool: the situation and the
  question, the answer, what it changes, what it costs or is worth, how to read it. It opens gently and each
  paragraph leads to the next, but every opening and bridge carries a fact of this run. Two or three rounded
  figures a paragraph at most: it is not where the numbers go.
- **Methodology.** How the answer is reached, with the main formulas and their symbols. Only the method this run
  used: an option that is off is not mentioned.
- **Assumptions.** What bears on the result as a study. Nothing about the machinery: no solver, library, run time,
  tolerance, hardware, browser or repository.
- **Input Data.** The inputs that counted in this run, grouped, with units.
- **Results.** Key figures, then each figure or table brought in by a sentence and followed by its insights.
  An insight is read off the very series drawn: a start, an end, a peak, a crossing, a share, a gap. No cause the
  model does not hold, no forecast, no advice.
- **Disclaimer.** The engine writes it. The tool gives `advice` and the sentence or two that are its own.

Third person throughout, no "you", no em dash. English follows `adjie-writing-style`.

## Sources

Cite what this run rests on, and nothing else. An invented or idle source is worse than none.

- **A standard or a law** is cited where the method or the rule is used, for as long as this run uses it: the
  standard chosen and not the other one, a tax offset only when it is not zero, a rule only while its own rate or
  band has not been edited.
- **A dataset** is cited only while its own figures are in use, which usually means an untouched Quick Start or
  data the tool fetched for this run. Once the reader types their own number, uploads their own file or draws
  their own system, it is their figure and the source goes. Compare the values themselves with the preset's; a
  remembered preset name says nothing about what the reader changed after it.
- **It has to be about this thing**: this kind of home, place, size, year, element. A city's list of sources is
  not a home's list of sources.
- **Approximating a dataset is not using it.** Say what the tool does, uncited.
- **Open every address** and read that it says what the sentence claims. A page that refuses a script (403) may be
  fine in a browser; a 404 is replaced by a page that works, the law itself for preference.
- No outside source, no References section. `financingvscash` and `valuateeverything` have none, rightly.

In the check file `cites` holds it: at least one run with its sources, one Quick Start **with a figure typed over**
whose source must be gone, and one of the reader's own that cites nothing.

## Sentences that some run makes false

This is where reports go wrong, far more than in style. For each template, ask which inputs break it: a tie, zero,
none, all, one item only, a flat line, a line that turns twice, a crossing that crosses back, a loss where a gain is
usual, a budget that runs out, a unit or a currency switched, a feature on that gives nothing, a name of 60
characters or in the plural. Give each its own wording or leave the sentence out. The unusual runs of the check
file come from this list. `_ref/report-guide.md`, section 4, has the rest of what reviewers kept finding.

A known limit: the typeface holds Latin and Greek letters, so a name a reader types in Cyrillic, Vietnamese, Arabic,
Hindi, Thai, Chinese, Japanese or Korean prints as empty boxes.

## The check

```sh
node _ref/report-check.mjs <tool> --keep=<folder> --pages      # every run: the PDF, its words as .txt, a picture of each page
node _ref/report-check.mjs <tool> --runs="a run,another"       # after a fix, only the runs it reaches
```

A whole tool takes one to four minutes. Two tools can run side by side; more only slows them all. `facts` works the
main figures out again from the result by code of its own, so that a wrong report cannot agree with itself.

Then the tool's other checks that the new button reaches: `node _ref/guide-check.mjs <tool>` where it has a live
guide, the tool's `_audit/`, `ONLY=<tool> node _ref/button-check.mjs`. Where a run button now goes off on a fresh
result, scripts that press it or wait for it wait on `aria-busy` instead.

## The review

The check proves the figures. Only reading proves the sentences, and a writer does not see their own mistakes, so
other agents judge what is printed, not the code.

1. Make every run with `--keep=<folder>`. Read two reports whole, and look at their pages.
2. Give two judges the `.txt` files and nothing else: one for **truth** (every sentence against the tables and
   figures of its own report, and against what the inputs say), one for **language** (`adjie-writing-style`, and
   whether the summary is a pleasure to read). Two or three whole reports each, then every other sentence once:

   ```sh
   node .claude/skills/tool-report/scripts/sentences.mjs <folder>                   # each distinct sentence of all runs, once
   node .claude/skills/tool-report/scripts/sentences.mjs <folder> --since=<before>  # only those that are new since the last round
   ```

   Ask for exact quote, what is wrong, exact replacement, worst first, at most 25, and no synonyms for taste.
3. Weigh each finding. Judges are wrong too, above all about a label that is the tool's own word.
4. **Fix the program, never the one report**, for every variant the template can produce (buying and renting, one
   and many, up and down), and correct the check file where it looked for the old words.
5. Run the check again and send back only the new sentences. Stop when nothing false is left.

## The Indonesian report

A tool with an `id/` page gives an Indonesian report there (`lang: 'id'`, `report-id.js`, `define(…, 'id')`). It is
written on its own from the facts under the `bahasa-indonesia` skill, never from the English sentences, and it is
formal: no saya, kamu, kita or Anda. Labels are the Indonesian page's own. Its check file takes the English one's
runs and `cites`, and looks for Indonesian words and figures (1.234,5). Before a commit,
`python3 .claude/skills/bahasa-indonesia/scripts/cek-tool.py <file>` has no ERROR and the
`bahasa-indonesia-reviewer` agent, given the `.txt` files and never the English, says LULUS.

## Changing a tool that has a report

The report reads the tool's own result, so a tool can change under it without an error. After a new input, option,
rule or figure: put it in Methodology, Assumptions, Input Data or Results where it counts, and only when it is on;
cite its source or drop one that no longer applies; add it to a run of the check file; do the same in `report-id.js`.
Then run `node _ref/report-check.mjs <tool>`, and `<tool>/id` where there is one.

## Done when

- [ ] The part B entry says what the report now holds.
- [ ] The page loads `button.css` and `button.js` and nothing else of the report; no saved handle changed.
- [ ] `report-check` passes on every Quick Start, six to ten unusual runs, and the `cites` runs.
- [ ] The last round of review found nothing false; the pages of two runs were looked at.
- [ ] `python3 .claude/skills/adjie-writing-style/scripts/check-copy.py <page>` has no ERROR on a page you touched, and
      `node .claude/skills/ui-copy/scripts/check-ui-copy.mjs <tool> --changed` none on a title or a tooltip. `report.js` itself is skipped there through `ui-copy.json`, as in `borrowingcapacity/_audit/`.
- [ ] The Indonesian report, where there is a page for it, is LULUS.
