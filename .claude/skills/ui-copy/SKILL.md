---
name: ui-copy
description: Write, shorten or audit the words inside an interface - tooltips, titles, descriptions, help lines, hints, notes, toasts, empty states, check findings - so each says only what its reader needs for the choice in front of them. Use before adding or changing any such text in a tool, when a tooltip or description is too long, repeats the screen, explains the mouse, spells out an abbreviation or lists what other standards and options do, and to audit a whole interface. Carries its own checker (Node, no dependencies) and can be copied into any repository.
---

# Words in an interface

A designer reads a tooltip in the middle of a decision, not to learn the tool. Text earns its place
by telling them something they need now and cannot see. The rest is taken out, not shortened.

This covers the words in the tool itself. Guides, questions and answers, and reference pages are prose
and follow the repository's writing guide.

## Decide on each text

Ask these in order and stop at the first that takes it out.

1. **What would the reader get wrong without it?** Nothing: delete it, and its (i) with it. A label
   that names its field needs no description.
2. **Is it on the screen already?** A count, a size, a voltage or a choice shown in the fields,
   the drawing or the title beside it is not said again. If one word is missing from the label, put it
   in the label.
3. **Does it teach the mouse?** Click, drag, scroll, double-click and hover work as they do in every
   modelling tool. Write down only a real hotkey: `Alt: no snap`, `Ctrl+D copies`. Put it once, on the
   control it belongs to.
4. **Is it about something not chosen?** Say what the standard, the option or the voltage in use asks
   for. The others stay hidden until they are picked.
5. **Does it say how the program works?** What it computes first, what it saves, why it was built so:
   take it out, unless the result would surprise.
6. **Does the reader know the term?** Use the abbreviations of the trade (HV, LV, CT, SLD). Do not
   spell them out and do not give them a tooltip.

What is left is one thought: a limit, a unit, a default, a rule with its source, or a consequence.

- **150 characters or fewer.** From 151 to 200 only with a reason on record. Never over 200.
- Fact first. Fragments are fine: "At least 1.8 m (IEC 61936-1)."
- One text, one kind of thing. A description that mixes figures with instructions is two texts, and
  usually neither is needed.
- A message says what is wrong and what to do about it. The title carries the first, so the body does
  not repeat it.
- No em dash, no praise of the tool, no "note that", "simply" or "you can".

| Before | After | Why |
|---|---|---|
| The higher voltage bays face the side of the land most of their lines and cables cross. On a single busbar, the first circuit on a side square to that one… | (deleted) | The sketch shows it |
| 4 circuits at 132 kV and 2 at 66 kV. | (deleted) | The rows above say so |
| Land: 4 corners, 7,000 m², 340 m round, 100 × 70 m across. Drag a corner to move it… | 7,000 m² of land, 5,900 m² inside the fence | Figures and instructions mixed; dragging is known |
| At least 2.25 m (IEC 61936-1), or 2.44 m to AS 2067. | At least 2.25 m (IEC 61936-1) | Only the basis in use |
| Zoom in: click, or scroll on the drawing | Zoom in | The mouse |

## Follow what is chosen

A text about a standard, an option or a rating is worked out when it is shown, from the current choice:

```js
tip: P => P.basis === 'au' ? 'At least 2.44 m (AS 2067).' : 'At least 2.25 m (IEC 61936-1).'
tipOpts: { pg: 'reaches up to the busbar above it.', cb: 'the open blades need the widest phase spacing.' }  // only the chosen one shows
```

An option that needs no explanation has no entry, and then no (i) is drawn. A field that does not
apply to the choice loses its text along with the field.

## Check

```sh
node .claude/skills/ui-copy/scripts/check-ui-copy.mjs <folder>              # every finding
node .claude/skills/ui-copy/scripts/check-ui-copy.mjs <folder> --longest 40 # the longest texts first
node .claude/skills/ui-copy/scripts/check-ui-copy.mjs <folder> --changed    # only lines changed since HEAD (or a ref)
```

It reads the source: strings in `.js` and `.mjs`, put together as the reader sees them, and the words
and attributes in `.html`. It exits with 1 when it finds something:

| Finding | Means |
|---|---|
| `long`, `decide` | over 200, over 150 |
| `control` | explains the mouse |
| `term` | spells out an abbreviation on the list |
| `standards` | cites several standards in one text |
| `repeats` | the tooltip says only its label, or the title its text |
| `dash` | an em dash |
| `stale` | an exception no text needs any more |

A clean run is where reading starts. It cannot tell whether a short text is obvious or repeats
the screen, so questions 1, 2 and 5 stay yours.

**To audit an interface:**

1. Run `--longest`. Take the texts from the top and ask the questions of each. Go on past the limit,
   until the texts are ones you would keep: the needless short ones outnumber the long ones.
2. Clear every finding.
3. Open the interface. Go through each standard and option, and read the texts beside what they
   describe. This is where repetition shows.
4. Run the tests that look for a text by its words.

**To change one tool:** `--changed` holds only what you wrote to the rules, so an older interface need
not be cleared first.

### Settings and exceptions

`ui-copy.json`, beside the interface, above it, or in an `_audit/` folder there. All of it is optional.

```json
{
  "aim": 150,
  "hard": 200,
  "terms": { "high voltage": "HV", "single line diagram": "SLD" },
  "skip": [{ "path": "js/sheet.js", "why": "notes printed on the drawings" }],
  "keep": [{ "text": "How the text starts", "why": "what the reader would get wrong if it were shorter" }]
}
```

`terms` is the readers' own vocabulary. `skip` is for words that are not the interface's, such as those
printed on a deliverable. `keep` records a decision, never a text over the hard limit. Both need a
`why`, and "it is useful" is not one. Rewording comes before an exception.

## Rewording safely

Change the words a reader sees and nothing they are stored under: ids, option values, keys and preset
names stay. Before rewording a message, search for code that compares it (an accepted warning, a
translation keyed on the English, a test) and keep that working.

## Use it in another repository

Copy the `ui-copy` folder into that repository's `.claude/skills/`. The checker needs Node 18 and nothing
else. Add a `ui-copy.json` with the terms its readers use, and a line in its `CLAUDE.md` that the checker
passes before a change to interface text is committed. To enforce it without Claude, run the same
command in CI or a pre-commit hook.
