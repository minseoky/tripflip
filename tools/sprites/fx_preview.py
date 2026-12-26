"""이펙트 시트 검수용 미리보기: out/art/fx_sheet.png (시트를 어두운 바탕에 배율 확대해 세로로 쌓는다)."""
import os, sys, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image, ImageDraw
import pxlib

IDS = ['fx_spark', 'fx_impact', 'fx_ring', 'fx_guard', 'fx_heal', 'fx_coin_trail', 'fx_glitch_shards', 'fx_portal',
       'fx_aura_trip1', 'fx_aura_trip2', 'fx_aura_trip3', 'fx_shockwave', 'fx_burst_kaleido', 'fx_badtrip',
       'fx_dissolve_mask', 'fx_num_dmg', 'fx_num_block', 'fx_num_heal', 'fx_num_luck', 'fx_number_bg']


def main(out=None, ids=IDS, maxw=1500):
    base = os.path.join(pxlib.ROOT, 'assets', 'fx')
    rows = []
    for i in ids:
        p = os.path.join(base, i + '.png')
        if not os.path.exists(p):
            continue
        im = Image.open(p).convert('RGBA')
        w = im.width
        sc = max(1, min(8, maxw // max(w, 1)))
        sc = min(sc, 6 if im.height <= 12 else 3 if im.height <= 64 else 2 if im.height <= 96 else 1)
        sc = max(1, min(sc, maxw // w))
        rows.append((i, pxlib.upscale(im, sc), im.height * sc))
    H = sum(r[1].height + 14 for r in rows)
    W = max(r[1].width for r in rows) + 8
    sh = Image.new('RGBA', (W, H), (29, 20, 70, 255))
    d = ImageDraw.Draw(sh)
    y = 0
    for name, im, _ in rows:
        d.text((4, y), name, fill=(240, 240, 250, 255))
        y += 12
        # 프레임 경계 점선
        meta = json.load(open(os.path.join(base, name + '.json')))
        sh.alpha_composite(im, (4, y))
        fw = im.width // meta['frames']
        for k in range(1, meta['frames']):
            for yy in range(y, y + im.height, 4):
                sh.putpixel((4 + k * fw, yy), (90, 80, 160, 255))
        y += im.height + 2
    sh.save(out or os.path.join(pxlib.ROOT, 'out', 'art', 'fx_sheet.png'))


if __name__ == '__main__':
    main()
