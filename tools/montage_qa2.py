"""out/qa2 의 캡처를 2×2(또는 열 수 지정) 시트로 묶는다. 사용: python3 tools/montage_qa2.py out.png cols scale in1.png in2.png ..."""
import sys
from PIL import Image, ImageDraw

out, cols, scale = sys.argv[1], int(sys.argv[2]), float(sys.argv[3])
files = sys.argv[4:]
ims = []
for f in files:
    im = Image.open(f).convert('RGB')
    im = im.resize((int(im.width * scale), int(im.height * scale)), Image.NEAREST)
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, 8 * len(f.split('/')[-1]) + 4, 12], fill=(0, 0, 0))
    d.text((2, 1), f.split('/')[-1], fill=(255, 255, 0))
    ims.append(im)
w = max(i.width for i in ims)
h = max(i.height for i in ims)
rows = (len(ims) + cols - 1) // cols
sheet = Image.new('RGB', (w * cols, h * rows), (30, 30, 30))
for k, im in enumerate(ims):
    sheet.paste(im, ((k % cols) * w, (k // cols) * h))
sheet.save(out)
print(out, sheet.size)
