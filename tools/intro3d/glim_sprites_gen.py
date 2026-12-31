"""INTRO3C 글림 스프라이트(CHAR1 docs/CHARACTER_BIBLE.md §2.4·§5.2·§5.3) — C8 도착 '정면 · 눈부터' → 돌아서 뒷모습.

- GLIM_FRONT: assets/species/species_glim.png 를 그대로 문자열화(10색, 픽셀 단위 동일 — 테스트가 PNG 와 대조).
- GLIM_ORDER: 정면 텍셀마다 채움 순서(0..6 단계 실수, 0.1 단위 문자). glim.fillStage ≥ 순서면 색, 아니면 실루엣.
    0 별눈(왼 0.2–0.3, 오른 0.6–0.7: 흰자 T31 + 별 T26–T28 + 눈 테 T06, 눈 상자 안)
    1 안테나 별(왼 1.2, 오른 1.6)
    2 머리(violet 3단 + 안테나 줄기 + 머리 윤곽) — 두 눈 중심에서 방사형 2.0 → 2.95
    3 옷깃 T28 3.0–3.3 → 펜던트 T13 3.5(단독 1프레임)
    4 재킷·손·다리·발 위 → 아래 4.0 → 4.95
    5 오른손 금화 T26/T27 5.3
- GLIM_BACK: 정면에서 잰 기하(머리 타원 (32, 21) rx 15 ry 11, 안테나 뿌리 x19·x42, 별 끝 y5–8, 몸 x21–44 y33–52, 다리 x24–41 y53–62)와
  같은 10색으로 부품을 64 격자에 직접 그림(코드 파생, CHAR1 §5.3 A). 눈·옷깃·펜던트·금화 없음. 빛 = 화면 왼쪽 위(정면과 같음).
  안테나 비대칭(화면 왼쪽 별이 큼)과 들어 올린 오른팔 실루엣(화면 오른쪽)을 정면과 같은 자리에 둬 돌아서기에서 외곽이 튀지 않게.
출력: assets/intro3d/scene/glim_sprites.js · out/intro3/assets/glim_{front,back}_64.png · glim_front_back_x8.png · glim_fill_stages_x4.png
usage: python3 tools/intro3d/glim_sprites_gen.py
"""
import json, math, os
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SRC = os.path.join(ROOT, 'assets/species/species_glim.png')
# 문자 = trip32 색(CHAR1 §1.3 F8 의 10색)
PAL = {'#': (43, 15, 58), 'u': (59, 45, 143), 'c': (52, 240, 255), 'v': (122, 79, 224), 'V': (166, 115, 255), 'W': (207, 181, 255),
       'y': (217, 160, 26), 'Y': (255, 224, 58), 'k': (255, 247, 176), 'w': (242, 238, 250)}
INV = {v: k for k, v in PAL.items()}
N = 64
ALPHA = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'   # 순서 ×10 → 문자(0..61), '.' = 투명

src = Image.open(SRC).convert('RGBA')
front = [['.'] * N for _ in range(N)]
for y in range(N):
    for x in range(N):
        r, g, b, a = src.getpixel((x, y))
        if a:
            front[y][x] = INV[(r, g, b)]

# ---- 채움 순서 ----
EYES = [((24, 17, 34, 31), 0.2), ((38, 17, 47, 30), 0.6)]   # 상자(x0,y0,x1,y1), 시작 순서
EYE_C = [(29.5, 24.0), (42.5, 23.5)]


def in_box(x, y, b):
    return b[0] <= x <= b[2] and b[1] <= y <= b[3]


order = [[None] * N for _ in range(N)]
head_far = 1e-9
cells = [(x, y) for y in range(N) for x in range(N) if front[y][x] != '.']


def is_head(x, y, ch):
    return y <= 33 or (ch in 'v#' and y <= 36 and 24 <= x <= 45 and not (36 <= y and ch == '#' and (x < 26 or x > 43)))


for x, y in cells:
    ch = front[y][x]
    if is_head(x, y, ch):
        head_far = max(head_far, min(math.hypot(x - ex, y - ey) for ex, ey in EYE_C))
for x, y in cells:
    ch = front[y][x]
    o = None
    for b, s in EYES:
        if in_box(x, y, b) and ch in 'wyYk#':
            o = s + 0.1 * ((y - b[1]) / (b[3] - b[1]))
    if o is None and y <= 9 and ch in 'yY':
        o = 1.2 if x < 32 else 1.6
    if o is None and 46 <= x <= 51 and 34 <= y <= 39 and ch in 'yY':
        o = 5.3
    if o is None and ch == 'c':
        o = 3.5
    if o is None and ch == 'k' and y >= 34:
        o = 3.0 + 0.3 * (y - 36) / 4
    if o is None and is_head(x, y, ch):
        o = 2.0 + 0.95 * min(math.hypot(x - ex, y - ey) for ex, ey in EYE_C) / head_far
    if o is None:
        o = 4.0 + 0.95 * max(0, y - 33) / (62 - 33)
    order[y][x] = max(0.0, min(6.0, o))

