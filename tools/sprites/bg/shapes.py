"""배경용 손설계 오브젝트(버섯·눈·별·카드·칩) — 인덱스 배열로 레이어에 그린다."""
import numpy as np
import bglib as B
from bglib import XX, YY, T


def mushroom(layer, cx, base, cap_w, cap_h, stem_h, stem_w, cols, drips=(), spots=(), lean=0, flip=False, rng=None):
    """절차 버섯. cols: dict(body, shade, hi, under, stem, stem_sh, spot, rim) 인덱스(없는 키는 body).
    cx: 중심 x, base: 바닥 y, cap_h: 갓 높이(위로 둥근 부분), drips: [(dx, 길이, 폭)], spots: [(dx, dy, rx, ry)]."""
    g = lambda k, d="body": cols.get(k, cols[d])
    cap_y = base - stem_h              # 갓 아랫선 y
    sgn = -1 if flip else 1
    # 줄기(아래로 퍼지는 사다리꼴 + 갓 쪽 약간 좁게)
    ys = np.arange(int(cap_y - 2), int(base) + 1)
    for y in ys:
        tt = (y - cap_y) / max(1, stem_h)                      # 0 위 … 1 아래
        w = stem_w * (0.78 + 0.42 * tt ** 2)
        xc = cx + lean * (1 - tt)
        x0, x1 = int(round(xc - w / 2)), int(round(xc + w / 2))
        if 0 <= y < B.H:
            xa, xb = max(0, x0), min(B.W, x1)
            if xa < xb:
                layer[y, xa:xb] = g("stem")
                # 오른쪽 그림자 띠(1/3), 왼쪽 하이라이트 1px
                sh = max(xa, xb - max(2, int(w * 0.34)))
                layer[y, sh:xb] = g("stem_sh", "stem")
                if x0 >= 0 and "rim" in cols:
                    layer[y, xa] = g("rim")
    # 갓
    cxl = cx + lean
    dx = (XX - cxl) / (cap_w / 2.0)
    dy = (YY - cap_y) / float(cap_h)
    top = (dx * dx + dy * dy <= 1.0) & (YY <= cap_y)
    # 아랫면: 얇은 타원(주름 면)
    und = ((XX - cxl) / (cap_w / 2.0)) ** 2 + ((YY - cap_y) / max(2.0, cap_h * 0.22)) ** 2 <= 1.0
    und &= YY > cap_y
    # 녹아내림: 갓 가장자리에서 아래로 늘어지는 막대
    dm = np.zeros_like(top)
    for ddx, ln, wd in drips:
        xx = cxl + ddx
        m = (np.abs(XX - xx) <= wd / 2.0) & (YY >= cap_y) & (YY <= cap_y + ln)
        m |= ((XX - xx) ** 2 + (YY - (cap_y + ln)) ** 2) <= (wd / 2.0 + 0.4) ** 2
        dm |= m
    body_m = top | und | dm
    # 셰이딩: 좌상 광원 3단
    lam = -dx * 0.55 - dy * 0.75 + np.sqrt(np.clip(1 - dx * dx - dy * dy, 0, 1)) * 0.45
    cap_col = B.bands(lam, (0.28, 0.72), [g("shade"), g("body"), g("hi")])
    layer[top] = cap_col[top]
    layer[und] = g("under")
    layer[dm & ~top] = np.where(dx[dm & ~top] < 0, g("body"), g("shade"))
    for sx, sy, rx, ry in spots:
        sm = (((XX - (cxl + sx)) / rx) ** 2 + ((YY - (cap_y + sy)) / ry) ** 2 <= 1.0) & top
        layer[sm] = g("spot")
    if "rim" in cols:
        # 갓 윗면 좌측 1px 림
        edge = top & ~np.roll(top, 1, axis=1)
        layer[edge & (dx < -0.2)] = g("rim")
    return layer


def eye(layer, x, y, w=15, h=9, iris=13, pupil=6, white=31, edge=6):
    """눈알 오브젝트(가로 w×세로 h). 외곽선 edge."""
    cx, cy = x + w / 2.0 - 0.5, y + h / 2.0 - 0.5
    dx, dy = (XX - cx) / (w / 2.0), (YY - cy) / (h / 2.0)
    m = dx * dx + dy * dy <= 1.0
    inner = dx * dx + dy * dy <= 0.72
    layer[m] = edge
    layer[inner] = white
    ir = (XX - cx) ** 2 + (YY - cy) ** 2 <= (h * 0.36) ** 2
    layer[ir & inner] = iris
    pr = (XX - cx) ** 2 + (YY - cy) ** 2 <= (h * 0.17) ** 2
    layer[pr & inner] = pupil
    return layer


def sparkle(layer, x, y, r=2, color=31, core=None):
    """4점 별(십자) — 중심 (x,y), 팔 길이 r."""
    for k in range(-r, r + 1):
        for (px, py) in ((x + k, y), (x, y + k)):
            if 0 <= px < B.W and 0 <= py < B.H:
                layer[py, px] = color
    if core is not None and 0 <= x < B.W and 0 <= y < B.H:
        layer[y, x] = core
    return layer


