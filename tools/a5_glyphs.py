import os, sys
sys.path.insert(0, 'tools/sprites')
import glyphs
import glyph_maps5  # noqa
src = open('tools/sprites/glyph_maps5.py', encoding='utf-8').read()
import re
names = re.findall(r'(?:grid|motif)\("(\w+)"', src)
print(len(names), 'new glyphs')
per = 24
for i in range(0, len(names), per):
    glyphs.sheet(names[i:i + per], scale=6, cols=6, path='out/art/a5_glyphs_%d.png' % (i // per + 1))
