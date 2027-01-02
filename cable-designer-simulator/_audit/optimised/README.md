# The Optimised cable against known answers

```bash
node cable-designer-simulator/_audit/optimised/run.mjs                 # everything, about 8 minutes on four cores
node cable-designer-simulator/_audit/optimised/run.mjs makers published  # the sections you need
node cable-designer-simulator/_audit/optimised/run.mjs search --all    # all 1,200 cases, about 20 minutes
node cable-designer-simulator/_audit/optimised/run.mjs limits --each   # print the passes too
```

It leaves with 1 when a check fails.

## What counts as a pass

- `makers`, `separate` and `published` hold 551 problems. 524 give the known answer, and the other 27 are marked `known-miss`. All 524 have to go on giving it. A known miss passes with the pick recorded beside it, or with the known answer. It fails with anything else.
- Every check of the other sections passes.

Do not tune the method to the 27, and do not move a figure in these files to make a check pass. Each miss has its reason beside it (`why`).

## Answers from outside the tool

| Section | Problems | Where the answer comes from | Tolerance |
| --- | --- | --- | --- |
| `makers` | 156 | The rating tables of seven makers, used backwards: the current is halfway between two sizes, and the answer is the cheapest cable that the maker lets carry it. Each rating is also held to the maker's own figure | The same cable. Ratings within −4.2 to +4.6%, KEI's within −2 to +19.5% |
| `separate` | 394 | A calculation in Python, written from the clauses of IEC 60287 and IEC 60949 with no code of the tool in it, that tries every cable. It gives 803.2, 886.2 and 537.6 A on three cases of CIGRE TB 880, which print 803.2, 886.2 and 537.5 A | The same cable, or one at the same price |
| `published` | 1 | AS/NZS 3008.1.1, example 4, as P. and C. Seebacher work it in *Principles of economic and energy efficient cable sizing* (2015) | The same size, 50 mm² |

The 27 that miss:

- **7 in KEI's 132 kV list, at 1,000 mm² and up.** The tool rates these cables above KEI's own table, copper by up to 19%. The catalogue does not say how the screens are bonded in its ratings.
- **20 within 2% of the limit.** The formulas put the known cable at 87.7 to 90.0 °C, and finite elements at 90.1 to 92.2 °C. The next that passes is taken, so these miss on the safe side.

A maker and the tool seldom rate a cable at exactly the same figure. Within 1% of a maker's step they agree on the size in 181 of 245 cases, and at 3% in 239 of 245, so these problems keep to halfway.

## The tool's own figures

They show that something changed, not that it is right. They come from the prototype of 2 January 2027.

| Section | Holds | Against |
| --- | --- | --- |
| `worked` | The example of the PRD step by step, and its table of results | Steps 1 to 9 and the cost were also worked without the engine |
| `faults` | The six faults that the known answers showed: unequal loads, foil, segmented conductors, insulation above 33 kV, both stresses, aluminium wires | The makers' figures where there is one |
| `lists` | 145 rows of ten tables, the template, downloads read in again, 14 files with something odd or wrong | The tables read a second way, and the files by eye |
| `custom` | The layers, weight and cost of a cable built to fit | The PRD, and ABB's insulation within 1.5 mm |
| `limits` | Each limit and goal by itself, nothing passes, ties, no load, a load in MVA, lower voltages, missing prices | Hand formulas for the field, the sheath voltage and the fault. The day and the overload: the tool's own studies on each of the 26 cables |
| `search` | 1,200 cases on eleven layouts. 80 of them run by default, all with `--all` | Every cable solved in full (`full-solves.json`) |
| `pairs` | Two Optimised cables in one duct bank | All 169 pairs solved in full |
| `speed` | 500 rows estimated | 1 second |
| `before` | The eleven Quick Starts with no Optimised cable: saved text, key, currents, temperatures, losses | Commit 18b9898 |
| `wired` | `clean()`, `solveKey()` and `run()` with an Optimised cable | The rules in the PRD |

## Files

| File | What it holds |
| --- | --- |
| `lists/*.csv` | Ten makers' tables, typed with headings and number styles close to their own |
| `lists.json` | The same tables read a second way, with each one's source and the settings for the whole list |
| `makers.json` | The laying conditions, the published ratings and the 156 problems |
| `separate.json` | The 394 problems: circuits, scene, list, prices, goal, limits, and the known answer |
| `published.json` | The lowest-cost example |
| `designs/*.json` | Four designs in the form Save writes, for `wired` and for the browser checks: a pick from a list, a cable built to fit, nothing passes, and two loads |
| `worked.json` `limits.json` `files.json` `pairs.json` `full-solves.json` `before.json` | The figures of the sections above |

In every problem: `status` is `match` or `known-miss`, `expect` is the known answer, and `tool` is what the prototype picks where that differs. Loads are in A, sizes in mm², prices in US$/m.

Sources with no address here are catalogues named by their title in `lists.json`.
