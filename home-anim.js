/* home-anim.js: the small looping drawing at the left of each tool card on the home page.
 *
 * The page marks a panel with <div class="tool-anim" data-anim="KEY" aria-hidden="true"></div>;
 * this script fills it with an inline <svg viewBox="0 0 120 120"> drawn for that key.
 * A key with no drawing leaves the panel empty.
 *
 * Adding a tool: one entry in ART (the SVG markup inside the <svg>) and one block in CSS.
 * In a CSS block "&" stands for ".ta-KEY " (descendant), so every rule stays scoped to its drawing;
 * "&{--d:6s}" sets the single loop length every element of that drawing shares.
 * Rules: CSS keyframes on transform / opacity only (so the browser can run them off the main thread),
 * choreography by keyframe percentages or negative delays only, page colour tokens only,
 * and the un-animated markup must be the drawing's best still frame (reduced motion shows it).
 * Full brief: .claude/agents/tool-animator.md
 */
(function () {
  'use strict';

  // Shared look for the family. Paint: .w white outlined blue; .t the thin 2.5 stroke; s* stroke, f* fill:
  // b accent, B accent-strong, m accent2 (mint), g gold, R negative (red: a critical path), q border-strong, w panel,
  // r accent3 (red: brand marks only).
  // Pivots (fill-box): .oc centre, .ob bottom centre, .ol left middle, .ot top centre.
  var BASE =
    '.tool-anim svg{display:block;width:100%;height:100%;overflow:visible}' +
    '.ta *{animation-duration:var(--d);animation-timing-function:ease-in-out;animation-iteration-count:infinite}' +
    '.ta .w{fill:var(--panel);stroke:var(--accent)}.ta .t{stroke-width:2.5px}' +
    '.ta .sb{stroke:var(--accent)}.ta .sB{stroke:var(--accent-strong)}.ta .sm{stroke:var(--accent2)}' +
    '.ta .sR{stroke:var(--negative)}.ta .sg{stroke:var(--gold)}.ta .sq{stroke:var(--border-strong)}.ta .sw{stroke:var(--panel)}' +
    '.ta .fb{fill:var(--accent)}.ta .fB{fill:var(--accent-strong)}.ta .fm{fill:var(--accent2)}' +
    '.ta .fR{fill:var(--negative)}.ta .fg{fill:var(--gold)}.ta .fw{fill:var(--panel)}.ta .fr{fill:var(--accent3)}' +
    ".ta text{stroke:none;font-family:'DM Sans',system-ui,sans-serif;font-weight:800;text-anchor:middle}" +
    ".ta .mono{font-family:'DM Mono',ui-monospace,monospace;font-weight:500}" +
    '.ta .oc,.ta .ob,.ta .ol,.ta .ot{transform-box:fill-box;transform-origin:50% 50%}' +
    '.ta .ob{transform-origin:50% 100%}.ta .ol{transform-origin:0 50%}.ta .ot{transform-origin:50% 0}' +
    '.tool-anim:not(.is-playing) *{animation-play-state:paused!important}' +
    '@media (prefers-reduced-motion:reduce){.ta *{animation:none!important}}';

  // A suspension lattice tower centred on x = cx, footing at y 104, peak at 38: tapered legs to a waist,
  // cross-laced panels, two crossarms with their bottom chords, and glass insulator strings (mint, dashed into discs).
  function TOWER(cx) {
    return '<g transform="translate(' + cx + ' 0)">' +
      '<path class="sB" stroke-width="2.2" d="M-11 104L-4 64L-3.4 46L0 38L3.4 46L4 64L11 104"/>' +
      '<path class="sb" stroke-width="1.3" d="M-8.9 92H8.9M-6.8 80H6.8M-5 70H5M-3.7 55H3.7M-3.4 46H3.4' +
        'M-11 104L8.9 92M11 104L-8.9 92M-8.9 92L6.8 80M8.9 92L-6.8 80M-6.8 80L5 70M6.8 80L-5 70M-5 70L4 64M5 70L-4 64' +
        'M-4 64L3.7 55M4 64L-3.7 55M-3.7 55L3.4 46M3.7 55L-3.4 46"/>' +
      '<path class="sB" stroke-width="1.6" d="M-17 62H17M-17 62L-4 66.5M17 62L4 66.5M-14 50H14M-14 50L-3.6 53.5M14 50L3.6 53.5"/>' +
      '<path class="sb" stroke-width="1.1" d="M-12.5 62L-9.5 64.3M12.5 62L9.5 64.3M-9.5 50L-7.2 51.8M9.5 50L7.2 51.8"/>' +
      '<path class="sm" stroke-width="2.6" stroke-linecap="butt" stroke-dasharray="1.4 .9" d="M-16 62.5V69M16 62.5V69M-13 50.5V57M13 50.5V57"/>' +
      '</g>';
  }

  var ART = {
    // One band splits in two, then three, drawing in left to right.
    sankeycreator:
      '<g class="s1 ol" fill-opacity=".45"><path class="fb" d="M18 40C37 40 37 26 56 26V54C37 54 37 68 18 68Z"/>' +
        '<path class="fm" d="M18 68C37 68 37 74 56 74V94C37 94 37 88 18 88Z"/>' +
        '<rect class="fb" x="56" y="26" width="6" height="28" rx="2" fill-opacity="1"/>' +
        '<rect class="fm" x="56" y="74" width="6" height="20" rx="2" fill-opacity="1"/></g>' +
      '<g class="s2 ol" fill-opacity=".45"><path class="fb" d="M62 26C81 26 81 18 100 18V34C81 34 81 42 62 42Z"/>' +
        '<path class="fg" d="M62 42C81 42 81 52 100 52V64C81 64 81 54 62 54Z"/>' +
        '<path class="fg" d="M62 74C81 74 81 64 100 64V72C81 72 81 82 62 82Z"/>' +
        '<path class="fm" d="M62 82C81 82 81 88 100 88V100C81 100 81 94 62 94Z"/>' +
        '<g fill-opacity="1"><rect class="fb" x="100" y="18" width="6" height="16" rx="2"/>' +
        '<rect class="fg" x="100" y="52" width="6" height="20" rx="2"/>' +
        '<rect class="fm" x="100" y="88" width="6" height="12" rx="2"/></g></g>' +
      '<rect class="fB" x="12" y="40" width="6" height="48" rx="2"/>',

    // Five bars bouncing out of phase.
    graphvisualiser:
      '<rect class="b ob fb" x="26" y="61" width="11" height="36" rx="2.5"/>' +
      '<rect class="b ob fm" x="42" y="41" width="11" height="56" rx="2.5" style="animation-delay:-1.6s"/>' +
      '<rect class="b ob fb" x="58" y="69" width="11" height="28" rx="2.5" style="animation-delay:-.8s"/>' +
      '<rect class="b ob fg" x="74" y="33" width="11" height="64" rx="2.5" style="animation-delay:-2.6s"/>' +
      '<rect class="b ob fb" x="90" y="51" width="11" height="46" rx="2.5" style="animation-delay:-3.3s"/>' +
      '<path class="sq" d="M18 22V98H106"/>',

    // A business model canvas; sticky notes pop into the cells, then clear.
    canvasbuilder:
      '<rect class="w" x="12" y="22" width="96" height="76" rx="4"/>' +
      '<path class="sq t" d="M31 23V76M50 23V76M70 23V76M89 23V76M13 76H107M31 49H50M70 49H89M60 76V97"/>' +
      '<rect class="nt oc fg" x="15.5" y="43" width="12" height="12" rx="2"/>' +
      '<rect class="nt oc fm" x="34.5" y="29.5" width="12" height="12" rx="2" style="animation-delay:-6.6s"/>' +
      '<rect class="nt oc fb" x="54" y="43" width="12" height="12" rx="2" style="animation-delay:-6.2s"/>' +
      '<rect class="nt oc fg" x="73.5" y="56.5" width="12" height="12" rx="2" style="animation-delay:-5.8s"/>' +
      '<rect class="nt oc fm" x="92.5" y="43" width="12" height="12" rx="2" style="animation-delay:-5.4s"/>' +
      '<rect class="nt oc fb" x="78" y="81" width="12" height="12" rx="2" style="animation-delay:-5s"/>',

    // A prize wheel spins, eases out and lands; colours repeat every 180deg so the loop is seamless.
    randompicker:
      '<g class="wh oc"><path class="fb sw" d="M60 66L43 36.6A34 34 0 0 1 77 36.6Z"/>' +
        '<path class="fm sw" d="M60 66L77 36.6A34 34 0 0 1 94 66Z"/>' +
        '<path class="fg sw" d="M60 66L94 66A34 34 0 0 1 77 95.4Z"/>' +
        '<path class="fb sw" d="M60 66L77 95.4A34 34 0 0 1 43 95.4Z"/>' +
        '<path class="fm sw" d="M60 66L43 95.4A34 34 0 0 1 26 66Z"/>' +
        '<path class="fg sw" d="M60 66L26 66A34 34 0 0 1 43 36.6Z"/>' +
        '<circle class="sb" cx="60" cy="66" r="34" stroke-width="3.5"/></g>' +
      '<circle class="w" cx="60" cy="66" r="5.5"/><path class="pt ot fB sB" d="M52 20H68L60 35Z"/>',

    // A seesaw with a house on one side and an apartment block on the other.
    rentvsownhouse:
      '<path class="sq" d="M34 100H86"/><path class="w" d="M60 80L50 98H70Z"/><g class="bm">' +
        '<rect class="w" x="19" y="56" width="28" height="20" rx="2"/>' +
        '<path class="fm sm" d="M15 57L33 40L51 57Z"/>' +
        '<rect class="fb" x="24" y="64" width="7" height="12" rx="1.5"/>' +
        '<rect class="sb t" x="36" y="61" width="6" height="6" rx="1"/>' +
        '<rect class="w" x="76" y="32" width="25" height="44" rx="2"/>' +
        '<path class="sm" stroke-width="5" stroke-linecap="butt" d="M80 41h6m5 0h6M80 51h6m5 0h6M80 61h6"/>' +
        '<rect class="fb" x="91" y="64" width="6" height="12" rx="1.5"/>' +
        '<path class="sB" stroke-width="3.5" d="M14 78H106"/></g>',

    // A turning globe; $, $$ and $$$ tags pop up at different spots in turn.
    'costofliving-comparator':
      '<circle class="w" cx="60" cy="64" r="34"/>' +
      '<path class="sb t" stroke-opacity=".35" d="M27 64H93M32 47Q60 52 88 47M32 81Q60 86 88 81"/>' +
      '<g class="sb" stroke-width="2" stroke-opacity=".6"><path class="mr ol" d="M60 30A17 34 0 0 1 60 98"/>' +
      '<path class="mr m2 ol" d="M60 30A17 34 0 0 1 60 98" style="animation-delay:-2s"/>' +
      '<path class="mr m3 ol" d="M60 30A17 34 0 0 1 60 98" style="animation-delay:-4s"/></g>' +
      '<g class="tg ob"><circle class="fg" cx="40" cy="51" r="3"/><rect class="fg" x="31" y="29" width="18" height="14" rx="4"/>' +
        '<path class="fg" d="M36.5 42L40 47L43.5 42Z"/><text class="fw" x="40" y="40" font-size="11">$</text></g>' +
      '<g class="tg ob" style="animation-delay:-4s"><circle class="fg" cx="84" cy="66" r="3"/><rect class="fg" x="72" y="44" width="24" height="14" rx="4"/>' +
        '<path class="fg" d="M80.5 57L84 62L87.5 57Z"/><text class="fw" x="84" y="55" font-size="11">$$</text></g>' +
      '<g class="tg ob" style="animation-delay:-2s"><circle class="fg" cx="54" cy="91" r="3"/><rect class="fg" x="39" y="69" width="30" height="14" rx="4"/>' +
        '<path class="fg" d="M50.5 82L54 87L57.5 82Z"/><text class="fw" x="54" y="80" font-size="11">$$$</text></g>',

    // A payslip: the gross bar, then tax (gold) and contributions (mint) fall away, leaving the
    // take-home; the globe beside it turns, one payslip for each country.
    'global-income-tax-calculator':
      '<rect class="w" x="18" y="26" width="70" height="80" rx="5"/>' +
      '<path class="sq t" d="M28 38H58M28 94H50"/>' +
      '<rect class="fb" x="28" y="48" width="50" height="9" rx="2"/>' +
      '<rect class="fB" x="28" y="66" width="28" height="9" rx="2"/>' +
      '<rect class="tx ot fg" x="56" y="66" width="13" height="9" rx="2"/>' +
      '<rect class="tx ot fm" x="69" y="66" width="9" height="9" rx="2" style="animation-delay:-.35s"/>' +
      '<path class="sb" stroke-width="2" d="M28 84H56"/>' +
      '<circle class="w" cx="88" cy="36" r="16"/>' +
      '<path class="sb" stroke-width="2" stroke-opacity=".45" d="M72 36H104"/>' +
      '<g class="sb" stroke-width="2" stroke-opacity=".7"><path class="mr ol" d="M88 20A8 16 0 0 1 88 52"/>' +
        '<path class="mr m2 ol" d="M88 20A8 16 0 0 1 88 52" style="animation-delay:-2s"/>' +
        '<path class="mr m3 ol" d="M88 20A8 16 0 0 1 88 52" style="animation-delay:-4s"/></g>',

    // A globe with three clocks around it, each at its own time.
    worldclock:
      '<circle class="w" cx="60" cy="62" r="26"/>' +
      '<path class="sb t" stroke-opacity=".4" d="M35 62H85M60 37C47 45 47 79 60 87C73 79 73 45 60 37"/>' +
      '<circle class="w" cx="27" cy="32" r="13"/><circle class="fw sm" cx="94" cy="47" r="13"/>' +
      '<circle class="fw sg" cx="36" cy="94" r="13"/>' +
      '<path class="sB t" d="M27 32L21.8 29M94 47L99.2 44M36 94L33 99.2"/><path class="mh ob sB t" d="M27 32V23"/>' +
      '<path class="mh ob sB t" d="M94 47V38" style="animation-delay:-2s"/>' +
      '<path class="mh ob sB t" d="M36 94V85" style="animation-delay:-5s"/>' +
      '<path class="fB" d="M27 30a2 2 0 1 0 .1 0ZM94 45a2 2 0 1 0 .1 0ZM36 92a2 2 0 1 0 .1 0Z"/>',

    // A friendly mitten reaches down, grabs a banknote and pulls it back up.
    borrowingcapacity:
      '<rect class="fm" x="34" y="72" width="60" height="26" rx="4" fill-opacity=".3"/>' +
      '<g class="nt"><rect class="fw sm" x="30" y="78" width="60" height="26" rx="4"/>' +
        '<circle class="sm t" cx="60" cy="91" r="7"/><text class="fm" x="60" y="95" font-size="11">$</text></g>' +
      '<rect class="sl ot fb" x="51" y="6" width="18" height="26" rx="2"/><g class="hd">' +
        '<path class="op w" d="M50 34V44L43 51A3.5 3.5 0 0 0 48 56L50 54V58A10 10 0 0 0 70 58V34Z"/>' +
        '<g class="fs" opacity="0"><rect class="w" x="48" y="36" width="24" height="26" rx="9"/>' +
          '<path class="sb t" d="M55 56v5M60 56v5M65 56v5"/></g>' +
        '<rect class="fm" x="47" y="28" width="26" height="8" rx="3"/></g>',

    // A Markdown page writes itself line by line, then a PDF stamp lands on its corner.
    mdtopdf:
      '<path class="w" d="M30 14H74L90 30V104H30Z"/><path class="sb t" d="M74 14V30H90"/>' +
      '<path class="sm t" d="M39 31L37 43M45 31L43 43M35 35H47M34 39.5H46"/>' +
      '<path class="ln ol sB" stroke-width="4" d="M50 37H70"/>' +
      '<path class="ln ol sq" d="M38 54H80" style="animation-delay:-5.64s"/>' +
      '<path class="ln ol sq" d="M38 64H74" style="animation-delay:-5.28s"/>' +
      '<path class="ln ol sq" d="M38 74H80" style="animation-delay:-4.92s"/>' +
      '<path class="ln ol sq" d="M38 84H64" style="animation-delay:-4.56s"/>' +
      '<path class="ln ol sq" d="M38 94H56" style="animation-delay:-4.2s"/>' +
      '<g transform="rotate(-10 86 92)"><g class="st oc">' +
        '<rect class="fg sw t" x="69" y="83" width="34" height="18" rx="4"/>' +
        '<text class="fw" x="86" y="96" font-size="11">PDF</text></g></g>',

    // An open book: a page turns, fresh lines write across both pages, then a PDF and an MD tag slide out from under it.
    'epub-to-pdf-md':
      '<g class="tg"><rect class="fg" x="15" y="85" width="42" height="22" rx="4"/>' +
        '<text class="fw" x="36" y="101" font-size="14">PDF</text></g>' +
      '<g class="tg" style="animation-delay:-6.72s"><rect class="fm" x="63" y="85" width="42" height="22" rx="4"/>' +
        '<text class="fw" x="84" y="101" font-size="14">MD</text></g>' +
      '<path class="w" d="M60 24C50 16 28 14 12 18V74C28 70 50 72 60 80Z"/><path class="w" d="M60 24C70 16 92 14 108 18V74C92 70 70 72 60 80Z"/>' +
      '<path class="sB" stroke-width="4" d="M22 31C30 30 36 30.5 41 32"/><path class="sq" d="M22 44C33 42.5 43 43.5 51 47M22 57C33 55.5 43 56.5 51 60"/>' +
      '<g class="rp"><path class="ln ol sq" d="M69 34C77 30.5 87 29.5 98 31" style="animation-delay:-6.37s"/>' +
        '<path class="ln ol sq" d="M69 47C77 43.5 87 42.5 98 44" style="animation-delay:-6.16s"/>' +
        '<path class="ln ol sq" d="M69 60C74 57.7 79 56.6 85 56" style="animation-delay:-5.95s"/></g>' +
      '<g class="lf" opacity="0"><path class="w" d="M60 24C70 16 92 14 108 18V74C92 70 70 72 60 80Z"/>' +
        '<path class="lt sq" d="M69 34C77 30.5 87 29.5 98 31M69 47C77 43.5 87 42.5 98 44M69 60C74 57.7 79 56.6 85 56"/></g>' +
      '<path class="ln ol sB" stroke-width="4" d="M22 31C30 30 36 30.5 41 32"/>' +
      '<path class="ln ol sq" d="M22 44C33 42.5 43 43.5 51 47" style="animation-delay:-6.79s"/>' +
      '<path class="ln ol sq" d="M22 57C33 55.5 43 56.5 51 60" style="animation-delay:-6.58s"/>',

    // A code window: a prompt, script lines typing in, then the PowerFactory badge stamps on its corner
    // and its red corner slides home.
    'powerfactory-scripter':
      '<rect class="w" x="14" y="20" width="92" height="80" rx="6"/><path class="sb t" d="M15 33H105"/>' +
      '<path class="sg" stroke-width="4.5" d="M22 26.5h0"/><path class="sm" stroke-width="4.5" d="M29 26.5h0"/><path class="sb" stroke-width="4.5" d="M36 26.5h0"/>' +
      '<path class="sm t" d="M23 44L28 47.5L23 51"/>' +
      '<rect class="cu fm" x="31" y="49" width="7" height="2.5" rx="1"/><path class="ln ol sb" d="M24 61H62"/>' +
      '<path class="ln ol sm" d="M32 71H68" style="animation-delay:-4.55s"/>' +
      '<path class="ln ol sb" d="M32 81H56" style="animation-delay:-4.1s"/>' +
      '<path class="ln ol sq" d="M24 91H46" style="animation-delay:-3.65s"/>' +
      '<g transform="rotate(-8 92 86)"><g class="bt oc">' +
        '<rect class="fB" x="76" y="70" width="32" height="32" rx="3"/>' +
        '<text class="fw" x="91" y="91.5" font-size="19" letter-spacing="-.6">PF</text>' +
        '<path class="fw" d="M108 82V99A3 3 0 0 1 105 102H88Z"/>' +
        '<path class="rc fr" d="M108 87V99A3 3 0 0 1 105 102H93Z"/></g></g>',

    // The PowerFactory Scripter's code window, with the PSCAD logo (yellow ellipse, PS CAD, white mouse
    // pointer in the gap) stamping on its corner. The logo is a brand mark, so it keeps PSCAD's own yellow
    // and navy in both themes (the one place this file uses hex).
    'pscad-scripter':
      '<rect class="w" x="14" y="20" width="92" height="80" rx="6"/><path class="sb t" d="M15 33H105"/>' +
      '<path class="sg" stroke-width="4.5" d="M22 26.5h0"/><path class="sm" stroke-width="4.5" d="M29 26.5h0"/><path class="sb" stroke-width="4.5" d="M36 26.5h0"/>' +
      '<path class="sm t" d="M23 44L28 47.5L23 51"/>' +
      '<rect class="cu fm" x="31" y="49" width="7" height="2.5" rx="1"/><path class="ln ol sb" d="M24 61H62"/>' +
      '<path class="ln ol sm" d="M32 71H68" style="animation-delay:-4.55s"/>' +
      '<path class="ln ol sb" d="M32 81H56" style="animation-delay:-4.1s"/>' +
      '<path class="ln ol sq" d="M24 91H46" style="animation-delay:-3.65s"/>' +
      '<g class="bt oc">' +
        '<ellipse class="py sw" stroke-width="2" cx="86" cy="84" rx="32" ry="9"/>' +
        '<text class="pn" x="74.6" y="87.7" font-size="10.5" textLength="11.5" lengthAdjust="spacingAndGlyphs">PS</text>' +
        '<text class="pn" x="93.3" y="87.7" font-size="10.5" textLength="19.8" lengthAdjust="spacingAndGlyphs">CAD</text>' +
        '<path class="pc pk" stroke-width=".6" stroke-linejoin="round" d="M81.40 87.60L81.40 95.85L83.35 94.05L84.70 97.05L85.90 96.52L84.62 93.60L87.25 93.60Z"/></g></g>',

    // A 3-bus system: the grid and a generator feed the load bus, the busier line flowing faster;
    // gold reactive dots run between the top buses and the load breathes as power arrives.
    'loadflow-simulator':
      '<circle class="gl oc fm" cx="60" cy="98" r="14" fill-opacity=".2"/>' +
      '<path class="sb" stroke-opacity=".3" d="M18 42V48L50 80V88M102 42V48L70 80V88M82 42V56H38V42"/>' +
      '<g class="sb" stroke-dasharray="4 8"><path class="pf" d="M18 42V48L50 80V88"/><path class="ps" d="M102 42V48L70 80V88"/></g>' +
      '<path class="q sg" stroke-width="4" stroke-dasharray="0 10" d="M82 42V56H38V42"/>' +
      '<path class="sb" d="M27 30V42M93 30V42M60 88V95"/>' +
      '<path class="sB" stroke-width="6" d="M13 42H43M77 42H107M40 88H80"/>' +
      '<rect class="w" x="17" y="10" width="20" height="20" rx="2"/>' +
      '<path class="sb" stroke-width="2" d="M18.5 20L27 11.5M18.5 28.5L35.5 11.5M27 28.5L35.5 20"/>' +
      '<circle class="w" cx="93" cy="20" r="10"/><path class="sB t" d="M86 20q3.5-6 7 0t7 0"/>' +
      '<path class="ld ot fB sB t" d="M51 94H69L60 106Z"/>',

    // A day's dispatch, hour by hour: each stack rises to meet the load (base blue, the pale mid unit
    // committed from morning, the gold peaker switched on only for the evening peak) under a price line that steps up.
    'ed-uc-simulator':
      '<path class="sq" d="M12 100H108"/><g class="sb" stroke-width="9" stroke-linecap="butt">' +
        '<path class="c ob" d="M19.5 96V72"/><path class="c ob" d="M31 96V74" style="animation-delay:-7.7s"/>' +
        '<g class="c ob" style="animation-delay:-7.4s"><path d="M42.5 96V70"/><path class="m" d="M42.5 68.5V57.5"/></g>' +
        '<g class="c ob" style="animation-delay:-7.1s"><path d="M54 96V70"/><path class="m" d="M54 68.5V51.5"/></g>' +
        '<g class="c ob" style="animation-delay:-6.8s"><path d="M65.5 96V70"/><path class="m" d="M65.5 68.5V51.5"/>' +
          '<path class="pk oc sg" d="M65.5 50V44" style="animation-delay:-6.8s"/></g>' +
        '<g class="c ob" style="animation-delay:-6.5s"><path d="M77 96V70"/><path class="m" d="M77 68.5V51.5"/>' +
          '<path class="pk oc sg" d="M77 50V39" style="animation-delay:-6.5s"/></g>' +
        '<g class="c ob" style="animation-delay:-6.2s"><path d="M88.5 96V70"/><path class="m" d="M88.5 68.5V51.5"/>' +
          '<path class="pk oc sg" d="M88.5 50V35" style="animation-delay:-6.2s"/></g>' +
        '<g class="c ob" style="animation-delay:-5.9s"><path d="M100 96V70"/><path class="m" d="M100 68.5V55.5"/></g></g>' +
      '<path class="pr sm" pathLength="100" stroke-dasharray="100 110" d="M15 30H36.75V24H59.75V16H94.25V24H104.5"/>',

    // A coal plant puffs smoke, shakes and sinks into a cloud of ash; from the ashes two wind turbines
    // rise and spin up, solar panels pop open and the sun comes out. The still frame is the clean farm.
    'capacity-expansion-planner':
      '<path class="sq" d="M12 100H108"/>' +
      '<g class="cp ob"><path class="cs cf" fill-opacity=".3" d="M18 100Q28 79 23 56H45Q40 79 50 100Z"/>' +
        '<rect class="cs cf" fill-opacity=".55" x="74" y="36" width="9" height="34" rx="1.5"/>' +
        '<path class="sw t" d="M75.5 45H81.5"/><rect class="fw cs" x="54" y="70" width="38" height="30" rx="1.5"/>' +
        '<path class="cs" stroke-width="5" stroke-linecap="butt" stroke-opacity=".6" d="M60 82h6m6 0h6m6 0h6"/></g>' +
      '<g class="cf" fill-opacity=".5"><circle class="sk oc" cx="78.5" cy="28" r="5"/>' +
        '<circle class="sk oc" cx="34" cy="48" r="6" style="animation-delay:-7.6s"/></g>' +
      '<g class="sn oc" style="animation-delay:-7.7s"><circle class="fg" cx="92" cy="30" r="7"/>' +
        '<path class="sg t" d="M92 17V20M92 40V43M79 30H82M102 30H105M85 23L82.8 20.8M99 23L101.2 20.8M85 37L82.8 39.2M99 37L101.2 39.2"/></g>' +
      '<g class="tw ob sB" stroke-width="3.5"><path d="M30 100V36"/><path d="M60 100V60"/></g>' +
      '<g class="hb" style="transform-origin:30px 34px"><g class="bl" style="transform-origin:30px 34px">' +
        '<g class="w t"><path d="M30 34C27.6 28 28 21 30 14C32 21 32.4 28 30 34Z"/>' +
        '<path d="M30 34C27.6 28 28 21 30 14C32 21 32.4 28 30 34Z" transform="rotate(120 30 34)"/>' +
        '<path d="M30 34C27.6 28 28 21 30 14C32 21 32.4 28 30 34Z" transform="rotate(240 30 34)"/></g></g>' +
        '<circle class="fB" cx="30" cy="34" r="3"/></g>' +
      '<g class="hb" style="transform-origin:60px 58px;animation-delay:-7.8s"><g class="bl" style="transform-origin:60px 58px;animation-delay:-1.3s">' +
        '<g class="fw sm t"><path d="M60 58C58.3 54 58.6 49 60 44C61.4 49 61.7 54 60 58Z"/>' +
        '<path d="M60 58C58.3 54 58.6 49 60 44C61.4 49 61.7 54 60 58Z" transform="rotate(120 60 58)"/>' +
        '<path d="M60 58C58.3 54 58.6 49 60 44C61.4 49 61.7 54 60 58Z" transform="rotate(240 60 58)"/></g></g>' +
        '<circle class="fB" cx="60" cy="58" r="2.5"/></g>' +
      '<g class="pn ob" style="animation-delay:-7.6s"><path class="sq" d="M79.5 92V100"/>' +
        '<path class="fb sB t" d="M70 92H86L89 80H73Z"/><path class="sw" stroke-width="2" d="M71.5 86H87.5M78 92L81 80"/></g>' +
      '<g class="pn ob" style="animation-delay:-7.5s"><path class="sq" d="M99.5 92V100"/>' +
        '<path class="fb sB t" d="M90 92H106L109 80H93Z"/><path class="sw" stroke-width="2" d="M91.5 86H107.5M98 92L101 80"/></g>' +
      '<g class="ds ob cf" fill-opacity=".45"><circle cx="36" cy="91" r="9"/><circle cx="56" cy="88" r="12"/>' +
        '<circle cx="77" cy="91" r="10"/><circle cx="66" cy="95" r="6"/></g>',

    // Two ends, A and B, with a striped area between them that the router avoids (striped as the tool's
    // map stripes avoided land). The straight line (dashed) runs through it; the route draws itself round
    // it, an angle point popping up at each bend, holds, then fades.
    'transmission-line-router':
      '<clipPath id="ta-tl-clip"><rect x="34" y="36" width="42" height="40" rx="9"/></clipPath>' +
      '<rect class="fb" fill-opacity=".14" x="34" y="36" width="42" height="40" rx="9"/>' +
      '<path class="sb" clip-path="url(#ta-tl-clip)" stroke-width="2.5" stroke-linecap="butt" stroke-opacity=".6" ' +
        'd="M30 42L36 36M30 50L44 36M30 58L52 36M30 66L60 36M30 74L68 36M32 80L76 36M40 80L80 40M48 80L80 48M56 80L80 56M64 80L80 64M72 80L80 72"/>' +
      '<rect class="sb" fill="none" stroke-width="2" stroke-opacity=".7" x="34" y="36" width="42" height="40" rx="9"/>' +
      '<path class="sq" stroke-width="2" stroke-dasharray="3 5" d="M24 92L96 28"/>' +
      '<path class="rt sB" stroke-width="3.5" pathLength="100" stroke-dasharray="100 110" d="M24 92L84 86L92 52L96 28"/>' +
      '<circle class="t1 oc fw sB" stroke-width="2" cx="84" cy="86" r="3.5"/>' +
      '<circle class="t2 oc fw sB" stroke-width="2" cx="92" cy="52" r="3.5"/>' +
      '<circle class="fB sw" stroke-width="2" cx="24" cy="92" r="8"/><text class="fw" x="24" y="95.6" font-size="10">A</text>' +
      '<circle class="fm sw" stroke-width="2" cx="96" cy="28" r="8"/><text class="fw" x="96" y="31.6" font-size="10">B</text>',

    // One span between two lattice towers. The sun crosses from left to right on a wide arc (a group turned
    // about a pivot far below the panel); as it climbs to noon the two phase conductors heat, glow red and sag
    // a little lower, then cool as it sets. The earth wire on the peaks carries no current, so it stays blue.
    // Wind gusts drift through all day. The still frame is noon: sun overhead, the line red.
    'dynamic-line-rating-simulator':
      '<g class="sn"><g class="sg" stroke-width="2"><path d="M60 9V5M60 31V35M49 20H45M71 20H75M52.2 12.2L49.4 9.4M67.8 12.2L70.6 9.4M52.2 27.8L49.4 30.6M67.8 27.8L70.6 30.6"/></g>' +
        '<circle class="fg sg" stroke-width="2" cx="60" cy="20" r="6.5"/></g>' +
      '<path class="sb" stroke-width="1.5" stroke-opacity=".7" d="M20 38Q60 46 100 38"/>' +
      TOWER(20) + TOWER(100) +
      '<g class="sb" stroke-width="2.5"><path class="cd ot" d="M36 69Q60 85 84 69"/><path class="cd ot" d="M33 57Q60 72 87 57"/>' +
        '<path d="M4 69Q2 70 0 70.6M116 69Q118 70 120 70.6M7 57Q4 58.5 1 59M113 57Q116 58.5 119 59"/></g>' +
      '<g class="ht sR" stroke-width="2.5"><path class="cd ot" d="M36 69Q60 85 84 69"/><path class="cd ot" d="M33 57Q60 72 87 57"/>' +
        '<path d="M4 69Q2 70 0 70.6M116 69Q118 70 120 70.6M7 57Q4 58.5 1 59M113 57Q116 58.5 119 59"/></g>' +
      '<g class="sm" stroke-width="2.5">' +
        '<path class="gu" d="M38 88H56C60 88 61 83 57.5 82"/>' +
        '<path class="gu" style="animation-delay:-2.7s" d="M50 99H72C76 99 77 104 73.5 105"/>' +
        '<path class="gu" style="animation-delay:-5.3s" d="M30 30H44C48 30 49 25 45.5 24"/></g>',

    // Two circles drift apart (separate) and slide into overlap (joint); a heart when joined.
    pisahvsgabung:
      '<g class="cl"><circle class="fb sb" cx="46" cy="58" r="24" fill-opacity=".14"/>' +
        '<circle class="sb t" cx="38" cy="51" r="4.5"/><path class="sb t" d="M30 67a8 8 0 0 1 16 0"/></g>' +
      '<g class="cr"><circle class="fm sm" cx="74" cy="58" r="24" fill-opacity=".14"/>' +
        '<circle class="sm t" cx="82" cy="51" r="4.5"/><path class="sm t" d="M74 67a8 8 0 0 1 16 0"/></g>' +
      '<path class="ht oc fg sg" stroke-width="2" d="M60 68L53.5 61.5A4 4 0 0 1 60 56A4 4 0 0 1 66.5 61.5Z"/>',

    // A seesaw with a payment card on one side and a cash stack on the other.
    financingvscash:
      '<path class="sq" d="M34 100H86"/><path class="w" d="M60 80L50 98H70Z"/><g class="bm">' +
        '<rect class="w" x="18" y="56" width="32" height="20" rx="3"/>' +
        '<rect class="fg" x="23" y="61" width="8" height="6" rx="1.5"/>' +
        '<path class="sb t" stroke-opacity=".5" d="M23 71H44"/>' +
        '<rect class="fw sm" x="73" y="53" width="30" height="18" rx="3"/>' +
        '<rect class="fw sm" x="70" y="58" width="30" height="18" rx="3"/>' +
        '<circle class="sm t" cx="85" cy="67" r="4.5"/><path class="sB" stroke-width="3.5" d="M14 78H106"/></g>',

    // Coins drop on a steady beat onto stacks that grow like a staircase, over a faint price line.
    dcasimulator:
      '<path class="sb t" stroke-opacity=".3" d="M12 50C24 38 32 38 42 48S60 58 70 44S92 32 108 38"/>' +
      '<path class="sg" stroke-width="5.5" stroke-opacity=".6" d="M21 94.5H33M43 94.5H55M43 87H55M65 94.5H77M65 87H77M65 79.5H77M87 94.5H99M87 87H99M87 79.5H99M87 72H99"/>' +
      '<path class="cn sg" stroke-width="5.5" d="M21 87H33"/>' +
      '<path class="cn sg" stroke-width="5.5" d="M43 79.5H55" style="animation-delay:-5.4s"/>' +
      '<path class="cn sg" stroke-width="5.5" d="M65 72H77" style="animation-delay:-4.8s"/>' +
      '<path class="cn sg" stroke-width="5.5" d="M87 64.5H99" style="animation-delay:-4.2s"/>' +
      '<path class="sq" d="M12 99.5H108"/>',

    // A growth line climbs the hill to a flag, which waves when reached.
    financialfreedom:
      '<path class="fm" fill-opacity=".16" d="M10 100C30 100 44 84 58 66C70 50 78 38 90 38C100 38 106 46 110 52V100Z"/>' +
      '<path class="sq" d="M10 100H110"/>' +
      '<g class="sb" stroke-width="3.5">' +
        '<path class="gs" d="M18 94L30 88" style="animation-delay:-5.76s"/><path class="gs" d="M30 88H38" style="animation-delay:-5.52s"/>' +
        '<path class="gs" d="M38 88L50 78" style="animation-delay:-5.28s"/><path class="gs" d="M50 78L58 76" style="animation-delay:-5.04s"/>' +
        '<path class="gs" d="M58 76L68 62" style="animation-delay:-4.8s"/><path class="gs" d="M68 62L76 58" style="animation-delay:-4.56s"/>' +
        '<path class="gs" d="M76 58L88 40" style="animation-delay:-4.32s"/></g>' +
      '<g class="fl ob"><path class="sB" d="M90 39V16"/><path class="cl ol fg sg t" d="M91 17L106 22L91 28Z"/></g>',

    // A JSON tree: { } root, children expand level by level, then fold back.
    jsonvisualiser:
      '<g class="l3 ot"><path class="sb t" d="M34 72V80M22 80H46M22 80V88M46 80V88"/>' +
        '<rect class="fm" x="15" y="88" width="14" height="10" rx="3"/><rect class="fg" x="39" y="88" width="14" height="10" rx="3"/></g>' +
      '<g class="l3 ot"><path class="sb t" d="M86 72V80M74 80H98M74 80V88M98 80V88"/>' +
        '<rect class="fb" x="67" y="88" width="14" height="10" rx="3"/><rect class="fm" x="91" y="88" width="14" height="10" rx="3"/></g>' +
      '<g class="l2 ot"><path class="sb t" d="M60 42V50M34 50H86M34 50V60M86 50V60"/>' +
        '<rect class="w" x="23" y="60" width="22" height="12" rx="4"/><rect class="w" x="75" y="60" width="22" height="12" rx="4"/></g>' +
      '<g class="rt oc"><rect class="w" x="43" y="24" width="34" height="18" rx="6"/>' +
        '<text class="mono fB" x="60" y="37" font-size="12">{ }</text></g>',

    // A film strip advances frame by frame; a GIF badge pulses when a frame is caught.
    videotogif:
      '<clipPath id="ta-vg-clip"><rect x="12" y="36" width="96" height="44" rx="4"/></clipPath>' +
      '<rect class="fb" x="12" y="36" width="96" height="44" rx="4"/><g clip-path="url(#ta-vg-clip)"><g class="fs">' +
        '<path class="sw" stroke-width="3.5" stroke-linecap="butt" stroke-dasharray="3.5 3.5" d="M-16 41.5H190M-16 74.5H190"/>' +
        '<path class="sw" stroke-width="22" stroke-linecap="butt" stroke-dasharray="22 6" d="M-16 58H190"/>' +
        '<path class="sm" stroke-width="5" stroke-dasharray="10 18" d="M-11 64.5H190"/>' +
        '<path class="sg" stroke-width="5" stroke-dasharray="0 28" d="M0 52H190"/></g></g>' +
      '<g class="gb oc"><rect class="fg sw t" x="70" y="74" width="34" height="18" rx="6"/>' +
        '<text class="fw" x="87" y="87" font-size="11">GIF</text></g>',

    // The playhead plays across two clips (the frame's caption takes the colour of the clip under it); scissors
    // snip the mint clip, the gold middle lifts out with its caption and the rest slides up, playhead and caption
    // riding along; then it all rewinds. The still frame is the cut: three clips, scissors open over the gap.
    'video-trimmer-captioner':
      '<rect class="w" x="20" y="12" width="48" height="38" rx="6"/><path class="fm sm t" d="M40 20L50 26L40 32Z"/>' +
      '<path class="ca oc sb" d="M32 39H56M36 44.5H52"/><path class="cb oc sm" d="M32 39H56M36 44.5H52"/>' +
      '<rect class="fb" x="14" y="70" width="39" height="16" rx="4"/><path class="sb" stroke-width="4" d="M19 94H48"/>' +
      '<g class="b1 oc"><rect class="fg" x="56" y="70" width="24" height="16" rx="4"/><path class="sg" stroke-width="4" d="M61 94H75"/></g>' +
      '<g class="b2"><rect class="fm" x="84" y="70" width="22" height="16" rx="4"/><path class="sm" stroke-width="4" d="M89 94H101"/></g>' +
      '<rect class="wb fm" x="56" y="70" width="50" height="16" rx="4"/>' +
      '<g class="sl"><circle class="w t" cx="74" cy="47" r="3.5"/><path class="sB" d="M76.1 49.8L82 58L86 68"/></g>' +
      '<g class="sr"><circle class="w t" cx="90" cy="47" r="3.5"/><path class="sB" d="M87.9 49.8L82 58L78 68"/></g>' +
      '<circle class="fg" cx="82" cy="58" r="2"/>' +
      '<g class="ph"><path class="sw" stroke-width="5" d="M30 66V100"/><path class="sB t" d="M30 66V100"/>' +
        '<path class="fB sB t" d="M26 61H34L30 66Z"/></g>',

    // An egg wobbles, its top lifts to show the yolk; a price tag swings beside it.
    eggprice:
      '<ellipse class="fb" cx="46" cy="101" rx="20" ry="3" fill-opacity=".14"/><g class="eg ob">' +
        '<circle class="fg" cx="46" cy="61" r="10"/>' +
        '<path class="w" d="M22.4 58A25 36 0 0 0 21 70A25 28 0 0 0 71 70A25 36 0 0 0 69.6 58L64 62.5L58 57.5L52 62.5L46 57.5L40 62.5L34 57.5L28 62.5Z"/>' +
        '<path class="cap w" d="M22.4 58L28 62.5L34 57.5L40 62.5L46 57.5L52 62.5L58 57.5L64 62.5L69.6 58A25 36 0 0 0 22.4 58Z"/></g>' +
      '<circle class="fB" cx="94" cy="20" r="2.5"/><g class="tg ot"><path class="sq t" d="M94 20V31"/>' +
        '<path class="fw sg" d="M84 36L89 30H99L104 36V56H84Z"/>' +
        '<circle class="sg" cx="94" cy="35" r="1.5" stroke-width="2"/>' +
        '<text class="fg" x="94" y="51" font-size="12">$</text></g>',

    // Listings scatter in, a fit line draws through them, and one dot above the line gets a price tag.
    valuateeverything:
      '<path class="sq" d="M16 20V100H106"/><path class="fit sB" d="M22 94L104 42"/>' +
      '<circle class="dt oc fb" cx="28" cy="86" r="3.5"/>' +
      '<circle class="dt oc fb" cx="38" cy="88" r="3.5" style="animation-delay:-5.85s"/>' +
      '<circle class="dt oc fb" cx="48" cy="74" r="3.5" style="animation-delay:-5.7s"/>' +
      '<circle class="dt oc fb" cx="58" cy="76" r="3.5" style="animation-delay:-5.55s"/>' +
      '<circle class="dt oc fb" cx="78" cy="56" r="3.5" style="animation-delay:-5.4s"/>' +
      '<circle class="dt oc fb" cx="88" cy="58" r="3.5" style="animation-delay:-5.25s"/>' +
      '<circle class="dt oc fb" cx="98" cy="44" r="3.5" style="animation-delay:-5.1s"/>' +
      '<circle class="dt oc fg sw" cx="66" cy="48" r="4.5" stroke-width="2" style="animation-delay:-4.95s"/>' +
      '<g class="pt ob"><rect class="fg" x="56" y="22" width="20" height="14" rx="4"/>' +
        '<path class="fg" d="M62.5 35L66 40L69.5 35Z"/><text class="fw" x="66" y="33" font-size="11">$</text></g>',

    // A jar of super; a coin rises to meet a small plane flying across. Calm and slow.
    superdasp:
      '<g transform="translate(60 25)"><g class="pl"><path class="sq t" stroke-dasharray="3 5" d="M-28 2H-18"/>' +
        '<path class="sB" stroke-width="4" d="M-12 0H11"/>' +
        '<path class="sB" stroke-width="3.5" d="M3 0L-5-11M3 0L-5 11"/>' +
        '<path class="sB t" d="M-9 0L-13-5M-9 0L-13 5"/></g></g><circle class="cn fg" cx="60" cy="46" r="5"/>' +
      '<path class="w" d="M40 50H80V57C86 61 88 67 88 73V96A6 6 0 0 1 82 102H38A6 6 0 0 1 32 96V73C32 67 34 61 40 57Z"/>' +
      '<g class="sg t" fill="var(--gold)" fill-opacity=".3">' +
        '<circle cx="47" cy="93" r="6"/><circle cx="60" cy="93" r="6"/><circle cx="73" cy="93" r="6"/>' +
        '<circle cx="53.5" cy="81.5" r="6"/><circle cx="66.5" cy="81.5" r="6"/><circle cx="60" cy="70" r="6"/></g>' +
      '<rect class="fm sm" x="38" y="42" width="44" height="9" rx="3"/>',

    // An STP file drops onto a floor grid, sinks into it and rises as a cube that makes a quarter turn. The turn is
    // projected: each side face is a unit square placed by translate / scale / skewY (a face going edge-on swaps
    // to the far side), the top a square turning in a squashed group; outlines are non-scaling strokes.
    'online-3d-viewer':
      '<path class="sq" stroke-width="2" d="M72 46.7L24 74.4M48 46.7L96 74.4M84 53.6L36 81.4M36 53.6L84 81.4M96 60.6L48 88.3M24 60.6L72 88.3"/>' +
      '<path class="sq" d="M60 39.8L108 67.5L60 95.2L12 67.5Z"/>' +
      '<g class="fl ob"><path class="w" d="M43 30H67L77 40V74H43Z"/><path class="sb t" d="M67 30V40H77"/>' +
        '<path class="sq t" d="M50 40H60M50 46H69"/><rect class="fB" x="36" y="52" width="28" height="14" rx="3"/>' +
        '<text class="mono fw" x="50" y="62.8" font-size="10.5">STP</text></g><g class="cb">' +
        '<g class="fx"><path class="w n" d="M0 0H1V1H0Z"/><path class="tx fb" opacity=".01" d="M0 0H1V1H0Z"/></g>' +
        '<g class="fy"><path class="w n" d="M0 0H1V1H0Z"/><path class="ty fb" opacity=".31" d="M0 0H1V1H0Z"/></g>' +
        '<g transform="translate(60 38.5) scale(1 .5774)"><g class="tp"><path class="fw" d="M25.11 0L0 25.11L-25.11 0L0-25.11Z"/>' +
        '<path class="fm sb n" fill-opacity=".35" d="M25.11 0L0 25.11L-25.11 0L0-25.11Z"/></g></g></g>',

    // A Gantt chart fills in along its chain: each bar grows, its link arrow drops onto the next bar's start,
    // the finish milestone pops in, then the critical chain turns red from start to finish and the milestone
    // nods. The short task off the chain (and its link) stays blue.
    'gantt-chart-maker':
      '<rect class="w" x="12" y="16" width="96" height="88" rx="6"/>' +
      '<path class="fb" fill-opacity=".07" d="M13.5 36.5H106.5V51.5H13.5ZM13.5 66.5H106.5V81.5H13.5Z"/><g class="al">' +
        '<g class="sB t" stroke-dasharray="10 12"><path class="k1" pathLength="10" d="M42 29H47V38L44 35L47 38L50 35"/>' +
          '<path class="kn" pathLength="10" d="M54 59H57V74H66.5L63.5 71L66.5 74L63.5 77"/>' +
          '<path class="k2" pathLength="10" d="M68 44H73V68L70 65L73 68L76 65"/>' +
          '<path class="k3" pathLength="10" d="M88 74H93V81L90 78L93 81L96 78"/></g>' +
        '<g class="fb"><rect class="p1 ol" x="20" y="24.5" width="22" height="9" rx="2.5"/>' +
          '<rect class="p2 ol" x="42" y="39.5" width="26" height="9" rx="2.5"/>' +
          '<rect class="pn ol" x="42" y="54.5" width="12" height="9" rx="2.5"/>' +
          '<rect class="p3 ol" x="68" y="69.5" width="20" height="9" rx="2.5"/></g>' +
        '<g class="g1"><rect class="fR" x="20" y="24.5" width="22" height="9" rx="2.5"/><path class="sR t" d="M42 29H47V38L44 35L47 38L50 35"/></g>' +
        '<g class="g2"><rect class="fR" x="42" y="39.5" width="26" height="9" rx="2.5"/><path class="sR t" d="M68 44H73V68L70 65L73 68L76 65"/></g>' +
        '<g class="g3"><rect class="fR" x="68" y="69.5" width="20" height="9" rx="2.5"/><path class="sR t" d="M88 74H93V81L90 78L93 81L96 78"/></g>' +
        '<path class="ms oc fR sR t" d="M93 83.5L98.5 89L93 94.5L87.5 89Z"/></g>',

    // A process in three swimlanes: steps pop into the lanes in turn and the gold handoffs draw from lane
    // to lane, down to the third and back up to the first. The steps and handoffs fade as one group to reset.
    'swimlane-diagram-maker':
      '<rect class="w" x="12" y="18" width="96" height="84" rx="6"/>' +
      '<rect class="fb" x="13.5" y="19.5" width="13.5" height="26.5" rx="3" fill-opacity=".3"/>' +
      '<rect class="fm" x="13.5" y="46" width="13.5" height="28" fill-opacity=".35"/>' +
      '<rect class="fg" x="13.5" y="74" width="13.5" height="26.5" rx="3" fill-opacity=".3"/>' +
      '<path class="sq t" d="M13.5 46H106.5M13.5 74H106.5M27 19.5V100.5"/><g class="al">' +
        '<g class="sg t" stroke-dasharray="10 12"><path class="h1" pathLength="10" d="M50 32H59V53M56.2 49.8L59 53L61.8 49.8"/>' +
          '<path class="h2" pathLength="10" d="M68 60H77V80M74.2 76.8L77 80L79.8 76.8"/>' +
          '<path class="h3" pathLength="10" d="M86 88H95V39.5M92.2 42.7L95 39.5L97.8 42.7"/></g>' +
        '<rect class="p1 oc w t" x="32" y="26" width="18" height="12" rx="2.5"/>' +
        '<rect class="p2 oc w t" x="50" y="54" width="18" height="12" rx="2.5"/>' +
        '<path class="p3 oc w t" d="M77 81L86 88L77 95L68 88Z"/>' +
        '<rect class="p4 oc w t" x="86" y="26" width="18" height="12" rx="2.5"/></g>',

    // An activity on arrow network builds left to right: event 1 pops, its two arrows draw out to events 2
    // and 3, the dashed dummy drops between them, the last two arrows reach event 4, then the critical path
    // (1, 3, 4) turns red and event 4 nods. The whole drawing fades as one group, so the loop resets unseen.
    'network-diagram-maker':
      '<rect class="w" x="12" y="16" width="96" height="88" rx="6"/><g class="al">' +
        '<g class="sB t" stroke-dasharray="10 12"><path class="a1" pathLength="10" d="M34.6 53.9L51.4 38.1M46.5 39.1L51.4 38.1L50.1 43"/>' +
          '<path class="a2" pathLength="10" d="M34.6 66.1L51.4 81.9M50.1 77L51.4 81.9L46.5 80.9"/>' +
          '<path class="a3" pathLength="10" d="M64.9 37.7L85.1 54.3M83.5 49.5L85.1 54.3L80.1 53.6"/>' +
          '<path class="a4" pathLength="10" d="M64.9 82.3L85.1 65.7M80.1 66.4L85.1 65.7L83.5 70.5"/></g>' +
        '<path class="dm ot sq" stroke-width="2" stroke-dasharray="3 3.5" d="M58 41V79M60.6 74.8L58 79L55.4 74.8"/>' +
        '<g class="cr sR t"><path d="M34.6 66.1L51.4 81.9M50.1 77L51.4 81.9L46.5 80.9"/><path d="M64.9 82.3L85.1 65.7M80.1 66.4L85.1 65.7L83.5 70.5"/></g>' +
        '<g class="e1 oc"><circle class="w t" cx="28" cy="60" r="8"/><text class="mono fB" x="28" y="63.6" font-size="10">1</text></g>' +
        '<g class="e2 oc"><circle class="w t" cx="58" cy="32" r="8"/><text class="mono fB" x="58" y="35.6" font-size="10">2</text></g>' +
        '<g class="e3 oc"><circle class="w t" cx="58" cy="88" r="8"/><text class="mono fB" x="58" y="91.6" font-size="10">3</text></g>' +
        '<g class="e4 oc"><circle class="w t" cx="92" cy="60" r="8"/><text class="mono fB" x="92" y="63.6" font-size="10">4</text></g>' +
        '<g class="cr"><circle class="sR t" cx="28" cy="60" r="8"/><circle class="sR t" cx="58" cy="88" r="8"/></g>' +
        '<circle class="c4 oc sR t" cx="92" cy="60" r="8"/></g>',

    // The planned S-curve draws in, then the actual curve follows it and falls short; the status date drops
    // in where Actual stops, its dot pops, and the gap to the plan opens as a bracket. The whole chart fades
    // as one group, so the loop resets while it is invisible.
    's-curve-generator':
      '<rect class="w" x="12" y="16" width="96" height="88" rx="6"/>' +
      '<path class="sq t" d="M22 26V94H100"/><g class="al">' +
        '<path class="sc1 sb" stroke-width="3.5" pathLength="100" stroke-dasharray="100 110" d="M24 92C50 92 56 30 98 30"/>' +
        '<path class="sc2 sg" stroke-width="3.5" pathLength="100" stroke-dasharray="100 110" d="M24 92C44 92 52 70 62 62"/>' +
        '<path class="sc3 ot sq" stroke-width="2" stroke-dasharray="3 3.5" d="M62 30V94"/>' +
        '<circle class="sc4 oc fg" cx="62" cy="62" r="4"/>' +
        '<path class="sc5 ob sm t" d="M66 51.5H71M68.5 51.5V61.5M66 61.5H71"/></g>',

    // An org chart grows from the top: the top card pops, its lines run down to three managers (the middle
    // one first), a rail drops from the left manager and its two reports pop in a column, then a dashed
    // coordination line runs out from the lower report to the right manager, of another team, and the two
    // nod. Cards are coloured by team (avatar and outline). The whole chart fades as one group to reset.
    'organisation-chart-maker':
      '<rect class="w" x="12" y="16" width="96" height="88" rx="6"/><g class="al">' +
        '<path class="cd sB t" pathLength="10" stroke-dasharray=".3 .9 .3 .9 .3 .9 .3 .9 .3 .9 .3 .9 .3 .9 .3 .9 .3 11.5" d="M47 91C70 91 91 84 91 61"/>' +
        '<g class="sb t" stroke-dasharray="10 12"><path class="l1" pathLength="10" d="M60 37V43H29V49"/>' +
          '<path class="l2" pathLength="10" d="M60 37V43H91V49"/><path class="l3" pathLength="10" d="M60 37V49"/>' +
          '<path class="rl" pathLength="10" d="M23 61V73H27H23V91H27"/></g>' +
        '<g class="c0 oc"><rect class="w t" x="47" y="23" width="26" height="14" rx="3"/><circle class="fb" cx="54" cy="30" r="3.5"/><path class="sq t" d="M61 30H67"/></g>' +
        '<g class="c1 oc"><rect class="w sm t" x="18" y="49" width="22" height="12" rx="3"/><circle class="fm" cx="24" cy="55" r="3"/><path class="sq t" d="M30.5 55H35"/></g>' +
        '<g class="c2 oc"><rect class="w t" x="49" y="49" width="22" height="12" rx="3"/><circle class="fb" cx="55" cy="55" r="3"/><path class="sq t" d="M61.5 55H66"/></g>' +
        '<g class="c3 oc"><rect class="w sg t" x="80" y="49" width="22" height="12" rx="3"/><circle class="fg" cx="86" cy="55" r="3"/><path class="sq t" d="M92.5 55H97"/></g>' +
        '<g class="r1 oc"><rect class="w sm t" x="27" y="67" width="20" height="12" rx="3"/><circle class="fm" cx="32.5" cy="73" r="3"/><path class="sq t" d="M38.5 73H42"/></g>' +
        '<g class="r2 oc"><rect class="w sm t" x="27" y="85" width="20" height="12" rx="3"/><circle class="fm" cx="32.5" cy="91" r="3"/><path class="sq t" d="M38.5 91H42"/></g></g>'
  };

  var CSS = {
    sankeycreator: '&{--d:6s}&.s1{animation-name:taSk1}&.s2{animation-name:taSk2}' +
      '@keyframes taSk1{0%,6%{transform:scaleX(0);opacity:0}28%,80%{transform:none;opacity:1}94%,100%{transform:none;opacity:0}}' +
      '@keyframes taSk2{0%,30%{transform:scaleX(0);opacity:0}54%,80%{transform:none;opacity:1}94%,100%{transform:none;opacity:0}}',

    graphvisualiser: '&{--d:4s}&.b{animation-name:taGv}' +
      '@keyframes taGv{0%,100%{transform:none}25%{transform:scaleY(.62)}50%{transform:scaleY(1.16)}75%{transform:scaleY(.84)}}',

    canvasbuilder: '&{--d:7s}&.nt{animation-name:taCb}' +
      '@keyframes taCb{0%{transform:scale(0);opacity:0}6%{transform:scale(1.18);opacity:1}10%,56%{transform:none;opacity:1}64%,100%{transform:scale(.7);opacity:0}}',

    randompicker: '&{--d:5s}&.wh{animation-name:taRp1}&.pt{animation-name:taRp2}' +
      '@keyframes taRp1{0%{transform:none}8%{transform:rotate(-14deg);animation-timing-function:cubic-bezier(.25,.6,.15,1)}72%,100%{transform:rotate(540deg)}}' +
      '@keyframes taRp2{0%,8%,17%,27%,38%,52%,70%,100%{transform:none}12%,22%,32%,45%,61%{transform:rotate(-18deg)}}',

    rentvsownhouse: '&{--d:5s}&.bm{animation-name:taRv;transform-box:view-box;transform-origin:60px 78px}' +
      '@keyframes taRv{0%,100%{transform:rotate(7deg)}50%{transform:rotate(-7deg)}}',

    'costofliving-comparator': '&{--d:6s}&.mr{animation-name:taCl1}&.m2{transform:scaleX(-1)}&.m3{opacity:0}&.tg{animation-name:taCl2}' +
      '@keyframes taCl1{0%{transform:scaleX(-2);opacity:0}25%,75%{opacity:1}100%{transform:scaleX(2);opacity:0}}' +
      '@keyframes taCl2{0%{transform:scale(0);opacity:0}7%{transform:scale(1.15);opacity:1}11%,40%{transform:none;opacity:1}48%,100%{transform:scale(.6);opacity:0}}',

    'global-income-tax-calculator': '&{--d:6s}&.tx{animation-name:taGi1}&.mr{animation-name:taCl1}&.m2{transform:scaleX(-1)}&.m3{opacity:0}' +
      '@keyframes taGi1{0%,22%{transform:none;opacity:1}40%,66%{transform:translateY(20px) rotate(8deg);opacity:0}67%{transform:translateY(-8px);opacity:0}80%,100%{transform:none;opacity:1}}',

    worldclock: '&{--d:8s}&.mh{animation-name:taWc;animation-timing-function:linear}' +
      '@keyframes taWc{to{transform:rotate(360deg)}}',

    borrowingcapacity: '&{--d:5s}&.hd{animation-name:taBc1}&.sl{animation-name:taBc2}&.op{animation-name:taBc3}' +
      '&.fs{animation-name:taBc4}&.nt{animation-name:taBc5}' +
      '@keyframes taBc1{0%,8%{transform:none}34%,42%{transform:translateY(22px)}66%,100%{transform:none}}' +
      '@keyframes taBc2{0%,8%{transform:none}34%,42%{transform:scaleY(1.846)}66%,100%{transform:none}}' +
      '@keyframes taBc3{0%,36%,86%,100%{opacity:1}40%,82%{opacity:0}}' +
      '@keyframes taBc4{0%,36%,86%,100%{opacity:0}40%,82%{opacity:1}}' +
      '@keyframes taBc5{0%,42%{transform:none;opacity:1}66%,76%{transform:translateY(-22px);opacity:1}84%{transform:translateY(-22px);opacity:0}86%{transform:none;opacity:0}100%{transform:none;opacity:1}}',

    mdtopdf: '&{--d:6s}&.ln{animation-name:taMd1}&.st{animation-name:taMd2}' +
      '@keyframes taMd1{0%{transform:scaleX(0)}9%,58%{transform:none;opacity:1}66%,100%{transform:none;opacity:0}}' +
      '@keyframes taMd2{0%,36%{transform:scale(1.8);opacity:0}44%{transform:scale(.92);opacity:1}50%,80%{transform:none;opacity:1}90%,100%{transform:none;opacity:0}}',

    // The leaf turns about the spine, lifting its outer edge, and lands blank over the old left page; the new lines
    // write on top of it. It is dropped at 92%, when the page under it looks the same, so the loop never jumps.
    'epub-to-pdf-md': '&{--d:7s}&.lf{transform-box:view-box;transform-origin:60px 24px}&.ln{animation-name:taEb1}&.rp{animation-name:taEb2}' +
      '&.lf{animation-name:taEb3}&.lt{animation-name:taEb4}&.tg{animation-name:taEb5}' +
      '@keyframes taEb1{0%,23%{transform:none;opacity:1}24%{transform:none;opacity:0}25%,42%{transform:scaleX(0);opacity:0}43%{opacity:1}50%,100%{transform:none;opacity:1}}' +
      '@keyframes taEb2{0%,21.5%{opacity:1}22%,41%{opacity:0}42%,100%{opacity:1}}' +
      '@keyframes taEb3{0%,20.5%{transform:none;opacity:0}21%,22%{transform:none;opacity:1;animation-timing-function:ease-in}' +
        '31%{transform:skewY(-40deg) scaleX(.01);opacity:1}31.01%{transform:skewY(40deg) scaleX(-.01);opacity:1;animation-timing-function:ease-out}' +
        '40%,92%{transform:scaleX(-1);opacity:1}92.5%,100%{transform:scaleX(-1);opacity:0}}' +
      '@keyframes taEb4{0%,30.5%{opacity:1}31%,100%{opacity:0}}' +
      '@keyframes taEb5{0%,12%{transform:none}20%,62%{transform:translateY(-36px)}69%{transform:translateY(2.5px)}73%,100%{transform:none}}',

    'powerfactory-scripter': '&{--d:5s}&.ln{animation-name:taPf1}&.cu{animation-name:taPf2}&.bt{animation-name:taPf3}&.rc{animation-name:taPf4}' +
      '@keyframes taPf1{0%{transform:scaleX(0)}10%,60%{transform:none;opacity:1}70%,100%{transform:none;opacity:0}}' +
      '@keyframes taPf2{0%,20%,40%,60%,80%,100%{opacity:1}10%,30%,50%,70%,90%{opacity:0}}' +
      '@keyframes taPf3{0%,40%{transform:scale(1.7);opacity:0}48%{transform:scale(.92);opacity:1}54%,82%{transform:none;opacity:1}92%,100%{transform:none;opacity:0}}' +
      '@keyframes taPf4{0%,52%{transform:translate(6px,6px);opacity:0}60%{transform:translate(-1px,-1px);opacity:1}64%,100%{transform:none;opacity:1}}',

    'pscad-scripter': '&{--d:5s}&.py{fill:#FCD419}&.pn{fill:#0B1838}&.pk{stroke:#0B1838}&.pc{fill:#FFFFFF}&.ln{animation-name:taPf1}&.cu{animation-name:taPf2}&.bt{animation-name:taPf3}',

    // Flows are linear and move whole dash periods per loop (12 for P, 10 for Q), so the loop is seamless.
    'loadflow-simulator': '&{--d:4.8s}&.pf{animation-name:taLf1}&.ps{animation-name:taLf2}&.q{animation-name:taLf3}' +
      '&.pf,&.ps,&.q{animation-timing-function:linear}&.ld{animation-name:taLf4}&.gl{animation-name:taLf5}' +
      '@keyframes taLf1{to{stroke-dashoffset:-48}}@keyframes taLf2{to{stroke-dashoffset:-24}}@keyframes taLf3{to{stroke-dashoffset:-20}}' +
      '@keyframes taLf4{0%,50%,100%{transform:none}25%,75%{transform:scale(1.1)}}' +
      '@keyframes taLf5{0%,50%,100%{transform:scale(.7);opacity:0}25%,75%{transform:none;opacity:1}}',

    // Stacks rise 0.3s apart and leave in the same order; the price line draws and then erases at the same pace.
    'ed-uc-simulator': '&{--d:8s}&.m{stroke-opacity:.45}&.c{animation-name:taEu1}&.pk{animation-name:taEu2}&.pr{animation-name:taEu3;animation-timing-function:linear}' +
      '@keyframes taEu1{0%{transform:scaleY(0)}6%{transform:scaleY(1.05)}9%,62%{transform:none;opacity:1}68%,100%{transform:none;opacity:0}}' +
      '@keyframes taEu2{0%,6%{transform:scale(0)}10%{transform:scale(1.25)}13%,68%{transform:none}72%,100%{transform:scale(0)}}' +
      '@keyframes taEu3{0%{stroke-dashoffset:104}36%,62%{stroke-dashoffset:0}96%,100%{stroke-dashoffset:-104}}',

    // The coal plant stands, shakes and sinks as the ash cloud swells; the farm rises from it, holds, then fades
    // so the plant can stand again. Coal, smoke and ash are hidden in the still frame. Blades turn whole thirds.
    'capacity-expansion-planner': '&{--d:8s}&.cs{stroke:var(--muted)}&.cf{fill:var(--muted)}' +
      '&.cp,&.sk,&.ds{opacity:0}&.hb,&.bl{transform-box:view-box}' +
      '&.cp{animation-name:taCe1}&.sk{animation-name:taCe2}&.ds{animation-name:taCe3}&.tw{animation-name:taCe4}' +
      '&.hb,&.pn,&.sn{animation-name:taCe5}&.bl{animation-name:taCe6;animation-timing-function:linear}' +
      '@keyframes taCe1{0%{transform:none;opacity:0}6%,26%{transform:none;opacity:1}27.5%{transform:translateX(-1.5px)}' +
        '29%{transform:translateX(1.5px)}30.5%{transform:none;opacity:1;animation-timing-function:cubic-bezier(.5,0,1,1)}' +
        '40%{transform:scaleY(0);opacity:.5}41%,100%{transform:scaleY(0);opacity:0}}' +
      '@keyframes taCe2{0%,4%{transform:none;opacity:0}8%{opacity:1}15%{transform:translateY(-10px) scale(1.5);opacity:0}' +
        '16%{transform:none;opacity:0}20%{opacity:1}27%,100%{transform:translateY(-10px) scale(1.5);opacity:0}}' +
      '@keyframes taCe3{0%,30%{transform:scale(0);opacity:0}36%{transform:none;opacity:1}48%{transform:scale(1.15);opacity:.7}' +
        '58%,100%{transform:scale(1.3);opacity:0}}' +
      '@keyframes taCe4{0%,42%{transform:scaleY(0)}52%{transform:scaleY(1.04)}56%,86%{transform:none;opacity:1}93%,100%{transform:none;opacity:0}}' +
      '@keyframes taCe5{0%,50%{transform:scale(0);opacity:0}56%{transform:scale(1.15);opacity:1}60%,86%{transform:none;opacity:1}93%,100%{transform:none;opacity:0}}' +
      '@keyframes taCe6{to{transform:rotate(720deg)}}',

    // The route draws in, holds and fades; at offset 104 its round cap is clear of the start, so the loop never jumps.
    // Each angle point pops up as the route reaches its bend.
    'transmission-line-router': '&{--d:6s}&.rt{animation-name:taTl1}&.t1{animation-name:taTl2}&.t2{animation-name:taTl3}' +
      '@keyframes taTl1{0%,6%{stroke-dashoffset:104;opacity:1}46%,82%{stroke-dashoffset:0;opacity:1}92%{stroke-dashoffset:0;opacity:0}93%,100%{stroke-dashoffset:104;opacity:0}}' +
      '@keyframes taTl2{0%,25%{transform:scale(0)}30%{transform:scale(1.3)}34%,82%{transform:none;opacity:1}92%,100%{transform:none;opacity:0}}' +
      '@keyframes taTl3{0%,36%{transform:scale(0)}41%{transform:scale(1.3)}45%,82%{transform:none;opacity:1}92%,100%{transform:none;opacity:0}}',

    // The sun turns about (60, 120): 30 degrees either side of noon puts it at x 10 and 110. It rises over the
    // first part of the loop, is overhead at 40%, sets by 80% and stays hidden while it jumps back. The red line
    // and the deeper sag follow it; each gust drifts through on the shared loop (negative delays).
    'dynamic-line-rating-simulator': '&{--d:8s}&.sn{transform-box:view-box;transform-origin:60px 120px;' +
        'animation-name:taDl1;animation-timing-function:linear}' +
      '&.ht{animation-name:taDl2}&.cd{animation-name:taDl3}&.gu{animation-name:taDl4}' +
      '@keyframes taDl1{0%{transform:rotate(-30deg);opacity:0}7%,73%{opacity:1}80%,100%{transform:rotate(30deg);opacity:0}}' +
      '@keyframes taDl2{0%,18%,62%,100%{opacity:0}36%,44%{opacity:1}}' +
      '@keyframes taDl3{0%,18%,62%,100%{transform:none}38%,42%{transform:scaleY(1.22)}}' +
      '@keyframes taDl4{0%{transform:translateX(-16px);opacity:0}12%{opacity:1}30%,100%{transform:translateX(16px);opacity:0}}',

    pisahvsgabung: '&{--d:6s}&.cl{animation-name:taPg1}&.cr{animation-name:taPg2}&.ht{animation-name:taPg3}' +
      '@keyframes taPg1{0%,10%,90%,100%{transform:translateX(-11px)}40%{transform:translateX(1.5px)}48%,68%{transform:none}}' +
      '@keyframes taPg2{0%,10%,90%,100%{transform:translateX(11px)}40%{transform:translateX(-1.5px)}48%,68%{transform:none}}' +
      '@keyframes taPg3{0%,38%,72%,100%{transform:scale(0);opacity:0}46%{transform:scale(1.3);opacity:1}52%,66%{transform:none;opacity:1}}',

    financingvscash: '&{--d:5s}&.bm{animation-name:taFv;transform-box:view-box;transform-origin:60px 78px}' +
      '@keyframes taFv{0%,100%{transform:rotate(-7deg)}50%{transform:rotate(7deg)}}',

    dcasimulator: '&{--d:6s}&.cn{animation-name:taDc}' +
      '@keyframes taDc{0%{transform:translateY(-42px);opacity:0;animation-timing-function:cubic-bezier(.5,0,1,1)}5%{opacity:1}12%{transform:translateY(1px)}15%,60%{transform:none;opacity:1}66%,100%{transform:none;opacity:0}}',

    financialfreedom: '&{--d:6s}&.gs{transform-box:fill-box;transform-origin:0 100%;animation-name:taFf1}' +
      '&.fl{animation-name:taFf2}&.cl{animation-name:taFf3}' +
      '@keyframes taFf1{0%{transform:scale(0)}6%,64%{transform:none;opacity:1}72%,100%{transform:none;opacity:0}}' +
      '@keyframes taFf2{0%,32%{transform:scaleY(0);opacity:0}40%{transform:scaleY(1.1);opacity:1}44%,84%{transform:none;opacity:1}94%,100%{transform:none;opacity:0}}' +
      '@keyframes taFf3{0%,46%,58%,70%,100%{transform:none}52%,64%{transform:scaleX(.72) skewY(7deg)}}',

    jsonvisualiser: '&{--d:6s}&.l2{animation-name:taJv1}&.l3{animation-name:taJv2}&.rt{animation-name:taJv3}' +
      '@keyframes taJv1{0%,10%{transform:scale(0);opacity:0}22%{transform:scale(1.06);opacity:1}26%,72%{transform:none;opacity:1}84%,100%{transform:scale(0);opacity:0}}' +
      '@keyframes taJv2{0%,26%{transform:scale(0);opacity:0}38%{transform:scale(1.08);opacity:1}42%,58%{transform:none;opacity:1}70%,100%{transform:scale(0);opacity:0}}' +
      '@keyframes taJv3{0%,10%,56%,66%,100%{transform:none}5%,61%{transform:scale(.88)}}',

    videotogif: '&{--d:4s}&.fs{animation-name:taVg1}&.gb{animation-name:taVg2}' +
      '@keyframes taVg1{0%{transform:none}40%,50%{transform:translateX(-28px)}90%,100%{transform:translateX(-56px)}}' +
      '@keyframes taVg2{0%,36%,56%,86%,100%{transform:none}45%,95%{transform:scale(1.12)}}',

    'video-trimmer-captioner': '&{--d:7s}&.ph{animation-name:taVt1}&.sl,&.sr{transform-box:view-box;transform-origin:82px 58px}' +
      '&.sl{animation-name:taVt2}&.sr{animation-name:taVt3}&.wb{opacity:0;animation-name:taVt4}&.b1{animation-name:taVt5}' +
      '&.b2{animation-name:taVt6}&.ca{animation-name:taVt7}&.cb{opacity:0;animation-name:taVt8}' +
      '@keyframes taVt1{0%,4%{transform:translateX(-12px)}28%,52%{transform:translateX(66px)}60%{transform:translateX(36px)}' +
        '64%,74%{transform:translateX(38px)}90%,100%{transform:translateX(-12px)}}' +
      '@keyframes taVt2{0%,32%,40%,100%{transform:none}36%{transform:rotate(20deg)}}' +
      '@keyframes taVt3{0%,32%,40%,100%{transform:none}36%{transform:rotate(-20deg)}}' +
      '@keyframes taVt4{0%,35%{opacity:1}36%,93.5%{opacity:0}94.5%,100%{opacity:1}}' +
      '@keyframes taVt5{0%,40%{transform:none;opacity:1}52%,80%{transform:translate(-4px,-14px) rotate(-8deg);opacity:0}93%,100%{transform:none;opacity:1}}' +
      '@keyframes taVt6{0%,52%{transform:none}60%{transform:translateX(-30px)}64%,76%{transform:translateX(-28px)}88%,100%{transform:none}}' +
      '@keyframes taVt7{0%,13%,83%,100%{opacity:1;transform:none}17%,79%{opacity:0;transform:scaleX(.4)}}' +
      '@keyframes taVt8{0%,13%,83%,100%{opacity:0;transform:scaleX(.4)}17%,79%{opacity:1;transform:none}}',

    eggprice: '&{--d:5s}&.eg{animation-name:taEp1}&.tg{animation-name:taEp3}' +
      '&.cap{transform-box:fill-box;transform-origin:0 100%;transform:translate(-2px,-14px) rotate(-22deg);animation-name:taEp2}' +
      '@keyframes taEp1{0%,26%,100%{transform:none}6%{transform:rotate(-6deg)}12%{transform:rotate(5deg)}18%{transform:rotate(-3deg)}}' +
      '@keyframes taEp2{0%,28%,86%,100%{transform:none}40%,74%{transform:translate(-2px,-14px) rotate(-22deg)}}' +
      '@keyframes taEp3{0%,50%,100%{transform:rotate(7deg)}25%,75%{transform:rotate(-7deg)}}',

    valuateeverything: '&{--d:6s}&.dt{animation-name:taVe1}&.fit{animation-name:taVe2;transform-box:fill-box;transform-origin:0 100%}&.pt{animation-name:taVe3}' +
      '@keyframes taVe1{0%{transform:scale(0)}6%{transform:scale(1.3)}10%,62%{transform:none;opacity:1}70%,100%{transform:none;opacity:0}}' +
      '@keyframes taVe2{0%,22%{transform:scale(0);opacity:1}42%,64%{transform:none;opacity:1}72%,100%{transform:none;opacity:0}}' +
      '@keyframes taVe3{0%,44%{transform:scale(0);opacity:0}50%{transform:scale(1.2);opacity:1}54%,64%{transform:none;opacity:1}72%,100%{transform:none;opacity:0}}',

    superdasp: '&{--d:8s}&.pl{animation-name:taSd1}&.cn{animation-name:taSd2}' +
      '@keyframes taSd1{0%{transform:translate(-36px,6px);opacity:0}16%,84%{opacity:1}100%{transform:translate(36px,-4px);opacity:0}}' +
      '@keyframes taSd2{0%,30%{transform:none;opacity:1}56%{transform:translateY(-20px);opacity:1}68%,100%{transform:translateY(-24px);opacity:0}}',

    // The turn (40-70%): ease-in, linear, ease-out to a 5deg overshoot and back, posed every 22.5deg; faces
    // reset while the cube is hidden. Non-scaling strokes are screen pixels: 3.2px / 2.3px match 3 units per layout.
    'online-3d-viewer': '&{--d:7s}&.n{vector-effect:non-scaling-stroke;stroke-width:3.2px}@media (max-width:640px){&.n{stroke-width:2.3px}}' +
      '&.fl{opacity:0;animation-name:taO3f}&.cb{transform-box:view-box;transform-origin:60px 67.5px;animation-name:taO3g}' +
      '&.fx,&.fy,&.tp{transform-box:view-box;transform-origin:0 0}&.fx,&.fy,&.tx,&.ty,&.tp{animation-timing-function:linear}&.tx{animation-name:taO3c}&.ty{animation-name:taO3d}&.tp{animation-name:taO3e}' +
      '&.fx{transform:translate(34.9px,38.5px) scale(25.1,29) skewY(26.6deg);animation-name:taO3a}' +
      '&.fy{transform:translate(60px,53px) scale(25.1,29) skewY(-26.6deg);animation-name:taO3b}' +
      '@keyframes taO3a{0%,40%{transform:translate(34.9px,38.5px) scale(25.1,29) skewY(26.6deg);animation-timing-function:ease-in}50%{transform:translate(36.8px,44px) scale(32.8,29) skewY(15.1deg)}55%{transform:translate(42.2px,48.8px) scale(35.5,29) skewY(0deg)}60%{transform:translate(50.4px,51.9px) scale(32.8,29) skewY(-15.1deg);animation-timing-function:ease-out}70%{transform:translate(62.2px,52.9px) scale(22.8,29) skewY(-28.4deg);animation-timing-function:ease-in-out}75%,100%{transform:translate(60px,53px) scale(25.1,29) skewY(-26.6deg)}}' +
      '@keyframes taO3b{0%,40%{transform:translate(60px,53px) scale(25.1,29) skewY(-26.6deg);animation-timing-function:ease-in}50%{transform:translate(69.6px,51.9px) scale(13.6,29) skewY(-33.2deg)}55%{transform:translate(77.8px,48.8px) scale(0,29) skewY(-35.3deg);animation-timing-function:step-end}55.01%{transform:translate(42.2px,28.2px) scale(0,29) skewY(35.3deg)}60%{transform:translate(36.8px,33px) scale(13.6,29) skewY(33.2deg);animation-timing-function:ease-out}70%{transform:translate(35px,39.8px) scale(27.2,29) skewY(24.4deg);animation-timing-function:ease-in-out}75%,100%{transform:translate(34.9px,38.5px) scale(25.1,29) skewY(26.6deg)}}' +
      '@keyframes taO3c{0%,40%{opacity:.01;animation-timing-function:ease-in}55%{opacity:.12}70%{opacity:.34;animation-timing-function:ease-in-out}75%,100%{opacity:.31}}@keyframes taO3d{0%,40%{opacity:.31;animation-timing-function:ease-in}55%{opacity:.47;animation-timing-function:step-end}55.01%{opacity:.03}70%{opacity:.02;animation-timing-function:ease-in-out}75%,100%{opacity:.01}}' +
      '@keyframes taO3e{0%,40%{transform:none;animation-timing-function:ease-in}50%{transform:rotate(-22.5deg)}60%{transform:rotate(-67.5deg);animation-timing-function:ease-out}70%{transform:rotate(-95deg);animation-timing-function:ease-in-out}75%,100%{transform:rotate(-90deg)}}' +
      '@keyframes taO3f{0%{transform:translateY(-26px);opacity:0;animation-timing-function:cubic-bezier(.5,0,1,1)}5%{opacity:1}12%{transform:scale(1.08,.9)}' +
        '16%{transform:scale(.97,1.04)}20%,27%{transform:none;opacity:1}32%,100%{transform:scale(1.1,0);opacity:0}}' +
      '@keyframes taO3g{0%,28%{transform:scaleY(0);opacity:0}30%{opacity:1}34%{transform:scaleY(1.08)}37%,86%{transform:none;opacity:1}94%,100%{transform:scaleY(0);opacity:0}}',

    // Bars grow and links draw in turn (dash 10 of 12 on a 10-long path: offset 11 hides it whole); the gold
    // copies flick on quickly, start to finish, and the milestone nods. The whole chart fades as one group, so
    // the loop resets while it is invisible and gold never mixes with the blue under it on the way out.
    // Both curves draw in by dash (100 of 110 on a 100-long path: offset 101 hides it whole), Planned first.
    // The group's fade (taNd0, taSc0, taPs0) also starts at opacity 0 and rises by 2%: its opacity runs on the
    // compositor while the dash draws run on the main thread, so at the wrap the two can land a frame apart.
    // Hidden on both sides of the wrap, the finished drawing can no longer flash for that frame.
    'swimlane-diagram-maker': '&{--d:7s}&.al{animation-name:taSl0}&.p1{animation-name:taSl1}&.h1{animation-name:taSl2}' +
      '&.p2{animation-name:taSl3}&.h2{animation-name:taSl4}&.p3{animation-name:taSl5}&.h3{animation-name:taSl6}&.p4{animation-name:taSl7}' +
      '@keyframes taSl0{0%{opacity:0}3%,86%{opacity:1}95%,100%{opacity:0}}' +
      '@keyframes taSl1{0%,3%{transform:scale(0)}7%{transform:scale(1.2)}10%,100%{transform:none}}' +
      '@keyframes taSl2{0%,10%{stroke-dashoffset:11}20%,100%{stroke-dashoffset:0}}' +
      '@keyframes taSl3{0%,20%{transform:scale(0)}24%{transform:scale(1.2)}27%,100%{transform:none}}' +
      '@keyframes taSl4{0%,27%{stroke-dashoffset:11}37%,100%{stroke-dashoffset:0}}' +
      '@keyframes taSl5{0%,37%{transform:scale(0)}41%{transform:scale(1.2)}44%,100%{transform:none}}' +
      '@keyframes taSl6{0%,44%{stroke-dashoffset:11}56%,100%{stroke-dashoffset:0}}' +
      '@keyframes taSl7{0%,56%{transform:scale(0)}60%{transform:scale(1.2)}63%,70%{transform:none}73%{transform:scale(1.12)}76%,100%{transform:none}}',

    'network-diagram-maker': '&{--d:7.5s}&.al{animation-name:taNd0}&.e1{animation-name:taNd1}&.a1,&.a2{animation-name:taNd2}' +
      '&.e2,&.e3{animation-name:taNd3}&.dm{animation-name:taNd4}&.a3,&.a4{animation-name:taNd5}&.e4{animation-name:taNd6}' +
      '&.cr{animation-name:taNd7}&.c4{animation-name:taNd8}' +
      '@keyframes taNd0{0%{opacity:0}2%,87%{opacity:1}95%,100%{opacity:0}}' +
      '@keyframes taNd1{0%,2%{transform:scale(0)}6%{transform:scale(1.2)}9%,100%{transform:none}}' +
      '@keyframes taNd2{0%,9%{stroke-dashoffset:11}18%,100%{stroke-dashoffset:0}}' +
      '@keyframes taNd3{0%,18%{transform:scale(0)}22%{transform:scale(1.2)}25%,100%{transform:none}}' +
      '@keyframes taNd4{0%,25%{transform:scaleY(0);opacity:0}31%,100%{transform:none;opacity:1}}' +
      '@keyframes taNd5{0%,31%{stroke-dashoffset:11}40%,100%{stroke-dashoffset:0}}' +
      '@keyframes taNd6{0%,40%{transform:scale(0)}44%{transform:scale(1.2)}47%,100%{transform:none}}' +
      '@keyframes taNd7{0%,52%{opacity:0}57%,100%{opacity:1}}' +
      '@keyframes taNd8{0%,57%{transform:scale(0);opacity:0}61%{transform:scale(1.25);opacity:1}64%,70%{transform:none;opacity:1}73%{transform:scale(1.15)}76%,100%{transform:none;opacity:1}}',

    's-curve-generator': '&{--d:7s}&.al{animation-name:taSc0}&.sc1{animation-name:taSc1}&.sc2{animation-name:taSc2}' +
      '&.sc3{animation-name:taSc3}&.sc4{animation-name:taSc4}&.sc5{animation-name:taSc5}' +
      '@keyframes taSc0{0%{opacity:0}2%,87%{opacity:1}95%,100%{opacity:0}}' +
      '@keyframes taSc1{0%,3%{stroke-dashoffset:101}28%,100%{stroke-dashoffset:0}}' +
      '@keyframes taSc2{0%,30%{stroke-dashoffset:101}48%,100%{stroke-dashoffset:0}}' +
      '@keyframes taSc3{0%,48%{transform:scaleY(0);opacity:0}54%,100%{transform:none;opacity:1}}' +
      '@keyframes taSc4{0%,50%{transform:scale(0)}55%{transform:scale(1.3)}59%,100%{transform:none}}' +
      '@keyframes taSc5{0%,58%{transform:scaleY(0);opacity:0}64%,100%{transform:none;opacity:1}}',

    'gantt-chart-maker': '&{--d:7.5s}&.al{animation-name:taPs0}&.p1{animation-name:taPs1}&.k1{animation-name:taPs2}' +
      '&.p2{animation-name:taPs3}&.pn{animation-name:taPs4}&.kn{animation-name:taPs5}&.k2{animation-name:taPs6}' +
      '&.p3{animation-name:taPs7}&.k3{animation-name:taPs8}&.ms{animation-name:taPs9}' +
      '&.g1{animation-name:taPsA}&.g2{animation-name:taPsB}&.g3{animation-name:taPsC}' +
      '@keyframes taPs0{0%{opacity:0}2%,87%{opacity:1}95%,100%{opacity:0}}' +
      '@keyframes taPs1{0%,2%{transform:scaleX(0)}10%,100%{transform:none}}' +
      '@keyframes taPs2{0%,10%{stroke-dashoffset:11}15%,100%{stroke-dashoffset:0}}' +
      '@keyframes taPs3{0%,15%{transform:scaleX(0)}24%,100%{transform:none}}' +
      '@keyframes taPs4{0%,15%{transform:scaleX(0)}20%,100%{transform:none}}' +
      '@keyframes taPs5{0%,20%{stroke-dashoffset:11}26%,100%{stroke-dashoffset:0}}' +
      '@keyframes taPs6{0%,24%{stroke-dashoffset:11}29%,100%{stroke-dashoffset:0}}' +
      '@keyframes taPs7{0%,29%{transform:scaleX(0)}37%,100%{transform:none}}' +
      '@keyframes taPs8{0%,37%{stroke-dashoffset:11}41%,100%{stroke-dashoffset:0}}' +
      '@keyframes taPs9{0%,41%{transform:scale(0)}45%{transform:scale(1.3)}49%,60%{transform:none}63%{transform:scale(1.18)}66%,100%{transform:none}}' +
      '@keyframes taPsA{0%,51%{opacity:0}53.5%,100%{opacity:1}}' +
      '@keyframes taPsB{0%,54%{opacity:0}56.5%,100%{opacity:1}}' +
      '@keyframes taPsC{0%,57%{opacity:0}59.5%,100%{opacity:1}}',

    // Lines draw by dash as in the charts above; the rail runs out to the first report and back before it
    // goes on, so it waits there while that card pops. The coordination line is a dash pattern (9 dashes,
    // then a gap longer than the path) slid in by its offset, so the dashed line pulls out of the report.
    'organisation-chart-maker': '&{--d:7.5s}&.al{animation-name:taOg0}&.c0{animation-name:taOg1}&.l3{animation-name:taOg2}' +
      '&.l1,&.l2{animation-name:taOg3}&.c2{animation-name:taOg4}&.c1{animation-name:taOg5}&.c3{animation-name:taOg6}' +
      '&.rl{animation-name:taOg7}&.r1{animation-name:taOg8}&.r2{animation-name:taOg9}&.cd{animation-name:taOgA}' +
      '@keyframes taOg0{0%{opacity:0}2%,87%{opacity:1}95%,100%{opacity:0}}' +
      '@keyframes taOg1{0%,2%{transform:scale(0)}6%{transform:scale(1.2)}9%,100%{transform:none}}' +
      '@keyframes taOg2{0%,9%{stroke-dashoffset:11}12%,100%{stroke-dashoffset:0}}' +
      '@keyframes taOg3{0%,9%{stroke-dashoffset:11}19%,100%{stroke-dashoffset:0}}' +
      '@keyframes taOg4{0%,12%{transform:scale(0)}16%{transform:scale(1.2)}19%,100%{transform:none}}' +
      '@keyframes taOg5{0%,19%{transform:scale(0)}23%{transform:scale(1.2)}26%,100%{transform:none}}' +
      '@keyframes taOg6{0%,19%{transform:scale(0)}23%{transform:scale(1.2)}26%,62%{transform:none}65%{transform:scale(1.12)}68%,100%{transform:none}}' +
      '@keyframes taOg7{0%,26%{stroke-dashoffset:11}31%,33%{stroke-dashoffset:6.2}38%,100%{stroke-dashoffset:0}}' +
      '@keyframes taOg8{0%,31%{transform:scale(0)}35%{transform:scale(1.2)}38%,100%{transform:none}}' +
      '@keyframes taOg9{0%,38%{transform:scale(0)}42%{transform:scale(1.2)}45%,62%{transform:none}65%{transform:scale(1.12)}68%,100%{transform:none}}' +
      '@keyframes taOgA{0%,47%{stroke-dashoffset:11}61%,100%{stroke-dashoffset:0}}'
  };

  var SVG_OPEN = '" viewBox="0 0 120 120" fill="none" stroke-width="3" stroke-linecap="round" ' +
    'stroke-linejoin="round" aria-hidden="true" focusable="false">';

  function init() {
    var panels = document.querySelectorAll('.tool-anim[data-anim]');
    if (!panels.length) return;

    if (!document.getElementById('home-anim-style')) {
      var css = BASE;
      for (var k in CSS) {
        if (Object.prototype.hasOwnProperty.call(CSS, k)) css += CSS[k].replace(/&/g, '.ta-' + k + ' ');
      }
      var style = document.createElement('style');
      style.id = 'home-anim-style';
      style.textContent = css;
      document.head.appendChild(style);
    }

    var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) {
        entries[i].target.classList.toggle('is-playing', entries[i].isIntersecting);
      }
    }, { rootMargin: '40px 0px' }) : null;

    for (var i = 0; i < panels.length; i++) {
      var panel = panels[i];
      var key = panel.getAttribute('data-anim');
      if (!Object.prototype.hasOwnProperty.call(ART, key) || panel.firstElementChild) continue;
      panel.innerHTML = '<svg class="ta ta-' + key + SVG_OPEN + ART[key] + '</svg>';
      if (io) io.observe(panel);
      else panel.classList.add('is-playing');
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
