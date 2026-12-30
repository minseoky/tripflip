"""VER1: 캡처 일부를 잘라 확대. usage: python3 tools/ver1_crop.py in.png out.png x y w h [scale]"""
import sys
from PIL import Image
a = sys.argv
im = Image.open(a[1])
x, y, w, h = (int(v) for v in a[3:7])
sc = int(a[7]) if len(a) > 7 else 3
im.crop((x, y, x + w, y + h)).resize((w * sc, h * sc), Image.NEAREST).save(a[2])
