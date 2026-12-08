# Adjie's corrections

Adjie's own fixes to Indonesian on this blog, with the reason behind each. This is the
reference for what natural means here: read it before writing, and check a draft against
it. When he corrects something new, add the pair under the post, with the reason in his
words where he gave one, and add a rule to `SKILL.md` if the pattern is new.

## Sewa atau beli rumah (October 2026)

Translated too closely from the English twin, `rent-vs-buy-calculator-explained`.

| Before | After | Why |
| --- | --- | --- |
| hasil rumah | imbal hasil rumah | *Return* is *imbal hasil*. *Hasil* alone is just "result". |
| Begini cara mengujinya sendiri | Ini cara mengujinya sendiri | "Here is how" is *Ini cara*. |
| Sewa menang kalau gak. | Sewa menang kalau tidak. (or *enggak*) | *gak* can't stand on its own. |
| Di tool Sewa vs Beli Rumah buatan saya | Di tool Sewa vs Beli Rumah | *buatan saya* sounds arrogant in Indonesian, unless the context is really about who made it. |
| Stabilitas Robert dan kebebasan Vieri gak bisa dikasih harga, dan saya gak akan mencoba | ..., dan saya gak bisa menilai | "I won't try" translated literally is wrong. Say what fits the context. |
| Kalau semua gangguannya dibuang, pertanyaan uangnya tinggal beberapa hal: | Kalau faktor-faktor lain dibuang, pertanyaannya bisa dijawab dengan beberapa jawaban: | Bad direct translation of "strip away the noise, the money question comes down to". |
| KPR bikin kamu menikmati hasil rumah atas 100% harga | KPR bikin kamu bisa menikmati imbal hasil kenaikan harga rumah atas 100% harga dasar | Name the return precisely, and say *bisa*. |
| jadi anggap saja seperti kompas, bukan kalkulator | jadi anggap saja kompas, bukan kalkulator | *anggap* already makes the comparison. |
| sekitar satu poin di atas bunga pinjamannya | sekitar satu persen di atas bunga pinjamannya | Historical preference; superseded for technical precision in this update: use *poin persentase* for an absolute rate gap, or state both rates. Do not equate it with relative percent. |
| saya gak akan mengira | saya gak akan kira | Casual sentence, bare verb. |
| angka yang jauh lebih tenang | angka yang jauh lebih moderat | A "calmer" number is *moderat*. |
| rumah tangganya memilikinya | sebagian besar rumah tangga punya rumah | Say what is meant; no *-nya* chain. |
| "tunjukkan saja" | "tunjukin aja" | Casual quote, casual words. Tell casual and factual word choice apart. |
| Bacanya begini: | Cara bacanya begini: | |

Not in his list, fixed in the same pass because it is the same pattern: every *hasil rumah*
and *hasil uangmu* became *imbal hasil*, and "Kalau gak, setiap rupiah ..." became
"Kalau tidak, ...".

## #KaburAjaDulu (October 2026)

| Before | After | Why |
| --- | --- | --- |
| pekerja profesional di Perth menabung sekitar Rp32 juta sebulan | pekerja profesional di Perth bisa menabung sekitar Rp32 juta sebulan | A model result, not a fact about every professional. |
| [tool Cost of Living Comparator](...) buatan saya | [tool Cost of Living Comparator](...) | Same *buatan saya* problem. |
| dan ini bagian yang harus saya jujurkan | dan ini bagian yang saya harus jujur | *jujurkan* is not a word. |

Not in his list, fixed in the same pass because it is the same pattern: the answer "Gak."
under "Tapi apakah semua orang cocok kabur?" became "Enggak.".

## Pajak suami istri, gabung atau pisah (October 2026)

Adjie: "quite good, natural". Use this post as the model for tone.

| Before | After | Why |
| --- | --- | --- |
| Contoh di atas cuma tiga titik. | Contoh di atas cuma tiga jenis. | "Three points" (data points) is not *titik*. |

## Revision of all three posts: "an English writer, translated" (October 2026)

Adjie's diagnosis: the agent still wrote with the mindset of an English writer whose text
is then translated, made worse by writing both languages of a post in one context. He
named ten patterns; each became a rule in `SKILL.md` (and a check in `scripts/cek.py`
where a regex can catch it). His examples, and the fixes made in this pass:

