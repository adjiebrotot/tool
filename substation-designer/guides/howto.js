/* The how-to guides (guides/<slug>/) and the pictures they share with the basic guide.
   - Every picture (img[data-shot]) has a light and a dark take: the page's theme picks one.
   - The three pathways are all in the page; the segmented control shows one at a time. The
     address can name one (#quick-builder, #sld-first, #plan-first), and the last one picked is
     kept for the next guide. Without this file all three show, one under the other. */
(function () {
  'use strict';
  var body = document.body;
  function theme() { return body.classList.contains('light') ? 'light' : 'dark'; }

  var imgs = [].slice.call(document.querySelectorAll('img[data-shot]'));
  function paint() {
    var t = theme();
    imgs.forEach(function (im) {
      var src = im.getAttribute('data-shot') + '-' + t + '.webp', a = im.closest('a[data-full]');
      if (im.getAttribute('src') !== src) im.setAttribute('src', src);
      if (a) a.setAttribute('href', src);
    });
  }
  paint();
  if (window.MutationObserver) new MutationObserver(paint).observe(body, { attributes: true, attributeFilter: ['class'] });

  var bar = document.querySelector('.ht-switch');
  if (!bar) return;
  var KEY = 'sd-guide-path', btns = [].slice.call(bar.querySelectorAll('[data-path]'));
  var ids = btns.map(function (b) { return b.getAttribute('data-path'); });
  function show(id) {
    btns.forEach(function (b) { var on = b.getAttribute('data-path') === id; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    ids.forEach(function (i) { document.getElementById(i).hidden = i !== id; });
  }
  function named() { var h = location.hash.slice(1); return ids.indexOf(h) >= 0 ? h : ''; }
  var kept = '';
  try { kept = localStorage.getItem(KEY) || ''; } catch (e) { /* private mode */ }
  bar.hidden = false;
  show(named() || (ids.indexOf(kept) >= 0 ? kept : ids[0]));
  btns.forEach(function (b) {
    b.addEventListener('click', function () {
      var id = b.getAttribute('data-path'), at = bar.getBoundingClientRect().top;
      show(id);
      try { localStorage.setItem(KEY, id); } catch (e) { /* private mode */ }
      if (history.replaceState) history.replaceState(null, '', '#' + id);
      // Changed from further down a long pathway: back to the start of the one picked
      if (at < 10) document.getElementById(id).scrollIntoView({ block: 'start' });
    });
  });
  window.addEventListener('hashchange', function () { var id = named(); if (id) { show(id); document.getElementById(id).scrollIntoView({ block: 'start' }); } });
  if (named()) document.getElementById(named()).scrollIntoView({ block: 'start' });
})();
