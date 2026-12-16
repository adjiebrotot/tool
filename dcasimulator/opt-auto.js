/* DCA Scenario Explorer: the tested-setting pickers and their Auto (both
   pages, simulator and portfolio)

   After a sweep, the charts under it show one tested setting in full, chosen
   by a picker per swept setting (a group of weights shares one). The same
   pickers sit in more than one card, so each card's charts can be chosen
   where they are read; every copy shows the one pick.

   Each picker also offers Auto. Only one picker can be on Auto: the others
   hold their value and are greyed while it plays. Auto steps through its
   picker's values in turn, redrawing the charts each time, and each chart it
   moves says which value it shows ("Day of month = 15") in its top right
   corner. While Auto plays, a chart's PNG download and its copy become a GIF
   of the whole loop, one frame per value.

       var ctl = DcaOptAuto.create({
         hosts:    ['optPickWrap', 'optPickWrapDetail'],  // the first keeps ids optPick0, optPick1
         pickers:  R => [{ label, dims, opts:[[i], ...], text: ix => '15', mix }],
         pick:     () => optPick,                        // the live pick, value indices per setting
         result:   () => optResult,                      // the sweep on the board
         show:     o => { ... },                         // draw the pick; o.quick inside Auto, o.gif while a GIF is drawn
         saved:    () => persist.schedule(),
         charts:   [{ canvas:'priceCanvas', png:'pricePngBtn', copy:'priceCopyBtn' }, ...],
         tip:      'Which tested value the charts show'
       });
       ctl.render(R, wantAuto)   // after a sweep: fills every host (wantAuto: a saved picker index, or -1)
       ctl.clear()               // the board left the sweep
       ctl.set([i, j])           // a click on the optimisation chart
       ctl.auto()                // the picker on Auto, or -1
       ctl.gif(frame, progress)  // a Blob: frame() draws the export canvas of the current pick
       ctl.downloadGif(frame, filename, progress)

   Loaded by both pages before their scripts. Nothing here is saved by
   itself: each page writes ctl.auto() into its scenario beside the pick. */