| Pattern | Before | After | Why |
| --- | --- | --- | --- |
| 1 Diksi | tabungan akhir bulan bisa jauh lebih besar | tabungan di akhir bulan bisa jauh lebih tebal | Lively native diction, not the dictionary word. |
| 1 Diksi | yang paling tipis justru ... | yang paling megap-megap justru ... | Same. |
| 2 Transisi | Sekarang pengakuan dulu. | Sekarang, mari jujur-jujuran dulu. | A transition that builds rapport, not a label. |
| 2 Transisi | Sampel ini bias. | Tentu saja sampel ini tidak sepenuhnya mewakili populasi secara luas (ada bias): ... | Bare and abrupt; the essay explains and stays close to the reader. |
| 3 Istilah | Setelah pajak resident dan Medicare levy, take-home sekitar A$3.769 per bulan. | Setelah dipotong pajak penghasilan untuk penduduk pajak Australia (*resident tax*) dan *Medicare levy* (iuran 2% untuk layanan kesehatan publik), gaji bersihnya sekitar A$3.769 per bulan. | Foreign administrative terms woven in, explained, in italics. |
| 3 Istilah | Progressive Wage Model (PWM), jenjang paling bawah pekerja kebersihan, S$2.080 | Singapura tidak punya upah minimum nasional. Yang ada adalah Progressive Wage Model (PWM), skema upah minimum per sektor ... | Say what the scheme is before using it. |
| 3 Istilah | **Capital freedom.** | ***Capital freedom* (kebebasan menaruh modal).** | Keep the term, italicise it, explain a very foreign one. |
| 4 Retoris | Harga nasi goreng menentukan makan siangmu. Selisih antara gaji dan pengeluaran menentukan masa depanmu. | ... tetapi harganya hanya menentukan menu makan siangmu hari ini. Selisih antara penghasilan dan pengeluaranlah yang pada akhirnya membentuk masa depanmu. | A conclusion that builds and lands. |
| 5, 8 Calque, idiom | Stabilitas Robert dan kebebasan Vieri gak bisa dikasih harga | ... tidak ternilai harganya | "can't be priced" word for word sounds like a market stall item without a price tag. |
| 6 Konjungsi | Tapi ada pertanyaan kedua yang lebih dingin ... | Meski begitu, ada pertanyaan kedua yang lebih dingin ... | English *But* at the start chops the flow. |
| 6 Konjungsi | Dan saya akui: ... | Soal rasa, saya pun mengakui ... | English *And* at the start. |
| 6 Konjungsi | Satu hal lagi, supaya adil. | Ada satu hal lagi yang perlu diingat supaya perbandingannya tidak berat sebelah. | Fragment opener from English. |
| 7 Personifikasi | Kenapa Perth bilang beli dan Jakarta bilang sewa | Di Perth lebih untung beli, di Jakarta lebih untung sewa | A city cannot *bilang*. |
| 9 Copywriting | Cinta itu urusan hati. Pajak itu urusan hitungan. Jangan biarkan yang satu mengambil keputusan untuk yang lain. | Urusan hati boleh saja diserahkan pada cinta, tetapi untuk urusan pajak, biarkan hitungan yang mengambil keputusan. | Punchy American slogan; one flowing sentence instead. |
| 9 Copywriting | Jangan mulai dari perasaan, dan jangan mulai dari harga nasi goreng. | ..., mulailah dari selisih itu, bukan dari perasaan atau dari harga sepiring nasi goreng | Same. |
| 10 Elipsis | Biar fair, bahas Perth dulu. | Agar adil, mari kita bahas Perth terlebih dahulu. | Missing subject; reads like notes. Supersedes the earlier "biar fair" preference for narrative. |
| 10 Elipsis | Sebelum masuk ke hitungan, tiga istilah dulu. | Sebelum masuk ke hitungan, ada tiga istilah yang perlu kita pahami terlebih dahulu. | Same. |

Same patterns, fixed in the same pass (not in his list):

