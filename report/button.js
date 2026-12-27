/* ──────────────────────────────────────────────────────────────────────────
   ToolReport: Download Report, on every tool that has one

   A page loads this file and button.css, nothing more. The rest comes on the
   click: compose.js (figures, numbering, wording helpers), the tool's own
   report.js (its words and tables) and pdf.js, a worker that lays the pages
   out with pdfmake while the page stays free. A reader who never asks for a
   report never downloads any of it.

       var report = ToolReport.attach({
         tool: 'capacity-expansion-planner',   // the tool's folder
         button: document.getElementById('reportBtn'),
         files: ['report-eq.js', 'report.js'], // in that folder, in order
         state: function(){ return 'ready'; }, // 'none' | 'busy' | 'stale' | 'ready'
         data: function(){ return {...}; }     // what report.js writes from
       });                                     // lang: 'id' on an Indonesian page, with that report's own file in files
       report.sync();                          // whenever the state may have moved

   none   no result yet: the link is not shown
   busy   the tool is working: shown, off
   stale  an input moved since the result: shown, off
   ready  the result on screen is for the inputs on screen: on

   data() is read once, at the click, so a report is of the result that was on
   screen then.

   A tool may have more than one report, each with a button of its own:

       report: 'substation-fact-sheet',      // which one: the name it is defined under ('tool#report') and its file
       label: false,                         // the button keeps the words it has on the page
       pictures: function(input, at){ … }    // what takes a while to draw (a 3D view): a promise, put on input before the words are written; at(0…1) moves the bar

   The work is shown in the site's Saved dialog (SharedSaved in shared.js), open
   from the click: its Close is off until the file is in the reader's downloads,
   or could not be made, and then the same dialog says so.

   A tool that makes another file on the page (a document or a drawing as a PDF)
   shows its work in the same dialog:

       ToolReport.make({
         title: 'Making your PDF', file: 'notes.pdf', failed: 'The PDF could not be made',
         files: ['../page-pdf/page-pdf.js'],                  // loaded on the first click
         run: function(at){ at.step('Laying out the pages…'); at.to(0.4); if(at.stopped()) return;
                            return promiseOf({ blob, file, pages, note: '2 pictures left out' }); }
       });
   ────────────────────────────────────────────────────────────────────────── */
