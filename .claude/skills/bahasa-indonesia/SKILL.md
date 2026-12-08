---
name: bahasa-indonesia
description: Mandatory for every piece of Indonesian on the tool site (tool.adjiebrotots.com), copied from the blog's skill so both sites share one voice. Load it before writing, translating, rewriting, editing or reviewing any Indonesian text, however small - an id/ page, the Indonesian home and its card descriptions and group ledes (_ref/bake-home-id.mjs), a tool's Indonesian labels, help text, tooltips, FAQ and abbr glosses, a guide under guides/id/, an AI page example (id) in agent-notes.md, meta titles and descriptions, or a reply to Adjie in Indonesian. Read TOOL.md first for what changes on the tool site. It fixes the one voice (written Jakarta Indonesian, saya-kamu), the English habits to remove (calques, sentence-initial conjunctions, note-style fragments, slogan copy), and the evaluator every Indonesian text must pass, run by the bahasa-indonesia-reviewer agent.
---

# Bahasa Indonesia for this blog

**On the tool site, read [`TOOL.md`](TOOL.md) first.** This file is the blog's skill,
kept word for word; `TOOL.md` says which parts apply to tool pages, what replaces the
blog-only ones, and how every Indonesian change here is reviewed.

**Mandatory.** Load this skill before you write or touch any Indonesian text in this repo.
It applies to a one-word fix too: most of Adjie's corrections were one or two words. It
works on top of `adjie-writing-style` (the moves, the stance); this skill decides the words
and the shape of the sentences, and it wins where the two disagree.

Read [`references/corrections.md`](references/corrections.md) every time. It is Adjie's
own before-and-after list, the best evidence of what he wants. When he corrects
Indonesian again, add the pair there (and a rule here if it is a new pattern). When a newer
correction contradicts an older one, the newer one wins: change the older rule.

Nothing in Indonesian is finished until it passes the evaluator: the script
[`scripts/cek.py`](scripts/cek.py), then the full read in
[`references/evaluator.md`](references/evaluator.md), done by someone who has not seen the
English (see "Evaluate before handing over").

## Author preference and evidence safeguards

Read `../adjie-writing-style/references/editorial-safeguards.md` and the explicit
language-specific preferences in `references/word-preferences.md` before planning or
writing. These safeguards govern evidence classes, personal provenance and material
conditions; a language rewrite must not weaken or change them.

Keep the established native-language rules and evaluation lenses. Do not broadly replace
them with an unrestricted style. Instead, where acceptable diction, register or emphasis
is genuinely in doubt, offer Adjie short options during planning, or a focused question
when a new doubt appears during review. Let him select a wording or supply his own.
Existing explicit preferences and newer contextual corrections govern such choices.
Do not repeatedly ask about a settled preference in the same context.

A livelier synonym is not automatically better. An evaluator preference is a suggestion,
not an author approval. Preserve an acceptable author-approved wording unless it creates
an actual meaning, accuracy or clarity problem. Silence retains acceptable wording where
possible but never becomes an approval. No factual correction is presented as a preference.
Approved exceptions to a style rule must be recorded with context, and maintained
consistently in this skill, corrections and checker guidance if applicable.

## The root problem: an English writer, translated

Every mistake Adjie has flagged has one cause: the text was thought in English and then
put into Indonesian words. It gets worse when one agent writes both languages of a post in
one go, because the English sentences sit in context and pull the Indonesian into their
shape. So:

- **Think in Indonesian from the start.** The writer is an Indonesian columnist explaining
  a case to Indonesian readers, not a translator of an English article.
- **Never write Indonesian next to the English.** A bilingual post is written from a shared
  skeleton (sections, points, data, sources, with the same IDs in both languages) by a
  separate Indonesian writer who never reads the English draft. The flow lives in
  `ai-assisted-blog-post`, Step 3. If you must work alone, write the Indonesian first, from
  the brief, before any English prose for the post exists in your context.
- **English notes are English sentences too.** Keeping the writers apart was not enough:
  on the poverty-premium post the Indonesian writer never saw the English post, yet "uang
  belanja minggu ini", "yang harganya setara" and "harga di rak" are word-for-word renderings
  of "this week's cash", "at the same price level" and "shelf price", which sat in an English
  brief and in Adjie's English concept. A note in English carries its collocations into
  the Indonesian. So the Indonesian writer's brief, its prompt and the evaluator's prompt are
  written **in Indonesian**, directly from the facts, never translated from the English
  brief, and an English line by Adjie (a joke, a turn of phrase) reaches the Indonesian
  writer as its idea and its effect, not as the English sentence (`ai-assisted-blog-post`,
  Step 3c).
- **The English is facts, not sentences.** When you only have an English source (an old
  post, a paper), read a paragraph, look away, and say its point in one Indonesian
  sentence the way you would say it to a friend in Jakarta. Write from that point, keeping
  the numbers, the case and the sources.
- **Examples may differ.** The Indonesian post may use its own characters, cities and
  examples (Jakarta vs Bali where the English says Perth vs Melbourne), as long as it
  carries the same message and every number is sourced. Choose what an Indonesian reader
  knows.
- **Read every sentence cold.** If it only makes sense because you know the English behind
  it, or if it back-translates word for word into a natural English sentence, rewrite it.

## One voice

Written Jakarta Indonesian with the flow of a good Indonesian opinion column or personal
essay: how an educated Jakartan writes to readers he respects. Whole sentences that link
into each other, warm and direct, with casual words for colour. There is no other dialect,
register preset or regional option.

- **Jakarta, not Betawi and not Jaksel slang.** The sentence frame is standard
  Indonesian; Jakarta casual words colour it. No regional languages (Javanese, Sundanese
  and so on) and no regional styles. If a post quotes someone who speaks one, quote them
  exactly and don't imitate it anywhere else.
- **saya and kamu.** Adjie is *saya*. The reader is *kamu*, and its possessive is *-mu*
  ("caramu memandang kekayaan", not "cara Anda memandang kekayaan"). Never *Anda*, never
  *gue/lo*, and never two address forms in one post. *Kita* and *mari kita* bring the
  reader along ("mari kita bahas Perth terlebih dahulu").
