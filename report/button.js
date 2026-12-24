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
   screen then, whatever the reader does while it is made.
   ────────────────────────────────────────────────────────────────────────── */
(function(global){
  'use strict';
  var HERE = (document.currentScript && document.currentScript.src || '').replace(/button\.js(\?.*)?$/, '');
  var T = global.ToolReport = global.ToolReport || {};
  var WORDS = {
    en: { link: 'Download Report', title: 'Preparing your report', load: 'Opening the report writer…', draw: 'Drawing the figures…', write: 'Laying out the pages…',
          done: 'Your report is ready', pages: function(n){ return n + (n === 1 ? ' page' : ' pages'); }, again: 'Download again', retry: 'Try again',
          failed: 'The report could not be made', net: 'A file it needs did not load. Check your connection.', other: 'Something in this result could not be written up.',
          stale: 'Run the tool again to report on the new inputs.', close: 'Close' },
    id: { link: 'Unduh Laporan', title: 'Menyiapkan laporan', load: 'Memuat komponen laporan…', draw: 'Menggambar grafik…', write: 'Menata halaman…',
          done: 'Laporan siap', pages: function(n){ return n + ' halaman'; }, again: 'Unduh lagi', retry: 'Coba lagi',
          failed: 'Laporan gagal dibuat', net: 'Ada berkas yang gagal dimuat. Periksa koneksi internetmu.', other: 'Ada bagian dari hasil ini yang tidak bisa dimasukkan ke laporan.',
          stale: 'Hitung ulang dulu supaya laporannya memakai angka terbaru.', close: 'Tutup' }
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
      return script(HERE + 'pdf.js').then(function(){ return T.renderHere(HERE, model, onProgress); }).then(settle, fail);
    }
    try {
      w = new Worker(HERE + 'pdf.js');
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

  /* ── The card ── */
  var card = null;
  function esc(s){ return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
  function openCard(W, onClose){
    if(card) card.remove();
    var el = card = document.createElement('div');
    el.className = 'report-card';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.innerHTML = '<svg class="report-sheet" viewBox="0 0 52 68" fill="none" aria-hidden="true"><path class="page" d="M5 2h30l12 12v48a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4V6a4 4 0 0 1 4-4z"/>' +
      '<path class="line" pathLength="1" d="M12 14h16"/><path class="line" pathLength="1" d="M12 23h28"/><path class="line" pathLength="1" d="M12 30h22"/>' +
      '<rect class="bar" x="12" y="46" width="6" height="8" rx="1"/><rect class="bar" x="21" y="41" width="6" height="13" rx="1"/><rect class="bar" x="30" y="37" width="6" height="17" rx="1"/>' +
      '<path class="line" pathLength="1" d="M12 60h28"/></svg>' +
      '<p class="report-title">' + esc(W.title) + '</p><p class="report-step"></p>' +
      '<div class="report-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-label="' + esc(W.title) + '"><div class="report-fill"></div></div>' +
      '<button type="button" class="report-close" aria-label="' + esc(W.close) + '">' + (global.SharedIcon ? SharedIcon.svg('close') : '') + '</button>';
    document.body.appendChild(el);
    var q = function(s){ return el.querySelector(s); }, marks = el.querySelectorAll('.line,.bar'), order = [0, 1, 2, 3, 4, 5, 6], shown = 0, at = 0;
    var close = function(){ clearTimeout(timer); el.remove(); if(card === el) card = null; if(onClose) onClose(); };
    var timer = 0;
    q('.report-close').addEventListener('click', close);
    return {
      close: close,
      step: function(text){ if(q('.report-step').textContent !== text) q('.report-step').textContent = text; },
      to: function(p){
        at = Math.max(at, Math.min(1, p));
        q('.report-fill').style.transform = 'scaleX(' + at.toFixed(3) + ')';
        q('.report-track').setAttribute('aria-valuenow', Math.round(at * 100));
        for(; shown < order.length && at >= (shown + 1) / (order.length + 0.5); shown++) marks[order[shown]].classList.add('on');
      },
      end: function(cls, title, text, label, act){
        el.classList.add(cls);
        q('.report-title').textContent = title;
        q('.report-step').textContent = text;
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'report-act'; b.textContent = label;
        b.addEventListener('click', act);
        el.appendChild(b);
        if(cls === 'is-done') timer = setTimeout(close, 20000);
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
      var view = openCard(W, function(){ stopped = true; r.stop(); });
      var r = renderer(function(p){ if(!stopped){ view.step(W.write); view.to(0.45 + 0.55 * p); } });
      view.step(W.load);
      view.to(0.05);
      making = inOrder([HERE + 'compose.js'].concat((o.files || ['report.js']).map(function(f){ return base + f; }))).then(function(){
        if(stopped) return;
        view.step(W.draw);
        view.to(0.25);
        return painted().then(function(){
          var model = T.compose(o.tool, input, { when: when, lang: lang });
          if(stopped) return;
          view.step(W.write);
          view.to(0.45);
          return r.send(model).then(function(out){
            if(stopped) return;
            var blob = new Blob([out.pdf], { type: 'application/pdf' });
            T.last = { model: model, blob: blob, pages: out.pages, name: model.file, ms: Math.round(performance.now() - begun) };
            view.to(1);
            save(blob, model.file);
            view.end('is-done', W.done, W.pages(out.pages) + ', ' + size(blob.size), W.again, function(){ save(blob, model.file); });
          });
        });
      }).catch(function(e){
        r.stop();
        if(global.console) console.warn(e);
        T.last = { error: String(e && e.stack || e) };
        if(!stopped) view.end('is-failed', W.failed, e && e.net ? W.net : W.other, W.retry, function(){ view.close(); make(); });
      }).then(function(){ making = null; sync(); });
      sync();
      return making;
    }
    btn.textContent = o.label || W.link;
    btn.addEventListener('click', make);
    sync();
    return { sync: sync, make: make };
  };
})(window);