(function(global){
  'use strict';
  var HERE = (document.currentScript && document.currentScript.src || '').replace(/button\.js(\?.*)?$/, '');
  // compose.js and pdf.js are asked for under this file's own ?v= stamp, so the three are always of one version
  var STAMP = (/\?.*$/.exec(document.currentScript && document.currentScript.src || '') || [''])[0];
  var T = global.ToolReport = global.ToolReport || {};
  var WORDS = {
    en: { link: 'Download Report', title: 'Preparing your report', load: 'Opening the report writer…', draw: 'Drawing the figures…', write: 'Laying out the pages…',
          pages: function(n){ return n + (n === 1 ? ' page' : ' pages'); }, again: 'Download again', retry: 'Try again',
          failed: 'The report could not be made', net: 'A file it needs did not load. Check your connection.', other: 'Something in this result could not be written up.',
          stale: 'Run the tool again to report on the new inputs.' },
    id: { link: 'Unduh Laporan', title: 'Menyiapkan laporan', load: 'Memuat komponen laporan…', draw: 'Menggambar grafik…', write: 'Menata halaman…',
          pages: function(n){ return n + ' halaman'; }, again: 'Unduh lagi', retry: 'Coba lagi',
          failed: 'Laporan gagal dibuat', net: 'Ada berkas yang gagal dimuat. Periksa koneksi internetmu.', other: 'Ada bagian dari hasil ini yang tidak bisa dimasukkan ke laporan.',
          stale: 'Hitung ulang dulu supaya laporannya memakai angka terbaru.' }
  };

  /* ── What the click brings in ── */
  var got = {};
  function script(url){
    if(got[url]) return got[url];
    return got[url] = new Promise(function(resolve, reject){
      var s = document.createElement('script');
      s.src = url;
      s.onload = function(){ resolve(); };
      s.onerror = function(){ delete got[url]; s.remove(); reject(netError()); };
      document.head.appendChild(s);
    });
  }
  function netError(){ var e = new Error('A file did not load.'); e.net = true; return e; }
  function inOrder(urls){ return urls.reduce(function(p, u){ return p.then(function(){ return script(u); }); }, Promise.resolve()); }

  /* ── The renderer: pdf.js in a worker, or here where a browser has none ── */
  function renderer(onProgress){
    var w = null, dead = false, settle = null, fail = null;
    var done = new Promise(function(resolve, reject){ settle = resolve; fail = reject; });
    done.catch(function(){});
    function here(model){
      return script(HERE + 'pdf.js' + STAMP).then(function(){ return T.renderHere(HERE, model, onProgress); }).then(settle, fail);
    }
    try {
      w = new Worker(HERE + 'pdf.js' + STAMP);
      w.onmessage = function(ev){
        var m = ev.data;
        if(m.progress != null) onProgress(m.progress);
        else if(m.pdf){ w.terminate(); settle(m); }
        else if(m.error){ var e = new Error(m.error); e.net = m.net; w.terminate(); fail(e); }
      };
      w.onerror = function(ev){ ev.preventDefault(); if(w){ w.terminate(); w = null; } if(sent) here(sent); };
    } catch(e){ w = null; }
    var sent = null;
    return {
      send: function(model){ if(dead) return done; sent = model; if(w) w.postMessage(model); else here(model); return done; },
      stop: function(){ dead = true; if(w) w.terminate(); }
    };
  }

  /* ── The work, in the Saved dialog ── */
  var STALL_MS = 60000;                 // no step forward for this long (a dead connection): Close works
  function openView(W, file, stop){
    var el = document.createElement('div');
    el.className = 'report-work';
    el.innerHTML = '<svg class="report-sheet" viewBox="0 0 52 68" fill="none" aria-hidden="true"><path class="page" d="M5 2h30l12 12v48a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4V6a4 4 0 0 1 4-4z"/>' +
      '<path class="line" pathLength="1" d="M12 14h16"/><path class="line" pathLength="1" d="M12 23h28"/><path class="line" pathLength="1" d="M12 30h22"/>' +
      '<rect class="bar" x="12" y="46" width="6" height="8" rx="1"/><rect class="bar" x="21" y="41" width="6" height="13" rx="1"/><rect class="bar" x="30" y="37" width="6" height="17" rx="1"/>' +
      '<path class="line" pathLength="1" d="M12 60h28"/></svg>' +
      '<div><p class="report-step" role="status"></p>' +
      '<div class="report-track" role="progressbar" aria-valuemin="0" aria-valuemax="100"><div class="report-fill"></div></div></div>';
    var q = function(s){ return el.querySelector(s); }, marks = el.querySelectorAll('.line,.bar'), shown = 0, at = 0, idle = 0;
    q('.report-track').setAttribute('aria-label', W.title);
    var dlg = global.SharedSaved.wait({ title: W.title, body: el, file: file, stop: function(){ clearTimeout(idle); stop(); } });
    function moved(){ clearTimeout(idle); idle = setTimeout(dlg.free, STALL_MS); }
    return {
      step: function(text){ moved(); if(q('.report-step').textContent !== text) q('.report-step').textContent = text; },
      to: function(p){
        at = Math.max(at, Math.min(1, p));
        q('.report-fill').style.transform = 'scaleX(' + at.toFixed(3) + ')';
        q('.report-track').setAttribute('aria-valuenow', Math.round(at * 100));
        for(; shown < marks.length && at >= (shown + 1) / (marks.length + 0.5); shown++) marks[shown].classList.add('on');
      },
      free: dlg.free,
      done: function(name, size, again){ clearTimeout(idle); dlg.done(name, size, W.again, again); },
      fail: function(text, retry){
        clearTimeout(idle);
        el.classList.add('is-failed');
        q('.report-step').textContent = text;
        dlg.fail(W.failed, W.retry, retry);
      }
    };
  }

  function save(blob, name){
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function(){ URL.revokeObjectURL(a.href); }, 60000);
  }
  function size(n){ return n >= 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB'; }
  // Two frames, so what was just put on screen is painted before a long step starts.
  function painted(){ return new Promise(function(r){ if(document.hidden) return setTimeout(r, 0); requestAnimationFrame(function(){ requestAnimationFrame(r); }); }); }

  T.make = function(o){
    var W = WORDS[WORDS[o.lang] ? o.lang : 'en'], stopped = false, begun = performance.now();
    var view = openView({ title: o.title, again: W.again, retry: W.retry, failed: o.failed }, o.file, function(){ stopped = true; });
    var soon = setTimeout(view.free, 5000);           // a long one can be called off
    view.step(o.first || '');
    view.to(0.02);
    return painted().then(function(){ return inOrder((o.files || []).map(function(f){ return HERE + f; })); }).then(function(){
      return stopped ? null : o.run({ step: view.step, to: view.to, stopped: function(){ return stopped; } });
    }).then(function(out){
      if(stopped || !out) return null;
      var name = out.file || o.file;
      T.last = { blob: out.blob, name: name, pages: out.pages, ms: Math.round(performance.now() - begun) };
      view.to(1);
      save(out.blob, name);
      view.done(name, [out.pages ? W.pages(out.pages) : '', size(out.blob.size), out.note].filter(Boolean).join(', '), function(){ save(out.blob, name); });
      return out;
    }).catch(function(e){
      if(global.console) console.warn(e);
      T.last = { error: String(e && e.stack || e) };
      if(!stopped) view.fail(e && e.net ? W.net : o.other || '', function(){ T.make(o); });
      return null;
    }).then(function(out){ clearTimeout(soon); return out; });
  };

  T.attach = function(o){
    var btn = o.button, lang = WORDS[o.lang] ? o.lang : 'en', W = WORDS[lang], making = null;
    var base = o.base || (HERE + '../' + o.tool + '/');
    function sync(){
      var s = o.state();
      btn.hidden = s === 'none';
      btn.disabled = !!making || s !== 'ready';
      btn.title = s === 'stale' ? (o.staleTitle || W.stale) : '';
    }
    function make(){
      if(making || o.state() !== 'ready') return making;
      var when = new Date(), input = o.data(), stopped = false, begun = performance.now();
      var view = openView(W, (o.report || o.tool.replace(/\//g, '-') + '-report') + '-00000000-0000.pdf', function(){ stopped = true; r.stop(); making = null; sync(); });
      var r = renderer(function(p){ if(!stopped){ view.step(W.write); view.to(0.45 + 0.55 * p); } });
      view.step(W.load);
      view.to(0.05);
      making = inOrder([HERE + 'compose.js' + STAMP].concat((o.files || ['report.js']).map(function(f){ return base + f; }))).then(function(){
        if(stopped) return;
        view.step(W.draw);
        view.to(0.25);
        return painted().then(function(){ return o.pictures && o.pictures(input, function(p){ if(!stopped){ view.step(W.draw); view.to(0.25 + 0.2 * p); } }); }).then(function(){
          if(stopped) return;
          var model = T.compose(o.tool, input, { when: when, lang: lang, report: o.report });
          view.step(W.write);
          view.to(0.45);
          return r.send(model).then(function(out){
            if(stopped) return;
            var blob = new Blob([out.pdf], { type: 'application/pdf' });
            T.last = { model: model, blob: blob, pages: out.pages, name: model.file, ms: Math.round(performance.now() - begun) };
            view.to(1);
            save(blob, model.file);
            view.done(model.file, W.pages(out.pages) + ', ' + size(blob.size), function(){ save(blob, model.file); });
          });
        });
      }).catch(function(e){
        r.stop();
        if(global.console) console.warn(e);
        T.last = { error: String(e && e.stack || e) };
        if(!stopped) view.fail(e && e.net ? W.net : W.other, make);
      }).then(function(){ if(!stopped){ making = null; sync(); } });
      sync();
      return making;
    }
    if(o.label !== false) btn.textContent = o.label || W.link;
    btn.addEventListener('click', make);
    sync();
    return { sync: sync, make: make };
  };
})(window);
