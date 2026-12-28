"""out/d4 캡처에서 영역을 잘라 확대 저장: python3 tools/d4_crop.py 입력.png 출력.png x y w h [scale]"""
import sys

from PIL import Image

src, dst = sys.argv[1], sys.argv[2]
x, y, w, h = (int(v) for v in sys.argv[3:7])
s = int(sys.argv[7]) if len(sys.argv) > 7 else 3
im = Image.open(src).crop((x, y, x + w, y + h))
im = im.resize((w * s, h * s), Image.NEAREST)
im.save(dst)
print(dst, im.size)
