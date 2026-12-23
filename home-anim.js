/* home-anim.js: the moving picture on each tool card of the home page. How it is drawn, what every helper does
 * and what keeps it cheap: .claude/agents/tool-animator.md */
(function () {
  'use strict';

  var PAINT = 'paper fff 2e3d5f,paper2 dfe7f5 222f4d,blade fff c9d4e6,blade2 d3ddec 8e9bb3,steel 6a7890 8a99b8,iron 33415b 5a6b90,navy 2c4e8e 2c4a86,blue 5a91e8 4a7cd2,' +
    'pale b4c8ea 3a4f7e,teal 2e9e7a 3f9c86,mint 8fcdbd 5fa897,amber f2b33d f5bc52,amber2 c98a1e b07c22,copper c8774a b5693f,' +
    'copper2 a95e36 8a4f30,tile cf6b45 9a5040,tile2 a94f30 743a30,wood b98355 6e5146,wood2 94673f 523c38,far c3d3ef 1b2b4b,' +
    'far2 adc2e4 22365d,hill a6dcc2 1f4642,hill2 86c9a9 1a3b39,grass 7dbf95 1d4b41,grass2 69ae84 183d37,road 4b5568 2a3650,' +
    'dash f2f4f7 6b7a99,water 79adef 23508f,water2 b9d5fb 3b6fb8,glass 7eaef0 3a5f9a,win e6efff ffd28c,wall fbf6ec 4a5574,' +
    'wall2 e2d9c8 39435f,skin c98f66 c48a62,hair 22222b 0d1220,cloud ffffffd9 8dbbff1f,cast 0b173029 00000055,shade 0b173024 0000003d,' +
    'shine ffffff59 ffffff1f';
  var SITE = 'panel bg text text-inv muted accent accent-strong accent2 gold negative border-strong ink-line';

  function css() {
    var day = '', night = '', cls = '';
    function paint(n) { cls += '.ta .' + n + '{fill:var(--' + n + ')}.ta .s-' + n + '{stroke:var(--' + n + ')}'; }
    PAINT.split(',').forEach(function (p) {
      p = p.split(' ');
      day += '--' + p[0] + ':#' + p[1] + ';';
      night += '--' + p[0] + ':#' + p[2] + ';';
      paint(p[0]);
    });
    SITE.split(' ').forEach(paint);
    return '.ta{position:absolute;inset:0;width:100%;height:100%;overflow:visible;' + night + '--sun:0;--moon:1}' +
      'body.light .ta{' + day + '--sun:1;--moon:0}' + cls +
      '.ta .day{opacity:var(--sun)}.ta .lit{opacity:var(--moon)}' +
      ".ta text{font:800 10px 'DM Sans',system-ui,sans-serif;text-anchor:middle}.ta .mono{font:500 8px 'DM Mono',ui-monospace,monospace}" +
      '.ta .m{animation:0s ease-in-out infinite;animation-duration:var(--d)}' +
      '.tool-anim:not(.is-playing) .m{animation-play-state:paused!important}' +
      '@media (prefers-reduced-motion:reduce){.ta .m{animation:none!important}}';
  }

  function p(c, d, a) { return '<path class="' + c + '" d="' + d + '"' + (a ? ' ' + a : '') + '/>'; }
  function l(c, w, d, a) { return p('s-' + c, d, 'stroke-width="' + w + '"' + (a ? ' ' + a : '')); }
  function r(c, x, y, w, h, q, a) {
    return '<rect class="' + c + '" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '"' + (q ? ' rx="' + q + '"' : '') + (a ? ' ' + a : '') + '/>';
  }
  function o(c, x, y, q, a) { return '<circle class="' + c + '" cx="' + x + '" cy="' + y + '" r="' + q + '"' + (a ? ' ' + a : '') + '/>'; }
  function e(c, x, y, a, b) { return '<ellipse class="' + c + '" cx="' + x + '" cy="' + y + '" rx="' + a + '" ry="' + b + '"/>'; }
  function t(c, x, y, s, z) { return '<text class="' + c + '" x="' + x + '" y="' + y + '"' + (z ? ' style="font-size:' + z + 'px"' : '') + '>' + s + '</text>'; }
  function at(x, y, s, b) { return '<g transform="translate(' + x + ' ' + y + ')' + (s === 1 ? '' : ' scale(' + s + ')') + '">' + b + '</g>'; }
  function dash(a) { return 'stroke-dasharray="' + a + '" stroke-linecap="butt"'; }
  function each(n, f) { for (var s = '', i = 0; i < n; i++) s += f(i); return s; }

  var names = {}, fresh = [], count = 0;
  function mv(frames, style, body) {
    if (!names[frames]) { names[frames] = 'ta' + count++; fresh.push('@keyframes ' + names[frames] + '{' + frames + '}'); }
    return '<g class="m" style="animation-name:' + names[frames] + (style ? ';' + style : '') + '">' + body + '</g>';
  }
  function org(x, y) { return 'transform-origin:' + x + 'px ' + y + 'px;'; }
  function T(x, y) { return 'transform:translate(' + x + 'px,' + (y || 0) + 'px)'; }
  function pop(a) { return '0%,' + a + '%{transform:scale(0)}' + (a + 4) + '%{transform:scale(1.15)}' + (a + 7) + '%,100%{transform:none}'; }
  function run(a, b, s) { return '0%,' + a + '%{transform:' + (s || 'scaleX') + '(0)}' + b + '%,100%{transform:none}'; }
  function show(a) { return '0%,' + a + '%{opacity:0}' + (a + 3) + '%,100%{opacity:1}'; }
  var FADE = '0%{opacity:0}3%,88%{opacity:1}96%,100%{opacity:0}';
  function drop(a) { return '0%,' + a + '%{' + T(0, -34) + ';opacity:0;animation-timing-function:cubic-bezier(.5,0,1,1)}' + (a + 1) + '%{opacity:1;animation-timing-function:cubic-bezier(.5,0,1,1)}' + (a + 8) + '%{' + T(0, 0) + '}' + (a + 10) + '%{' + T(0, -2) + '}' + (a + 12) + '%,100%{transform:none;opacity:1}'; }
  function along(q, a, b) {
    var d = [0], n = q.length - 1;
    q.forEach(function (c, i) { if (i) d[i] = d[i - 1] + Math.hypot(c[0] - q[i - 1][0], c[1] - q[i - 1][1]); });
    return q.map(function (c, i) { return (a + (b - a) * d[i] / d[n]).toFixed(1) + '%{' + T(c[0], c[1]) + '}'; }).join('');
  }
  var SPIN = 'to{transform:rotate(360deg)}';
  function sway(a) { return '0%,100%{transform:rotate(' + -a + 'deg)}50%{transform:rotate(' + a + 'deg)}'; }
  function spin(x, y, d, body) { return mv(SPIN, org(x, y) + 'animation-timing-function:linear;animation-duration:' + d + 's', body); }
  function pulse(x, y, dx, sag, d, w, body) {
    return mv('to{' + T(dx) + '}', 'animation-timing-function:linear;animation-duration:' + d + 's;animation-delay:' + w + 's',
      mv('0%{transform:none;animation-timing-function:cubic-bezier(.33,.67,.67,1)}50%{' + T(0, sag) + ';animation-timing-function:cubic-bezier(.33,0,.67,.33)}100%{transform:none}',
        'animation-duration:' + d + 's;animation-delay:' + w + 's', body || o('amber', x, y, 1.9) + o('shine', x - .5, y - .5, .8)));
  }

  function cloud(x, y, s) { return at(x, y, s, p('cloud', 'M0 0C-7 0-7-8-1-8C0-14 9-15 11-10C15-13 21-10 20-6C26-7 27 0 22 0Z')); }
  function sky(x, y) {
    return '<g class="lit">' + l('dash', 1.3, 'M12-62h0M96-48h0M52-30h0M24-8h0M108 4h0M70 12h0M8 34h0M40 22h0M88 38h0M58 52h0', 'opacity=".8"') +
      l('win', 1.8, 'M78-14h0M30-44h0M18 14h0M112 44h0') + '</g>' + cloud(70, -34, 1.1) + cloud(8, -60, .9) + (x == null ? '' : cloud(x, y, .8));
  }
  function sun(x, y, q) {
    return '<g class="day">' + o('amber', x, y, q * 1.8, 'opacity=".2"') + o('amber', x, y, q) + o('shine', x - q * .25, y - q * .25, q * .6) + '</g>' +
      '<g class="lit">' + o('dash', x, y, q * .9) + o('wall', x - q * .3, y - q * .2, q * .22) + o('wall', x + q * .25, y + q * .25, q * .28) + '</g>';
  }
  function hills() { return p('far', 'M-20 124V88Q4 72 26 82T66 76T104 84T140 74V124H-20Z') + p('hill', 'M-20 124V102Q14 90 44 98T96 94T140 100V124Z'); }
  function ground(y, road) {
    var v = y + (road ? 20 : 8);
    return r('grass', -20, y, 160, 200) + (road ? r('road', -20, y + 5, 160, 15) + r('shine', -20, y + 5, 160, 1) + l('dash', 1.2, 'M-20 ' + (y + 12.5) + 'H140', dash('9 8')) : '') +
      r('grass2', -20, v, 160, 200) +
      p('hill2', 'M60 ' + (v + 52) + 'q-3-7 4-8q3-7 10-3q7-2 7 5q6 1 4 6zM-6 ' + (v + 72) + 'q0-8 8-7q5-7 12-1q8 0 7 8z');
  }
  function tree(x, y, s) {
    return at(x, y, s, e('cast', 3, 0, 9, 1.4) + r('copper2', -1, -9, 2, 9) + p('grass2', 'M-9-9C-12-14-8-18-5-17C-4-23 5-24 6-18C11-18 12-11 8-9C4-6-5-6-9-9Z') + p('hill2', 'M-8-11C-10-15-7-17-4-16C-3-21 3-22 4-18C0-18 0-14-2-13C-4-14-7-13-8-11Z'));
  }
  function block(c, x, y, w, h) {
    return r(c, x, y - h, w, h) + l('win', 2.2, each(Math.floor((h - 4) / 5), function (i) { return 'M' + (x + 2) + ' ' + (y - h + 5 + i * 5) + 'h' + (w - 4); }), dash('2 1.6') + ' opacity=".75"') + r('shade', x + w * .66, y - h, w * .34, h);
  }
  function tower(x, y, s) {
    return at(x, y, s, e('cast', 4, 0, 15, 1.6) + l('steel', 1.7, 'M-11 0L-4-40L-3-58L0-66L3-58L4-40L11 0') +
      l('steel', .9, 'M-9-12H9M-7-24H7M-5-34H5M-11 0L9-12L-7-24L5-34L-4-40M11 0L-9-12L7-24L-5-34L4-40L-3-49L3-58M-4-40L3-49L-3-58') +
      l('steel', 1.3, 'M-17-42H17M-17-42L-4-37M17-42L4-37M-14-54H14M-14-54L-3-50M14-54L3-50') +
      l('copper2', 2.6, 'M-16-42v7M16-42v7M-13-54v7M13-54v7', dash('1.2 .7')));
  }
  function turbine(x, y, h, q, d) {
    var b = 'M0 0C1.4-4 1.7-' + q * .6 + ' .5-' + q + 'H-.4C-1.4-' + q * .5 + '-1-4 0 0Z', c = y - h;
    return e('cast', x + 3, y, 7, 1) + p('blade2', 'M' + (x - 1.9) + ' ' + y + 'L' + (x - .9) + ' ' + c + 'h1.8L' + (x + 1.9) + ' ' + y + 'Z') + p('blade', 'M' + (x - 1.9) + ' ' + y + 'L' + (x - .9) + ' ' + c + 'h.8L' + (x - .2) + ' ' + y + 'Z') +
      r('blade2', x - 2, c - 1.8, 7, 3.6, 1.6) + spin(x, c, d, at(x, c, 1, p('blade', b) + p('blade', b, 'transform="rotate(120)"') + p('blade', b, 'transform="rotate(240)"') + o('steel', 0, 0, 1.6)));
  }
  function smoke(x, y, d) {
    return each(3, function (i) { return mv('0%{transform:none;opacity:0}15%{opacity:.8}100%{transform:translate(12px,-22px) scale(2.6);opacity:0}', org(x, y) + 'opacity:0;animation-timing-function:ease-out;animation-duration:' + d + 's;animation-delay:-' + d * i / 3 + 's', o('cloud', x, y, 3.4)); });
  }
  function card(x, y, w, h) { return r('ink-line', x + 2.5, y + 2.5, w, h, 5) + r('panel s-ink-line', x, y, w, h, 5, 'stroke-width="1.5"'); }

  function board(x, y, w, h, g) { return l('steel', 2.6, 'M' + (x + 5) + ' ' + (y + h) + 'V' + g + 'M' + (x + w - 5) + ' ' + (y + h) + 'V' + g, 'stroke-linecap="butt"') + card(x, y, w, h); }
  function desk(y) {
    return r('wood2', -20, y, 160, 200) + r('wood', -20, y, 160, 5) + r('shine', -20, y, 160, 1.2) + r('shade', -20, y + 5, 160, 2) +
      l('wood', 1.2, 'M8 ' + (y + 16) + 'h104v26H8zM8 ' + (y + 50) + 'h104v26H8z') + r('amber', 52, y + 26, 16, 2.6, 1.3) + r('amber', 52, y + 60, 16, 2.6, 1.3);
  }
  function laptop(b) {
    return e('cast', 62, 113, 58, 1.8) + r('iron', 7, 36, 106, 70, 4) + r('panel', 11, 40, 98, 61, 1.5) + r('border-strong', 11, 40, 98, 7, 1.5, 'opacity=".6"') +
      l('accent', 2.6, 'M15 43.5h0') + l('accent2', 2.6, 'M19 43.5h0') + l('gold', 2.6, 'M23 43.5h0') + b + r('blade2', 1, 106, 118, 4, 1) + r('steel', 1, 109, 118, 3, 1.5) + r('steel', 50, 106, 20, 1.6, .8);
  }
  function code(rows, from) {
    return rows.map(function (q, i) { return mv(run(from + i * 6, from + 5 + i * 6), org(q[1], 0), r(q[0], q[1], 51 + i * 5.5, q[2], 2.4, 1.2)); }).join('');
  }
  var STAMP = '0%,52%{transform:scale(1.7);opacity:0}58%{transform:scale(.92);opacity:1}62%,90%{transform:none;opacity:1}97%,100%{opacity:0}';
  function coin(x, y) { return r('amber2', x, y, 16, 5, 1.6) + r('amber', x, y, 16, 3.4, 1.4) + l('amber2', 3, 'M' + (x + 2) + ' ' + (y + 1.8) + 'h12', dash('.8 1.4')) + r('shine', x + 1, y + .5, 5, 2.4, 1); }
  function note(x, y) { return r('teal', x, y, 22, 12, 1.5) + r('mint', x + 1.5, y + 1.5, 19, 9, .8, 'opacity=".55"') + o('teal', x + 11, y + 6, 3.2) + l('paper', .9, 'M' + (x + 12) + ' ' + (y + 4.7) + 'q-2.6-1-2.4.4t2.4 1.2t-2.6.6M' + (x + 11) + ' ' + (y + 3.6) + 'v4.8'); }
  function house(x, y, s) {
    return at(x, y, s, e('cast', 4, 0, 27, 1.8) + r('wall', -20, -22, 40, 22) + r('shade', 8, -22, 12, 22) + r('tile2', 9, -41, 5, 12) + p('tile', 'M-25-21L0-41L25-21Z') + l('tile2', 1, 'M-19-26H19M-13-31H13M-7-36H7') +
      r('wood2', -4, -14, 8, 14) + o('amber', 2, -7, .8) + r('win', -16, -16, 8, 8) + r('win', 8, -16, 8, 8) + l('paper', 1.2, 'M-16-12h8m-4-4v8M8-12h8m-4-4v8') + r('wall2', -21, -2, 42, 2));
  }
  function globe(x, y, q, d) {
    var land = p('hill2', 'M6 9L20 5L25 11L18 17L16 22L23 26L24 32L19 42L16 34L15 26L9 19ZM39 9L50 5L54 11L48 16L53 20L56 25L50 37L46 36L44 26L38 22L40 15ZM55 8L76 5L83 11L75 18L70 25L66 18L62 22L57 16ZM72 31L80 29L84 34L78 39L72 36Z'), id = 'ta-g' + x + key;
    return '<clipPath id="' + id + '"><circle cx="' + x + '" cy="' + y + '" r="' + q + '"/></clipPath>' + o('water', x, y, q) + '<g clip-path="url(#' + id + ')">' +
      mv('to{' + T(-88 * q / 22) + '}', 'animation-timing-function:linear;animation-duration:' + d + 's', at(x - q, y - q, q / 22, land + at(88, 0, 1, land))) + '</g>' +
      p('shade', 'M' + x + ' ' + (y - q) + 'A' + q + ' ' + q + ' 0 0 1 ' + x + ' ' + (y + q) + 'A' + q * 1.35 + ' ' + q * 1.35 + ' 0 0 0 ' + x + ' ' + (y - q) + 'Z') + e('shine', x - q * .45, y - q * .5, q * .3, q * .2);
  }
  function person(x, y, s, h, shirt, scarf) {
    return at(x, y, s, p(shirt, 'M-9 ' + h + 'V11Q-9 3-3 2H3Q9 3 9 11V' + h + 'Z') + p('shade', 'M3 2Q9 3 9 11V' + h + 'H5Z') + r('skin', -2, -2, 4, 5) + (scarf ? p(scarf, 'M-6-5C-7-14 7-14 6-5C6 0 8 4 5 6Q0 9-5 6C-8 4-6 0-6-5Z') : '') +
      e('skin', 0, -4, 4.2, 5) + (scarf ? p(scarf, 'M-4.6-4Q-4-9 0-8.6T4.6-4Q6-11 0-11.5T-4.6-4Z') : p('hair', 'M-4.8-4C-6-12 6-12 4.8-4Q4-7 1-7.5Q-3-7-4.8-4Z')) + l('hair', 1, 'M-1.7-4h0M1.7-4h0') + l('copper2', .7, 'M-1.3-1.5q1.3 1 2.6 0'));
  }
  function screen(b) { return e('cast', 62, 120, 26, 2) + p('steel', 'M50 100H70L74 120H46Z') + r('iron', 4, 18, 112, 86, 5) + r('panel', 9, 23, 102, 76, 2) + b; }
  function badge(x, y, w, s, c) { return r('ink-line', x + 2, y + 2, w, 25, 5) + r(c + ' s-ink-line', x, y, w, 25, 5, 'stroke-width="2"') + '<text x="' + (x + w / 2) + '" y="' + (y + 19) + '" fill="#fff" style="font-size:19px">' + s + '</text>'; }
  function shot(x, y, w, h, i) { return r('water2', x, y, w, h, 2) + o('amber', x + w * .78, y + h * .28, h * .13) + p('far2', 'M' + x + ' ' + (y + h * .7) + 'l' + w * .3 + ' ' + -h * .35 + 'l' + w * .25 + ' ' + h * .25 + 'l' + w * .2 + ' ' + -h * .15 + 'l' + w * .25 + ' ' + h * .25 + 'z') + r('grass', x, y + h * .68, w, h * .32) + (i ? o('copper', x + 5 + i * 7, y + h * [.6, .72, .5, .34, .3][i], 4) : ''); }
  function plane(x, y, s) {
    return at(x, y, s, p('blade2', 'M-20-1Q-20-3-17-3H13Q20-3 21 0Q20 2 13 2.5H-14Z') + p('blade', 'M-20-1Q-20-3-17-3H13Q20-3 21 0H-17Z') + p('navy', 'M-20-1L-24-11H-19L-12-3Z') + p('steel', 'M4 1L-9 9H-12L-5 1Z') + r('iron', -4, 3, 6, 2.4, 1.2) +
      l('navy', 1.3, 'M-12-1H12', dash('1.2 1.5')) + p('navy', 'M15-2.5Q18-2 19-1H15Z'));
  }
  function wheel(x, y) { return spin(x, y, 1, o('hair', x, y, 3.4) + o('steel', x, y, 1.7) + l('hair', .7, 'M' + (x - 1.5) + ' ' + y + 'h3m-1.5-1.5v3')); }

  var key, ART = {
    'capacity-expansion-planner': function () {
      var up = function (a, h) { return '0%,' + a + '%{' + T(0, h) + '}' + (a + 12) + '%,90%{transform:none}97%,100%{' + T(0, h) + '}'; };
      var pv = function (x, y) { return p('steel', 'M' + (x + 5) + ' ' + (y + 11) + 'h1.5v4h-1.5zm18 0h1.5v4h-1.5z') + p('navy', 'M' + x + ' ' + (y + 12) + 'l4-12h27l-4 12z') + l('glass', .8, 'M' + (x + 2) + ' ' + (y + 6) + 'h27M' + (x + 7) + ' ' + (y + 12) + 'l4-12m3 12l4-12m3 12l4-12'); };
      return [10, sky(56, 22) + sun(98, 26, 7) + hills(),
        mv('0%,24%{transform:none}36%,93%{' + T(0, 110) + '}100%{transform:none}', T(0, 110),
          smoke(81, 38, 4) + smoke(30, 62, 5) +
          p('wall', 'M12 116Q21 90 17 64H43Q39 90 48 116Z') + p('shade', 'M31 116Q34 90 33 64H43Q39 90 48 116Z') + e('steel', 30, 64, 13, 1.6) +
          r('wall', 77, 40, 8, 76) + r('tile', 77, 43, 8, 6) + r('tile', 77, 55, 8, 6) + r('shade', 82, 40, 3, 76) +
          r('pale', 52, 80, 40, 36) + r('blue', 52, 80, 40, 4) + l('win', 3, 'M56 92h32M56 100h32', dash('4 3')) + r('shade', 78, 80, 14, 36)) +
          mv(up(38, 70), '', turbine(98, 113, 45, 17, 5)) + mv(up(34, 80), '', turbine(66, 114, 58, 22, 6)) + mv(up(30, 96), '', turbine(28, 114, 70, 27, 7.5)),
        p('hill2', 'M-20 122V110Q24 102 60 108T140 106V124Z') + ground(118),
        each(3, function (i) { return mv('0%,' + (52 + i * 3) + '%{transform:scaleY(0)}' + (58 + i * 3) + '%,88%{transform:none}92%,100%{transform:scaleY(0)}', org(0, 135), pv(-6 + i * 31, 120)); }) +
          mv('0%,62%{transform:scaleY(0)}68%,88%{transform:none}92%,100%{transform:scaleY(0)}', org(0, 135), r('paper', 90, 119, 24, 16, 1) + l('paper2', 9, 'M94 127h16', dash('1 2')) + r('shade', 108, 119, 6, 16) + r('teal', 92, 121, 5, 2)) ];
    },

    'ed-uc-simulator': function () {
      var A = [22, 21, 23, 24, 24, 24, 24, 22], B = [0, 0, 8, 14, 14, 14, 14, 9], C = [0, 0, 0, 0, 4, 7, 10, 0];
      var on = function (a, b) { return '0%,' + a + '%{opacity:0}' + (a + 3) + '%,' + b + '%{opacity:1}' + (b + 4) + '%,100%{opacity:0}'; };
      return [9, sky() + hills() + ground(116), smoke(17, 73, 4) + mv(on(16, 88), '', smoke(85, 87, 3.6)) + mv(on(32, 60), '', smoke(108, 97, 3)), board(8, 8, 102, 58, 116) + l('border-strong', .8, 'M15 22H104M15 35H104M15 48H104', 'stroke-dasharray="2 2"') + l('muted', 1.2, 'M15 13V62H104') +
          e('cast', 32, 116, 30, 2) + r('wall', 14, 74, 6, 42) + r('tile', 14, 77, 6, 4) + r('shade', 18, 74, 2, 42) + p('wall2', 'M42 116Q46 102 44 88H58Q56 102 60 116Z') + p('shade', 'M52 116Q53 102 53 88H58Q56 102 60 116Z') +
          r('navy', 22, 92, 19, 24) + l('win', 2.4, 'M25 98h13M25 104h13', dash('2.4 2')) + r('shade', 35, 92, 6, 24) +
          e('cast', 78, 116, 13, 1.6) + r('pale', 66, 100, 16, 16) + r('steel', 83, 88, 4, 28) + r('blue', 66, 100, 16, 3) + r('shade', 77, 100, 5, 16) +
          e('cast', 104, 116, 11, 1.4) + r('amber', 95, 106, 15, 10, 1) + r('steel', 106, 98, 4, 9) + l('shade', 6, 'M97 111.5h8', dash('1 1')),
        mv(FADE, '', each(8, function (i) {
          var x = 19 + i * 10.6, y = 61;
          return mv(run(4 + i * 7, 10 + i * 7, 'scaleY'), org(0, y), r('accent-strong', x, y - A[i], 8, A[i]) + (B[i] ? r('accent', x, y - A[i] - B[i], 8, B[i], 0, 'opacity=".6"') : '') + (C[i] ? r('gold', x, y - A[i] - B[i] - C[i], 8, C[i]) : ''));
        })) + mv(on(16, 88), '', o('mint', 70, 107, 1.9)) + mv(on(32, 60), '', o('teal', 98, 109, 1.5)),
        l('accent2', 1.8, 'M19 38.5H40V30H50.5V23H61.5V19H72V16H82.5V13H92.5V29H103')];
    },

    'loadflow-simulator': function () {
      function tag(x, y, s) { return at(x, y, 1, r('ink-line', 1.5, 1.5, 27, 13, 3) + r('panel s-ink-line', 0, 0, 27, 13, 3, 'stroke-width="1.2"') + t('mono text', 13.5, 9.5, s)); }
      return [6, sky(84, 26) + hills() + block('far2', 100, 114, 14, 50), smoke(7, 61, 4),
        ground(112, 1) + e('cast', 16, 112, 22, 1.8) + r('wall', 4, 62, 6, 50) + r('tile', 4, 65, 6, 5) + r('tile', 4, 75, 6, 5) + r('shade', 8, 62, 2, 50) + r('navy', 10, 86, 13, 26) + l('win', 2.4, 'M12 92h9M12 98h9', dash('2 1.5')) + r('shade', 18, 86, 5, 26) +
          r('steel', 25, 97, 12, 15, 1) + l('iron', 8, 'M27 105h8', dash('1 1')) + l('copper2', 2.4, 'M28 97v-6M34 97v-6', dash('1.2 .7')) + block('blue', 96, 112, 12, 32) + block('navy', 88, 112, 9, 18) + block('pale', 107, 112, 14, 25) +
          tower(56, 112, 1) + l('wood2', 2, 'M88 112V74M82 78H94') + l('copper2', 2, 'M83 77v-3M93 77v-3') +
          l('steel', .9, 'M28 91Q30 79 40 77Q56 88 72 77Q78 81 83 74Q88 79 93 74Q95 79 99 80M34 91Q36 70 43 65Q56 75 69 65Q81 78 93 74M56 46Q20 56-20 52M56 46Q100 56 140 48') + l('muted', 1, 'M28 45V88M93 58V71', 'stroke-dasharray="1.5 2.5"') + tag(4, 32, '1.02') + tag(84, 46, '0.98'),
        each(3, function (i) {
          return mv(along([[28, 91], [30, 84], [34, 79.5], [40, 77], [48, 81], [56, 82.5], [64, 81], [72, 77], [78, 78], [83, 74], [88, 76.5], [93, 74], [99, 80]], 0, 100) + '0%,100%{opacity:0}8%,92%{opacity:1}',
            T(78, 78) + ';animation-timing-function:linear;animation-duration:4.5s;animation-delay:-' + i * 1.5 + 's', o('amber', 0, 0, 4, 'opacity=".25"') + o('amber', 0, 0, 2));
        })];
    },

    'transmission-line-router': function () {
      var river = 'M60-150Q30-60 48-30T54 46M66 82Q84 130 60 160T70 300', way = 'M-20 24Q30 16 60 12T140-6M14 24Q8 70 4 100T20 300';
      var W = [[11, 38, 113, .3], [16, 54, 110, .36], [32, 95, 91, .36], [41, 97, 66, .3]];
      function pin(x, y, c, s) { return e('cast', x + 2, y, 5, 1.6) + p(c, 'M' + x + ' ' + y + 'c-4-7-8-9-8-15a8 8 0 0 1 16 0c0 6-4 8-8 15z') + o('paper', x, y - 15, 5) + t('text', x, y - 12, s, 8); }
      function leg(a, b, x, y, dx, dy) { return mv(run(a, b, 'scale'), org(x, y), l('shade', 3, 'M' + x + ' ' + (y + 2) + 'l' + dx + ' ' + dy) + l('accent-strong', 2.4, 'M' + x + ' ' + y + 'l' + dx + ' ' + dy)); }
      function wood(x, y) { return p('grass2', 'M' + x + ' ' + y + 'q-7-1-5-7q0-6 6-5q3-7 9-3q7-3 8 4q6 2 2 7q0 6-7 4q-6 5-13 0z'); }
      return [8, r('hill', -20, -150, 160, 450) + p('hill2', 'M-20 96Q10 88 20 120T70 150T140 140V300H-20ZM60-150Q60-40 100-20T140 10V-150Z') +
          l('water2', 11, river) + l('water', 8, river) + p('water2', 'M34 58Q32 40 52 38T84 50T82 82T54 88T34 58Z') + p('water', 'M37 58Q36 43 53 41T81 52T79 80T55 85T37 58Z') +
          l('dash', 3.4, way) + l('border-strong', .8, way, 'stroke-dasharray="3 3"') +
          wood(24, 48) + wood(96, 128) + wood(78, -40) + wood(16, 176) + each(4, function (i) { return r(i % 2 ? 'tile' : 'pale', i > 1 ? 108 : 80, 16 + i % 2 * 8, 7, 5, .6); }) +
          l('muted', 1.4, 'M22 116L98 44', 'stroke-dasharray="3 4"'),
        mv(FADE, '', leg(8, 18, 22, 116, 32, -6) + leg(18, 34, 54, 110, 41, -19) + leg(34, 50, 95, 91, 3, -47) + W.map(function (q, i) {
          return mv(pop(q[0]), org(q[1], q[2]), tower(q[1], q[2], q[3])) + (i ? mv(show(q[0] + 4), '', l('iron', .7, [-16, 16].map(function (w) { var b = W[i - 1], x = b[1] + w * b[3], y = b[2] - 35 * b[3], u = q[1] + w * q[3], v = q[2] - 35 * q[3]; return 'M' + x + ' ' + y + 'Q' + (x + u) / 2 + ' ' + ((y + v) / 2 + 5) + ' ' + u + ' ' + v; }).join(''))) : '');
        }).join('')),
        pin(22, 116, 'navy', 'A') + pin(98, 44, 'copper', 'B')];
    },

    'dynamic-line-rating-simulator': function () {
      var hot = '0%,18%,66%,100%{transform:none}38%,46%{transform:scaleY(1.45)}', A = 'M30 77Q60 91 90 77', B = 'M27 65Q60 78 93 65', out = 'M-2 77L-20 82M122 77L140 82M1 65L-20 72M119 65L140 72';
      function wires(c, w) { return mv(hot, org(0, 77), l(c, w, A)) + mv(hot, org(0, 65), l(c, w, B)) + l(c, w, out); }
      function gust(x, y, w) { return mv('0%{' + T(-26) + ';opacity:0}15%{opacity:.9}32%,100%{' + T(34) + ';opacity:0}', 'animation-delay:-' + w + 's', l('dash', 1.8, 'M' + x + ' ' + y + 'h20c5 0 6-6 2-7M' + (x + 6) + ' ' + (y + 4) + 'h20')); }
      return [10, sky(), mv('0%{transform:rotate(-42deg)}88%,100%{transform:rotate(42deg)}', org(60, 150) + 'animation-timing-function:linear', sun(60, 24, 8)),
        cloud(14, 30, .8) + hills() + ground(112) + l('steel', 1, 'M14 46Q60 57 106 46M14 46L-20 52M106 46L140 52') + tower(14, 112, 1) + tower(106, 112, 1) + e('cast', 61, 112, 6, 1) + l('iron', 1.4, 'M60 112V94M60 100h5') + r('paper', 62, 99, 5, 5, .6) + tree(38, 114, .7),
        wires('iron', 1.6) + mv('0%,18%,66%,100%{opacity:0}38%,46%{opacity:1}', '', wires('negative', 1.8)),
        mv('0%,100%{transform:none}50%{transform:scaleX(-1)}', org(60, 0) + 'animation-duration:1s', l('iron', 1, 'M53 94H67') + o('copper', 53, 94, 1.9) + o('iron', 67, 94, 1.9)) + gust(30, 62, 5.8) + gust(38, 78, 5.4) + gust(24, 98, 5)];
    },

    'pscad-scripter': function () {
      var wave = 'M0 9q6-15 12 0' + each(13, function () { return 't12 0'; });
      return [7, sky(20, 14) + desk(112) + laptop(r('bg', 14, 76, 92, 22, 1.5) + l('border-strong', .8, 'M14 87h92M37 76v22M60 76v22M83 76v22')),
        mv(FADE, '', code([['accent', 16, 30], ['accent2', 22, 42], ['accent', 22, 26], ['muted', 16, 34]], 4)) +
          '<svg x="14" y="76" width="92" height="22" viewBox="0 -2 92 22">' + mv('to{' + T(-24) + '}', 'animation-timing-function:linear;animation-duration:2.5s', [['accent', 0], ['gold', -8], ['accent2', -16]].map(function (q) { return at(q[1], 0, 1, l(q[0], 1.6, wave)); }).join('')) + '</svg>',
        mv(STAMP, org(86, 106), '<ellipse cx="85" cy="104" rx="31" ry="10" fill="#FCD419" stroke="#0B1838" stroke-width="1.2"/><g fill="#0B1838">' + t('', 72, 108, 'PS', 11) + t('', 95, 108, 'CAD', 11) + '</g><path d="M80 108v8.5l2-1.8l1.4 3l1.3-.6l-1.3-2.9h2.7z" fill="#fff" stroke="#0B1838" stroke-width=".7"/>')];
    },

    'powerfactory-scripter': function () {
      return [7, sky(74, 14) + desk(112) + laptop(r('border-strong', 60, 47, .8, 54)),
        mv(FADE, '', code([['accent', 16, 26], ['accent2', 21, 32], ['accent', 21, 22], ['muted', 26, 24], ['accent2', 21, 28], ['accent', 16, 20]], 4) +
          mv(run(30, 36), org(84, 0), r('accent-strong', 68, 56, 32, 2.6, 1)) + mv(show(35), '', l('accent', 1.5, 'M84 58v4M84 75v5') + o('s-accent', 84, 65.5, 3.5, 'stroke-width="1.5"') + o('s-accent', 84, 71, 3.5, 'stroke-width="1.5"')) + mv(run(38, 44), org(84, 0), r('accent-strong', 68, 80, 32, 2.6, 1)) + mv(show(45), '', l('accent', 1.5, 'M74 83v6M92 83v6') + p('gold', 'M70.5 88h7l-3.5 5zM88.5 88h7l-3.5 5z'))),
        mv(STAMP, org(94, 104), '<g transform="rotate(-8 94 104)">' + r('cast', 80, 91, 30, 30, 4) + '<rect x="78" y="89" width="30" height="30" rx="4" fill="#0052CC"/>' + t('', 92, 109, 'PF', 17).replace('class=""', 'fill="#fff"') + '<path d="M108 105v10a4 4 0 0 1-4 4h-10z" fill="#E4002B"/></g>')];
    },

    borrowingcapacity: function () {
      return [6, sky(60, 40) + hills() + board(14, 10, 90, 18, 112) + ground(112, 1) + tree(66, 113, .8) + e('cast', 34, 112, 32, 2) +
        r('wall2', 6, 104, 54, 8) + r('wall', 9, 72, 48, 32) + r('iron', 27, 82, 12, 22) + r('wall2', 6, 68, 54, 5) + p('wall', 'M4 68L33 50L62 68Z') + p('shade', 'M33 50L62 68H33Z') + o('amber', 33, 62, 4) + t('paper', 33, 64, '$', 7) +
        [13, 21, 41, 49].map(function (x) { return r('wall', x, 74, 5, 29) + r('shade', x + 3, 74, 2, 29) + r('wall2', x - 1, 73, 7, 2) + r('wall2', x - 1, 102, 7, 2); }).join('') + l('shade', 1, 'M6 108H60') + house(94, 112, .9),
        each(2, function (i) { return pulse(0, 0, 58, -34, 3, -i * 1.5, mv('0%,100%{opacity:0}12%,88%{opacity:1}', 'opacity:0;animation-duration:3s;animation-delay:-' + i * 1.5 + 's', note(24, 78))); }),
        r('border-strong', 20, 16, 78, 6, 3, 'opacity=".6"') + mv('0%{transform:scaleX(0);opacity:1}60%,88%{transform:none;opacity:1}96%,100%{transform:none;opacity:0}', org(20, 0), r('accent', 20, 16, 62, 6, 3)) + l('gold', 2.4, 'M83 13v12')];
    },

    'costofliving-comparator': function () {
      function basket(x) {
        return at(x, 122, .9, e('cast', 2, 0, 18, 1.8) + p('mint', 'M-12-18q-2-10 5-9q5 1 3 9z') + r('paper', -2, -32, 7, 14, 1) + r('blue', -2, -27, 7, 4) + l('amber2', 4, 'M9-18l5-11') + p('copper', 'M-16-18H16L12 0H-12Z') +
          l('copper2', 1.2, 'M-14.5-12H14.5M-13-6H13M-8-17l2 16M0-17v16M8-17l-2 16') + p('s-copper2', 'M-14-19Q0-46 14-19', 'stroke-width="1.6"') + r('copper2', -18, -20, 36, 3.4, 1.5));
      }
      return [8, sky(48, 4) + hills() + ground(104) + block('far', 58, 104, 9, 40) + block('far2', 40, 104, 8, 28) + p('wall', 'M21.5 96L23 48H26L27.5 96Z') + p('shade', 'M25 48H26L27.5 96H25Z') + p('wall2', 'M12 90H37L33 98H16Z') + r('wall', 10, 98, 29, 6) + r('copper2', 21.5, 45, 6, 3, 1) + p('amber', 'M22 45Q20 40 24.5 34Q29 40 27 45Z') +
          block('blue', 68, 104, 14, 48) + p('teal', 'M82 104V62L94 48V104Z') + l('win', 1, 'M83 66l11-9M83 74h11M83 81h11M83 88h11M83 95h11', 'opacity=".5"') + block('navy', 94, 104, 13, 60) + r('copper', 96, 41, 9, 3) + block('pale', 107, 104, 14, 38) +
          desk(122) + basket(21) + basket(79),
        mv(FADE, '', mv(drop(8), '', coin(41, 117)) + each(5, function (i) { return mv(drop(16 + i * 9), '', coin(99, 117 - i * 5)); }))];
    },

    dcasimulator: function () {
      var y = [36, 27, 42, 31, 22];
      return [7, sky() + desk(116) + board(8, 8, 102, 50, 116) + l('border-strong', .8, 'M14 22H104M14 34H104M14 46H104', 'stroke-dasharray="2 2"') +
        each(13, function (i) { var c = [40, 37, 39, 31, 27, 32, 40, 43, 38, 31, 26, 22, 18][i], u = i % 3 ? 'accent' : 'accent2'; return l(u, .9, 'M' + (17 + i * 7) + ' ' + (c - 5) + 'v13') + r(u, 15 + i * 7, c - 2, 4, 7, .6); }) + e('cast', 62, 117, 54, 1.6) +
        each(5, function (i) { return each(i + 1, function (j) { return coin(8 + i * 22, 111 - j * 5); }); }),
        mv('0%,86%{opacity:1}94%,100%{opacity:0}', '', each(5, function (i) {
          var a = 4 + i * 13, x = 8 + i * 22, z = 106 - i * 5;
          return mv(drop(a), '', coin(x, z)) +
            mv(pop(a + 8), org(17 + i * 21, y[i] + 1), o('gold s-panel', 17 + i * 21, y[i] + 1, 3.4, 'stroke-width="1.4"'));
        }))];
    },

    financingvscash: function () {
      function pan(x, b) { return mv(sway(-5), org(x, 40), l('steel', .9, 'M' + x + ' 40L' + (x - 18) + ' 84M' + x + ' 40L' + (x + 18) + ' 84') + b + p('amber2', 'M' + (x - 21) + ' 84H' + (x + 21) + 'Q' + (x + 14) + ' 93 ' + x + ' 93T' + (x - 21) + ' 84Z') + r('amber', x - 21, 83, 42, 2, 1)); }
      return [6, sky(74, 12) + desk(114) + e('cast', 62, 114, 26, 1.8) + p('amber2', 'M42 114Q44 107 56 106H64Q76 107 78 114Z') + r('amber', 57.5, 38, 5, 70, 1) + r('shade', 60.5, 38, 2, 70),
        mv(sway(5), org(60, 38), p('amber', 'M22 40Q40 33 60 34T98 40L97 42Q80 38 60 39T23 42Z') +
          pan(23, r('navy', 9, 66, 28, 18, 2) + r('shine', 9, 66, 12, 18, 2) + r('amber', 12, 71, 6, 4.5, 1) + l('dash', 1.2, 'M12 79.5h13') + o('copper', 30, 79, 2.4) + o('amber', 33, 79, 2.4, 'opacity=".8"')) + pan(97, each(3, function (i) { return r('teal', 83 + i % 2 * 2, 77 - i * 6.5, 26, 6, 1) + l('mint', .7, 'M' + (84 + i % 2 * 2) + ' ' + (80 - i * 6.5) + 'h24') + r('paper', 93 + i % 2 * 2, 77 - i * 6.5, 6, 6) + r('shade', 83 + i % 2 * 2, 81.5 - i * 6.5, 26, 1.5, .7); }) + coin(89, 59))) + o('amber', 60, 37, 4) + o('shine', 59, 36, 1.8)];
    },

    financialfreedom: function () {
      return [9, sky() + sun(94, 18, 8) + p('far', 'M-20 130L6 66L24 88L44 58L72 96L96 62L140 110V130Z') +
        p('hill2', 'M-20 140L14 104L34 96L50 74L62 66L76 42L86 60L98 78L140 124V200H-20Z') + p('shade', 'M76 42L86 60L98 78L140 124V200H92L82 120L70 92L78 66Z') + p('paper', 'M76 42L86 60L82 58L78 65L73 58L67 60L69 54Z') + l('amber', 1.5, 'M4 116L14 106L34 98L50 76L62 68L73 48', 'stroke-dasharray="2.5 3"'),
        mv('0%,100%{transform:none}50%{' + T(16) + '}', '', cloud(84, 82, .9)) + l('iron', 1.6, 'M76 43V22') + mv('0%,100%{transform:none}50%{transform:scaleX(.8) skewY(9deg)}', org(76, 26) + 'animation-duration:1.5s', p('copper', 'M76 22Q84 19 93 25Q84 28 76 32Z') + p('shade', 'M84 21.5Q90 22 93 25Q87 26 83 28.5Z')) +
          mv(along([[-22, 140], [4, 116], [14, 105], [34, 97], [50, 75], [62, 67], [71, 50]], 0, 70) + '92%{' + T(71, 50) + ';opacity:1}97%{' + T(71, 50) + ';opacity:0}98%,100%{' + T(-22, 140) + ';opacity:0}', T(50, 75) + ';animation-timing-function:linear',
            [[0, 'navy'], [-.4, 'iron']].map(function (q) { return mv(sway(24), org(0, -7) + 'animation-duration:.8s;animation-delay:' + q[0] + 's', l(q[1], 2.2, 'M0-7V0')); }).join('') + r('tile', -4.6, -14.5, 4, 7, 1.4) + l('blue', 4, 'M0-13V-9') + l('amber2', .9, 'M4.5-12L6 0') + l('blue', 1.6, 'M.5-12.5L4.5-10') + o('skin', .6, -17.5, 2.3) + p('hair', 'M-1.9-17.5Q-1.5-21 1-20T3-18.5Z')),
        ground(134) + tree(18, 136, 1.1) + tree(106, 138, 1.2)];
    },

    'global-income-tax-calculator': function () {
      function cut(w, b) { return mv('0%,24%{transform:none;opacity:1;animation-timing-function:ease-in}38%,60%{' + T(0, 34) + ';opacity:1}61%{' + T(0, 34) + ';opacity:0}62%{transform:none;opacity:0}74%,100%{transform:none;opacity:1}', 'animation-delay:-' + w + 's', b); }
      return [6, sky(82, 18) + desk(116) + e('cast', 36, 117, 34, 1.6) + e('cast', 96, 117, 18, 1.6) + r('paper', 5, 28, 60, 80, 2) + r('shade', 61, 28, 4, 80) + r('navy', 5, 28, 60, 13, 2) + o('amber', 13, 34.5, 3.4) + l('dash', 1.8, 'M20 33H43M20 37H35') + l('muted', 1.6, 'M11 48H32M11 53H26M46 48H57M49 53H57', 'opacity=".6"') + r('blue', 11, 59, 46, 8, 1.5) + r('teal', 11, 88, 27, 9, 1.5) + r('accent-strong', 11, 73, 27, 8, 1.5),
        cut(0, r('copper', 38.5, 73, 11, 8, 1)) + cut(.3, r('amber', 50, 73, 7, 8, 1)), r('copper', 1, 104, 68, 12, 2) + t('blade', 47, 113, 'TAX', 8) + p('s-amber2', 'M84 64A26 26 0 1 0 114 100', 'stroke-width="2.4"') + r('amber2', 94, 108, 4, 6) + p('amber2', 'M84 116Q86 112 96 112T108 116Z') + '<g transform="rotate(-14 96 84)">' + globe(96, 84, 22, 9) + '</g>'];
    },

    pisahvsgabung: function () {
      function form(x, c) { return r('shade', x + 1.5, 85.5, 26, 32, 1.5) + r('paper', x, 84, 26, 32, 1.5) + r(c, x, 84, 26, 6, 1.5) + l('muted', 1.4, 'M' + (x + 4) + ' 96h12M' + (x + 4) + ' 101h18M' + (x + 4) + ' 106h15', 'opacity=".6"'); }
      function hand(x, d, c) { return l(c, 7, 'M' + (x - d * 11) + ' 115L' + (x - d * 3) + ' 109') + l('shade', 1, 'M' + (x - d * 9) + ' 118.5L' + (x - d * 2) + ' 113') + l('skin', 4.5, 'M' + x + ' 107.5l' + d * 3 + '-1.5'); }
      function near(d) { return '0%,12%,92%,100%{' + T(-d) + '}38%,78%{transform:none}'; }
      return [7, sky(52, 10), mv(near(15), '', person(38, 58, 2.3, 28, 'blue')) + mv(near(-15), '', person(82, 60, 2.2, 28, 'teal', 'tile')), desk(118),
        mv(near(15), '', form(34, 'blue') + hand(34, 1, 'blue')) + mv(near(-15), '', form(60, 'teal') + hand(86, -1, 'teal')) + mv('0%,42%,84%,100%{transform:scale(1.6);opacity:0}48%{transform:scale(.92);opacity:1}52%,76%{transform:none;opacity:1}', org(60, 106), o('paper s-copper', 60, 106, 9, 'stroke-width="2"') + p('copper', 'M60 111.5L54.5 106A3.3 3.3 0 0 1 60 102A3.3 3.3 0 0 1 65.5 106Z'))];
    },

    rentvsownhouse: function () {
      function sign(x, y, b, d) { return mv(sway(5), org(x, y) + 'animation-duration:3s;animation-delay:-' + d + 's', l('iron', .9, 'M' + (x - 6) + ' ' + y + 'v3M' + (x + 6) + ' ' + y + 'v3') + card(x - 10, y + 3, 20, 15) + b); }
      return [8, sky(30, 26) + hills() + ground(112, 1) + block('pale', 74, 112, 34, 82) + r('navy', 72, 28, 38, 4, 1) + r('steel', 94, 22, 7, 6) + r('iron', 86, 100, 10, 12) + r('amber', 83, 97, 16, 3, 1) + house(37, 112, 1.15) + l('iron', 1.6, 'M4 112V42H27M118 112V42H96'),
        sign(16, 42, o('s-gold', 13, 52.5, 2.8, 'stroke-width="1.8"') + l('gold', 1.8, 'M16 52.5h6m-2 0v2.5'), 0) + sign(106, 42, o('gold', 106, 52.5, 5) + t('panel', 106, 55.5, '$', 8), 1.4),
        mv('0%,6%{' + T(-52) + '}94%,100%{' + T(136) + '}', T(34) + ';animation-timing-function:linear', e('cast', 24, 128, 24, 1.6) + r('paper', 2, 106, 28, 18, 1) + r('blue', 2, 113, 28, 4) + r('shade', 26, 106, 4, 18) + p('copper', 'M31 124V110H39L44 117V124Z') + p('glass', 'M34 112H38.5L42 117H34Z') + r('iron', 1, 122, 44, 3) + wheel(10, 125) + wheel(37, 125))];
    },

    superdasp: function () {
      return [8, sky(20, 40), mv('0%{' + T(-30, 40) + ' rotate(-9deg)}70%,100%{' + T(160, 0) + ' rotate(-9deg)}', 'animation-timing-function:linear;transform:translate(74px,20px) rotate(-9deg)', plane(0, 0, 1)),
        desk(114) + e('cast', 38, 114, 28, 1.8) + r('paper2', 14, 56, 44, 58, 9, 'opacity=".55"') + r('copper2', 70, 64, 44, 34, 4) + r('wall2', 73, 67, 38, 30, 2) + l('copper2', 1.4, 'M73 78h38') +
          each(4, function (j) { return each(2, function (i) { return coin(18 + i * 18 + j % 2 * 1.5, 107 - j * 5); }); }) + coin(27, 87),
        pulse(0, 0, 56, -52, 4, 0, mv('0%,8%{opacity:0}16%,100%{opacity:1}', 'opacity:0;animation-duration:4s', o('amber2', 36, 94, 5) + o('amber', 36, 93.5, 4.2) + t('amber2', 36, 96.5, '$', 8))),
        r('shine', 19, 62, 4, 44, 2) + r('glass', 14, 56, 44, 58, 9, 'opacity=".25"') + l('paper2', 3, 'M17 55H55') + e('cast', 94, 114, 24, 1.8) + r('copper', 70, 88, 44, 26, 4) + r('shade', 104, 88, 10, 26, 4) + r('shine', 70, 88, 44, 1.5) + l('copper2', 2.4, 'M80 88V114M104 88V114') + p('s-iron', 'M86 96V101H98V96', 'stroke-width="2.4"')];
    },

    valuateeverything: function () {
      var dots = [[22, 50], [31, 52], [40, 41], [49, 43], [68, 33], [79, 29], [88, 24], [97, 21]];
      return [7, sky() + hills() + ground(112, 1) + board(8, 8, 102, 58, 112) + l('border-strong', .8, 'M15 24H104M15 38H104', 'stroke-dasharray="2 2"') + l('muted', 1.2, 'M15 13V60H104'),
        mv(FADE, '', dots.map(function (q, i) { return mv(pop(3 + i * 3), org(q[0], q[1]), o('accent', q[0], q[1], 2.6)); }).join('') + mv(run(30, 44, 'scale'), org(18, 55), l('accent-strong', 2.2, 'M18 55L102 17')) + mv(pop(48), org(58, 22), l('gold', 1.2, 'M58 22V36', 'stroke-dasharray="2 2"') + o('gold s-panel', 58, 22, 4, 'stroke-width="1.5"'))),
        e('cast', 62, 122, 34, 2.2) + p('blue', 'M28 119V108Q29 104 36 103L46 92Q48 90 52 90H70Q74 90 77 93L85 102Q95 103 97 108V119Z') + p('shade', 'M28 119V112H97V119Z') + p('glass', 'M41 103L49 94H59V103ZM62 94H70Q73 94 75 96L81 103H62Z') + l('shade', 1, 'M60.5 92V118') + r('amber', 94, 107, 3, 4, 1) + r('tile', 28, 107, 3, 4, 1) + r('paper', 64, 106, 5, 1.5, .7) + [42, 82].map(function (x) { return o('hair', x, 119, 7) + o('steel', x, 119, 4) + o('paper2', x, 119, 1.5); }).join(''),
        mv(sway(7), org(67, 107) + 'animation-duration:3s', l('ink-line', .8, 'M67 107V111') + p('gold', 'M59 114l4-5h8l4 5v13H59z') + o('panel', 67, 111.5, 1.3) + t('text-inv', 67, 124, '$', 11))];
    },

    'gantt-chart-maker': function () {
      var bars = [[14, 18, 24], [38, 27, 26], [38, 36, 14], [64, 45, 24]], link = ['M38 22H43V26M41 24L43 26L45 24', 'M64 31H69V44M67 42L69 44L71 42', 'M88 49H93'];
      function red(b) { return mv(show(62), '', b); }
      function trip(f) {
        return '0%,3%{' + f(-32, 27) + '}' + each(3, function (i) { var a = 3 + 19 * i; return (a + 3) + '%{' + f(-32, 0) + '}' + (a + 8) + '%{' + f(0, 0) + '}' + (a + 12) + '%{' + f(0, 27 - 11 * i) + '}' + (a + 15) + '%{' + f(0, 0) + '}' + (i < 2 ? (a + 17) + '%{' + f(-32, 0) + '}' + (a + 19) + '%{' + f(-32, 27) + '}' : '92%{' + f(0, 0) + '}100%{' + f(-32, 27) + '}'); });
      }
      return [12, sky() + hills() + ground(118) + e('cast', 88, 118, 22, 1.8) + board(6, 8, 106, 50, 118) + r('accent', 7, 26, 104, 9, 0, 'opacity=".08"') + r('accent', 7, 44, 104, 9, 0, 'opacity=".08"') + l('border-strong', .8, 'M14 14H104', 'stroke-dasharray="9 2"') +
          r('wall2', 28, 115, 12, 3) + l('amber', 3.4, 'M34 114V66') + l('amber2', .9, 'M32.5 114l3-5l-3-5l3-5l-3-5l3-5l-3-5l3-5l-3-5l3-5') + l('amber', 2, 'M14 70H104M34 63L14 70M34 63L84 70M34 70V63') + r('iron', 13, 70, 9, 7, 1) + r('amber', 35, 71, 7, 6, 1) + r('glass', 38, 72, 4, 3),
        mv(FADE, '', each(3, function (i) {
          var y = 107 - i * 11, a = 3 + 19 * i;
          return mv('0%,' + a + '%{' + T(-32, 11 * i) + '}' + (a + 3) + '%{' + T(-32, 11 * i - 27) + '}' + (a + 8) + '%{' + T(0, 11 * i - 27) + '}' + (a + 12) + '%,100%{transform:none}', '', r('glass', 70, y, 28, 11) + r('shade', 88, y, 10, 11) + l('wall', 2, 'M71 ' + y + 'v11M80 ' + y + 'v11M89 ' + y + 'v11M97 ' + y + 'v11', 'stroke-linecap="butt"') + r('wall2', 69, y, 30, 2));
        })) +
          mv(trip(function (x) { return T(x); }), '', mv(trip(function (x, y) { return 'transform:scaleY(' + (1 + y / 4) + ')'; }), org(0, 71), r('iron', 83.6, 71, .8, 4)) + mv(trip(function (x, y) { return T(0, y); }), '', l('iron', .8, 'M74 80L84 75L94 80')) + r('iron', 81, 69.5, 6, 2.5)),
        mv(FADE, '', bars.map(function (b, i) { return mv(run([3, 22, 22, 41][i], [15, 34, 30, 53][i]), org(b[0], 0), r('accent', b[0], b[1], b[2], 7, 1.6)); }).join('') + link.map(function (d, i) { return mv(show([15, 34, 53][i]), '', l('accent-strong', 1.3, d)); }).join('') + mv(pop(54), org(97, 49), p('accent-strong', 'M97 44.5l4.5 4.5l-4.5 4.5l-4.5-4.5z')) +
          red([0, 1, 3].map(function (i) { return r('negative', bars[i][0], bars[i][1], bars[i][2], 7, 1.6); }).join('') + l('negative', 1.3, link.join('')) + p('negative', 'M97 44.5l4.5 4.5l-4.5 4.5l-4.5-4.5z')))];
    },

    'network-diagram-maker': function () {
      var N = [[24, 58], [60, 32], [60, 86], [97, 58]];
      function pinned(i, a) { var x = N[i][0], y = N[i][1]; return mv(pop(a), org(x, y), o('cast', x + 1.5, y + 2, 11.5) + o('paper', x, y, 11.5) + t('text', x, y + 6, i + 1, 13) + o('copper', x, y - 8, 2.6) + o('shine', x - .7, y - 8.7, 1)); }
      function thread(i, j, a, c) { var A = N[i], B = N[j]; return mv(run(a, a + 9, 'scale'), org(A[0], A[1]), l('shade', 2, 'M' + A[0] + ' ' + (A[1] + 2) + 'L' + B[0] + ' ' + (B[1] + 2)) + l(c, 2, 'M' + A + 'L' + B) + at((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, 1, p(c, 'M4 0L-3-4V4Z', 'transform="rotate(' + (B[1] > A[1] ? 36 : -36) + ')"'))); }
      return [9, sky() + desk(107) + r('steel', 3, 10, 114, 97, 3) + r('blade2', 3, 10, 112, 95, 3) + r('wood', 8, 15, 104, 87) + r('shade', 8, 15, 104, 3),
        mv(FADE, '', thread(0, 1, 9, 'blue') + thread(1, 3, 27, 'blue') + thread(0, 2, 9, 'blue') + thread(2, 3, 27, 'blue') + mv(show(24), '', l('text', 1.4, 'M60 42V75M57.5 71L60 75L62.5 71', 'stroke-dasharray="3 2.5"')) + mv(show(50), '', thread(0, 2, 48, 'negative') + thread(2, 3, 57, 'negative')) + pinned(0, 2) + pinned(1, 18) + pinned(2, 18) + pinned(3, 36))];
    },

    's-curve-generator': function () {
      var way = [[24, 98], [33, 96], [42, 89], [51, 80], [60, 74]].map(function (q, i) { return (i ? 8 + i * 11 : '0%,8') + '%{' + T(q[0], q[1]) + ';animation-timing-function:linear}'; }).join('');
      return [9, sky(88, 12) + desk(120) + e('cast', 50, 121, 46, 1.8) + r('copper2', 6, 20, 86, 101, 4) + r('copper', 6, 20, 84, 101, 4) + r('paper', 12, 28, 74, 88, 1) + l('gold', 2.6, 'M24 98Q34 98 42 89T60 74'),
        mv('0%,8%{transform:none}52%,90%{transform:scaleX(0)}97%,100%{transform:none}', org(63, 0) + 'animation-timing-function:linear;transform:scaleX(0)', r('paper', 21, 68, 42, 34)),
        l('border-strong', .7, 'M22 52H80M22 68H80M22 84H80M36 38V100M50 38V100M64 38V100M78 38V100', 'opacity=".8"') + l('muted', 1.4, 'M22 38V100H82') + l('accent', 2.6, 'M24 98C50 98 52 44 80 42') + r('steel', 36, 16, 26, 9, 2) + r('blade2', 42, 12, 14, 7, 3) + o('iron', 49, 15.5, 1.6),
        mv('0%,56%{transform:scaleY(0)}62%,88%{transform:none;opacity:1}95%,100%{transform:none;opacity:0}', org(0, 100), l('muted', 1.2, 'M60 40V100', 'stroke-dasharray="2.5 2.5"') + l('negative', 1.8, 'M67 58V73M65 58H69M65 73H69')) +
          mv(way + '62%,90%{' + T(12, 117) + ' rotate(54deg)}98%,100%{' + T(24, 98) + '}', T(12, 117) + ' rotate(54deg)', p('amber', 'M4-9L20-34L26-30L10-5Z') + p('amber2', 'M7.5-7L23.5-32L26-30L10-5Z') + p('skin', 'M0 0L4-9L10-5Z') + p('hair', 'M0 0L1.5-3.5L3.8-2Z') + p('tile', 'M20-34L22-37Q26-37 28-33L26-30Z')) +
          e('cast', 99, 121, 20, 1.8) + p('amber', 'M84 118Q83 99 99 98Q115 99 114 118Z') + p('shade', 'M103 98.5Q115 101 114 118H107Q108 104 103 98.5Z') + r('amber2', 80, 117, 38, 4, 2) + r('amber2', 96, 96, 6, 21, 2)];
    },

    'swimlane-diagram-maker': function () {
      function step(a, x, y, w) { return mv(pop(a), org(x + 13, y + 9), r('cast', x + 2, y + 3, 26, 18, 3) + r('paper', x, y, 26, 18, 3) + r(w, x, y, 5, 18, 2) + l('muted', 1.6, 'M' + (x + 9) + ' ' + (y + 6.5) + 'h12M' + (x + 9) + ' ' + (y + 11.5) + 'h8')); }
      function hand(a, d) { return mv(show(a), '', l('shade', 2.4, d, 'transform="translate(1 2)"') + l('blade', 2.2, d)); }
      return [9, r('wall2', -20, -150, 160, 450) + l('wall', 1.2, each(32, function (i) { return 'M-20 ' + (-150 + i * 14) + 'H140'; })) + r('water2', 15, 4, 130, 124) + r('water', 18, 7, 130, 118) +
        l('water2', 1.4, 'M84 14q3-2.5 6 0t6 0M96 60q3-2.5 6 0t6 0M24 76q3-2.5 6 0t6 0M54 118q3-2.5 6 0t6 0') + [46, 86].map(function (y) { return l('shade', 3, 'M18 ' + (y + 2) + 'H140') + l('paper', 3, 'M18 ' + y + 'H140') + l('tile', 3, 'M18 ' + y + 'H140', dash('5 5')); }).join('') +
        ['blue', 'teal', 'copper'].map(function (c, i) { var y = 18 + i * 40; return r('cast', 2, y + 1, 13, 18, 2) + r(c, 0, y - 1, 13, 18, 2) + t('blade', 6.5, y + 12, i + 1, 11); }).join(''),
        mv('0%{' + T(38) + ';opacity:0}5%{opacity:1}100%{' + T(150) + ';opacity:1}', T(40) + ';animation-timing-function:linear', l('water2', 1.6, 'M-22 113h-6M-21 119h-8') + l('skin', 2.2, 'M-10 114.5H-19M-10 117.5H-17') + l('navy', 5, 'M-10 116h2') + l('skin', 5, 'M-5 116H0') + mv('0%,100%{transform:none}50%{transform:scaleY(-1)}', org(0, 116) + 'animation-duration:1.2s', l('skin', 2.2, 'M0 114L5 110.5L11 112M-1 118L-7 121')) + o('copper', 5, 116, 3)),
        mv(FADE, '', hand(14, 'M50 29H62V53M59 50L62 53L65 50') + hand(28, 'M75 66H88V91M85 88L88 91L91 88') + hand(42, 'M100 106H107V41M104 44L107 41L110 44') + step(4, 24, 20, 'blue') + step(18, 49, 57, 'teal') + mv(pop(32), org(88, 106), p('cast', 'M90 95L104 109L90 123L76 109Z') + p('paper', 'M88 93L101 106L88 119L75 106Z') + l('copper', 2.4, 'M83.5 106l3.5 3.5l6-7')) + step(46, 90, 20, 'blue'))];
    },

    'organisation-chart-maker': function () {
      function who(a, x, y, c, scarf) { return mv(pop(a), org(x + 16, y + 16), card(x, y, 32, 32) + r(c, x + 1, y + 1, 30, 21, 4, 'opacity=".25"') + person(x + 16, y + 14, .9, 9, c, scarf) + l('muted', 1.8, 'M' + (x + 9) + ' ' + (y + 27) + 'h14')); }
      function line(a, b, x, y, dx, dy) { return mv(run(a, b, dx ? 'scaleX' : 'scaleY'), org(x, y), l('ink-line', 1.6, 'M' + x + ' ' + y + 'l' + dx + ' ' + dy)); }
      return [9, sky(92, 8) + hills() + ground(122),
        mv(FADE, '', line(10, 14, 60, 40, 0, 12) + line(14, 20, 60, 51, -38, 0) + line(14, 20, 60, 51, 38, 0) + [22, 60, 98].map(function (x) { return line(20, 23, x, 51, 0, 10); }).join('') + line(34, 38, 22, 90, 0, 16) + line(42, 46, 60, 90, 0, 16) + mv(show(56), '', l('ink-line', 1.6, 'M98 95V118H79', 'stroke-dasharray="3 3"')) +
          who(3, 44, 6, 'blue') + who(22, 6, 58, 'teal', 'copper') + who(25, 44, 58, 'navy') + who(28, 82, 58, 'copper') + who(37, 6, 102, 'teal') + who(45, 44, 102, 'navy', 'mint'))];
    },

    canvasbuilder: function () {
      return [1, sky() + desk(110) + card(4, 18, 110, 90) + l('border-strong', 1.8, 'M26 19V82M48 19V82M70 19V82M92 19V82M5 82H113M26 50H48M70 50H92M59 82V107') +
        [[8, 30, 'amber'], [30, 26, 'mint'], [30, 58, 'blue'], [52, 38, 'copper'], [74, 26, 'blue'], [96, 44, 'amber'], [74, 58, 'mint'], [22, 87, 'copper'], [78, 87, 'amber']].map(function (q) { return r('cast', q[0] + 1.5, q[1] + 2, 15, 15, 1) + r(q[2], q[0], q[1], 15, 15, 1) + p('shade', 'M' + (q[0] + 15) + ' ' + (q[1] + 10) + 'v5h-5z'); }).join('')];
    },

    graphvisualiser: function () {
      return [1, sky() + desk(120) + screen(l('border-strong', 1.2, 'M20 44H104M20 60H104M20 76H104') + [[22, 26], [39, 42], [56, 34], [73, 54], [90, 46]].map(function (b, i) { return r(['accent', 'accent2', 'accent', 'gold', 'accent'][i], b[0], 92 - b[1], 12, b[1], 2) + r('shade', b[0] + 8, 92 - b[1], 4, b[1]) }).join('') + l('muted', 2, 'M16 32V92H108') + l('ink-line', 2.4, 'M28 56L45 42L62 50L79 32L96 38'))];
    },

    jsonvisualiser: function () {
      return [1, sky() + desk(120) + screen(l('muted', 2, 'M60 46V56M30 66V56H90V66M30 80V86M90 80V86M18 86H42M78 86H102') + r('accent', 42, 30, 36, 17, 5) + t('mono text-inv', 60, 42.5, '{ }', 13).replace('font-size', 'font-weight:700;font-size') + r('accent2', 17, 65, 26, 13, 4) + r('gold', 77, 65, 26, 13, 4) + [13, 37, 73, 97].map(function (x, i) { return r(i % 2 ? 'accent-strong' : 'accent', x, 85, 11, 8, 2.5); }).join(''))];
    },

    'online-3d-viewer': function () {
      function at3(x, y, z) { return (60 + (x - y) * .87).toFixed(1) + ' ' + (78 + (x + y) / 2 - z).toFixed(1); }
      function box(x, y, z, w, d, h) {
        var f = function (c, a) { return p(c, 'M' + a.map(function (q) { return at3(q[0], q[1], q[2]); }).join('L') + 'Z'); }, X = x + w, Y = y + d, Z = z + h;
        return f('pale', [[x, y, Z], [X, y, Z], [X, Y, Z], [x, Y, Z]]) + f('blue', [[x, Y, z], [X, Y, z], [X, Y, Z], [x, Y, Z]]) + f('navy', [[X, y, z], [X, Y, z], [X, Y, Z], [X, y, Z]]);
      }
      return [1, sky(4, 6) + e('cast', 62, 90, 58, 36) + box(-54, -54, -5, 108, 108, 5) + l('paper', 1.2, each(7, function (i) { var k = i * 18 - 54; return 'M' + at3(k, -54, 0) + 'L' + at3(k, 54, 0) + 'M' + at3(-54, k, 0) + 'L' + at3(54, k, 0); }), 'opacity=".5"') +
        e('shade', 60, 92, 46, 24) + box(-28, -28, 0, 56, 56, 12) + box(-28, -28, 12, 14, 56, 40) + r('blue', 58, 64, 26, 14) + e('blue', 71, 78, 13, 7.5) + p('shade', 'M71 85.5A13 7.5 0 0 0 84 78V64H71Z') + e('pale', 71, 64, 13, 7.5) + e('navy', 71, 64, 6.5, 3.7)];
    },

    sankeycreator: function () {
      return [1, sky() + desk(112) + card(4, 16, 110, 94) + '<g opacity=".5">' + p('accent', 'M20 38C40 38 40 26 58 26V56C40 56 40 68 20 68ZM64 26C82 26 82 24 98 24V42C82 42 82 44 64 44Z') + p('accent2', 'M20 68C40 68 40 76 58 76V98C40 98 40 90 20 90ZM64 86C82 86 82 90 98 90V102C82 102 82 98 64 98Z') + p('gold', 'M64 44C82 44 82 52 98 52V64C82 64 82 56 64 56ZM64 76C82 76 82 64 98 64V74C82 74 82 86 64 86Z') + '</g>' +
        r('accent-strong', 13, 38, 8, 52, 2) + r('accent', 57, 26, 8, 30, 2) + r('accent2', 57, 76, 8, 22, 2) + r('accent', 97, 24, 8, 18, 2) + r('gold', 97, 52, 8, 22, 2) + r('accent2', 97, 90, 8, 12, 2)];
    },

    'epub-to-pdf-md': function () {
      var page = 'M60 34C48 24 26 22 8 27V88C26 83 48 85 60 94Z', rows = 'M17 40C28 38 40 39 50 44M17 52C28 50 40 51 50 56M17 64C28 62 40 63 50 68';
      function side(a) { return '<g' + a + '>' + p('navy', 'M60 38L4 32V94Q30 88 60 99Z') + p('paper2', 'M60 36C48 27 26 25 6 30V91C26 86 48 88 60 97Z') + p('paper', page) + l('muted', 2.4, rows, 'opacity=".6"') + p('shade', 'M60 34C56 30 52 28 48 27V87C53 88 57 91 60 94Z', 'opacity=".5"') + '</g>'; }
      return [1, sky() + desk(99) + side('') + side(' transform="matrix(-1 0 0 1 120 0)"') + badge(5, 98, 53, 'PDF', 'copper') + badge(63, 98, 50, 'MD', 'teal')];
    },

    mdtopdf: function () {
      function sheet(x, y, b) { return r('cast', x + 3, y + 3, 62, 82, 2) + p('paper', 'M' + x + ' ' + y + 'h46l16 16v66h-62z') + p('paper2', 'M' + (x + 46) + ' ' + y + 'v16h16z') + b; }
      return [1, sky() + desk(120) + sheet(6, 34, l('accent2', 3.2, 'M20 45L17 61M28 45L25 61M14 50H31M13 56H30') + l('muted', 3, 'M14 72h40M14 82h34M14 92h40', 'opacity=".6"')) + sheet(50, 38, l('accent-strong', 5, 'M60 54H84') + l('muted', 3, 'M60 66h42M60 75h36M60 84h42', 'opacity=".6"') + r('mint', 60, 92, 18, 16, 1.5) + p('teal', 'M60 108l6-9l4 5l3-3l5 7z')) + badge(62, 104, 53, 'PDF', 'copper')];
    },

    'video-trimmer-captioner': function () {
      return [1, sky() + desk(114) + r('steel', 36, 68, 22, 12) + r('iron', 6, 12, 82, 58, 5) + shot(10, 16, 74, 50) + r('cast', 24, 54, 46, 8, 3) + l('blade', 2.4, 'M30 58H64') + o('blade', 47, 40, 9) + p('navy', 'M44 35L52 40L44 45Z') +
        r('iron', 2, 78, 116, 36, 4) + r('blue', 7, 84, 46, 14, 3) + r('amber', 58, 84, 26, 14, 3) + r('teal', 89, 84, 24, 14, 3) + l('dash', 2.4, 'M8 106H50M60 106H80M91 106H110') + l('blade', 2.6, 'M30 80V112') + p('blade', 'M24 76H36V80L30 86L24 80Z') +
        l('blade2', 5, 'M94 40L79 86') + l('steel', 5, 'M79 40L94 86') + o('iron', 86.5, 62, 2.4) + o('s-copper', 98, 31, 8, 'stroke-width="5"') + o('s-copper', 75, 31, 8, 'stroke-width="5"')];
    },

    videotogif: function () {
      return [1, sky() + desk(120) + r('cast', -6, 34, 132, 66) + r('hair', -6, 30, 132, 66) + l('dash', 6, 'M-4 37H126M-4 89H126', dash('6 6')) + shot(-28, 45, 40, 36, 1) + shot(16, 45, 40, 36, 2) + shot(60, 45, 40, 36, 3) + shot(104, 45, 40, 36, 4) + badge(58, 88, 54, 'GIF', 'copper')];
    },

    eggprice: function () {
      return [1, sky() + desk(118) + e('cast', 58, 118, 54, 2.5) + r('steel', 6, 58, 98, 44, 5) + r('shade', 6, 58, 98, 44, 5) + [22, 55, 88].map(function (x, i) { return p(i % 2 ? 'blade' : 'skin', 'M' + (x - 14) + ' 88C' + (x - 15) + ' 62 ' + (x - 7) + ' 48 ' + x + ' 48S' + (x + 15) + ' 62 ' + (x + 14) + ' 88Z') + p('shade', 'M' + x + ' 48Q' + (x + 15) + ' 54 ' + (x + 14) + ' 88H' + (x + 5) + 'Q' + (x + 10) + ' 62 ' + x + ' 48Z') + e('shine', x - 5, 62, 3, 6); }).join('') +
        p('steel', 'M2 82Q10 82 14 90T30 90Q36 80 41 82T52 92T66 90Q70 80 76 82T86 92T100 88L108 82L102 118H8Z') + l('shade', 2, 'M38 92V117') + p('gold', 'M66 92l8-9h12l8 9v24H66z') + o('panel', 80, 89, 2.4) + t('text-inv', 80, 113, '$', 22)];
    },

    randompicker: function () {
      var c = ['blue', 'amber', 'teal', 'paper', 'copper', 'navy', 'mint', 'pale'];
      return [1, sky() + desk(120) + e('cast', 62, 121, 38, 2.5) + p('iron', 'M56 2H64V60H68L86 120H76L60 74L44 120H34L52 60H56Z') + o('cast', 62, 65, 49) + o('navy', 60, 62, 49) + c.map(function (k, i) { return p(k, 'M60 62V19A43 43 0 0 1 90.4 31.6Z', 'transform="rotate(' + i * 45 + ' 60 62)"') + o('amber', 60, 16, 2.2, 'transform="rotate(' + (i * 45 + 22) + ' 60 62)"'); }).join('') + o('paper', 60, 62, 9) + o('steel', 60, 62, 4) + p('tile', 'M50 4H70L60 26Z')];
    },

    worldclock: function () {
      function clock(x, c, h, m) { return l('iron', 4, 'M' + (x - 11) + ' 113l-3 5M' + (x + 11) + ' 113l3 5M' + x + ' 82v-4') + o(c, x, 100, 19) + o('paper', x, 100, 15) + l('text', 2.6, 'M' + x + ' 100l' + h) + l('text', 1.8, 'M' + x + ' 100l' + m) + o('tile', x, 100, 1.8); }
      return [1, sky() + desk(120) + e('cast', 62, 120, 58, 2) + p('amber2', 'M40 120Q44 111 57 111V90H63V111Q76 111 80 120Z') + globe(60, 54, 40, 9) + clock(21, 'copper', '-6-6', '0-11') + clock(99, 'teal', '0-8', '9 4')];
    }
  };

  function draw(panel) {
    key = panel.getAttribute('data-anim');
    if (!Object.prototype.hasOwnProperty.call(ART, key) || panel.firstElementChild) return;
    var art = ART[key](), html = '';
    for (var i = 1; i < art.length; i++) {
      html += '<svg class="ta" style="--d:' + art[0] + 's" viewBox="0 0 120 148" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + art[i] + '</svg>';
    }
    if (fresh.length) style.appendChild(document.createTextNode(fresh.join('')));
    fresh = [];
    panel.innerHTML = html;
  }

  var style;
  function init() {
    var panels = document.querySelectorAll('.tool-anim[data-anim]'), i;
    if (!panels.length || style) return;
    style = document.createElement('style');
    style.id = 'home-anim-style';
    style.textContent = css();
    document.head.appendChild(style);

    if (!('IntersectionObserver' in window)) {
      for (i = 0; i < panels.length; i++) { draw(panels[i]); panels[i].classList.add('is-playing'); }
      return;
    }
    var near = new IntersectionObserver(function (seen) {
      seen.forEach(function (s) { if (s.isIntersecting) { near.unobserve(s.target); draw(s.target); } });
    }, { rootMargin: '400px 0px' });
    var play = new IntersectionObserver(function (seen) {
      seen.forEach(function (s) { s.target.classList.toggle('is-playing', s.isIntersecting); });
    });
    for (i = 0; i < panels.length; i++) { near.observe(panels[i]); play.observe(panels[i]); }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
