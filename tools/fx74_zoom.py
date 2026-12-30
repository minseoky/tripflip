"""FX74 확대 크롭: out/fx74/*_map·*_battle 의 좌상단 HUD(논리 0,0~200,32)를 ×4 로 저장. python3 tools/fx74_zoom.py"""
import glob
import os
from PIL import Image

for p in sorted(glob.glob('out/fx74/*_map.png') + glob.glob('out/fx74/*_battle.png')):
    im = Image.open(p)
    sx = im.width / 640
    b = (0, 0, int(200 * sx), int(32 * sx))
    c = im.crop(b)
    k = max(1, round(4 / sx))
    c.resize((c.width * k, c.height * k), Image.NEAREST).save(p[:-4] + '_zoom.png')
