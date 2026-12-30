"""INTRO3A 무그 뒷모습 64×64 스프라이트 생성(콘티 §3 C8: 창구를 보고 선 뒷모습, 얼굴 없음 — "거울이 없어서 얼굴은 나중에 알았다").

게임 정면 스프라이트 assets/species/species_moog.png(RD Flow 64, trip32 11색)의 비율·색을 기준으로 64 격자 위에 부품을 직접 그린다
(정면을 고쳐 쓰는 방식은 눈·넥타이 흔적이 얼룩으로 남아 버렸다 — 1차 시도 기록 docs/INTRO3D.md §14).
  부품(뒤 → 앞 순서로 칠함, 부품마다 1 px 윤곽 #2b0f3a): 다리 2 · 팔 2 · 몸 · 뒤통수 · 버섯 갓(돔 + 테 밑면)
  빛 = 왼쪽 위(정면 스프라이트는 오른쪽 위 — 뒤에서 보면 반대), 갓은 정면처럼 한쪽으로 기움(반대쪽)
  정면과 같은 팔레트: 윤곽 # · 라임 l/L/g/d · 크림 c · 갓 점 p(정면의 보라 점 — 보라 계열, 비율은 출력에 표시)
  정면의 떠 있는 보라 포자와 넥타이(주황)는 뒷모습에 없음.
출력: assets/intro3d/scene/moog_back.js(팔레트 + 64줄 문자열 — 씬이 DataTexture 로 읽음, 비동기 로딩 없음) ·
      out/intro3/assets/moog_back_64.png · moog_back_x8.png(정면 | 뒷모습, ×8)
usage: python3 tools/intro3d/moog_back_gen.py [assets/species/species_moog.png]
"""
import json, math, os, sys
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'assets/species/species_moog.png')
PAL = {'#': (43, 15, 58), 'l': (217, 255, 133), 'g': (95, 191, 30), 'c': (255, 247, 176), 'd': (42, 106, 31), 'L': (164, 245, 42),
       'p': (59, 45, 143)}
N = 64
g = [['.'] * N for _ in range(N)]


def paint(inside, color, outline=True):
    """inside(x, y) → bool. color(x, y) → 문자. 먼저 1 px 바깥 고리를 윤곽으로, 그다음 안을 칠한다(나중 부품이 앞)."""
    cells = [(x, y) for y in range(N) for x in range(N) if inside(x, y)]
    s = set(cells)
    if outline:
        for x, y in cells:
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                q = (x + dx, y + dy)
                if q not in s and 0 <= q[0] < N and 0 <= q[1] < N:
                    g[q[1]][q[0]] = '#'
    for x, y in cells:
        g[y][x] = color(x, y)


def ell(cx, cy, rx, ry):
    return lambda x, y: ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1.0


def shade_lr(cx, rx, light='c', mid='c', dark='l', edge='L'):
    # 왼쪽이 밝고 오른쪽 가장자리로 갈수록 어둡게(띠 3단)
    def f(x, y):
        t = (x + 0.5 - cx) / rx
        if t > 0.78:
            return edge
        if t > 0.5:
            return dark
        if t < -0.75:
            return mid
        return light
    return f


# 다리(몸 아래, 짧고 굵게) — 정면 스프라이트 y 54–60
for x0 in (25, 33):
    paint(lambda x, y, x0=x0: x0 <= x <= x0 + 4 and 52 <= y <= 58 and not (y == 58 and x in (x0, x0 + 4)),
          lambda x, y, x0=x0: 'd' if x == x0 + 4 else ('L' if x == x0 else 'g'))
# 팔(몸 옆에 붙임) — 정면의 손 높이 y 43–50
paint(ell(21.5, 46.5, 3.6, 5.2), lambda x, y: 'L' if x <= 20 else 'g')
paint(ell(41.5, 46.5, 3.6, 5.2), lambda x, y: 'd' if x >= 43 else 'g')
# 몸(크림, 오른쪽 그늘) — y 40–54
paint(ell(31.5, 46.5, 8.8, 7.4), shade_lr(31.5, 8.8))
# 엉덩이 아래 주름 한 줄(뒤에서 본 몸 아랫단)
for x in range(26, 38):
    if g[52][x] == 'c':
        g[52][x] = 'l'
# 뒤통수(크림) — 정면 얼굴과 같은 폭 x 21–42, y 25–42
paint(ell(31.5, 34.5, 10.2, 9.0), shade_lr(31.5, 10.2))
# 목덜미 그늘: 머리와 몸이 닿는 줄
for x in range(N):
    if g[43][x] == 'c':
        g[43][x] = 'l'