order_rows = [''.join('.' if order[y][x] is None else ALPHA[min(61, int(round(order[y][x] * 10)))] for x in range(N)) for y in range(N)]

# ---- 뒷모습 ----
g = [['.'] * N for _ in range(N)]


def paint(inside, color, outline=True):
    cs = [(x, y) for y in range(N) for x in range(N) if inside(x, y)]
    s = set(cs)
    if outline:
        for x, y in cs:
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                q = (x + dx, y + dy)
                if q not in s and 0 <= q[0] < N and 0 <= q[1] < N:
                    g[q[1]][q[0]] = '#'
    for x, y in cs:
        g[y][x] = color(x, y)


def ell(cx, cy, rx, ry):
    return lambda x, y: ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1.0


# 다리(정면 x24–41 y53–62): 두 다리 + 발(남보라, 바깥쪽 1열 violet_2 하이라이트)
for x0, x1 in ((25, 30), (35, 40)):
    paint(lambda x, y, x0=x0, x1=x1: x0 <= x <= x1 and 52 <= y <= 60,
          lambda x, y, x0=x0: 'v' if x == x0 and y < 58 else 'u')
# 왼팔(화면 왼쪽, 내려뜨림)
paint(lambda x, y: 18 <= x <= 21 and 37 <= y <= 49 - (1 if x == 18 else 0), lambda x, y: 'v' if x == 18 else 'u')
paint(ell(20.0, 50.5, 2.2, 2.0), lambda x, y: 'v')
# 오른팔(화면 오른쪽, 정면처럼 들어 올림 — 팔꿈치 굽혀 손이 어깨 높이, 금화는 몸 앞이라 안 보임)
paint(lambda x, y: (43 <= x <= 47 and 37 <= y <= 44) or (46 <= x <= 50 and 35 <= y <= 41), lambda x, y: 'v' if y <= 36 else 'u')
paint(ell(49.0, 35.5, 2.4, 2.2), lambda x, y: 'v')
# 몸(재킷 뒤판) x21–44 y33–52: 남보라, 왼쪽 위 빛(violet_2 띠), 가운데 등솔기
def jacket(x, y):
    if not 34 <= y <= 52:
        return False
    lo, hi = (23, 41) if y == 34 else (22, 42) if y == 35 else (21, 43) if y < 47 else (20, 44)
    return lo <= x <= hi and not (y == 52 and x in (20, 44))


paint(jacket,
      lambda x, y: 'v' if (x <= 23 and y <= 46) or (y == 34 and x <= 32) else 'u')
for y in range(38, 51):
    if g[y][32] == 'u':
        g[y][32] = '#'
# 재킷 아랫단 트임(뒤 중심) — 두 줄 사이 1 px 어둠
for y in (49, 50, 51):
    g[y][31] = '#'
# 뒤통수(정면 머리 공과 같은 타원) + 빛 왼쪽 위
CX, CY, RX, RY = 32.0, 21.5, 15.0, 11.5
LX, LY = -0.6, -0.8


def head_col(x, y):
    nx, ny = (x + 0.5 - CX) / RX, (y + 0.5 - CY) / RY
    nz = math.sqrt(max(0.0, 1 - nx * nx - ny * ny))
    d = (nx * LX + ny * LY) * 0.6 + nz * 0.45
    if d > 0.62:
        return 'W'
    if d > 0.2:
        return 'V'
    return 'v'


paint(ell(CX, CY, RX, RY), head_col)
# 목덜미 그림자(머리 아래와 몸이 닿는 줄)
for x in range(N):
    if g[33][x] in 'uv':
        g[33][x] = '#'
# 안테나: 줄기(정면 뿌리 x19·x42 y≈10, 위로 휘어 별까지) + 별 끝(화면 왼쪽 5×4 큼, 오른쪽 3×2 작음 — 정면과 같은 비대칭)
for (x, y) in ((23, 11), (22, 10), (21, 9), (20, 9), (41, 11), (42, 10), (43, 9), (44, 9)):
    g[y][x] = 'u'
    for dx, dy in ((0, -1), (1, 0), (-1, 0)):
        if g[y + dy][x + dx] == '.':
            g[y + dy][x + dx] = '#'
