"""FX74 아이콘 미리보기: 어두운/밝은 판 위 ×8. python3 tools/fx74_preview.py"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'sprites'))
from PIL import Image
import icons

ims = [icons.build_all()['icon_res_' + k][1] for k in ('chip', 'shard', 'mojo')]
S = 8
sheet = Image.new('RGBA', (len(ims) * 14 * S * 2, 14 * S), (0, 0, 0, 255))
for b, bg in enumerate(((29, 29, 70, 255), (230, 225, 240, 255))):
    for i, im in enumerate(ims):
        cell = Image.new('RGBA', (14, 14), bg)
        cell.alpha_composite(im, (1, 1))
        sheet.paste(cell.resize((14 * S, 14 * S), Image.NEAREST), ((b * len(ims) + i) * 14 * S, 0))
os.makedirs('out/fx74', exist_ok=True)
sheet.save('out/fx74/icon_preview.png')