(function(global){
  var SCRIPT_URL = (document.currentScript && document.currentScript.src) || location.href;
  var STEP_MS = 1200;          // one value on screen, and one GIF frame
  var GIF_W = 940;             // the desktop width every export is drawn at
  var GIF_MAX = 120;           // frames; a longer sweep is sampled evenly
  var current = null;          // the page's controller, read by the label plugin

  function cssVar(n){ return getComputedStyle(document.body).getPropertyValue(n).trim(); }
  function esc(s){ return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  /* "Day of month = 15" in the top right of every chart Auto moves. Drawn on
     the canvas, so the PNG, the copy and each GIF frame carry it too. It is a
     plugin registered with Chart.js, never one a chart lists, so a shared
     chart's snapshot does not name it. */
  var LABEL = {
    id: 'dcaOptFrame',
    afterDraw: function(chart){
      var c = current, cv = chart.canvas;
      if(!c || !cv || !c.isFramed(cv.id)) return;
      var text = c.frameText();
      var a = chart.chartArea;
      if(!text || !a) return;
      var g = chart.ctx;
      g.save();
      g.font = '700 12px "DM Sans", sans-serif';
      var padX = 9, h = 24, w = Math.min(g.measureText(text).width + padX * 2, Math.max(80, a.right - a.left - 16));
      var x = a.right - 8 - w, y = a.top + 8;
      g.globalAlpha = 0.9;
      g.fillStyle = cssVar('--panel') || '#11172a';
      g.strokeStyle = cssVar('--border') || 'rgba(148,163,184,.35)';
      g.lineWidth = 1;
      g.beginPath();
      if(g.roundRect) g.roundRect(x, y, w, h, 7); else g.rect(x, y, w, h);
      g.fill(); g.stroke();
      g.globalAlpha = 1;
      g.fillStyle = cssVar('--text') || '#EAF1FF';
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.fillText(text, x + padX, y + h / 2, w - padX * 2);
      g.restore();
    }
  };
  if(global.Chart && global.Chart.register) global.Chart.register(LABEL);

  function create(cfg){
    var R = null, list = [], auto = -1, timer = null, busy = false, frame = 0;
    var framed = {};
    (cfg.charts || []).forEach(function(c){ framed[c.canvas] = c; });
    var embedded = document.documentElement.classList.contains('abt-embed');

    function hosts(){ return (cfg.hosts || []).map(function(id){ return document.getElementById(id); }).filter(Boolean); }
    function selects(n){
      var out = [];
      hosts().forEach(function(h){ Array.prototype.forEach.call(h.querySelectorAll('select[data-picker="' + n + '"]'), function(s){ out.push(s); }); });
      return out;
    }
    function ixOf(pk){ var p = cfg.pick(); return pk.dims.map(function(k){ return p[k] || 0; }); }
    function apply(pk, ix){ var p = cfg.pick(); pk.dims.forEach(function(k, x){ p[k] = ix[x] || 0; }); }
    function key(ix){ return ix.join(','); }

    // Every copy of every picker shows the pick, and Auto where it is on.
    function sync(){
      list.forEach(function(pk, n){
        var v = auto === n ? 'auto' : key(ixOf(pk));
        selects(n).forEach(function(s){
          s.value = v;
          if(s.selectedIndex < 0 && s.options.length > 1) s.selectedIndex = 1;
          s.disabled = auto >= 0 && auto !== n;
          s.classList.toggle('is-auto', auto === n);
        });
      });
    }
    // The download and copy of each chart Auto moves say GIF while it plays.
    function words(){
      Object.keys(framed).forEach(function(id){
        var c = framed[id], png = c.png && document.getElementById(c.png), copy = c.copy && document.getElementById(c.copy);
        if(png){
          if(auto >= 0){ png.setAttribute('data-share-words', 'Download as GIF'); png.title = 'Download the animation as GIF'; }
          else { png.removeAttribute('data-share-words'); png.title = 'Download this chart as PNG'; }
        }
        if(copy) copy.title = auto >= 0 ? 'Copy the animation as GIF to clipboard' : 'Copy PNG to clipboard';
      });
    }
    function redraw(){
      Object.keys(framed).forEach(function(id){
        var ch = global.Chart && global.Chart.getChart ? global.Chart.getChart(id) : null;
        if(ch) ch.draw();
      });
    }
    // A chart redrawn for a GIF frame lands at once, not part way through its
    // animation.
    function settle(){
      Object.keys(framed).forEach(function(id){
        var ch = global.Chart && global.Chart.getChart ? global.Chart.getChart(id) : null;
        if(ch){ ch.stop(); ch.update('none'); }
      });
    }

    function stop(){ if(timer){ clearTimeout(timer); timer = null; } }
    function schedule(){ stop(); timer = setTimeout(tick, STEP_MS); }
    function tick(){
      timer = null;
      if(auto < 0 || !R || cfg.result() !== R){ if(cfg.result() !== R) halt(); return; }
      // A hidden tab, or a GIF being drawn, waits for its turn.
      if(busy || document.hidden){ schedule(); return; }
      var pk = list[auto];
      if(pk && pk.opts.length > 1){
        frame = (frame + 1) % pk.opts.length;
        apply(pk, pk.opts[frame]);
        sync();
        try { cfg.show({ quick: true }); } catch(e){ console.error('Auto frame failed', e); }
      }
      schedule();
    }
    function halt(){ stop(); auto = -1; words(); }

    function setAuto(n, byReader){
      stop();
      auto = n >= 0 && n < list.length ? n : -1;
      if(auto >= 0){
        var pk = list[auto], at = key(ixOf(pk));
        frame = Math.max(0, pk.opts.findIndex(function(ix){ return key(ix) === at; }));
        if(!embedded) schedule();
      }
      sync();
      words();
      redraw();
      if(byReader && cfg.saved) cfg.saved();
    }

    function render(res, wantAuto){
      stop();
      // Drawn again for the same sweep (a new currency in the labels): a
      // picker on Auto keeps playing.
      var w = parseInt(wantAuto, 10);
      if(res === R && !(w >= 0)) w = auto;
      R = res; auto = -1;
      list = R ? cfg.pickers(R) : [];
      var hs = hosts();
      hs.forEach(function(h, hi){
        h.innerHTML = list.map(function(pk, n){
          var id = 'optPick' + n + (hi ? '_' + hi : '');
          return '<label><span data-no-abbr>' + esc(pk.label) + '</span><select class="sel-input pf-view-select' + (pk.mix ? ' opt-mix-select' : '') +
            '" id="' + id + '" data-picker="' + n + '" data-dims="' + pk.dims.join(',') + '" title="' + esc(cfg.tip || 'Which tested value the charts show') + '">' +
            '<option value="auto">Auto</option>' +
            pk.opts.map(function(ix){ return '<option value="' + key(ix) + '">' + esc(pk.text(ix)) + '</option>'; }).join('') +
            '</select></label>';
        }).join('');
      });
      // A pick that is not on offer (nothing ran there) falls to the first
      // value that did.
      list.forEach(function(pk){
        var at = key(ixOf(pk));
        if(pk.opts.length && !pk.opts.some(function(ix){ return key(ix) === at; })) apply(pk, pk.opts[0]);
      });
      list.forEach(function(pk, n){
        selects(n).forEach(function(s){
          s.addEventListener('change', function(){
            if(s.value === 'auto'){ setAuto(n, true); return; }
            var ix = s.value.split(',').map(Number);
            apply(pk, ix);
            if(auto === n){ halt(); }
            sync();
            words();
            cfg.show({});
            if(cfg.saved) cfg.saved();
          });
        });
      });
      setAuto(!embedded && Number.isInteger(w) ? w : -1, false);
    }
    function clear(){
      stop(); R = null; list = []; auto = -1;
      hosts().forEach(function(h){ h.innerHTML = ''; });
      words();
    }
    // A click on the optimisation chart picks a value: the picker it moves
    // stops playing.
    function set(idx){
      if(!R) return;
      var p = cfg.pick();
      idx.forEach(function(v, k){ if(Number.isInteger(v) && v >= 0) p[k] = v; });
      if(auto >= 0 && list[auto].dims.some(function(k){ return idx[k] != null; })) halt();
      sync();
      redraw();
      cfg.show({});
      if(cfg.saved) cfg.saved();
    }
    function frameText(){
      if(auto < 0 || !list[auto]) return '';
      var pk = list[auto];
      return pk.label + ' = ' + pk.text(ixOf(pk));
    }

    /* The GIF: every value of the picker on Auto, drawn the way the PNG is
       (title, key, watermark), shrunk to the desktop width, one frame each,
       then put back where the reader was. */
    function gif(drawFrame, onProgress){
      if(auto < 0) return Promise.reject(new Error('Auto is off'));
      var pk = list[auto], keep = ixOf(pk), keepFrame = frame;
      var n = pk.opts.length, order = [];
      for(var i = 0; i < n; i++) order.push(i);
      if(n > GIF_MAX) order = order.slice(0, GIF_MAX).map(function(_, k){ return Math.round(k * (n - 1) / (GIF_MAX - 1)); });
      busy = true;
      var frames = [], W = 0, H = 0, cv = document.createElement('canvas'), g = null;
      function step(k){
        if(k >= order.length) return Promise.resolve();
        frame = order[k];
        apply(pk, pk.opts[frame]);
        cfg.show({ quick: true, gif: true });
        settle();
        var big = drawFrame();
        if(!big || !big.width) throw new Error('a frame could not be drawn');
        if(!g){
          W = Math.min(GIF_W, big.width); H = Math.round(big.height * W / big.width);
          cv.width = W; cv.height = H;
          g = cv.getContext('2d', { willReadFrequently: true });
          g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
        }
        g.clearRect(0, 0, W, H);
        g.drawImage(big, 0, 0, W, H);
        frames.push(g.getImageData(0, 0, W, H).data);
        if(onProgress) onProgress((k + 1) / order.length * 0.6);
        return new Promise(function(r){ setTimeout(r, 0); }).then(function(){ return step(k + 1); });
      }
      function restore(){
        apply(pk, keep); frame = keepFrame; busy = false;
        sync();
        try { cfg.show({ quick: true }); } catch(e){}
      }
      return Promise.resolve().then(function(){ return step(0); })
        .then(function(){ restore(); }, function(e){ restore(); throw e; })
        .then(function(){ return import(new URL('vendor/gifenc.js', SCRIPT_URL).href); })
        .then(function(G){ return encode(G, frames, W, H, onProgress); });
    }
    function encode(G, frames, W, H, onProgress){
      // One palette for the loop, from a sample of frames spread across it.
      var pick = [0, 0.33, 0.66, 0.99].map(function(f){ return frames[Math.floor(f * (frames.length - 1))]; });
      var sample = new Uint8ClampedArray(pick.length * W * H), q = 0;
      pick.forEach(function(f){ for(var p = 0; p < f.length; p += 16){ sample[q++] = f[p]; sample[q++] = f[p + 1]; sample[q++] = f[p + 2]; sample[q++] = 255; } });
      var pal = G.quantize(sample.subarray(0, q), 255);
      while(pal.length < 255) pal.push([0, 0, 0]);
      var palette = pal.concat([[255, 0, 255]]);   // index 255: unchanged since the frame before
      var enc = G.GIFEncoder(), prev = null, i = 0;
      return new Promise(function(resolve, reject){
        (function next(){
          try {
            var end = Math.min(frames.length, i + 4);
            for(; i < end; i++){
              var idx = G.applyPalette(frames[i], pal);
              if(i === 0) enc.writeFrame(idx, W, H, { palette: palette, delay: STEP_MS, repeat: 0 });
              else {
                var out = new Uint8Array(idx.length);
                for(var p = 0; p < idx.length; p++) out[p] = idx[p] === prev[p] ? 255 : idx[p];
                enc.writeFrame(out, W, H, { delay: STEP_MS, transparent: true, transparentIndex: 255, dispose: 1 });
              }
              prev = idx;
            }
            if(onProgress) onProgress(0.6 + i / frames.length * 0.4);
            if(i < frames.length){ setTimeout(next, 0); return; }
            enc.finish();
            resolve(new Blob([enc.bytes()], { type: 'image/gif' }));
          } catch(e){ reject(e); }
        })();
      });
    }
    function downloadGif(drawFrame, filename, onProgress){
      return gif(drawFrame, onProgress).then(function(blob){
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = filename;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function(){ URL.revokeObjectURL(a.href); }, 4000);
        return blob;
      });
    }

    var ctl = {
      render: render, clear: clear, set: set, frameText: frameText,
      gif: gif, downloadGif: downloadGif,
      auto: function(){ return auto; },
      busy: function(){ return busy; },
      isFramed: function(id){ return auto >= 0 && !!framed[id]; }
    };
    current = ctl;
    return ctl;
  }

  // current(): the page's controller, for the audits.
  global.DcaOptAuto = { create: create, STEP_MS: STEP_MS, current: function(){ return current; } };
})(window);