- **Particles sparingly.** *sih*, *kok*, *kan*, *dong*, *deh*, *nih* only where they do
  a job (a contrast, a shared assumption, a soft push), at most once in a paragraph.
- **Humble about his own work.** Adjie built the tools, but the text doesn't keep saying
  so (see "No bragging" below).

## Sentences that flow

English blog prose is built from short, self-contained sentences. Indonesian essay prose
links clauses into longer sentences with *yang*, *sehingga*, *karena*, *sementara*,
*padahal*, *meski*, and moves between paragraphs with a real transition. Write the
Indonesian way.

### Don't open sentences with a conjunction out of habit

English writers start sentences with *And*, *But*, *So*, *Because*. Carried into
Indonesian ("Tapi ...", "Dan ...", "Jadi ...", "Karena ..."), it chops the text into
pieces. The fixes, in order of preference:

1. **Join it to the sentence before:** "..., tetapi ...", "..., sehingga ...", "...,
   padahal ...".
2. **Open with a real transition that says how the ideas relate:** *Meski begitu*,
   *Sebaliknya*, *Artinya*, *Dengan kata lain*, *Pertanyaannya*, *Lain ceritanya dengan*,
   *Ditambah lagi*, *Itulah sebabnya*.
3. **Restructure** so the sentence starts with its subject.

| Wrong | Right |
| --- | --- |
| "Tapi ada pertanyaan kedua yang lebih dingin ..." | "Meski begitu, ada pertanyaan kedua yang lebih dingin ..." |
| "Dan saya akui: nasi goreng Rp20 ribuan itu rasanya memang lebih enak." | "Soal rasa, saya pun mengakui nasi goreng Rp20 ribuan di sini memang lebih nendang." |
| "Satu hal lagi, supaya adil." | "Ada satu hal lagi yang perlu diingat supaya perbandingannya tidak berat sebelah." |