def star5(layer, cx, cy, r, color, hi=None, rot=-np.pi / 2):
    """채워진 5각별(칩에 박히는 별)."""
    ang = np.arctan2(YY - cy, XX - cx) - rot
    rr = np.hypot(XX - cx, YY - cy)
    a = np.mod(ang, 2 * np.pi / 5) - np.pi / 5
    # 별 윤곽: 안쪽 반경 0.42r, 바깥 r
    t = np.abs(a) / (np.pi / 5)
    lim = r * (0.42 + 0.58 * (1 - t))
    m = rr <= lim
    layer[m] = color
    if hi is not None:
        layer[m & (XX < cx) & (YY < cy)] = hi
    return layer


def capsule_mask(x0, y0, x1, y1, r):
    """두 점 사이 둥근 막대(캡슐) 마스크(국소 계산)."""
    xa, xb = int(max(0, min(x0, x1) - r - 2)), int(min(B.W, max(x0, x1) + r + 3))
    ya, yb = int(max(0, min(y0, y1) - r - 2)), int(min(B.H, max(y0, y1) + r + 3))
    m = np.zeros((B.H, B.W), dtype=bool)
    if xa >= xb or ya >= yb:
        return m
    px, py = XX[ya:yb, xa:xb], YY[ya:yb, xa:xb]
    vx, vy = x1 - x0, y1 - y0
    L2 = vx * vx + vy * vy
    t = np.clip(((px - x0) * vx + (py - y0) * vy) / L2, 0, 1) if L2 > 0 else 0.0
    d = np.hypot(px - (x0 + t * vx), py - (y0 + t * vy))
    m[ya:yb, xa:xb] = d <= r
    return m


def saguaro(layer, x, base, h, r, cols, depth=2, arms=((0.55, -1, 0.34), (0.38, 1, 0.3))):
    """프랙탈 선인장: 줄기 + 팔(가로→위), 팔 끝에서 다시 작은 팔이 갈라진다."""
    M = np.zeros((B.H, B.W), dtype=bool)
    M |= capsule_mask(x, base, x, base - h, r)

    def arm(ax, ay, sgn, ln, rr, d):
        out = ln * 0.55
        up = ln
        ex = ax + sgn * out
        m = capsule_mask(ax, ay, ex, ay, rr) | capsule_mask(ex, ay, ex, ay - up, rr)
        if d > 0:
            m |= arm(ex, ay - up * 0.62, -sgn, ln * 0.5, max(1.5, rr - 0.8), d - 1)
            m |= arm(ex, ay - up * 0.9, sgn, ln * 0.42, max(1.5, rr - 1.0), d - 1)
        return m

    for yf, sgn, lf in arms:
        M |= arm(x, base - h * yf, sgn, h * lf, max(2.0, r - 0.6), depth - 1)
    layer[M] = cols["body"]
    left = M & ~np.roll(M, 1, axis=1)
    right = M & ~np.roll(M, -1, axis=1)
    layer[left] = cols.get("rim", cols["body"])
    layer[right] = cols.get("shade", cols["body"])
    return layer


def disc_into(M, x, y, r):
    """마스크 M 에 원판을 OR (국소 계산)."""
    xa, xb = int(max(0, x - r - 1)), int(min(B.W, x + r + 2))
    ya, yb = int(max(0, y - r - 1)), int(min(B.H, y + r + 2))
    if xa >= xb or ya >= yb:
        return
    M[ya:yb, xa:xb] |= (XX[ya:yb, xa:xb] - x) ** 2 + (YY[ya:yb, xa:xb] - y) ** 2 <= r * r


def tentacle(layer, path, r0, r1, cols, suckers=True):
    """촉수: path=[(x,y),...] 점열을 따라 반지름 r0→r1 로 가늘어지는 몸 + 셀 셰이딩 + 빨판.
    cols: dict(body, shade, hi, sucker)."""
    M = np.zeros((B.H, B.W), dtype=bool)
    n = len(path)
    pos = []
    for i, (x, y) in enumerate(path):
        rr = r0 + (r1 - r0) * i / max(1, n - 1)
        disc_into(M, x, y, rr)
        pos.append((x, y, rr))
    layer[M] = cols["body"]
    # 아래·오른쪽 가장자리 그림자, 위·왼쪽 하이라이트
    sh = M & ~np.roll(np.roll(M, -2, axis=0), -2, axis=1)
    sh |= M & ~np.roll(M, -3, axis=0)
    hi = M & ~np.roll(np.roll(M, 2, axis=0), 2, axis=1)
    layer[sh] = cols["shade"]
    layer[hi & ~sh] = cols["hi"]
    if suckers:
        for i in range(2, n - 3, 4):
            x, y, rr = pos[i]
            nx, ny = path[min(n - 1, i + 1)][0] - path[i - 1][0], path[min(n - 1, i + 1)][1] - path[i - 1][1]
            ln = max(1e-6, math.hypot(nx, ny))
            # 안쪽(휘어 들어가는 쪽) 법선
            px, py = -ny / ln, nx / ln
            sx, sy = int(round(x + px * rr * 0.35)), int(round(y + py * rr * 0.35))
            if 0 <= sx < B.W - 1 and 0 <= sy < B.H - 1 and M[sy, sx] and rr > 3.0:
                layer[sy:sy + 2, sx:sx + 2] = cols["sucker"]
    return M


import math  # noqa: E402  (tentacle 에서 사용)
