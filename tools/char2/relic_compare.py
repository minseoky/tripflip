"""CHAR2: 행운 안테나 아이콘(전/후) ↔ 글림 스프라이트·초상 안테나 비교 시트. usage: python3 tools/char2/relic_compare.py → out/char2/relic_antenna_compare.png
전 = git HEAD 의 PNG, 후 = 작업 트리 PNG. 아이콘 ×12, 스프라이트·초상의 머리 윗부분 크롭 ×8.
"""
import io
import os
import subprocess
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
BG = (18, 10, 42, 255)


def head_png(rel):
    data = subprocess.run(['git', 'show', 'HEAD:' + rel], cwd=ROOT, capture_output=True, check=True).stdout
    return Image.open(io.BytesIO(data)).convert('RGBA')


def main():
    old = head_png('assets/relics/relic_lucky_antenna.png')
    new = Image.open(os.path.join(ROOT, 'assets/relics/relic_lucky_antenna.png')).convert('RGBA')
    spr = Image.open(os.path.join(ROOT, 'assets/species/species_glim.png')).convert('RGBA').crop((10, 0, 56, 22))
    por = Image.open(os.path.join(ROOT, 'assets/portraits/portrait_glim.png')).convert('RGBA').crop((0, 0, 64, 24))
    parts = [(old, 12), (new, 12), (spr, 8), (por, 6)]
    W = sum(im.width * k + 12 for im, k in parts) + 12
    H = max(im.height * k for im, k in parts) + 24
    sheet = Image.new('RGBA', (W, H), BG)
    x = 12
    for im, k in parts:
        sheet.alpha_composite(im.resize((im.width * k, im.height * k), Image.NEAREST), (x, 12))
        x += im.width * k + 12
    sheet.save(os.path.join(ROOT, 'out', 'char2', 'relic_antenna_compare.png'))
    # 실제 크기(×1·×2·×3) 가독성
    row = Image.new('RGBA', (24 * 6 + 60, 24 * 3 + 12), BG)
    xx = 6
    for k in (1, 2, 3):
        row.alpha_composite(new.resize((24 * k, 24 * k), Image.NEAREST), (xx, 6))
        xx += 24 * k + 8
    row.resize((row.width * 4, row.height * 4), Image.NEAREST).save(os.path.join(ROOT, 'out', 'char2', 'relic_antenna_scales.png'))
    print('ok')


if __name__ == '__main__':
    main()
