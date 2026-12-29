"""UIQ5: out/uiq5/shots 의 pixel|clean 을 가로로 나란히 합쳐 out/uiq5/sbs_<장면>_<모드>.png 로 저장(관심 영역만 잘라 원본 해상도로).
usage: python3 tools/uiq5_sbs.py"""
import os

from PIL import Image, ImageDraw

ROOT = '/w' if os.path.isdir('/w') else os.path.abspath('.')
SRC = f'{ROOT}/out/uiq5/shots'
DST = f'{ROOT}/out/uiq5'
# (장면, 모드) → 자를 영역(left, top, right, bottom). 없으면 전체.
CROPS = {
    ('hot_gauge', 'pc'): (0, 60, 940, 560), ('coin_detail', 'pc'): (300, 0, 1060, 520),
    ('event', 'pc'): (0, 60, 1280, 700), ('codex_coin', 'pc'): (800, 180, 1280, 700), ('shop_detail', 'pc'): (0, 0, 800, 480),
    ('hot_gauge', 'touch'): (100, 40, 580, 300), ('coin_detail', 'touch'): (200, 0, 560, 270),
    ('event', 'touch'): (0, 40, 844, 390), ('codex_coin', 'touch'): (520, 100, 844, 390), ('shop_detail', 'touch'): (0, 0, 560, 330),
}
for mode in ('pc', 'touch'):
    scenes = sorted({f[len('pixel_') + len(mode) + 1:-4] for f in os.listdir(SRC) if f.startswith(f'pixel_{mode}_')})
    for sc in scenes:
        a, b = f'{SRC}/pixel_{mode}_{sc}.png', f'{SRC}/clean_{mode}_{sc}.png'
        if not (os.path.exists(a) and os.path.exists(b)):
            continue
        ims = [Image.open(p).convert('RGB') for p in (a, b)]
        box = CROPS.get((sc, mode))
        if box:
            ims = [im.crop(box) for im in ims]
        w, h = ims[0].size
        sheet = Image.new('RGB', (w * 2 + 6, h + 16), (0, 0, 0))
        d = ImageDraw.Draw(sheet)
        for i, (im, lab) in enumerate(zip(ims, ('before 픽셀', 'after 또렷'))):
            sheet.paste(im, (i * (w + 6), 16))
            d.text((i * (w + 6) + 4, 2), lab, fill=(255, 255, 0))
        sheet.save(f'{DST}/sbs_{sc}_{mode}.png')
        print('sbs', sc, mode, sheet.size)
