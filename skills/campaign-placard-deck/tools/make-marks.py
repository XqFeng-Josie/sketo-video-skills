# Writes assets/fonts/ArchivoMarks-Heavy.woff2 and ArchivoMarks-Medium.woff2: the few marks Caprasimo,
# DM Mono and Caveat Brush lack (middle dot, numero sign, arrows), cut from Archivo (OFL, no reserved
# font name) at a fixed weight. css.mjs declares them as unicode-range companions under those faces'
# own family names, so a "·" or "→" in a soapbox headline, a mono label or a brush aside is drawn
# instead of falling back to a system font.
#   python3 tools/make-marks.py
import os
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools import subset

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MARKS = [0x00B7, 0x2116, 0x2190, 0x2191, 0x2192, 0x2193]
for name, wght in [("Heavy", 900), ("Medium", 500)]:
    f = TTFont(os.path.join(ROOT, "assets/fonts/Archivo.woff2"))
    f = instantiateVariableFont(f, {"wght": wght, "wdth": 100})
    opts = subset.Options(); opts.flavor = "woff2"; opts.layout_features = []; opts.name_IDs = ["*"]; opts.notdef_outline = True
    s = subset.Subsetter(opts); s.populate(unicodes=MARKS + [0x20]); s.subset(f)
    out = os.path.join(ROOT, f"assets/fonts/ArchivoMarks-{name}.woff2")
    f.flavor = "woff2"; f.save(out)
    print(out, os.path.getsize(out))
