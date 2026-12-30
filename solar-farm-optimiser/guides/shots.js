/* The guide's pictures of the builder come in a light and a dark take (img[data-shot]): the page's theme picks one.
   A line of the key under a numbered picture lights its box. */
(function () {
  'use strict';
  var body = document.body, imgs = [].slice.call(document.querySelectorAll('img[data-shot]'));
  function paint() { var t = body.classList.contains('light') ? 'light' : 'dark'; imgs.forEach(function (im) { var src = im.getAttribute('data-shot') + '-' + t + '.webp', a = im.closest('a[data-full]'); if (im.getAttribute('src') !== src) im.setAttribute('src', src); if (a) a.setAttribute('href', src); }); }
  paint(); if (window.MutationObserver) new MutationObserver(paint).observe(body, { attributes: true, attributeFilter: ['class'] });
  [].forEach.call(document.querySelectorAll('.gd-key li[data-b]'), function (li) { var b = [].filter.call(document.querySelectorAll('.gd-box'), function (x) { return x.textContent === li.getAttribute('data-b'); }); ['mouseenter', 'mouseleave'].forEach(function (e, i) { li.addEventListener(e, function () { b.forEach(function (x) { x.classList.toggle('is-lit', !i); }); }); }); });
})();
