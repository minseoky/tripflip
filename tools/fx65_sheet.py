"""FX65 호스트 도구: tools/smoke_fx65.py 가 저장한 out/fx65/raw 전체 화면에서 연출 주변을 잘라 정수 배로 키워 시트로 합친다.
usage: python3 tools/fx65_sheet.py [pc|touch] [shots|group|boss] [배율] → out/fx65/hit_<fx>_<단계>_<vp>.png · hit_<fx>_sheet_<vp>.png · hitgroup_/hitboss_"""
import json
import os
import sys
from PIL import Image

W = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
OUT = os.environ.get('FX65_OUT', f'{W}/out/fx65')  # VER2b: 다른 뷰포트 캡처(out/ver2b/<WxH>/fx65)
VP = sys.argv[1] if len(sys.argv) > 1 else 'pc'
MODE = sys.argv[2] if len(sys.argv) > 2 else 'shots'
SOUT = os.environ.get('FX65_SHEET_OUT', OUT)  # VER2b: 컨테이너가 만든 root 디렉터리 대신 호스트 쓰기 가능 위치
os.makedirs(SOUT, exist_ok=True)
SCALE = int(sys.argv[3]) if len(sys.argv) > 3 else 2
meta = json.load(open(f'{OUT}/raw/{VP}_{MODE}.json'))
rect = meta['rect']
sx = rect['w'] / 640.0


def crop(file, cx, cy, w, h):
    im = Image.open(f'{OUT}/raw/{file}').convert('RGB')
    x0 = int(rect['x'] + (cx - w / 2) * sx)
    y0 = int(rect['y'] + (cy - h / 2) * sx)
    c = im.crop((x0, y0, x0 + int(w * sx), y0 + int(h * sx)))
    return c.resize((w * SCALE, h * SCALE), Image.NEAREST)


def sheet(rows, path):
    wd = max(sum(i.width for i in r) + 4 * (len(r) - 1) for r in rows)
    ht = sum(r[0].height for r in rows) + 4 * (len(rows) - 1)
    out = Image.new('RGB', (wd, ht), (40, 20, 60))
    y = 0
    for r in rows:
        x = 0
        for im in r:
            out.paste(im, (x, y))
            x += im.width + 4
        y += r[0].height + 4
    out.save(path)


by = {}
for s in meta['shots']:
    by.setdefault((s['fx'], s.get('lv', s.get('row', 0))), []).append(s)
fxs = sorted({k[0] for k in by})
for fx in fxs:
    rows = []
    items = [(k, v) for k, v in by.items() if k[0] == fx]
    items.sort(key=lambda kv: kv[1][0].get('row', 0))
    for (_, lv), shots in items:
        row = [crop(s['file'], s['cx'], s['cy'], s['w'], s['h']) for s in sorted(shots, key=lambda s: s['col'])]
        rows.append(row)
        if MODE == 'shots':
            sheet([row], f'{SOUT}/hit_{fx}_{lv}_{VP}.png')
    pre = {'shots': 'hit', 'group': 'hitgroup', 'boss': 'hitboss'}[MODE]
    sheet(rows, f'{SOUT}/{pre}_{fx}_sheet_{VP}.png' if MODE == 'shots' else f'{SOUT}/{pre}_{fx}_{VP}.png')
    print(fx, len(rows), 'rows')
