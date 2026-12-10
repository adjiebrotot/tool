# Bahasa Indonesia on the tool site

The tool site and the blog speak to the same readers in the same voice, so this skill is
the blog's `bahasa-indonesia` skill, copied whole (`SKILL.md`, `references/`,
`scripts/cek.py`). This file adapts it to tool pages. Where the two disagree, this file
wins on the tool site.

## The rule

**No Indonesian reaches a commit until the `bahasa-indonesia-reviewer` agent says LULUS.**
That covers every Indonesian string, new or changed, however small: a one-word label fix
too. Adjie does not want to see Indonesian that reads as English put into Indonesian
words. The writer never judges their own text: the reviewer is a separate agent
(`.claude/agents/bahasa-indonesia-reviewer.md`, on the mid-tier model) that has not seen
the English.

## Where Indonesian lives here

- **Pages:** every `id/` page of a tool (`<tool>/id/index.html`), the Indonesian home
  `id/index.html` and the hub `ai/id/`.
- **Generators:** `_ref/bake-home-id.mjs` (the home's card descriptions, group names and
  group ledes), `_ref/bake-id.mjs`, `_ref/jurisdiction-pages.mjs`, `_ref/agent-doc.mjs`
  (AI pages). Change the Indonesian in the generator, never in the page it writes.
- **Strings in scripts:** a tool's `id` strings, `{ en, id }` glossary entries in
  `<tool>/abbr.js`, `guides/id/scenes.js`, `guide-id.js`, and the Indonesian in
  `shared.js`.
- **Guides:** `<tool>/guides/id/index.html`, written by hand.
- **AI docs:** the `## AI page example (id)` conversation in `<tool>/agent-notes.md`.

## What carries over, what does not

Everything about the words and the sentences carries over: think in Indonesian, saya and
kamu (never *Anda*), the casual and factual layers, the finance terms, italics for foreign
terms, numbers and format, and every pair in `references/corrections.md`.

UI text sits almost wholly in the **factual layer**: a label, a button, a tooltip, a help
line or a lede uses *tidak*, *hanya*, *membuat*, never *gak*, *aja* or *-in* verbs. A
casual word belongs only in an aside the English also makes playful (the *kopi susu*
line in the footer, an empty-state joke).

These blog parts do not apply to tool pages: the post order (`Singkatnya`, the TOC), the
heading shapes for effect sections, the abbreviation lines (the tool site has
`<tool>/abbr.js` instead), `_data/i18n.yml`, and the blog's `editorial-safeguards.md` and `voice-preferences.md`
(blog-only files; when the skill points at them, read them in `../blog/` if that repo is
present, and skip them if not). The tool site has its own `adjie-writing-style`
(`.claude/skills/adjie-writing-style/`): its rules on bold, italic, underline, What this
assumes and visual layout apply to Indonesian pages too.
The two-writer flow of `ai-assisted-blog-post` is replaced by the rule below: one writer
per string is fine, but it writes the Indonesian from the meaning, not from the English
sentence, and someone else reviews it.

UI-specific habits to avoid, on top of the skill's list:

- **Label calques.** "Masukkan nilai Anda" for "Enter your value", "Klik di sini untuk",
  "Selamat datang di". Say what the field is ("Gaji kotor per bulan").
- **Noun piles from English compounds.** "Alat perencanaan ekspansi kapasitas" for
  "capacity expansion planning tool". Use the tool's established Indonesian name, or a
  phrase with a verb ("merencanakan pembangkit baru").
- **A lede that only lists features.** Say what the reader gets from it, in one
  sentence that flows.
- **Tool labels and proper names stay as the tool shows them** (Quick Start, Share,
  PowerFactory), roman, not italic. A generic English word kept in a sentence (*browser*,
  *tool*, *load flow*) is italic, in HTML as `<em>`.

## How to check

1. **Script**, on every file you touched:

   ```sh
   python3 .claude/skills/bahasa-indonesia/scripts/cek-tool.py <file> [...]
   python3 .claude/skills/bahasa-indonesia/scripts/cek-tool.py --text "<string>" [...]
   ```

   It turns HTML and string literals into paragraphs and runs `cek.py`'s checks on the
   ones that read as Indonesian. Fix every ERROR; read every REVIEW line about text you
   wrote. Meta descriptions and `alt` cannot hold italics, so a foreign-term REVIEW there
   is expected. REVIEWs on text you did not touch are not yours to fix in the same change.
2. **Reviewer**, on every Indonesian string you wrote or changed: spawn
   `bahasa-indonesia-reviewer` with the strings (or the file and the lines), where each
   sits (a card lede, a button, a tooltip) and the tool's Indonesian page for context.
   Never send it the English. It answers LULUS or PERLU REVISI with findings.
3. **Loop** until LULUS: apply genuine errors, send the changed strings back. A wording
   that is acceptable but doubtful goes to Adjie as a short choice, not a forced synonym.
4. **Corrections** Adjie makes go in `references/corrections.md` here, and the rule in
   `TOOL.md` if it is a new pattern specific to tool pages.

## Keeping in step with the blog

`SKILL.md` (below its pointer to this file), `references/` and `scripts/cek.py` are the
blog's. When the blog's skill changes, copy those over again
(`cp -r ../blog/.claude/skills/bahasa-indonesia/references .claude/skills/bahasa-indonesia/`,
the same for `scripts/cek.py` and `SKILL.md`) and keep this file, `scripts/cek-tool.py`, the pointer and the tool `description:` in `SKILL.md`.
A correction that applies to both sites goes in both repos' `corrections.md`.
