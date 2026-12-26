"""K3 에셋 확인용 몽타주(탐색용). 사용: python3 -I tools/k3_montage.py out.png scale 파일..."""
import sys
from PIL import Image

out, scale = sys.argv[1], int(sys.argv[2])
ims = [Image.open(p).convert('RGBA') for p in sys.argv[3:]]
MAXW = 1800
rows = []
cur = []
curw = 4
for i in ims:
    w = i.width * scale + 8
    if curw + w > MAXW and cur:
        rows.append(cur)
        cur = []
        curw = 4
    cur.append(i)
    curw += w
rows.append(cur)
H = sum(max(i.height * scale for i in r) + 8 for r in rows) + 4
bg = Image.new('RGBA', (MAXW, H), (40, 20, 60, 255))
y = 4
for r in rows:
    x = 4
    for i in r:
        big = i.resize((i.width * scale, i.height * scale), Image.NEAREST)
        bg.paste(big, (x, y), big)
        x += big.width + 8
    y += max(i.height * scale for i in r) + 8
bg.save(out)
