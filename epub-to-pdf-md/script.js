(function () {
  'use strict';

  /* ════════════════════════════════════════════════════════════════
     EPUB Reader, EPUB → PDF and EPUB → Markdown
     - epub.js opens the book and rebuilds it as clean page content.
     - markdown.js writes it as Markdown (alone, or zipped with its pictures).
     - paginate.js lays it out on paper-sized pages, which the browser's own
       print saves as a PDF with selectable text and clickable contents.
     This file is the page: the reader, its toolbar and the two downloads.
     ════════════════════════════════════════════════════════════════ */

  const WM_TEXT = 'Made using tool.adjiebrotots.com/epub-to-pdf-md';
  const CACHE_KEY = 'abt:save:epub-to-pdf-md:v1';
  const $ = id => document.getElementById(id);

  const state = { book: null, filename: 'book.epub', source: false, images: true, toc: true, text: 16, page: 'a4', newPage: true, spot: null };
  let run = 0;                 // a newer book cancels the one still opening
  let markdown = {};           // written once per setting

  const mdBody = $('mdBody'), docScroll = $('docScroll'), workspace = $('workspace'), dropZone = $('dropZone'),
    about = $('about'), fileInput = $('fileInput'), pdfStage = $('pdfStage'), overlay = $('pdfOverlay'),
    chapterSel = $('chapterSel'), textSel = $('textSel'), mdSource = $('mdSource'), sourceBtn = $('sourceBtn'),
    copyBtn = $('copyMdBtn'), toolbar = document.querySelector('.toolbar');

  /* ── What is remembered: the settings and the place in localStorage, the
        book itself in IndexedDB (it is too big for the other). ── */
  function saveState() {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({ images: state.images, toc: state.toc, text: state.text, page: state.page, newPage: state.newPage, spot: state.spot }));
    } catch (e) {}
  }
  function store(mode, fn) {
    return new Promise(resolve => {
      let req;
      try { req = indexedDB.open('abt-epub', 1); } catch (e) { resolve(null); return; }
      req.onupgradeneeded = () => req.result.createObjectStore('book');
      req.onerror = req.onblocked = () => resolve(null);
      req.onsuccess = () => {
        const db = req.result;
        try {
          const tx = db.transaction('book', mode), r = fn(tx.objectStore('book'));
          tx.oncomplete = () => { db.close(); resolve(r ? r.result : null); };
          tx.onerror = tx.onabort = () => { db.close(); resolve(null); };
        } catch (e) { db.close(); resolve(null); }
      };
    });
  }
  const keepBook = (name, buffer) => store('readwrite', s => s.put({ name, buffer }, 'last'));
  const forgetBook = () => store('readwrite', s => s.delete('last'));
  const lastBook = () => store('readonly', s => s.get('last'));

  /* ── Opening ── */
  function fail(message) {
    const box = $('dropError');
    box.textContent = message;
    box.hidden = !message;
  }
  function showOverlay(msg, canStop) {
    $('pdfOverlayMsg').textContent = msg;
    $('pdfOverlayStop').hidden = !canStop;
    overlay.classList.add('visible');
  }
  const hideOverlay = () => overlay.classList.remove('visible');

  async function openBuffer(buffer, name, restored) {
    const me = ++run;
    fail('');
    showOverlay('Opening the book…');
    await new Promise(r => setTimeout(r, 30));
    let book;
    try {
      book = await EpubBook.open(buffer, f => { if (me === run) $('pdfOverlayMsg').textContent = 'Opening the book… ' + Math.round(f * 100) + '%'; });
    } catch (e) {
      if (me !== run) return;
      hideOverlay();
      if (!(e instanceof EpubBook.EpubError)) console.error(e);
      if (restored) { forgetBook(); return; }
      const said = e instanceof EpubBook.EpubError ? e.message : 'Something in this EPUB could not be read.';
      if (state.book) alert(name + ': ' + said); else fail(said);
      return;
    }
    if (me !== run) { EpubBook.close(book); return; }
    EpubBook.close(state.book);
    state.book = book; state.filename = name;
    if (!restored) { state.spot = null; keepBook(name, buffer); saveState(); }
    markdown = {};
    draw();
    hideOverlay();
  }
  async function handleFile(file) {
    if (!file) return;
    let buffer;
    try { buffer = await file.arrayBuffer(); } catch (e) { fail('This file could not be read.'); return; }
    openBuffer(buffer, file.name || 'book.epub');
  }

  /* ── The page ── */
  function draw() {
    const book = state.book;
    setSource(false);
    mdBody.textContent = '';
    book.sections.forEach(s => {
      s.querySelectorAll('table').forEach(t => {
        if (t.parentNode.closest('table')) return;
        const w = document.createElement('div');
        w.className = 'table-scroll' + (t.classList.contains('gap') ? ' gap' : '');
        t.replaceWith(w); w.appendChild(t);
      });
      // A guess at each chapter's height until it scrolls near and is drawn.
      const guess = Math.round(s.textContent.length / 72 * 27 + s.children.length * 14 + s.querySelectorAll('img').length * 360) + 60;
      s.style.containIntrinsicSize = 'auto ' + guess + 'px';
      mdBody.appendChild(s);
    });
    drawToc();
    fillChapters();

    const title = book.meta.title || state.filename.replace(/\.epub$/i, '');
    $('bookTitle').textContent = title;
    const by = document.createElement('bdi');
    by.textContent = book.meta.authors.join(', ');
    const count = book.words ? book.words.toLocaleString('en') + ' words' : '';
    $('bookBy').replaceChildren(by, by.textContent && count ? ' · ' : '', count);
    $('fixedNote').hidden = !book.fixedLayout;
    $('imagesToggle').hidden = !book.images.size;
    document.title = title + ' | EPUB Reader';

    workspace.classList.add('active');
    dropZone.style.display = 'none'; about.hidden = true;
    applySettings();
    if (state.spot) goToSpot(state.spot); else window.scrollTo(0, 0);
    trackChapter();
  }
  function applySettings() {
    mdBody.style.setProperty('--fs', state.text + 'px');
    docScroll.classList.toggle('no-images', !state.images);
    const nav = mdBody.querySelector('.md-toc');
    if (nav) nav.hidden = !state.toc;
    $('tgImages').checked = state.images; $('tgToc').checked = state.toc;
    textSel.value = String(state.text); $('newPageChk').checked = state.newPage; $('pageSel').value = state.page;
  }
  function drawToc() {
    const list = state.book.toc;
    if (list.length < 2) return;
    const nav = document.createElement('nav');
    nav.className = 'md-toc';
    nav.setAttribute('aria-label', 'Contents');
    const title = document.createElement('div');
    title.className = 'md-toc-title'; title.textContent = 'Table of Contents';
    const ul = document.createElement('ul');
    list.forEach(t => {
      const li = document.createElement('li');
      li.className = 'lvl-' + Math.min(t.depth, 5);
      const a = document.createElement(t.id ? 'a' : 'span');
      if (t.id) a.href = '#' + t.id;
      a.textContent = t.label;
      li.appendChild(a); ul.appendChild(li);
    });
    nav.append(title, ul);
    const first = mdBody.firstElementChild;
    mdBody.insertBefore(nav, first.classList.contains('cover') ? first.nextSibling : first);
  }

  /* ── Where the reader is ── */
  let stops = [];
  function fillChapters() {
    const all = state.book.toc.filter(t => t.el);
    stops = [3, 2, 1].map(d => all.filter(t => t.depth <= d)).find(l => l.length <= 150) || all.filter(t => t.depth === 1);
    chapterSel.textContent = '';
    const at = new Map(state.book.sections.map((x, i) => [x, i]));
    stops.forEach((t, i) => {
      t.sec = at.get(t.el.closest('.ch') || t.el);
      const o = document.createElement('option');
      o.value = String(i);
      o.textContent = '\u2003'.repeat(t.depth - 1) + (t.label.length > 60 ? t.label.slice(0, 58) + '…' : t.label);
      chapterSel.appendChild(o);
    });
    $('chapterBox').hidden = stops.length < 2;
  }
  // The foot of the toolbar once it is stuck (on a phone only its last row stays).
  const topLine = () => toolbar.offsetHeight + (parseFloat(getComputedStyle(toolbar).top) || 0) + 12;
  let jump = 0;
  function jumpTo(el) {
    // Chapters on the way are measured as they come into view, which moves the
    // target: aim again until it stays put, or until the reader scrolls.
    const me = ++jump;
    const sec = el.closest('.ch');
    if (sec) sec.style.contentVisibility = 'visible';   // a chapter not drawn yet is only as tall as the guess
    let still = 0, n = 0;
    const go = () => {
      if (me !== jump || !el.isConnected) return;
      const off = el.getBoundingClientRect().top - topLine();
      const was = window.scrollY;
      if (Math.abs(off) > 1) window.scrollTo(0, was + off);
      still = Math.abs(off) <= 1 || window.scrollY === was ? still + 1 : 0;
      if (still < 4 && n++ < 40) requestAnimationFrame(go);
    };
    go();
  }
  function trackChapter() {
    if (!stops.length || state.source) return;
    const line = topLine() + 8, secs = state.book.sections;
    // First the chapter file at the top of the view, then the entry inside it:
    // places inside a chapter not drawn yet are not to be trusted.
    let lo = 0, hi = secs.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (secs[m].getBoundingClientRect().top <= line) lo = m; else hi = m - 1; }
    let a = 0;
    stops.forEach((t, i) => { if (t.sec < lo || (t.sec === lo && t.el.getBoundingClientRect().top <= line)) a = i; });
    if (chapterSel.value !== String(a)) chapterSel.value = String(a);
  }
  // The first block below the toolbar, as [chapter, block]: the same place at any text size.
  function findSpot() {
    const line = topLine() + 4;
    const secs = state.book.sections;
    const s = secs.findIndex(x => x.getBoundingClientRect().bottom > line);
    if (s < 0) return null;
    if (s === 0 && window.scrollY < 40) return null;
    const kids = secs[s].children;
    let a = 0, b = kids.length - 1;
    while (a < b) { const m = (a + b) >> 1; if (kids[m].getBoundingClientRect().bottom > line) b = m; else a = m + 1; }
    return [s, a];
  }
  function goToSpot(spot) {
    const sec = state.book && state.book.sections[spot[0]];
    const el = sec && sec.children[spot[1]];
    if (el) jumpTo(el);
  }
  // Redraw something that moves the text, and stay on the same words.
  function keepPlace(change) {
    const spot = state.book && !state.source ? findSpot() : null;
    change();
    if (spot) goToSpot(spot);
  }

  /* ── Markdown ── */
  function getMarkdown(folder) {
    const k = [folder || '', state.toc].join('|');
    if (!(k in markdown)) markdown[k] = EpubMarkdown.write(state.book, { images: folder, toc: state.toc });
    return markdown[k];
  }
  function setSource(on) {
    state.source = on;
    docScroll.classList.toggle('editing', on);
    copyBtn.hidden = !on;
    sourceBtn.innerHTML = on ? SharedIcon.svg('view') + 'Reader' : '&lt;/&gt; Markdown';
    sourceBtn.classList.toggle('has-ico', on);
    mdSource.value = on ? getMarkdown(null) : '';
  }
  function baseName() {
    const t = (state.book && state.book.meta.title) || state.filename.replace(/\.epub$/i, '');
    return t.replace(/[\\/:*?"<>|\x00-\x1F]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120).replace(/[. ]+$/, '') || 'book';
  }
  function save(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  const saveText = () => save(new Blob([getMarkdown(null)], { type: 'text/markdown;charset=utf-8' }), baseName() + '.md');
  function saveZip() {
    const files = {};
    files[baseName() + '.md'] = [fflate.strToU8(getMarkdown('images/')), { level: 6 }];
    state.book.images.forEach(a => { files['images/' + a.name] = [a.bytes, { level: /svg|bmp/.test(a.type) ? 6 : 0 }]; });
    save(new Blob([fflate.zipSync(files)], { type: 'application/zip' }), baseName() + ' (Markdown).zip');
  }
  function requestMarkdown() {
    if (!state.book) return;
    if (!state.images || !state.book.images.size) { saveText(); return; }
    const n = state.book.images.size;
    $('mdTipText').textContent = 'This book has ' + (n === 1 ? 'one picture' : n.toLocaleString('en') + ' pictures') + '. A Markdown file holds only text, so pictures are saved beside it in a folder.';
    openDialog($('mdTip'), $('mdZipBtn'));
  }

  /* ── PDF ── */
  let stopped = false;
  function setPaper() {
    const s = EpubPages.SIZES[state.page] || EpubPages.SIZES.a4;
    $('paper').textContent = '@page { size: ' + s.w + 'px ' + s.h + 'px; margin: 0; }';
  }
  function watermarks() {
    // On a few pages chosen at random, never on all of them, nor the cover.
    const pages = Array.from(pdfStage.querySelectorAll('.pdf-page:not(.is-cover)'));
    const count = Math.min(12, pages.length === 1 ? 1 : Math.max(1, Math.round((pages.length - 1) * 0.4)));
    for (let i = pages.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pages[i], pages[j]] = [pages[j], pages[i]]; }
    pages.slice(0, count).forEach(p => {
      const w = document.createElement('div');
      w.className = 'pdf-watermark';
      const img = document.createElement('img');
      img.src = '../logos/logo.svg'; img.alt = '';
      const t = document.createElement('span'); t.textContent = WM_TEXT;
      w.append(img, t); p.appendChild(w);
    });
  }
  async function runPrint() {
    const body = document.body, wasDark = !body.classList.contains('light'), wasTitle = document.title, spot = state.source ? null : findSpot();
    stopped = false;
    showOverlay('Laying out pages…', true);
    if (wasDark) body.classList.add('light');     // paper is white
    setPaper();
    const tidy = () => {
      pdfStage.textContent = '';
      body.classList.remove('printing');
      if (wasDark) body.classList.remove('light');
      document.title = wasTitle;
      hideOverlay();
      if (spot) goToSpot(spot);
    };
    await new Promise(r => setTimeout(r, 60));
    try { await document.fonts.ready; } catch (e) {}
    let count = 0;
    try {
      count = await EpubPages.build(state.book, {
        stage: pdfStage, page: state.page, text: state.text, newPage: state.newPage, toc: state.toc, images: state.images,
        onProgress: (f, n) => { $('pdfOverlayMsg').textContent = 'Laying out pages… ' + n.toLocaleString('en') + ' (' + Math.round(f * 100) + '%)'; },
        cancelled: () => stopped
      });
      if (count) watermarks();
    } catch (e) {
      console.error(e); tidy();
      alert('The pages of this book could not be laid out.');
      return;
    }
    if (!count) { tidy(); return; }
    body.classList.add('printing');
    document.title = baseName();                   // the name the PDF is saved under
    hideOverlay();
    window.addEventListener('afterprint', tidy, { once: true });
    await new Promise(r => setTimeout(r, 80));
    window.print();
  }

  /* ── Dialogs ── */
  let dialog = null, opener = null;
  function openDialog(el, focus) {
    dialog = el; opener = document.activeElement;
    el.classList.add('visible'); el.setAttribute('aria-hidden', 'false');
    focus.focus();
  }
  function closeDialog() {
    if (!dialog) return;
    dialog.classList.remove('visible'); dialog.setAttribute('aria-hidden', 'true');
    dialog = null;
    if (opener && opener.focus) opener.focus();
  }

  /* ── Start ── */
  function init() {
    fileInput.addEventListener('change', e => { handleFile(e.target.files[0]); fileInput.value = ''; });
    let depth = 0;
    const hasFile = e => e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files');
    window.addEventListener('dragenter', e => { if (hasFile(e)) { e.preventDefault(); depth++; document.body.classList.add('dragging-file'); } });
    window.addEventListener('dragover', e => { if (hasFile(e)) e.preventDefault(); });
    window.addEventListener('dragleave', e => { if (hasFile(e) && --depth <= 0) { depth = 0; document.body.classList.remove('dragging-file'); } });
    window.addEventListener('drop', e => {
      if (!hasFile(e)) return;
      e.preventDefault(); depth = 0; document.body.classList.remove('dragging-file');
      handleFile(e.dataTransfer.files[0]);
    });
    $('sampleBtn').addEventListener('click', async e => {
      e.stopPropagation();
      try {
        const r = await fetch('sample.epub');
        if (!r.ok) throw 0;
        openBuffer(await r.arrayBuffer(), 'sample.epub');
      } catch (err) { fail('The sample book did not load. Check your connection and try again.'); }
    });
    $('newFileBtn').addEventListener('click', () => {
      run++;
      EpubBook.close(state.book);
      state.book = null; state.spot = null; markdown = {}; stops = [];
      setSource(false);
      mdBody.textContent = '';
      workspace.classList.remove('active');
      dropZone.style.display = ''; about.hidden = false; fail('');
      document.title = pageTitle;
      forgetBook(); saveState();
      window.scrollTo(0, 0);
    });

    sourceBtn.addEventListener('click', () => {
      if (state.source) { const spot = state.spot; setSource(false); if (spot) goToSpot(spot); else window.scrollTo(0, 0); }
      else { state.spot = findSpot(); setSource(true); window.scrollTo(0, 0); }
    });
    copyBtn.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(getMarkdown(null)); } catch (e) { mdSource.focus(); mdSource.select(); document.execCommand('copy'); }
      copyBtn.classList.add('is-done'); copyBtn.textContent = '✓ Copied';
      setTimeout(() => { copyBtn.classList.remove('is-done'); copyBtn.textContent = '⧉ Copy'; }, 1600);
    });

    chapterSel.addEventListener('change', () => {
      const t = stops[+chapterSel.value];
      if (!t) return;
      if (state.source) setSource(false);
      jumpTo(t.el);
    });
    textSel.addEventListener('change', () => keepPlace(() => { state.text = +textSel.value || 16; applySettings(); saveState(); }));
    $('tgImages').addEventListener('change', e => { keepPlace(() => { state.images = e.target.checked; applySettings(); saveState(); }); });
    $('tgToc').addEventListener('change', e => { keepPlace(() => { state.toc = e.target.checked; applySettings(); saveState(); }); if (state.source) mdSource.value = getMarkdown(null); });

    $('downloadMdBtn').addEventListener('click', requestMarkdown);
    $('mdTextBtn').addEventListener('click', () => { closeDialog(); saveText(); });
    $('mdZipBtn').addEventListener('click', () => { closeDialog(); saveZip(); });
    $('downloadBtn').addEventListener('click', () => { if (state.book) openDialog($('printTip'), $('printTipGo')); });
    $('pageSel').addEventListener('change', e => { state.page = e.target.value; saveState(); });
    $('newPageChk').addEventListener('change', e => { state.newPage = e.target.checked; saveState(); });
    $('printTipGo').addEventListener('click', () => { closeDialog(); runPrint(); });
    $('pdfOverlayStop').addEventListener('click', () => { stopped = true; });
    document.querySelectorAll('.print-tip').forEach(d => d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-cancel]')) closeDialog(); }));
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeDialog(); });

    mdBody.addEventListener('click', e => {
      const a = e.target.closest('a[href^="#"]');
      const to = a && document.getElementById(a.getAttribute('href').slice(1));
      if (!to) return;
      e.preventDefault();
      jumpTo(to);
    });

    ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach(t => window.addEventListener(t, () => { jump++; }, { passive: true, capture: true }));
    const measure = () => toolbar.style.setProperty('--tb-h', toolbar.offsetHeight + 'px');
    if (window.ResizeObserver) new ResizeObserver(measure).observe(toolbar);
    let raf = 0, timer = 0;
    window.addEventListener('scroll', () => {
      if (!state.book || state.source || document.body.classList.contains('printing')) return;
      if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (state.book) trackChapter(); });
      clearTimeout(timer);
      timer = setTimeout(() => { if (state.book && !state.source) { state.spot = findSpot(); saveState(); } }, 400);
    }, { passive: true });

    try {
      const s = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
      if (s && typeof s === 'object') {
        ['images', 'toc', 'newPage'].forEach(k => { if (typeof s[k] === 'boolean') state[k] = s[k]; });
        if (Array.from(textSel.options).some(o => +o.value === s.text)) state.text = s.text;
        if (EpubPages.SIZES[s.page]) state.page = s.page;
        if (Array.isArray(s.spot) && s.spot.length === 2) state.spot = s.spot;
      }
    } catch (e) {}
    applySettings();
    const me = run;
    lastBook().then(b => { if (b && b.buffer && me === run) openBuffer(b.buffer, b.name, true); });
  }
  const pageTitle = document.title;
  init();
})();