STAR_L = ['..y..', 'yYYYy', '.YYY.', '.y.y.']   # 5×4, x16–20 y5–8
for j, row in enumerate(STAR_L):
    for i, ch in enumerate(row):
        if ch != '.':
            g[5 + j][16 + i] = ch
for (x, y) in ((17, 4), (15, 6), (21, 6)):
    if g[y][x] == '.':
        g[y][x] = '#'
STAR_R = ['yYy', '.y.']   # 3×2, x43–45 y7–8
for j, row in enumerate(STAR_R):
    for i, ch in enumerate(row):
        if ch != '.':
            g[7 + j][43 + i] = ch
g[6][44] = '#'

back_rows = [''.join(r) for r in g]
front_rows = [''.join(r) for r in front]

js = os.path.join(ROOT, 'assets/intro3d/scene/glim_sprites.js')
with open(js, 'w') as f:
    f.write('// INTRO3C 글림 스프라이트(생성: tools/intro3d/glim_sprites_gen.py — 손편집 금지). 정본 docs/CHARACTER_BIBLE.md §2.4·§5.\n')
    f.write("// GLIM_FRONT = assets/species/species_glim.png 그대로(10색). GLIM_BACK = 정면 기하·10색에서 코드 파생. '.' = 투명, 행 0 = 위.\n")
    f.write("// GLIM_ORDER = 정면 채움 순서(문자 → 색인/10 단계, ALPHA 순서). glim.fillStage ≥ 순서인 텍셀만 색, 나머지는 실루엣.\n")
    f.write('export const GLIM_PAL = ' + json.dumps({k: '#%02x%02x%02x' % v for k, v in PAL.items()}) + ';\n')
    f.write(f"export const GLIM_ORDER_ALPHA = '{ALPHA}';\n")
    for name, rows in (('GLIM_FRONT', front_rows), ('GLIM_BACK', back_rows), ('GLIM_ORDER', order_rows)):
        f.write(f'export const {name} = [\n' + ''.join(f"  '{r}',\n" for r in rows) + '];\n')

out = os.path.join(ROOT, 'out/intro3/assets')
os.makedirs(out, exist_ok=True)


def img(rows):
    im = Image.new('RGBA', (N, N), (0, 0, 0, 0))
    for y, r in enumerate(rows):
        for x, ch in enumerate(r):
            if ch != '.':
                im.putpixel((x, y), PAL[ch] + (255,))
    return im


fi, bi = img(front_rows), img(back_rows)
bi.save(os.path.join(out, 'glim_back_64.png'))
fi.save(os.path.join(out, 'glim_front_64.png'))
sheet = Image.new('RGBA', (N * 8 * 2 + 32, N * 8), (18, 10, 42, 255))
for i, im in enumerate((fi, bi)):
    big = im.resize((512, 512), Image.NEAREST)
    sheet.paste(big, (i * 544, 0), big)
sheet.save(os.path.join(out, 'glim_front_back_x8.png'))
# 단계 시트(×4): 0.25 0.7 1.0 1.4 2.0 2.5 3.0 3.5 4.0 4.5 5.0 6.0
stages = [0.25, 0.7, 1.0, 1.4, 2.0, 2.5, 3.0, 3.5, 4.0, 4.5, 5.0, 6.0]
st = Image.new('RGBA', (len(stages) * (N * 4 + 8), N * 4), (18, 10, 42, 255))
for i, s in enumerate(stages):
    im = Image.new('RGBA', (N, N), (0, 0, 0, 0))
    for y in range(N):
        for x in range(N):
            ch = front_rows[y][x]
            if ch == '.':
                continue
            o = ALPHA.index(order_rows[y][x]) / 10
            im.putpixel((x, y), (PAL[ch] if s >= o else (5, 3, 15)) + (255,))
    big = im.resize((N * 4, N * 4), Image.NEAREST)
    st.paste(big, (i * (N * 4 + 8), 0), big)
st.save(os.path.join(out, 'glim_fill_stages_x4.png'))


def bbox(rows):
    xs = [x for r in rows for x, ch in enumerate(r) if ch != '.']
    ys = [y for y, r in enumerate(rows) if r.strip('.')]
    return [min(xs), min(ys), max(xs), max(ys)]


print(json.dumps({'front_bbox': bbox(front_rows), 'back_bbox': bbox(back_rows),
                  'back_colors': sorted({c for r in back_rows for c in r if c != '.'}),
                  'back_opaque': sum(c != '.' for r in back_rows for c in r), 'front_opaque': sum(c != '.' for r in front_rows for c in r)}))
