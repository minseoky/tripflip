"""VER1: 캡처 여러 장을 한 장으로 합친다. usage: python3 tools/ver1_montage.py out.png cols width a.png b.png ..."""
import sys
from PIL import Image
a = sys.argv
out, cols, w = a[1], int(a[2]), int(a[3])
ims = [Image.open(p).convert('RGB') for p in a[4:]]
ims = [i.resize((w, int(i.height * w / i.width)), Image.LANCZOS) for i in ims]
h = max(i.height for i in ims)
rows = (len(ims) + cols - 1) // cols
sheet = Image.new('RGB', (cols * w, rows * h), (0, 0, 0))
for n, i in enumerate(ims):
    sheet.paste(i, ((n % cols) * w, (n // cols) * h))
sheet.save(out)
