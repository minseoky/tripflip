"""UIQ6 블라인드 시트: 라벨 없이 번호만(상태 8 + 의도 15), 실제 표시 배율 ×2 와 확대 ×6 두 장.

    python3 tools/sprites/uiq6_blind.py out/uiq6/blind
정답표는 out/uiq6/blind/key.txt (평가 에이전트에게 주지 않는다).
"""
import os, sys, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image, ImageDraw
import pxlib
from uiq6_sheet import STATUS8, INTENTS, load, pill

R = pxlib.ROOT


def build(outdir, seed=6):
    os.makedirs(outdir, exist_ok=True)
    items = [('icon_status_' + k, k) for k in STATUS8] + [('icon_intent_' + k, 'intent ' + k) for k in INTENTS]
    order = list(range(len(items)))
    random.Random(seed).shuffle(order)
    with open(os.path.join(outdir, 'key.txt'), 'w') as f:
        for n, i in enumerate(order, 1):
            f.write('%d\t%s\n' % (n, items[i][1]))
    for scale in (2, 6):
        cells = [pill(load(items[i][0]), pxlib.PAL[2], scale) for i in order]
        cw = max(c.width for c in cells) + 24
        ch = max(c.height for c in cells) + 22
        cols = 8
        rows = (len(cells) + cols - 1) // cols
        out = Image.new('RGBA', (cw * cols, ch * rows), (40, 44, 68, 255))
        d = ImageDraw.Draw(out)
        for n, c in enumerate(cells):
            x, y = (n % cols) * cw, (n // cols) * ch
            out.alpha_composite(c, (x + 12, y + 16))
            d.text((x + 12, y + 2), str(n + 1), fill=(255, 255, 255, 255))
        out.save(os.path.join(outdir, 'blind_x%d.png' % scale))


if __name__ == '__main__':
    build(sys.argv[1] if len(sys.argv) > 1 else os.path.join(R, 'out', 'uiq6', 'blind'))