| Before | After |
| --- | --- |
| Kenapa satu kota bilang beli, kota lain bilang sewa? | Kenapa di satu kota lebih untung beli, di kota lain lebih untung sewa? |
| Jakarta bayarnya lebih sedikit. | ..., dan di Jakarta imbalan itu lebih kecil. |
| Perth butuh sekitar $210 ribu untuk mulai | Untuk membeli di Perth, kamu butuh sekitar $210 ribu sebagai modal awal |
| Melbourne atau Bali akan bercerita lain | Hasil untuk Melbourne atau Bali bisa berbeda |
| Apa kata tool tentang Perth dan Jakarta? | Bagaimana hasil hitungan *tool* untuk Perth dan Jakarta? |
| Negara imigrasi versus negara kelahiran | Tumbuh dari imigrasi versus tumbuh dari kelahiran (*negara kelahiran* means country of birth) |
| Yang satu leverage, yang satu bocor. | Di Perth, utang ikut bekerja untuk pemiliknya, sementara di Jakarta utang justru menggerogoti kekayaan pemiliknya. |
| Ini bukan restorannya serakah. Ini upahnya. | ..., dan penyebabnya bukan restoran yang serakah, melainkan upah yang tinggi. |
| Kelihatan downgrade, kan 😅 | Kelihatannya seperti turun kelas, kan? 😅 |
| developer rekanan | pengembang rekanan bank |
| PTKP a.k.a. bagian penghasilan ... | PTKP, alias bagian penghasilan ... |
| kartu Penghematan pajak ...: dia bilang cara mana yang lebih murah | Kartu ini menunjukkan cara mana yang lebih murah |
| Saat suami dan istri sama-sama bergaji besar, ... (fragment answer) | Gabung lebih untung ketika suami dan istri sama-sama bergaji besar ... |
| tool, input, spreadsheet, fixed, floating ... (roman) | *tool*, *input*, *spreadsheet*, *fixed*, *floating* ... (italic everywhere, *tool*-nya) |
| gak in rules, tables and footnotes ("gak digabung", "gak dihitung") | tidak (factual layer) |

### Pointers to another section (October 2026)

Adjie: "where is the screenshot? Even if you refer to the iframe in the next section, this
is still wrong. Do not refer to any figures from the next section." A sentence may point
only at what is in its own section; otherwise it states its fact on its own. The rule is in
`adjie-writing-style` and applies to every language; `check-references.py` and the
reference-checker agent catch it.

| Before | After | Why |
| --- | --- | --- |
| Jadwal bunga bertahap KPR reguler bisa kamu lihat di *screenshot* di bawah: bunga 8,5% di awal tidak akan bertahan sampai cicilan lunas. | Baik promo maupun KPR reguler sama-sama memakai bunga bertahap, sehingga bunga di tahun-tahun awal tidak akan bertahan sampai cicilan lunas. | The screenshot is three sections down. |
| Dalam daftar pengeluaran yang saya pakai di bawah, makan di luar hanya menyumbang sekitar 11 sampai 17 persen dari total belanja bulanan. | Makan di luar hanya menyumbang sekitar 15 persen dari total belanja bulanan. | The tables are in later sections. "You can just assume in this section" a round figure. Not *paling* or *paling-paling* (at most): two of the post's six shares are above 15%. |
| (rinciannya ada di bagian Conglomerate di bawah) | (deleted) | A section name used to reach one chart inside it. |
| Kalau dikonversi dengan kurs tadi | Kalau dikonversi dengan kurs A$1 = Rp12.710 dan S$1 = Rp14.152 | The rate sat under a table two sections up. |
| Seperti yang sudah saya jelaskan, skenario A ... / seperti yang sudah saya tunjukkan, hal itu tidak dijamin | Karena syarat itu, skenario upah minimum ... / padahal hal itu tidak dijamin: kalau Suku Bunga Bebas Risiko dinaikkan ke 8%, ... | Back-references across sections: say the fact again instead. |
| Contoh di atas cuma tiga jenis. | Karena gaji setiap pasangan tentu berbeda-beda, ... | The examples are in three earlier sections. |

### What the first evaluator run caught after that rewrite

The rewrite above still had 41 *wajib* findings across the three posts when a fresh
evaluator (no access to the English) read it. They became the "Name the thing" and "False
friends in finance" sections of `SKILL.md`. The most instructive ones:

