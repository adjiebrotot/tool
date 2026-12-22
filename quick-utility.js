/* Quick Utilities (styles in quick-utility.css): their ads and the drawer that a
   full-page tool folds its questions, ad and footer into.

   Ads. An AdSense push() fills the first <ins class="adsbygoogle"> still empty on the
   page, whichever one that is, and fails on one that is not displayed. These pages have
   slots that show only at some widths, or only once a file or the drawer is open, so an
   <ins> here starts without that class. It gets it, and its push, when its slot is
   displayed and within a screen of being seen. */
(function () {
  'use strict';
  var framed = true;
  try { framed = window.self !== window.top; } catch (e) {}

  function fill(slot) {
    var ins = slot.querySelector('ins');
    if (!ins || ins.classList.contains('adsbygoogle')) return;
    ins.classList.add('adsbygoogle');
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) { /* blocked: the slot stays empty */ }
  }
  if (!framed && 'IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        io.unobserve(e.target);
        fill(e.target);
      });
    }, { rootMargin: '100% 0px' });
    document.querySelectorAll('.ad-slot').forEach(function (s) { io.observe(s); });
  }

  /* A tool's own shortcuts (Space plays the video) stay out of the questions. */
  document.querySelectorAll('.qu-faq').forEach(function (faq) {
    faq.addEventListener('keydown', function (e) {
      if (e.key === ' ' || e.key === 'Enter') e.stopPropagation();
    });
  });

  var btn = document.getElementById('quDrawerBtn'), drawer = document.getElementById('quDrawer');
  if (!btn || !drawer) return;
  var close = drawer.querySelector('.qu-drawer-close');
  function set(open, focus) {
    drawer.hidden = !open;
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (focus) (open ? close : btn).focus({ preventScroll: true });
  }
  btn.addEventListener('click', function () { set(drawer.hidden, true); });
  close.addEventListener('click', function () { set(false, true); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !drawer.hidden) set(false, true);
  });
  document.addEventListener('pointerdown', function (e) {
    if (drawer.hidden || drawer.contains(e.target) || btn.contains(e.target)) return;
    if (e.target.closest && e.target.closest('#bmc-wbtn, #bmc-note, #bmc-iframe, #bmc-tr')) return;
    set(false, false);
  }, true);
})();
