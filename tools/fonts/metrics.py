#!/usr/bin/env python3
"""UIQ5: 서브셋 폰트의 글자 폭(em 비율) 확인 — 비픽셀 본문 크기를 픽셀 폰트 폭 안에 맞출 때 쓴다."""
import os, sys
from fontTools.ttLib import TTFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
f = TTFont(os.path.join(ROOT, 'assets', 'fonts', sys.argv[1] if len(sys.argv) > 1 else 'PretendardRegular.woff2'))
cm = f.getBestCmap()
upm = f['head'].unitsPerEm
hm = f['hmtx']
print('upm', upm, 'asc', f['hhea'].ascent, 'desc', f['hhea'].descent)
for ch in '가힣뵤0123456789.%+-×xAaeimw ()「」·…▶':
    g = cm.get(ord(ch))
    print(repr(ch), None if g is None else round(hm[g][0] / upm, 3))