| Before | After | Why |
| --- | --- | --- |
| Bunga *flat* 8,5% selama 20 tahun | Bunga *fixed* 8,5% selama 20 tahun | *Bunga flat* is a calculation method in Indonesian banking. |
| tabungan riilnya lebih besar | jumlah yang kamu tabung lebih besar | *Riil* means inflation-adjusted. |
| Sebagian besar kekayaan itu berbentuk batu bata | ... tertanam di properti | "Bricks and mortar" word for word. |
| Garis biru adalah membeli | Garis biru menunjukkan skenario membeli | A colour is not a scenario. |
| Dia cukup ingin satu pembayaran per bulan | Baginya, cukup satu tagihan setiap bulan | "just wants" word for word. |
| Kurang bayar ... bukan denda. Itu selisih antara ... | ... bukan denda, melainkan selisih antara ... | "X isn't A. It's B." slogan shape. |
| Contohnya, suami Rp400 juta setahun, istri Rp300 juta, satu anak. | Ambil contoh pasangan dengan satu anak: suami bergaji Rp400 juta setahun dan istri Rp300 juta. | A worked example written as notes, with no verb. |
| sebagian besar belanja kita adalah barang yang harganya kurang lebih sama di mana pun | selisih gaji antarnegara jauh lebih lebar daripada selisih harga, apalagi banyak barang ... harganya kurang lebih sama di mana pun | The old line contradicted the post's own table (rent, the biggest item, is non-tradable). |

## Pembangunan infrastruktur China (November 2026)

Too much detail that the argument does not use: the reader gets information fatigue. The
rule is language-neutral and lives in `adjie-writing-style`, "Every sentence earns its
place"; the evaluator reports such a sentence as *wajib*.

| Before | After | Why |
| --- | --- | --- |
| ... serta di Palembang, yang punya LRT. LRT Palembang mulai melayani penumpang pada 1 Agustus 2018, menjelang Asian Games. Jalurnya sekitar 23 km dan melewati 13 stasiun dari bandara sampai Jakabaring, dan pada 2025 kereta ini mengangkut sekitar 4,63 juta penumpang. | ... serta di Palembang, yang punya LRT. | "This is not an article about Palembang LRT." The side example stops at the point it makes. |
| Kedua proyek BRT itu dibiayai lewat program MASTRAN dengan pinjaman Bank Dunia dan AFD. | (deleted) | Who funds the BRT is not what the section argues. |
| Jalur ... sepanjang 15,7 km, yang punya 13 stasiun (tujuh stasiun layang dan enam stasiun bawah tanah), ... dan didanai pinjaman JICA. | Jalur ... sepanjang 15,7 km ... atau kira-kira Rp1 triliun per kilometer. | Keep the number that proves the point (cost per km), drop the ones that describe the object. |
| Stasiun Kereta Hongqiao, yang punya 16 peron dan 30 jalur, dibuka pada 1 Juli 2010 | Stasiun Kereta Hongqiao dibuka pada 2010 | Platform counts and exact dates are trivia here. |

## November 2026: approved workflow changes

Adjie requested targeted tone and word-choice options during planning, with his explicit
selections saved over time. This is approval of a process, not approval of any new example
wording. Retain the existing native-language evaluation; present genuinely doubtful
acceptable alternatives for author judgement rather than forcing livelier synonyms.

The percentage-point correction is technical: *poin persentase* is the absolute difference
between percentage rates; *persen* expresses a proportion or relative percentage change.
The historical wording pair above remains as provenance, not an active substitution rule.
Use `word-preferences.md` for future explicit contextual selections.

## Kurs dan kehidupan sehari-hari (November 2026)

Adjie: "Tidak perlu meminta maaf atau melakukan disclaimer hanya karena melakukan asumsi.
Ini sangat wajar dalam rubrik blog." An inference stays marked by *Menurut saya* or *Saya
menyimpulkan*; a second sentence that says it is only an interpretation is over-disclaiming
(`adjie-writing-style`, "No over-disclaiming").

