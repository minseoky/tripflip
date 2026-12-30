"""INTRO3A 자산 정지 렌더 검토 시트 + 보라 비율.

out/intro3/assets/<자산>_*.png 를 자산별 2×2 시트(960×540, 칸 480×270, 파일 이름 표기)로 묶고, 정지마다 보라 비율 두 가지를 잰다:
  purple_hue  지각 보라(색상 255–330°, 채도 > 0.25, 밝기 > 0.12 인 픽셀 / 밝은 픽셀) — frame_metrics.py 와 같은 정의. 팔레트 양자화 전 장면의 판정 지표
  pm_nobg     trip32 최근접 보라+마젠타 / 바탕 제외(tools/uiq0_palette.mjs 정의). 양자화된 장면(C7–C8)에서만 의미 — 사실적인 방 장면은
              어두운 갈색·회색이 trip32 의 PAL6(#2b0f3a)·PAL5 로 붙어 크게 나온다(참고값)
usage: python3 tools/intro3d/asset_sheets.py  → out/intro3/assets/sheet_<자산>.png · out/intro3/assets/metrics.json · stdout 표
"""
import glob, json, os, subprocess
import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'out/intro3/assets')
ASSETS = ['envelopes', 'photo_frame', 'bag_held', 'pinch_b', 'pinch_c', 'arrival', 'phone', 'fold']


def purple_hue(path):
    im = np.asarray(Image.open(path).convert('RGB'))[::2, ::2].reshape(-1, 3).astype(np.float32) / 255
    mx, mn = im.max(1), im.min(1)
    sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
    rr, gg, bb = im[:, 0], im[:, 1], im[:, 2]
    dlt = np.maximum(mx - mn, 1e-6)
    hue = np.where(mx == rr, ((gg - bb) / dlt) % 6, np.where(mx == gg, (bb - rr) / dlt + 2, (rr - gg) / dlt + 4)) * 60
    lit = mx > 0.12
    return float(((hue >= 255) & (hue <= 330) & (sat > 0.25) & lit).sum() / max(lit.sum(), 1))


def main():
    files = sorted(f for a in ASSETS for f in glob.glob(os.path.join(OUT, f'{a}_*.png')))
    pal = json.loads(subprocess.check_output(['node', os.path.join(ROOT, 'tools/uiq0_palette.mjs'), *files, '--json']))
    pm = {r['file']: r['pct']['purpleMagentaNonBg'] / 100 for r in pal}
    rows = []
    for a in ASSETS:
        fs = sorted(glob.glob(os.path.join(OUT, f'{a}_*.png')))
        if not fs:
            continue
        sheet = Image.new('RGB', (960, 540), (12, 10, 20))
        d = ImageDraw.Draw(sheet)
        for i, f in enumerate(fs[:4]):
            im = Image.open(f).convert('RGB').resize((480, 270), Image.NEAREST)
            x, y = (i % 2) * 480, (i // 2) * 270
            sheet.paste(im, (x, y))
            name = os.path.basename(f)[:-4]
            d.rectangle([x, y + 254, x + 8 + 7 * len(name), y + 269], fill=(0, 0, 0))
            d.text((x + 4, y + 256), name, fill=(255, 255, 255))
            ph = purple_hue(f)
            rows.append({'file': os.path.basename(f), 'asset': a, 'purple_hue': round(ph, 4), 'pm_nobg_trip32': round(pm[os.path.basename(f)], 4),
                         'look135': '_look_' in os.path.basename(f) or os.path.basename(f).startswith(a + '_look')})
        sheet.save(os.path.join(OUT, f'sheet_{a}.png'))
    json.dump(rows, open(os.path.join(OUT, 'metrics.json'), 'w'), indent=1)
    print('| 정지 | 지각 보라(hue) | trip32 보라+마젠타(바탕 제외, 참고) |')
    print('|---|---|---|')
    for r in rows:
        print(f"| {r['file']} | {r['purple_hue'] * 100:.1f}% | {r['pm_nobg_trip32'] * 100:.1f}% |")
    print(json.dumps({'max_purple_hue': max(r['purple_hue'] for r in rows), 'over_8pct': [r['file'] for r in rows if r['purple_hue'] > 0.08]}))


if __name__ == '__main__':
    main()