# 버섯 갓: 돔(기울어짐) + 테 밑면 띠. 기울기: 위로 갈수록 오른쪽으로 0.18 px/행(정면은 왼쪽으로 기움)
CX, RIM_Y, RX, RY = 32.5, 26.5, 20.5, 19.5
lean = lambda y: (RIM_Y - y) * 0.16
# 테는 기운 쪽(오른쪽)이 더 처짐: 오른쪽 끝에서 +3 px
droop = lambda x: max(0.0, (x + 0.5 - CX) / RX) * 3.0
dome = lambda x, y: y <= RIM_Y + 0.5 + droop(x) and ((x + 0.5 - CX - lean(y + 0.5)) / RX) ** 2 + ((y + 0.5 - RIM_Y) / RY) ** 2 <= 1.0
rim = lambda x, y: ((x + 0.5 - CX) / (RX + 0.6)) ** 2 + ((y + 0.5 - RIM_Y - droop(x)) / 3.0) ** 2 <= 1.0
cap = lambda x, y: dome(x, y) or rim(x, y)
LX, LY = -0.55, -0.83     # 빛(왼쪽 위)


def cap_col(x, y):
    if not dome(x, y) or y + 0.5 > RIM_Y + droop(x) + 0.3:
        # 테 밑면(뒤에서 위로 비스듬히 보이는 갓 아랫면 — 그늘)
        return 'g' if y + 0.5 <= RIM_Y + droop(x) + 1.2 else 'd'
    nx = (x + 0.5 - CX - lean(y + 0.5)) / RX
    ny = (y + 0.5 - RIM_Y) / RY
    nz = math.sqrt(max(0.0, 1 - nx * nx - ny * ny))
    d = (nx * LX + ny * LY) * 0.55 + nz * 0.5
    if d > 0.72:
        return 'l'
    if d > 0.42:
        return 'L'
    if d > 0.12:
        return 'g'
    return 'd'


paint(cap, cap_col)
# 갓 점(보라, 정면과 같은 색 p) — 뒷면 배치 3개, 아래에 1 px 그늘
for cx, cy, r in ((26, 13, 2.4), (41, 19, 2.1), (31, 23, 1.5)):
    for y in range(N):
        for x in range(N):
            if (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r and g[y][x] in 'lLgd':
                g[y][x] = 'p'
# 갓 꼭대기 하이라이트 두 점(정면 스프라이트의 반짝임과 같은 위치감)
for x, y in ((21, 12), (22, 12), (20, 13)):
    if g[y][x] in 'lL':
        g[y][x] = 'c'

rows = [''.join(r) for r in g]
used = sorted({ch for r in rows for ch in r if ch != '.'})
js = os.path.join(ROOT, 'assets/intro3d/scene/moog_back.js')
with open(js, 'w') as f:
    f.write('// INTRO3A 무그 뒷모습 64×64(생성: tools/intro3d/moog_back_gen.py, 기준 assets/species/species_moog.png). 손편집 금지 — 생성기를 고친다.\n')
    f.write('// 문자 = 팔레트 키(trip32 색만), \'.\' = 투명. 행 0 = 위. 씬은 sprite.js 가 DataTexture(최근접)로 올린다.\n')
    f.write('export const MOOG_BACK_PAL = ' + json.dumps({k: '#%02x%02x%02x' % PAL[k] for k in used}) + ';\n')
    f.write('export const MOOG_BACK = [\n' + ''.join(f"  '{r}',\n" for r in rows) + '];\n')

out = os.path.join(ROOT, 'out/intro3/assets')
os.makedirs(out, exist_ok=True)
sp = Image.new('RGBA', (N, N), (0, 0, 0, 0))
for y, r in enumerate(rows):
    for x, ch in enumerate(r):
        if ch != '.':
            sp.putpixel((x, y), PAL[ch] + (255,))
sp.save(os.path.join(out, 'moog_back_64.png'))
front = Image.open(SRC).convert('RGBA')
sheet = Image.new('RGBA', (64 * 8 * 2 + 32, 64 * 8), (18, 10, 42, 255))
fb = front.resize((512, 512), Image.NEAREST)
sheet.paste(fb, (0, 0), fb)
big = sp.resize((512, 512), Image.NEAREST)
sheet.paste(big, (544, 0), big)
sheet.save(os.path.join(out, 'moog_back_x8.png'))
opaque = sum(ch != '.' for r in rows for ch in r)
purple = sum(ch == 'p' for r in rows for ch in r)
ys = [y for y, r in enumerate(rows) if r.strip('.')]
xs = [x for r in rows for x, ch in enumerate(r) if ch != '.']
print(json.dumps({'opaque_px': opaque, 'purple_px': purple, 'purple_pct_of_sprite': round(100 * purple / opaque, 2), 'colors': used,
                  'bbox': [min(xs), min(ys), max(xs), max(ys)], 'front_bbox_y': [6, 60]}))