| Before | After | Why |
| --- | --- | --- |
| ada tiga faktor yang paling menentukan, dan ini tafsiran saya atas berbagai contoh, bukan temuan satu penelitian. | ada tiga faktor yang paling menentukan. | Apology for an opinion; *Menurut saya* already carries it. |
| Dari situ saya menyimpulkan bahwa ... Itu penafsiran saya, bukan hasil penelitiannya. | Dari situ saya menyimpulkan bahwa ... | *Saya menyimpulkan* already says it. |
| Menurut saya, ... Itu penafsiran saya, bukan pernyataan BI. | Menurut saya, ... | Same. |
| Perbedaan antara kurs yang bergerak karena fundamental dan ... adalah pembacaan saya, bukan kesimpulan dari kedua sumber itu. | (deleted) | The sourced contrast stands on its own. |

Also from the same post: "Sebesar apa pasar valas, dan apakah rupiah melemah selalu kabar
buruk?" became "Seberapa besar pasar valas, dan benarkah rupiah melemah selalu kabar
buruk?", and the section was rewritten as flowing sentences with real transitions
(*sehingga*, *karena*, *Artinya*). Adjie's wording for the OTC term:
"langsung antarpihak (*over-the-counter*, di luar bursa)": keep the foreign term in
italics, gloss it in brackets.

## Kurs dan kehidupan sehari-hari, putaran kedua (20 November 2026)

Adjie: "Overdisclaiming and overapologizing are still the main problem. You don't need to
disclaim for something that is an opinion, assumption, or even slightly cherrypicked data
source. Everything is normal in a blog post. You need to be confident in your writing."
The rule now lives in `adjie-writing-style/references/editorial-safeguards.md`, "Write with
confidence", and `cek.py` flags the phrases below as "over-disclaiming?".

| Before | After | Why |
| --- | --- | --- |
| tanpa lindung nilai | tanpa *hedging* (lindung nilai), then *hedging* | Keep the term people use, gloss once. |
| Data impor yang saya pakai tidak cukup untuk menyimpulkan bahwa Indonesia merupakan pengimpor bersih, tetapi ... | Indonesia sendiri sangat bergantung pada impor untuk sebagian kebutuhan pangan dan energi. | Apology for a claim the post never makes. |
| Seberapa jauh pelemahan rupiah sampai ke harga eceran belum saya ukur, ... | (deleted) | What the writer didn't measure is not the reader's business. |
| Satu catatan tentang ruang lingkup: ... hanya melihat akibat ..., tidak meramal arah kurs dan tidak menyarankan siapa pun memperdagangkan mata uang. | Tulisan ini membahas dampak kurs yang baru terasa setelah beberapa waktu, bukan meramal ke mana kurs akan bergerak. | A scope note is one clause about what the post does. |
| Untuk Indonesia, penurunan harga barang yang hampir seluruhnya diimpor, seperti gandum, mungkin paling terasa, tetapi riset tentang Australia itu tidak mengukurnya. | Bagi Indonesia, dampak positif penguatan kurs mungkin paling terasa pada barang yang diimpor seperti gandum, tetapi kebijakan proteksionis seperti TKDN membuat dampaknya pada barang-barang lain cenderung minimal. | Confusing and wrong; relate it to an Indonesian policy. |
| eksportir yang pendapatannya dalam dolar dan biayanya dalam rupiah mungkin ikut tertekan | ..., seperti perusahaan tambang batu bara dan perkebunan kelapa sawit, ikut tertekan | Name the Indonesian exporters. |
| Industri ... tertekan, meski permintaan sektor tambang meredam pukulannya | Industri yang bersaing dengan impor tertekan | Too Australia-specific for Indonesian readers. |
| Penurunan manufaktur dalam jangka panjang punya sebab yang lebih luas daripada kurs, sehingga ... kurs hanyalah satu dari beberapa penyebab yang perlu diperiksa. | Lonjakan kurs dalam waktu singkat pun bisa berakibat panjang ... perusahaan bisa mengurangi produksi, menutup sebagian pabriknya, atau lebih buruk lagi, bangkrut. ... membuka lagi pabrik yang sudah tutup tidak bisa dilakukan dalam semalam. | Confusing and not relatable; say what happens to a firm. |
| Versi yang terbit di jurnal bertelaah sejawat ... Angka untuk Inggris itu ..., dan dua versi risetnya saja sudah berbeda jauh. | Versi yang sudah melalui *peer review* ... (disclaimer deleted) | *telaah sejawat* is not a thing; no need to point at the gap. |
| `*[BI]: Bank Indonesia` | Bank Indonesia (BI) at first use, no tooltip | Everyone knows BI. |
| pelarian modal | *capital flight* (pelarian modal ke luar negeri) | Keep the term people use. |
| memberatkan peminjam ... [tulisan tentang utang] | memberatkan peminjam, termasuk orang yang mengambil KPR ... [tulisan tentang sewa atau beli rumah dengan KPR] | Relatable borrower; link the KPR post. |
| Karena itu, menurut saya, dalam kasus Australia kurs yang kuat hanya menjadi saluran bagi kemakmuran yang sudah ada, bukan sumbernya. | Sama seperti dalam jangka pendek, manfaat ini hanya bisa terasa bila negara tidak proteksionis terhadap barang impor, ... | Tie it to the Indonesian point (TKDN). |
| Studi tentang Plaza Accord itu belum ditelaah sejawat, dan bukti dari Swiss pun masih berada di tahap awal ... | Namun, dampak ini bisa diminimalkan apabila negara memang memiliki *moat* ... bijih besi, litium dan nikel yang produksinya tidak bisa dipindahkan ke luar negeri. | Delete the disclaimer; make the counterpoint. |
| (angka bulat, bukan data dan bukan ramalan); dan itu tidak saya hitung; (hitungan Reuters sendiri, bukan audit resmi); Menyusutnya KKM belum membuktikan ...; Studi yang saya pakai ... berupa korelasi. Ke-38 negara itu pun hanya sampel ... | dengan angka bulat; (deleted); menurut hitungan Reuters; (deleted); Karena itu, kalau pelemahan rupiah berujung pada inflasi tinggi, ... | Same rule, applied through the rest of the post. |

