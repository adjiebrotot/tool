#!/usr/bin/env python3
"""The downloaded report's typeface: report/fonts/report-400.ttf and report-600.ttf.

A PDF embeds static TrueType, and DM Sans has no Greek and not every currency
sign, so this instances DM Sans (_ref/fonts/DMSans.ttf) at two weights, adds the
characters it lacks from Noto Sans (and the few neither has from DejaVu Sans),
and keeps only what a report can print. All three are free to embed and change
(SIL OFL; DejaVu's own licence).

DM Sans has no digits of one width, and a column of figures needs them to line up,
so ten are drawn from its own and put under the tnum feature: each centred in the
same width, the 1 with a foot that fills it. The tables ask for them; prose does not.

  pip install fonttools
  npm i @expo-google-fonts/noto-sans @expo-google-fonts/dm-sans     (anywhere; pass the folder they land in)
  python3 _ref/report-font.py <folder with NotoSans_400Regular.ttf, _600SemiBold.ttf and DMSans_400Regular_Italic.ttf>

report-400i.ttf is DM Sans Italic with the same characters less the ones it lacks: it sets the
foreign words of an Indonesian report and nothing else, so only that report loads it.
"""
import glob, os, sys
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.transformPen import TransformPen
from fontTools import subset
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'report', 'fonts')
DEJAVU = '/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf'
ADD = ([0x2080 + i for i in range(10)] + [0x20A0 + i for i in range(0x21)] + [0x0E3F]
       + list(range(0x391, 0x3CA)) + [0x25B2, 0x25BC, 0x2220, 0x2605])
KEEP = (list(range(0x20, 0x7F)) + list(range(0xA0, 0x250)) + list(range(0x2010, 0x2028)) + [0x2030, 0x2032, 0x2033, 0x2039, 0x203A]
        + [0x2070, 0xB9, 0xB2, 0xB3] + list(range(0x2074, 0x207A)) + [0x2122, 0x2190, 0x2191, 0x2192, 0x2193, 0x2206, 0x2211, 0x2212, 0x221A, 0x221E,
           0x2248, 0x2260, 0x2264, 0x2265, 0x00D7, 0x00F7] + ADD)


def borrow(font, src, cps):
    have, theirs, gs = font.getBestCmap(), src.getBestCmap(), src.getGlyphSet()
    scale = font['head'].unitsPerEm / src['head'].unitsPerEm
    order, left = list(font.getGlyphOrder()), []
    for cp in cps:
        if cp in have: continue
        if cp not in theirs: left.append(cp); continue
        rec = DecomposingRecordingPen(gs); gs[theirs[cp]].draw(rec)
        pen = TTGlyphPen(None); rec.replay(TransformPen(pen, (scale, 0, 0, scale, 0, 0)))
        name = 'rep%04X' % cp
        order.append(name)
        font.setGlyphOrder(order)
        font['glyf'].glyphs[name] = pen.glyph()
        font['glyf'].glyphOrder = order
        font['hmtx'].metrics[name] = (round(src['hmtx'][theirs[cp]][0] * scale), 0)
        for t in font['cmap'].tables:
            if t.isUnicode(): t.cmap[cp] = name
    return left


def tabular(font, wght):
    wide, thick = (620, 66) if wght == 400 else (640, 108)
    glyf, gs = font['glyf'], font.getGlyphSet()
    names = [font.getBestCmap()[ord(d)] for d in '0123456789']
    order = list(font.getGlyphOrder())
    for d, n in enumerate(names):
        g = glyf[n]; g.recalcBounds(glyf)
        pen = TTGlyphPen(None)
        # The 1 stands on its stem, a little right of the middle for its flag; the others are centred by their ink.
        dx = round(wide / 2 + 25 + thick / 2) - g.xMax if d == 1 else round((wide - g.xMax + g.xMin) / 2) - g.xMin
        gs[n].draw(TransformPen(pen, (1, 0, 0, 1, dx, 0)))
        if d == 1:
            for k, at in enumerate(((90, 0), (90, thick), (wide - 90, thick), (wide - 90, 0))): (pen.lineTo if k else pen.moveTo)(at)
            pen.closePath()
        order.append(n + '.tnum')
        font.setGlyphOrder(order)
        new = glyf.glyphs[n + '.tnum'] = pen.glyph()
        glyf.glyphOrder = order
        new.recalcBounds(glyf)
        font['hmtx'].metrics[n + '.tnum'] = (wide, new.xMin)
    addOpenTypeFeaturesFromString(font, 'feature tnum { %s } tnum;' % ' '.join('sub %s by %s.tnum;' % (n, n) for n in names), tables=['GSUB'])


def main(folder):
    for wght, noto, dj in ((400, '400Regular', ''), (600, '600SemiBold', '-Bold')):
        f = instantiateVariableFont(TTFont(os.path.join(HERE, 'fonts', 'DMSans.ttf')), {'wght': wght, 'opsz': 12})
        src = glob.glob(os.path.join(folder, '**', 'NotoSans_%s.ttf' % noto), recursive=True)[0]
        left = borrow(f, TTFont(src), ADD)
        left = borrow(f, TTFont(DEJAVU % dj), left)
        o = subset.Options(); o.layout_features = ['kern']; o.name_IDs = [1, 2, 4, 6, 13, 14]; o.hinting = False; o.notdef_outline = True
        s = subset.Subsetter(o); s.populate(unicodes=KEEP); s.subset(f)
        for r in f['name'].names:
            if r.nameID in (1, 4): r.string = 'Brotools Report'
            if r.nameID == 6: r.string = 'BrotoolsReport-%d' % wght
        tabular(f, wght)
        path = os.path.join(OUT, 'report-%d.ttf' % wght)
        f.save(path)
        print(os.path.relpath(path), os.path.getsize(path), 'bytes; still missing:', ' '.join('U+%04X' % c for c in left) or 'none')

    f = TTFont(glob.glob(os.path.join(folder, '**', 'DMSans_400Regular_Italic.ttf'), recursive=True)[0])
    o = subset.Options(); o.layout_features = ['kern']; o.name_IDs = [1, 2, 4, 6, 13, 14]; o.hinting = False; o.notdef_outline = True
    s = subset.Subsetter(o); s.populate(unicodes=KEEP); s.subset(f)
    for r in f['name'].names:
        if r.nameID in (1, 4): r.string = 'Brotools Report Italic'
        if r.nameID == 6: r.string = 'BrotoolsReport-400i'
    path = os.path.join(OUT, 'report-400i.ttf'); f.save(path)
    print(os.path.relpath(path), os.path.getsize(path), 'bytes')


if __name__ == '__main__':
    main(sys.argv[1])
