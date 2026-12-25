#!/usr/bin/env python3
"""The typefaces of the PDFs that page-pdf/ writes: page-pdf/fonts/*.ttf.

A PDF embeds static TrueType, while the site's own are variable WOFF2, so these are DM Sans and
DM Mono as Google Fonts cuts them, each in the weights a document uses, without the hints and the
features a PDF has no use for. Free to embed and change (SIL OFL, assets/fonts/OFL.txt). Every
other script comes from Fontsource on jsDelivr, when a document has it (page-pdf/page-pdf.js).

  pip install fonttools
  npm i @expo-google-fonts/dm-sans @expo-google-fonts/dm-mono      (anywhere; pass its node_modules)
  python3 _ref/page-pdf-font.py <node_modules>
"""
import os, sys
from fontTools import subset
from fontTools.ttLib import TTFont

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'page-pdf', 'fonts')
CUTS = {
    'dm-sans-400': 'dm-sans/400Regular/DMSans_400Regular', 'dm-sans-600': 'dm-sans/600SemiBold/DMSans_600SemiBold',
    'dm-sans-700': 'dm-sans/700Bold/DMSans_700Bold', 'dm-sans-800': 'dm-sans/800ExtraBold/DMSans_800ExtraBold',
    'dm-sans-400i': 'dm-sans/400Regular_Italic/DMSans_400Regular_Italic', 'dm-sans-700i': 'dm-sans/700Bold_Italic/DMSans_700Bold_Italic',
    'dm-mono-400': 'dm-mono/400Regular/DMMono_400Regular', 'dm-mono-500': 'dm-mono/500Medium/DMMono_500Medium',
    'dm-mono-400i': 'dm-mono/400Regular_Italic/DMMono_400Regular_Italic',
}

os.makedirs(OUT, exist_ok=True)
for name, path in CUTS.items():
    font = TTFont(os.path.join(sys.argv[1], '@expo-google-fonts', path + '.ttf'))
    o = subset.Options()
    o.layout_features = ['kern', 'mark', 'mkmk', 'ccmp']
    o.name_IDs = [1, 2, 4, 6, 13, 14]
    o.hinting = False
    o.notdef_outline = True
    o.glyph_names = False
    s = subset.Subsetter(o)
    s.populate(unicodes=list(font.getBestCmap()))
    s.subset(font)
    out = os.path.join(OUT, name + '.ttf')
    font.save(out)
    print(name, os.path.getsize(out))