## Kurs dan kehidupan sehari-hari, putaran ketiga (20 November 2026)

Adjie, on a new draft of the same post: the body keeps rejecting its own claims. A sentence
that is true but off-topic, added only to weaken the claim before it, is over-disclaiming
too. Stay on the section's topic; where a limit really matters, show it with a confident
Indonesian example built on an assumption. International organisations keep their names.

| Before | After | Why |
| --- | --- | --- |
| Pembatasan penjualan iPhone 16 pada 2024 karena kepatuhan kandungan lokal ... Ini bukan berarti seluruh manfaat penguatan rupiah hilang, melainkan harga dan izin masuk adalah dua persoalan berbeda. | A confident example: karena aturan TKDN, penguatan rupiah mungkin tidak membuat harga iPhone impor di toko ikut turun. | The body rejected its own claim; use an assumption without a disclaimer. |
| (China, pelemahan) ... tetapi kita tetap perlu memperhitungkan bahan baku impor dan mata uang tagihan. Kurs tidak membuat semua eksportir otomatis menang. | Focus on Chinese products becoming more competitive with a cheap yuan. | True, but not this section's topic. |
| Bunga *fixed* yang masih berlaku tidak otomatis berubah pada hari bank sentral mengumumkan kenaikan. | (deleted) | The section is about rates rising, not fixed-rate KPR mechanics. |
| Kepercayaan memberi ruang, bukan jaminan kurs selalu naik | A heading that states the benefit | A heading must not disclaim itself. |
| Kurs bukan satu-satunya pertimbangan: produktivitas, mutu, kedekatan pasar, dan keandalan institusi juga ikut menentukan keputusan. | (deleted) | Words only to reduce the credibility of the claim. |
| Penggunaan yang meningkat tidak membuktikan kursnya pasti menguat, apalagi membuktikan mata uang murah sendirian menciptakan industri yang maju. | (deleted) | Same. |
| Dalam contoh hipotetis, ... | Contohnya, ... | An example needs no label. |
| lindung nilai | *hedging* (lindung nilai), then *hedging* | Repeated from round two. |
| ledakan pertambangan | *mining boom* | Keep the term people use. |
| Perlindungan yang terukur | Proteksionisme yang terukur | Name the policy. |
| Kebijakan moneter kontraktif | *contractionary monetary policy* | Keep the term people use. |
| Dana Moneter Internasional | International Monetary Fund (IMF) | An organisation's name is never translated. |
| kedalaman pasar | *market depth* | Keep the term people use. |
| mata uang cadangan | *reserve currency* | Keep the term people use. |
| (Reserve Bank of Australia mandate only) | + Bank Indonesia's mandate as a comparison | Relate it to Indonesia. |