Limits: *Dan*, *Tapi*, *Sehingga*, *Atau* never open a sentence in body text. *Namun*,
*Jadi* and *Karena* (as a whole subordinate clause: "Karena tidak mau sekadar beropini,
saya ...") at most once per section. A deliberate exception is the last heading's return to
the core question ("Jadi, sewa atau beli?"). `cek.py` counts them.

### No note-style shorthand

English bullet-point habits drop the subject, the verb and the connectors, which leaves
sentences that read like draft notes. Every sentence in a paragraph needs its subject, its
verb and its link to what came before.

| Wrong | Right |
| --- | --- |
| "Biar fair, bahas Perth dulu." | "Agar adil, mari kita bahas Perth terlebih dahulu." |
| "Sebelum masuk ke hitungan, tiga istilah dulu." | "Sebelum masuk ke hitungan, ada tiga istilah yang perlu kita pahami terlebih dahulu." |
| "Sampel ini bias." | "Tentu saja sampel ini tidak sepenuhnya mewakili populasi secara luas (ada bias)." |
| "Sekarang soal pembiayaan." | "Sekarang kita beralih ke soal pembiayaan." |
| "Saat suami dan istri sama-sama bergaji besar." (as the answer under a heading) | "Gabung lebih untung ketika suami dan istri sama-sama bergaji besar." |

Labels are fine where they are labels: a bold lead-in in a list, a caption, a chart title,
"**Perth, 30 tahun.**".

### No slogan copy

Two or three short contrasting sentences in a row ("Love is the heart's business. Taxes
are maths.") is the hook of American marketing and motivational writing. In an Indonesian
finance essay it reads as forced (*cringe*) and empty. Say it in one flowing compound
sentence; the punch comes from the idea, not from the full stops.

| Wrong | Right |
| --- | --- |
| "Cinta itu urusan hati. Pajak itu urusan hitungan. Jangan biarkan yang satu mengambil keputusan untuk yang lain." | "Urusan hati boleh saja diserahkan pada cinta, tetapi untuk urusan pajak, biarkan hitungan yang mengambil keputusan." |
| "Jangan mulai dari perasaan, dan jangan mulai dari harga nasi goreng. Mulai dari selisih." | "Kalau kamu sedang menimbang untuk pindah, mulailah dari selisih itu, bukan dari perasaan atau dari harga sepiring nasi goreng." |
| "Ini bukan restorannya serakah. Ini upahnya." | "..., dan penyebabnya bukan restoran yang serakah, melainkan upah yang tinggi." |
| "Yang satu leverage, yang satu bocor." | "Di Perth, utang ikut bekerja untuk pemiliknya, sementara di Jakarta utang justru menggerogoti kekayaan pemiliknya." |

A post may keep one short line for effect, once, after a long explanation. Not two in a
row, and never three.

### Transitions that build rapport

The personal essay holds its reader through closeness. Open a paragraph or a turn in the
argument the way a person talks to someone sitting across the table, not with a bare
label.

| Abrupt | Warm |
| --- | --- |
| "Sekarang pengakuan dulu." | "Sekarang, mari jujur-jujuran dulu." |
| "Nah, keberatannya: ..." | "Mungkin kamu akan menyanggah: ..." |
| "Balik ke Robert dan Vieri." | "Mari kembali ke Robert dan Vieri." |
| "Ini hitungan kasarnya." | "Hitungan kasarnya seperti ini." |

### Endings that land

The closing lines carry the post. Give the final thought room: one or two full sentences
that build to the point, with emphasis carried by the structure (*-lah*, *hanya ... yang*,
*pada akhirnya*), not by fragments.

- "Harga nasi goreng menentukan makan siangmu. Selisih antara gaji dan pengeluaran
  menentukan masa depanmu." → "Nasi goreng di Jakarta memang lebih murah dan lebih enak,
  tetapi harganya hanya menentukan menu makan siangmu hari ini. Selisih antara penghasilan
  dan pengeluaranlah yang pada akhirnya membentuk masa depanmu."

## Idiomatic diction

The pairs below are contextual examples, not unconditional find-and-replace rules.
Consult explicit word preferences before substituting. When more than one expression is
natural and none is already approved for this context, present the meaningful choice to
Adjie rather than assuming that the livelier expression must be his voice.

Choose the word an Indonesian columnist would pick, not the dictionary equivalent of the
English one. Lively native diction is what separates an essay from machine translation.

| Flat (translated) | Idiomatic |
| --- | --- |
| tabungan ... bisa jauh lebih besar | tabungan ... bisa jauh lebih tebal |
| yang paling tipis justru ... (the one with least margin) | yang paling megap-megap justru ... |
| kelihatan downgrade | kelihatannya seperti turun kelas |
| menandatangani cicilan | meneken cicilan |
| sebulan cuma 250 porsi | sebulan kamu cuma kebagian 250 porsi |
| ungkapan kecewa | luapan kekecewaan |
| menambah orang dari luar negeri | bertambah karena kedatangan orang dari luar negeri |
| harganya dilempar ke pembeli | biaya itu diteruskan ke pembeli |

### Idioms and fixed phrases

An English idiom translated word for word ("can't be priced", "priceless") becomes a
phrase that means something else in Indonesian: "gak bisa dikasih harga" sounds like a
market stall item without a price tag, not like something worth more than numbers. Use
the Indonesian fixed phrase: *tidak ternilai harganya*, *nilainya melampaui angka di atas
kertas*, *tidak bisa diukur dengan materi*. When no Indonesian idiom fits, say the meaning
plainly. A joke that doesn't travel gets a different joke.

### Phrases rebuilt from English words

The calque that survives every round is not a wrong word but a right word in an English
arrangement: each word is correct Indonesian, the phrase as a whole is English. Adjie's
three corrections on the poverty-premium post (30 November 2026), all of which had passed
`cek.py` and the evaluator, show four habits. Look for all four in every paragraph.

| Habit | Before (calque) | After (Adjie) | Rule |
| --- | --- | --- | --- |
| English deixis for a general case | karena kemasan besar menghabiskan uang belanja **minggu ini** | karena kemasan besar bisa menghabiskan uang belanja **seminggu** | A statement about anyone, any week, measures time as a duration (*seminggu*, *sebulan*, *setahun*, *sehari-hari*). *Minggu ini*, *bulan ini*, *hari ini* point at the writer's actual week, so they belong only to a real, dated moment. English "this week's cash" is vivid; Indonesian *minggu ini* is a calendar. |
| A typical consequence as a fact | kemasan besar **menghabiskan** uang belanja | kemasan besar **bisa menghabiskan** uang belanja | What tends to happen, can happen or happens to many people takes *bisa* (or *dapat*, *sering*, *kerap*). The bare verb says it always happens. Same rule as a model result ("bisa menabung"), widened to every general mechanism. |
| An English article or concessive turned into *itu* | iPhone yang mahal **itu pun** tidak lebih unggul | iPhone yang mahal **pun** tidak lebih unggul | *itu* points back at a thing the text has already named. A generic thing or a first mention takes no *itu*. "An iPhone, although expensive, ..." and "even the expensive iPhone" both become "X yang mahal pun ...". |
| An English collocation rebuilt from dictionary words | Samsung Galaxy **yang harganya setara**; sudah termasuk dalam **harga di rak** | Samsung Galaxy **dengan harga yang sama**; sudah termasuk dalam **harga barang** | Use the phrase Indonesians use for that thing, not the English phrase's words. "At the same price level" is *dengan harga yang sama* (or *sekelas*, *di kelas harga yang sama*), not *setara* (a formal word for "equivalent"). "Shelf price", "sticker price", "at the till", "out of pocket" are English retail metonymies: *harga jual*, *harga barang*, *harga yang dibayar pembeli*, *bayar di kasir*, *uang dari kantong sendiri*. |

The evaluator then found more of the same kind in the same post (30 November 2026; these are
evaluator findings applied by the writer, not Adjie's own corrections): *lahir dari cara
pasar bekerja* (how markets work) → *muncul dari mekanisme pasar*; *biaya per tahun
pemakaian* (cost per year of use) → *biaya pemakaian per tahun*; *belanja jatuh pada barang*
(spending falls on) → *belanja berupa barang*; *manfaat jatuh ke* (falls to) → *dinikmati*;
*anggaran tahun fiskal* (fiscal-year budget) → *tahun anggaran*; *punya penyangga* (a
buffer) → *punya bantalan keuangan*; *kredit berjaminan* (secured credit) → *kredit
beragunan*; *menimbun saat diskon* (stock up) → *menyetok* or *memborong saat ada diskon*;
*biaya pinjamannya negatif* (a negative cost of borrowing) → say what it means. `cek.py`
lists them as REVIEW.

Adjie's four corrections on the corruption post (1 December 2026), all past `cek.py` and the
evaluator, add three more habits:

| Habit | Before (calque) | After (Adjie) | Rule |
| --- | --- | --- | --- |
| "X against Y" as *X lawan Y* | hitungan untung **lawan** risiko | hitungan **untung-risiko** | A pair of opposites that names one calculation is a hyphenated compound, as in *untung-rugi*, *untung-risiko*, *biaya-manfaat*. *Lawan* is for opponents (*lawan politik*), not for the two sides of a sum. |
| An English ellipsis kept short | Itu hitungan untung-risiko yang sama, kali ini **untuk saksinya**. | ..., kali ini **lebih menguntungkan untuk diam bagi saksi**. | English "this time for the witness" leaves the reader to rebuild the meaning. Indonesian says the outcome in full: who gains, and by doing what. Read every *kali ini untuk X*, *begitu juga untuk X*, *sama halnya bagi X* and finish the thought. |
| A dated dictionary form | **trem** | **tram** | Use the form Indonesians use today, not the dictionary's older spelling. *Tram* is ordinary Indonesian (no italics), like *bus* and *taksi*. |

The fourth correction, about his own salary, is under "No bragging".

**The collocation test.** For every noun phrase and every verb with its object, ask: have I
heard or read this exact phrase in Indonesian, about this thing (in a shop, a kitchen, a
bank, a news report, an advertisement)? If the only reason it comes to mind is that its words
are the English phrase's words, it is a calque, even when each word is correct. Say what an
Indonesian says about the same situation, and rebuild the sentence around it.

Spelling: *pun* meaning "even" or "also" is written apart from the word before it (*yang
mahal pun*, *saya pun*), per EYD. It is joined only in the fixed conjunctions *meskipun*,
*walaupun*, *sekalipun* (although), *adapun*, *bagaimanapun*, *kalaupun*, *sungguhpun* and
the like.

### Places don't talk

"Perth says buy", "London thinks", "the market tells us" simplify data in English. In
Indonesian a city is a place: it cannot *bilang*, *berkata*, *menyarankan*, *bercerita*,
*butuh* or *membayar*. Name the actor (buyers, the market's conditions, the numbers) or
use a place adverbial.

| Wrong | Right |
| --- | --- |
| "Kenapa Perth bilang beli dan Jakarta bilang sewa" | "Di Perth lebih untung beli, di Jakarta lebih untung sewa" |
| "Kenapa satu kota bilang beli, kota lain bilang sewa?" | "Kenapa di satu kota lebih untung beli, di kota lain lebih untung sewa?" |
| "Jakarta bayarnya lebih sedikit." | "... dan di Jakarta imbalan itu lebih kecil." |
| "Perth butuh sekitar $210 ribu untuk mulai" | "Untuk membeli di Perth, kamu butuh sekitar $210 ribu" |
| "Melbourne atau Bali akan bercerita lain" | "Hasil untuk Melbourne atau Bali bisa berbeda" |
| "Apa kata tool tentang Perth?" | "Bagaimana hasil hitungan *tool* untuk Perth?" |

A state acting as a state is fine ("Australia menetapkan gaji minimum ...", "Indonesia
butuh lebih banyak insinyur"). So is an institution that does speak ("UBS mencatat",
"DJP mengingatkan"). A tool's card shows, not says: "Kartu ini menunjukkan ...".

### Name the thing

English leans on pronouns, metonymy and "with X". Indonesian names the actor or the object.
The first evaluator run found these in every post:

- **No *-nya* chains standing for English pronouns.** "Kalau gajinya cuma Rp30 juta,
  pajaknya nol, dan sisa PTKP-nya ..." → "Kalau gaji istri cuma Rp30 juta setahun, pajaknya
  nol dan sisa PTKP sebesar Rp24 juta terbuang". "bagian mana darinya" → "bagian mana dari
  sepiring nasi goreng restoran". "Status ini", "Keduanya", "punyamu" need a clear noun.
- **A colour, a city or a tab is not the scenario.** "Garis biru adalah membeli" →
  "Garis biru menunjukkan skenario membeli". "mengonversi Jakarta ke dolar Australia" →
  "mengonversi angka Jakarta". "Perth jelas menang, dengan tabungan 80 kali lipat Jakarta"
  → "Pekerja di Perth jelas paling untung: tabungannya sekitar 80 kali lipat tabungan
  pekerja di Jakarta". "Kedua kota memakai jenis rumah yang sama" → "Simulasi untuk kedua
  kota memakai ...".
- **"Dengan X" is not "with X".** "Dengan pisah, semua penghasilan digabung" → "Kalau
  memilih pisah, ...". "Dengan kerja penuh waktu, totalnya ..." → "Untuk kerja penuh waktu,
  upah mingguannya ...".
- **A tool calculates; it does not think.** "*Tool* ini menganggap ..." → "Hitungan *tool*
  ini berasumsi ...". A card "menunjukkan", a system "mencatat".
- **Watch the connective tics.** *Itulah sebabnya*, *Dengan kata lain*, *Artinya* are good
  transitions once; three in a post become a tic, and each must point at the right reason.
- **One name per thing.** Pick one form and use it everywhere, captions and alt text
  included: *tool* (not *kalkulator* in one place), *fixed* (not *flat*, *datar*, *tetap*
  for the same loan), A$ (not $ in one paragraph), *floating* (not *variabel*), the same
  name for the same tool page.

### False friends in finance

Words that look right but mean something else to an Indonesian finance reader:

| Meant | Wrong | Right |
| --- | --- | --- |
| a loan at one rate for the whole term | bunga *flat* (in Indonesia, a flat-rate calculation method) | bunga *fixed* selama 20 tahun |
| your actual savings | tabungan riil (*riil* = adjusted for inflation) | tabunganmu yang sebenarnya |
| a study's limits | batasan (a definition or a rule) | keterbatasan |
| housing wealth ("bricks and mortar") | kekayaan berbentuk batu bata | kekayaan yang tertanam di properti |
| the floating-rate tail | ekor bunga *floating* | periode bunga *floating* di sisa tenor |
| "that's how mortgages work in the real world" | begitulah KPR di dunia nyata bekerja | memang seperti itulah skema KPR yang ditawarkan bank |
| "he just wants one payment" | dia cukup ingin satu pembayaran | baginya, cukup satu tagihan setiap bulan |
| "leverage becomes your friend" | *leverage* jadi kawan | *leverage* akan menguntungkanmu |
| "sourced medians" | median bersumber | nilai median dari sumber yang jelas |
| "via" in a footnote | lewat [sumber] | dikutip dari [sumber], menurut [sumber] |
| "I make no claim" | saya tidak mengklaim apa-apa | saya tidak dalam posisi untuk menarik kesimpulan |
| "the hassle is real" | ribetnya juga nyata | ... memang lebih merepotkan |

## Calques to catch

Each line is a pattern Adjie corrected (examples in `references/corrections.md`).

| English shape | Wrong (calque) | Right |
| --- | --- | --- |
| "Here is how to ..." | "Begini cara mengujinya" | "Ini cara mengujinya" |
| "Here's how to read it:" | "Bacanya begini:" | "Cara bacanya begini:" (*begini* needs a real noun phrase in front of it) |
| "Strip away the noise and the question comes down to ..." | "Kalau semua gangguannya dibuang, pertanyaan uangnya tinggal ..." | "Kalau faktor-faktor lain dikesampingkan, pertanyaannya bisa dijawab lewat ..." |
| "... and I won't try" | "dan saya gak akan mencoba" | Say what the speaker can't do in context: "dan saya tidak dalam posisi untuk menilainya" |
| "can't be priced", "priceless" | "gak bisa dikasih harga" | "tidak ternilai harganya" |
| "I would not extrapolate it" | "saya gak akan mengira" | "saya gak akan kira" |
| "a far calmer 4.5%" | "jauh lebih tenang" | "jauh lebih moderat" (figurative adjectives on numbers become finance words: *moderat*, *konservatif*, *agresif*) |
| "it is a compass, not a calculator" | "anggap saja seperti kompas" | "anggap saja kompas" (*anggap* already makes it a comparison) |
| "households owned them" | "rumah tangganya memilikinya" | "sebagian besar rumah tangga punya rumah" (name the thing; no *-nya* chains standing for English pronouns) |
| "this is the part I have to be honest about" | "bagian yang harus saya jujurkan" | "di sinilah saya harus jujur" (don't invent *-kan* verbs to fit the English) |
| "a professional in Perth saves Rp32m" (a model result) | "menabung sekitar Rp32 juta" | "bisa menabung sekitar Rp32 juta" (a hypothetical or a model result takes *bisa*/*akan*, not a bare verb) |
| "the examples above are only three points" | "cuma tiga titik" | "cuma tiga jenis" (data points are *contoh*, *jenis* or *kasus*, never *titik*) |
| An absolute gap between two percentage rates | Ambiguous *satu persen di atas* | *satu poin persentase di atas*, or state both rates directly; keep relative percentage changes distinct |
| "what the house earns" | "hasil rumah" | "imbal hasil rumah" (see the finance terms) |
| "a confession first" | "Sekarang pengakuan dulu." | "Sekarang, mari jujur-jujuran dulu." |
| "immigration country versus birth country" | "negara kelahiran" (means *country of birth*) | "tumbuh dari imigrasi versus tumbuh dari kelahiran" |
| "X, a.k.a. Y" | "PTKP a.k.a. ..." | "PTKP, alias ..." (Indonesian has *alias*) |
| "the card tells you which is cheaper" | "dia bilang cara mana yang lebih murah" | "kartu ini menunjukkan cara mana yang lebih murah" |

Also from the general rules for Indonesian:

- **Never "orang miskin" for people.** *Miskin* said of people is rude in Indonesian (Adjie,
  30 November 2026). Write *orang kurang mampu*, *keluarga kurang mampu* or *orang/rumah
  tangga berpenghasilan rendah*, whichever fits the sentence, in titles and slugs too.
  Formal and statistical terms keep the word: *kemiskinan*, *garis kemiskinan*, *penduduk
  miskin* (BPS), *desil termiskin*, *pajak kemiskinan*. `cek.py` flags "orang/si/kaum/yang
  miskin".
- *tempat* is a relative only for a real place ("negara tempat kita tinggal"). After an
  abstract noun it is a calque of English ", where" and the sentence stops meaning
  anything: "kebutuhan sehari-hari lain, tempat pilihan yang lebih hemat dalam jangka
  panjang justru di luar jangkauan mereka" (Adjie: "I don't even know what this means").
  Split the sentence and say the concrete thing with its doer: "Untuk banyak kebutuhan
  lain, pilihan yang paling hemat justru menuntut uang lebih banyak di awal, dan uang
  itulah yang tidak mereka punya." `cek.py` flags ", tempat" as REVIEW.
- A noun that already carries a modifier takes *yang* before *lain*: "kebutuhan
  sehari-hari yang lain", "barang pokok yang lain", not "kebutuhan sehari-hari lain"
  (Adjie, 29 November 2026: wrong grammar). `cek.py` flags it.
- *bukan X, melainkan Y* denies X. When X is the example the passage is discussing, the
  sentence rejects its own case: write *bukan hanya X, melainkan juga Y* ("Masalahnya
  bukan hanya di kopi, melainkan juga di kebutuhan sehari-hari yang lain"). Adjie: "a very
  big mistake" (`No over-disclaiming`). `cek.py` flags *bukan ..., melainkan* without
  *hanya*/*juga* as REVIEW.
- No *yang mana* or *di mana* as a relative pronoun (from *which*, *where*). Split the
  sentence, or use *yang*, *tempat*, *ketika*. ("negara tempat kita tinggal", not "negara
  di mana kita tinggal".)
- No heavy nominalisation: "mengecek", not "melakukan pengecekan"; "karena", not
  "dikarenakan oleh"; "ada", not "terdapat sebuah"; "untuk", not "dalam rangka untuk".
- No passive chains copied from English. Indonesian passive is natural (*dipotong
  kantornya*), but put the doer in when English leaves it out and the reader needs it.

### UI copy and short descriptions: the objective, not the sentence

A tool's card, a button, a tour step or a one-line description is rewritten from what the
reader gets, not translated from the English line. Drop English wordplay and rhythm ("one note
at a time", "year by year", "side by side") and say the goal plainly the way an Indonesian
app would: "Putar roda untuk tentukan pilihan", not "Putar roda atau lempar dadu untuk
memilih satu". Technical terms stay as the field says them: engineers say *node*, *bus*,
*load flow*, *single line diagram*, *dispatch*; developers say *tree view*, *key*. A dictionary
word nobody in the field uses (*simpul*, *diagram segaris*, *pohon*) is wrong (Adjie, 27
November 2026, `references/corrections.md`).

## Foreign terms: italics and explanations

**Who reads the Indonesian posts.** The primary reader is a well-educated, globalised
Indonesian (works or studied abroad, reads English news, follows finance), not only a casual
reader. An English term such a reader uses in conversation stays English, italic, with at most
a short gloss: *six figures*, *lifestyle inflation*, *hedging*, *capital flight* (Adjie, 1
December 2026). Translate only when Indonesians really say the Indonesian word.

Keep a foreign term when it is the word people really use, or when the exact term matters
for the data (an English term is better than an Indonesian one nobody uses). Mark it and
make it understandable:

- **Italics for every foreign word** that Indonesian has not absorbed: *tool*, *input*,
  *take-home pay*, *rental yield*, *leverage*, *opportunity cost*, *breakeven*, *values*,
  *market*, *hot*, *fixed*, *floating*, *flat*, *deal*, *spreadsheet*, *screenshot*,
  *browser*, *freelance*, *stress test*, *apple to apple*, *resident*, *work permit*. Every
  occurrence, in body text, lists, tables and link text (`[*tool* Pisah vs Gabung](...)`).
  A suffix stays roman after a hyphen: `*tool*-nya`, `*input*-nya`, `*browser*-mu`.
  Inside a bold label: `**_Leverage_.**`. In an HTML caption: `<em>floating</em>`. Alt
  text, `title:` and `description:` cannot hold italics: write them without.
- **Not italic:** words in KBBI (*versus*, *data*, *investasi*, *properti*), names of
  institutions, programmes, products and tools (Reserve Bank of Australia, Progressive Wage
  Model, Employment Pass, Cost of Living Comparator, Sensitivity Analysis tool), and the
  tools' own UI labels, which are bold (**Quick Start**, **Suku Bunga Bebas Risiko**).
- **Explain a very foreign term at first mention,** in parentheses or with *alias*, then
  use it bare: *capital freedom* (kebebasan menaruh modal), *replacement level* (sekitar
  2,1 anak per perempuan, tingkat yang membuat jumlah penduduk tetap stabil), *rental
  yield* alias sewa setahun dibagi harga rumah.
- **Weave foreign administrative terms into the sentence.** A foreign country's system
  confuses readers when its terms are dropped in bare. Say what the thing is and what it
  does for the comparison, in the flow of the sentence:
  - "Setelah pajak resident dan Medicare levy, take-home sekitar A$3.769" → "Setelah
    dipotong pajak penghasilan untuk penduduk pajak Australia (*resident tax*) dan
    *Medicare levy* (iuran 2% untuk layanan kesehatan publik), gaji bersihnya sekitar
    A$3.769 per bulan."
  - "Progressive Wage Model (PWM), jenjang paling bawah pekerja kebersihan, S$2.080" →
    "Singapura tidak punya upah minimum nasional. Yang ada adalah Progressive Wage Model
    (PWM), skema upah minimum per sektor yang naik mengikuti jenjang keterampilan."
  - "batas gaji minimum visa kerja terampil (dulu TSMIT, sekarang Core Skills Income
    Threshold)" → "untuk visa kerja terampil, Australia menetapkan gaji minimum yang
    disebut Core Skills Income Threshold (CSIT), dulu dikenal sebagai TSMIT."
  - "CPF 20%" → "iuran CPF (Central Provident Fund, tabungan pensiun wajib) sebesar 20%".
- **Prefer the Indonesian word where Indonesians really use it:** *pengembang* (not
  *developer*), *gaji bersih* for take-home in running text (with *take-home pay* glossed
  once), *layanan publik* (not *public service*), *turun kelas* (not *downgrade*), *izin
  kerja* (with *work permit* when the exact type matters), *KPR* (not *mortgage*), *agar
  adil* or *supaya adil* (not *biar fair* in narrative; keep *biar fair* for quoted
  speech).

Finance and research terms Adjie keeps in English (November 2026): *hedging*, glossed once
as *hedging* (lindung nilai) and bare after that; *peer review* (never *telaah sejawat* or
*bertelaah sejawat*, which nobody says); *capital flight* (pelarian modal ke luar negeri);
*moat* (keunggulan yang sulit ditiru pesaing); *mining boom*; *contractionary monetary
policy*; *market depth*; *reserve currency*; *anchor country* (not *negara jangkar*); *free-floating* (not
the hybrid *floating bebas*). A deep or shallow market is *pasar yang likuid* or *kurang likuid*, not
*pasar yang dalam* or *dangkal* (December 2026). Names of international organisations are never
translated: International Monetary Fund (IMF), not *Dana Moneter Internasional*. A worked
example opens with "Contohnya, ...", not "Dalam contoh hipotetis". Write *diminimalkan*, not *diminimalisir*.

Don't translate a term just because a dictionary word exists: *values* (not *nilai
hidup*), *tool* (for the Adjie Brotools tools, never *alat*), *opportunity cost* (not
*biaya peluang*), *input* (not *masukan*), *market* and *hot* in a casual sentence ("Itu
*market* yang sangat *hot*", not "pasar yang sangat panas"), *holistic thinking*, *liquid
asset thinking*, *breakeven*, *leverage*, *apple to apple* (not *apel dengan apel*),
*deal*, *Stress Test* and *Quick Start* when they are the tool's labels.

Spelling with English words: a suffix takes a hyphen ("*input*-nya", "*tool*-nya",
"KPR-nya", "*browser*-mu"); an Indonesian prefix on an English verb takes one too
("di-*deploy*"). Prefer an Indonesian verb when one is natural ("menginvestasikan").

## Abbreviations in Indonesian

Every abbreviation in an Indonesian post gets a `*[SINGKATAN]: arti` line, which the site
shows as `<abbr>` (`CLAUDE.md`, "Abbreviations"). The meaning is Indonesian text, so it
follows this skill:

- An Indonesian term gives its full name: `*[PTKP]: Penghasilan Tidak Kena Pajak`. Add a few
  words when the reader may not know what it is: `*[DJP]: Direktorat Jenderal Pajak`,
  `*[SPT]: Surat Pemberitahuan, laporan pajak tahunan`.
- A foreign body gives its original name, then what it is in Indonesian:
  `*[ATO]: Australian Taxation Office, kantor pajak Australia`. The name is a proper name, so
  no italics (a `title` attribute cannot hold them anyway).
- A foreign country code that readers may not know is explained in Indonesian:
  `*[NSW]: New South Wales, negara bagian di Australia`.
- Short forms count: `*[Kemenkeu]: Kementerian Keuangan`.
- **Only what needs explaining.** A tooltip is for a technical or domain-specific term.
  No line for:
  - physical and currency units: m, cm, km, MW, kWh, RMB, CNY, NOK, CN (dalam CN¥);
  - everyday words for Indonesian readers: HP, UU, PNS, DPR, S2, BUMN, PT, RI, KPR, DP,
    BPS, PDB, BPJS, NIK, NPWP, BI (write "Bank Indonesia (BI)" at first use, no tooltip), PHK, BBM, UMKM, APBN, PLN, LSM, Polri, MRT, LRT, KRL, IKN,
    KAI, and the very obvious (*vs*, *dll*, *US*, *AS*). The rule of thumb: when a term
    appears more than 3 times, ask whether even the least specialised reader knows it;
    if so, delete its line instead of putting a tooltip on every use;
  - codes that abbreviate nothing, such as golongan IV/e (a grade, not an abbreviation).
    TK/0 does stand for words (Tidak Kawin), so it keeps its line.
  `check-abbr.py` reports a line for any of these as an ERROR.
- Where the sentence already gives the full name or a gloss beside the abbreviation
  ("Produk domestik bruto (PDB)", "**PH** (pisah harta)"), write that one occurrence as
  `<span markdown="0">PDB</span>`, so it has no tooltip repeating the text.
- No em-dashes, no casual words: the meaning is factual layer.
- Run `python3 .claude/skills/adjie-writing-style/scripts/check-abbr.py <file>` next to
  `cek.py`.

## No over-disclaiming

An opinion or an inference needs one marker (*Menurut saya*, *saya menyimpulkan*), not a
second sentence apologising for it ("ini tafsiran saya, bukan hasil penelitian"). Adjie:
assuming is normal in a blog and needs no apology. Keep a caveat only where it changes a
number or a reader's decision (`adjie-writing-style`, "No over-disclaiming").

Adjie repeated it in a second round on the currency post: over-disclaiming and
over-apologising are the main problem. Write like a confident columnist. Phrases that
signal a disclaimer to delete: *belum saya ukur*, *tidak saya hitung*, *belum ditelaah
sejawat*, *bukan audit resmi*, *hanya sampel*, *berupa korelasi*, *tidak bisa dikaitkan
dengan X saja*, *dua versi risetnya saja sudah berbeda jauh*, *data yang saya pakai tidak
cukup untuk menyimpulkan*, *satu catatan tentang ruang lingkup*, *belum membuktikan bahwa*.
`cek.py` flags them as "over-disclaiming?". A scope note is one clause about what the post
does ("Tulisan ini membahas dampak kurs yang baru terasa setelah beberapa waktu, bukan
meramal ke mana kurs akan bergerak"), not a list of what it doesn't. Test and examples:
`adjie-writing-style/references/editorial-safeguards.md`, "Write with confidence".

Don't deny the example you are discussing either. "Masalahnya bukan di kopi, melainkan di
..." right after a coffee example tells the reader the paragraph was beside the point; it
is the same fault as a disclaimer. Widen it: "bukan hanya di kopi, melainkan juga di ...".

### Relate it to Indonesia

An Indonesian post explains a foreign case to Indonesian readers. Drop a detail that only
matters to the foreign country (the Australian mining sector's demand for manufacturing),
and bring the point home with an Indonesian case the reader knows: coal and palm oil
exporters for a strong rupiah, TKDN for why cheaper imports barely lower prices, KPR
borrowers for a rate rise. The Indonesian link is stated with confidence, not with
"riset itu tidak mengukurnya".

Where Indonesia already does well, say so and appreciate it, with peer countries for
comparison: the post on the poverty premium credits the PPN exemption on *bahan pokok* as a
good start and names countries at a similar income level that still tax staples (Adjie, 29
November 2026).

## No bragging

**His own income is a band, never a figure.** "Waktu lulus kuliah, target gaji saya cuma dua
digit. Sekarang gaji saya di Australia lebih dari A$100.000 setahun, atau lebih dari Rp100
juta sebulan, tetapi rasanya tetap belum cukup" was "too rude and arrogant, and not what I
meant to say" (Adjie, 1 December 2026). An exact amount, and worse a rupiah conversion of it,
turns a confession of greed into a boast. Say the band term the way people say it (*dua
digit*, *six figures*), with what the term means in brackets if needed, and keep the point,
which is the wanting: "Sekarang *six figures* di Australia (istilah untuk gaji di atas
A$100.000 setahun), tetapi rasanya masih ingin lebih karena gaya hidup ikut naik setiap kali
penghasilan naik (*lifestyle inflation*)." `cek.py` flags *gaji/penghasilan saya* followed by
an amount.

"My tool" or "the calculator I built" does not become "*buatan saya*" or "*milik saya*".
In Indonesian that sounds arrogant. Just name it: "Di *tool* Sewa vs Beli Rumah, ...".
Say Adjie made something only when the sentence is about the making ("Saya membuat *tool*
ini sebagai ekonom berlatar perbankan").

## Casual words versus factual words

The blog runs on two layers, and a phrase stays in one of them.

- **Casual layer:** asides, opinions, jokes, quoted speech, a reader's inner voice,
  question headings ("Gimana caramu memandang kekayaan?").
- **Factual layer:** definitions, rules, numbers being stated, how-to steps, tables,
  footnotes, the disclaimer at the end, a quoted legal or official term.

| Factual / neutral | Casual |
| --- | --- |
| tidak | gak (inside a sentence); enggak (when it stands alone) |
| saja | aja |
| tunjukkan, buatkan (-kan) | tunjukin, bikinin (-in) |
| membuat | bikin |
| memiliki | punya |
| ingin | pengin |
| hanya | cuma |
| bagaimana | gimana |
| supaya, agar | biar |
| mengira, berpikir, mengatakan | kira, pikir, bilang (bare verb after *gak*, *akan*, *mau*, *bakal*) |

The narrative is mostly the neutral column: *tidak*, *hanya*, *ingin*, *tetapi*, with
casual words (*gak*, *cuma*, *bikin*, *punya*) used where the sentence is an aside or an
opinion. Rules, steps, tables and footnotes use *tidak*. The stronger casual forms
(*aja*, *udah*, *-in* verbs, particles) belong in quoted speech and asides.

- **Keep a phrase consistent.** Casual verb with casual particle: "tunjukin aja", not
  "tunjukkan saja" in a casual quote, and not "tunjukin saja".
- **Quoted speech is fully casual.** "dari *tunjukin aja* sampai *biar saya bongkar*".

### *gak* never stands alone

*gak* must be followed by the word it negates: "gak mau", "gak bisa", "gak jadi beli".
When the negation stands on its own (an answer, the end of a sentence, an elliptical
"if not"), use *enggak* in a casual spot or *tidak* in a factual one.

- "Sewa menang kalau gak." → "Sewa menang kalau tidak."
- "Kalau gak, setiap rupiah pinjaman jadi beban." → "Kalau tidak, ..."
- "Tapi apakah semua orang cocok kabur? Gak." → "Tentu tidak."

Use *gak* for the casual in-sentence form, *enggak* for the casual standalone form. Not
*nggak* or *ga*.

## Finance terms

| Concept | Say | Not |
| --- | --- | --- |
| return, what something earns | imbal hasil | hasil |
| return on price growth | imbal hasil kenaikan harga | hasil harga |
| the full price (leverage base) | harga dasar | harga |
| mortgage, mortgage rate | KPR, bunga KPR ("Berapa bunga KPR-nya?") | cost of money, harga uang |
| down payment | DP | uang muka, except the tool's own label "Uang Muka (DP)" |
| fixed / floating rate | *fixed*, *floating* | tetap, mengambang |
| rental yield | *rental yield*, alias sewa setahun dibagi harga | hasil sewa |
| percentage point | poin persentase, or state the two rates directly | persen when an absolute rate gap is meant |
| take-home pay | gaji bersih, glossed once as *take-home pay* | gaji bersih dibawa pulang, a bare "take-home" |
| home equity | ekuitas rumah (nilai rumah dikurangi sisa utang KPR) at first mention | |
| property developer | pengembang | developer |
| tax terms | the official Indonesian term (PTKP, PKP, SPT, kurang bayar) | an English gloss |

Use the tool's own labels exactly as the tool shows them (**Quick Start**, **Suku Bunga
Bebas Risiko**, **Uang tunai**), even when the prose around them is casual.

## Numbers and format

- Decimal comma, thousands dot: 3,95%, Rp1,27 miliar, A$855.000.
- Rupiah: follow the post's existing style (*Rp32 juta* or *Rp 1,27 miliar*) and keep it
  the same through the post.
- *juta*, *miliar*, *triliun* in words; *ribu* in words after a currency in casual prose
  ("A$850 ribu").
- Dates: "17 Oktober 2026".
- Never change code, URLs, front matter keys, KaTeX, Mermaid or embed parameters for
  language reasons. Translate only the prose and the human-readable labels around them.

## Blog rules that apply in Indonesian too

- **Post order is the same as in English:** `Singkatnya:` block (`{: .tldr}`), then
  `* TOC` / `{:toc}`, then the first `##` section. The opening paragraphs and the cover
  image go inside that first section, under a heading; never place intro paragraphs above
  `Singkatnya` (Adjie corrected exactly this, November 2026).
- **Headings follow the English twin's shape:** a time-frame section is a question ("Apa yang
  terjadi dalam jangka pendek kalau mata uang menguat?"), each effect heading says cause and
  result and ends in (+) or (−) ("Impor lebih murah, jadi inflasi lebih rendah (+)"), and
  positive effects come before negative ones, in the text and in the table.
- **A short list of factors is a bold-numbered paragraph list** ("**1. Utang dalam valas.**
  ..."), not `###` subsections, and a scope note is one paragraph, not a heading.

- No em-dashes (colon, comma, parentheses or a full stop instead).
- Every UI string in both languages lives in `_data/i18n.yml`.
- A title or a heading that changes keeps the slug (see `CLAUDE.md`); redraw the post's
  social card with `node _build/og.mjs` when the title changes.

## Evaluate before handing over

Writing and judging are two jobs. The writer cannot see their own calques, and an agent
that has read the English twin reads a calque as fine. So:

1. **Run the script** on every Indonesian file you touched:

   ```sh
   python3 .claude/skills/bahasa-indonesia/scripts/cek.py id/_posts/<post>.md
   ```

   Fix every ERROR. Every REVIEW line is a sentence to read again and fix unless the
   choice is deliberate and defensible.
2. **Run the evaluator** in [`references/evaluator.md`](references/evaluator.md): a
   sentence-by-sentence read through eleven lenses, with a written verdict. For a new post or
   a rewrite, the evaluator is a fresh agent that has not seen the English (spawn one with
   the prompt in that file). For a small edit, run it yourself on the changed paragraphs
   and the ones around them.
3. **Loop until it passes:** apply genuine errors and established applicable corrections;
   offer doubtful acceptable wording as an author choice rather than a forced synonym.
   Persist explicit choices and update contextual rule exceptions where needed, then apply the findings, run the script again, and send the
   changed paragraphs back to the evaluator until the verdict is LULUS. Don't hand the
   text to Adjie, commit or push before then.
4. When Adjie explicitly chooses wording, persist it in `references/word-preferences.md`
   and the shared voice reference with context and approval provenance. Never log silence
   or evaluator choices as author decisions. When he corrects something the evaluator passed, add the pair to
   `references/corrections.md`, the rule here, and the pattern to `scripts/cek.py` if a
   regex can catch it.
