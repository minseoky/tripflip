"""out/fx10 의 캡처를 한 장의 컨택트 시트로 묶는다(눈으로 훑기용). 사용: python3 tools/ui_sheet.py out.png 이름1 이름2 ... (확장자·해상도 접미사 제외, 1280x720 캡처)"""
import sys
from PIL import Image, ImageDraw

out = sys.argv[1]
names = sys.argv[2:]
tw, th = 640, 360
cols = 2
rows = (len(names) + cols - 1) // cols
sheet = Image.new('RGB', (cols * tw, rows * (th + 14)), (20, 20, 20))
d = ImageDraw.Draw(sheet)
for i, n in enumerate(names):
    try:
        im = Image.open(f'out/fx10/{n}_1280x720.png').convert('RGB').resize((tw, th), Image.NEAREST)
    except Exception as e:  # noqa: BLE001
        d.text(((i % cols) * tw + 4, (i // cols) * (th + 14)), f'{n}: {e}', fill=(255, 80, 80))
        continue
    x, y = (i % cols) * tw, (i // cols) * (th + 14)
    sheet.paste(im, (x, y + 14))
    d.text((x + 4, y + 1), n, fill=(255, 255, 0))
sheet.save(out)