## Tool site, Indonesian pages (27 November 2026)

Adjie on tool.adjiebrotots.com's Indonesian pages: "a lot of AI-slop because of the literal
translation from English to Indonesian." Three examples, and the rule behind each:

| Before | After | Why |
| --- | --- | --- |
| lalu baca harga di tiap simpul. | lalu cek harga listrik di setiap *node*. | Wrong word: keep the technical term the field uses (*node*). A dictionary equivalent nobody in the field says (*simpul*, *diagram segaris*, *pohon* for a tree view) is wrong. |
| Susun Business Model Canvas siap presentasi, satu catatan demi satu. | Tuangkan ide bisnismu ke dalam Business Model Canvas yang rapi dan siap dipresentasikan. | Bad Indonesian structure. "You can fully rewrite to a better sentence, doesn't need to translate from English. Objective is more important." |
| Putar roda atau lempar dadu untuk memilih satu. | Putar roda untuk tentukan pilihan. | Too literal. Say it from the context, the way an Indonesian app would. |

## Biaya hidup orang miskin, rencana (29 November 2026)

Adjie on the opening of the planned poverty-premium post, which had passed `cek.py` and three
evaluator rounds: "shows massive flaws in Indonesian writing". A clean evaluator verdict does
not prove the sentence means something; read it as a reader who has not seen the English.

| Before | After | Why |
| --- | --- | --- |
| Masalahnya bukan di kopi, ... | Masalahnya bukan hanya di kopi, ... | "We are discussing coffee anyway": denying the example the paragraph is built on is self-disclaiming. "A very big mistake." |
| melainkan di kebutuhan sehari-hari lain, ... | melainkan juga di kebutuhan sehari-hari yang lain. | Wrong grammar: a modified noun takes *yang* before *lain*; *juga* pairs with *bukan hanya*. |
| ..., tempat pilihan yang lebih hemat dalam jangka panjang justru di luar jangkauan mereka. | Complete rewrite, e.g. "Untuk banyak kebutuhan itu, pilihan yang paling hemat justru menuntut uang lebih banyak di awal, dan uang itulah yang tidak mereka punya." | "I don't even know what this means." A relative *tempat* after an abstract noun is a calque of ", where"; say the concrete thing with its doer. |

## Biaya hidup orang kurang mampu (30 November 2026)

Adjie, after delivery: "miskin is rude in Indonesian". Formal terms may keep it.

| Before | After | Why |
| --- | --- | --- |
| Kenapa biaya hidup lebih mahal bagi orang miskin? | Kenapa biaya hidup lebih mahal bagi orang kurang mampu? | *Miskin* said of people is rude; title and slug changed too. |
| bagi orang miskin, ..., orang miskin membayar ... | bagi orang kurang mampu, ... orang berpenghasilan rendah ..., keluarga kurang mampu | Choose by context: *kurang mampu* for people and families, *berpenghasilan rendah* where income is the point. |
| 10% rumah tangga termiskin; pajak kemiskinan | (kept) | Formal statistical and named terms. |


## Biaya hidup orang kurang mampu, putaran kedua (30 November 2026)

Adjie, after delivery: "Still find too much literal English translation", with three
corrections, and a request to turn them into a general rule. All three had passed `cek.py`
and the evaluator, and the Indonesian writer had never seen the English post: the phrases
came from English notes (the brief and the concept), which is why the Indonesian brief and
prompts are now written in Indonesian (`SKILL.md`, "English notes are English sentences
too"; `ai-assisted-blog-post`, Step 3c). The rule is `SKILL.md`, "Phrases rebuilt from
English words", and `cek.py` checks each pattern.

| Before | After | Why |
| --- | --- | --- |
| karena kemasan besar menghabiskan uang belanja minggu ini. | karena kemasan besar bisa menghabiskan uang belanja seminggu. | A general case measures time as a duration (*seminggu*), not the writer's calendar week (*minggu ini*, from "this week's cash"); a typical consequence takes *bisa*. |
| iPhone yang mahal itu pun tidak lebih unggul daripada Samsung Galaxy yang harganya setara | iPhone yang mahalpun tidak lebih unggul daripada Samsung Galaxy dengan harga yang sama | "This is not natural." *itu* copies the English article; "at the same price level" is *dengan harga yang sama*, not *yang harganya setara*. Adjie wrote *mahalpun*; the post spells it *mahal pun* (EYD: the particle *pun* is written apart). |
| sudah termasuk dalam harga di rak | (the price the buyer pays: *harga barang*, *harga jual*) | "Shelf price is not a common Indonesian term." An English retail metonymy rebuilt from dictionary words. |

## Cara mencegah korupsi (1 December 2026)

Adjie, after delivery: four Indonesian corrections, each of which had passed `cek.py` and the
evaluator. Two lessons he named himself: the post's primary reader is a well-educated,
globalised Indonesian, not just a casual one, so a widely known English term stays English
(*six figures*); and an exact figure for his own income reads as arrogant in Indonesian.

| Before | After | Why |
| --- | --- | --- |
| hitungan untung lawan risiko | hitungan untung-risiko | "An awkward term." *X lawan Y* is a calque of "X against Y" / "X versus Y"; a pair of opposites that names one calculation is a hyphenated compound (*untung-rugi*, *untung-risiko*, *biaya-manfaat*). |
| Waktu lulus kuliah, target gaji saya cuma dua digit (lebih dari Rp10 juta sebulan). Sekarang gaji saya di Australia lebih dari A$100.000 setahun, atau lebih dari Rp100 juta sebulan, tetapi rasanya tetap belum cukup ... | Waktu lulus kuliah, target gaji saya cuma dua digit. Sekarang *six figures* di Australia (istilah untuk gaji di atas A$100.000 setahun), tetapi rasanya masih ingin lebih karena gaya hidup ikut naik setiap kali penghasilan naik (*lifestyle inflation*). | "Too rude and arrogant, and not what I meant to say." An exact figure (and a rupiah conversion) for his own pay sounds like bragging; the band term (*dua digit*, *six figures*) carries the story. The term's definition in brackets is fine. "Rasanya masih ingin lebih" (I still want more) is the point, not "belum cukup" (not enough). |
| trem | tram | "Already a common, well-known Indonesian word." Indonesians say *tram* (no italics); *trem* reads as dated dictionary Indonesian. |
| Itu hitungan untung lawan risiko yang sama, kali ini untuk saksinya. | Itu hitungan untung-risiko yang sama, kali ini lebih menguntungkan untuk diam bagi saksi. | "Seems like a direct English translation." The English ellipsis "this time for the witness" leaves the reader to rebuild the meaning; Indonesian says the outcome in full: who gains, from what. |

## Trilema moneter (7 December 2026)

Adjie, after delivery: three terms that "seem the direct English translation, which is wrong".

| Before | After | Why |
| --- | --- | --- |
| bunga di negara jangkar | bunga di *anchor country* (negara yang mata uangnya dijadikan patokan) | A dictionary rendering of "anchor country" nobody uses; keep the English term, glossed once. |
| pasar keuangan yang dalam; pasar lebih dalam; pasar keuangan kita lebih dangkal | pasar keuangan yang likuid; pasar lebih likuid; pasar keuangan kita kurang likuid | "Deep market" is an English metaphor; Indonesians say *likuid*. |
| kurs *floating* bebas | kurs *free-floating* | "A hybrid, weird." Half-translating an English term makes a word nobody says; keep the whole term. |

## Lede kelompok Keuangan, tool site (8 December 2026)

Adjie, on a group lede the reviewer had passed after waiving `cek.py`'s flag on it as "a
deliberate choice". The skill's checks are the gold standard: an evaluator does not waive
a rule of this skill on its own taste, only Adjie does.

| Before | After | Why |
| --- | --- | --- |
| Keputusan keuangan yang dihitung tahun demi tahun dengan angkamu sendiri | Keputusan keuangan yang dihitung dari tahun ke tahun dengan angkamu sendiri | *tahun demi tahun* is "year by year" in Indonesian words; Indonesians say *dari tahun ke tahun*. |
