"""사망 분해(ART_BIBLE §9.2): 임의 스프라이트에 적용하는 마스크·파티클 분해 함수. 결정론(시드 고정), trip32 팔레트 안에서만 색을 만든다.

    from dissolve import dissolve_frames, mask_frames, apply_mask
    frames = dissolve_frames(sprite_rgba, seed=1)        # 36프레임(플래시 1 + 색 분리 5 + 흩어짐 30), 각 (w+2·pad)×(h+2·pad)
    masks  = mask_frames(12, 64)                         # 픽셀 단위 흩어짐 마스크(bool 배열 12장, True = 남음)
    out    = apply_mask(sprite_rgba, masks[5])            # 마스크 한 장을 스프라이트에 적용(런타임 효과 줄이기용 단계 분해에도 사용)
CLI: python3 tools/sprites/dissolve.py [sprite.png ...]  → assets/fx/fx_dissolve_mask.png(+json), out/art/dissolve_demo.png
"""
import os, sys, json, random
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pxlib
from pxlib import PAL

RAMPS = json.load(open(os.path.join(pxlib.ROOT, 'palette', 'trip32_ramps.json')))['ramps']
_DOWN = {}
for _name in ('magenta', 'cyan', 'lime', 'violet', 'orange', 'yellow', 'mauve', 'bg'):
    _r = RAMPS[_name]
    for _i, _v in enumerate(_r):
        if _i > 0 and _v not in _DOWN:
            _DOWN[_v] = _r[_i - 1]
_DOWN.update({0: 0, 6: 2, 5: 6, 4: 3, 3: 2, 2: 1, 1: 0})
LUT = {PAL[i]: i for i in range(32)}


def ramp_down(idx, steps=1):
    for _ in range(steps):
        idx = _DOWN.get(idx, idx)
    return idx


def _rgba_to_idx(im):
    im = im.convert('RGBA')
    a = np.array(im)
    idx = np.full(a.shape[:2], -1, np.int16)
    for y in range(a.shape[0]):
        for x in range(a.shape[1]):
            if a[y, x, 3] >= 128:
                idx[y, x] = LUT[tuple(int(v) for v in a[y, x, :3])]
    return idx


def _idx_to_rgba(idx):
    h, w = idx.shape
    out = np.zeros((h, w, 4), np.uint8)
    for i in range(32):
        m = idx == i
        out[m, :3] = PAL[i]
        out[m, 3] = 255
    return Image.fromarray(out, 'RGBA')


def threshold_map(size_w, size_h=None, seed=7):
    """각 픽셀의 사라지는 순서(0~1). 4×4 블록 군집 + 픽셀 잡음 + 위→아래 스윕. 순위 기반이라 분포가 균일하다."""
    size_h = size_h or size_w
    rng = np.random.RandomState(seed)
    blocks = rng.rand((size_h + 3) // 4, (size_w + 3) // 4)
    b = np.kron(blocks, np.ones((4, 4)))[:size_h, :size_w]
    px = rng.rand(size_h, size_w)
    sweep = np.linspace(0, 1, size_h)[:, None] * np.ones((1, size_w))
    t = 0.40 * b + 0.30 * px + 0.30 * sweep  # 위쪽이 작은 값 → 먼저 사라진다
    order = t.ravel().argsort().argsort().astype(np.float64)
    return (order / (order.size)).reshape(size_h, size_w)


def mask_frames(n=12, size=64, seed=7):
    """True = 남는 픽셀. 프레임 0 은 약 (n-1)/n 가 남고 마지막은 전부 사라진다."""
    t = threshold_map(size, size, seed)
    return [t >= (k + 1) / n for k in range(n)]


def apply_mask(sprite, mask):
    im = sprite.convert('RGBA')
    a = np.array(im)
    m = np.zeros(a.shape[:2], bool)
    mh, mw = mask.shape
    m[:min(mh, m.shape[0]), :min(mw, m.shape[1])] = mask[:m.shape[0], :m.shape[1]]
    a[~m] = 0
    return Image.fromarray(a, 'RGBA')


def _mode_color(block):
    vals = block[block >= 0]
    return int(np.bincount(vals).argmax())


def dissolve_frames(sprite, n_scatter=30, seed=1, pad=20, block=4):
    """플래시 1 + 색 분리 5 + 흩어짐 n_scatter 프레임. 반환: RGBA 이미지 리스트(크기 동일)."""
    rng = random.Random(seed)
    idx = _rgba_to_idx(sprite)
    h, w = idx.shape
    W, H = w + 2 * pad, h + 2 * pad
    ys, xs = np.nonzero(idx >= 0)
    cx, cy = (xs.mean() + pad, ys.mean() + pad) if len(xs) else (W / 2, H / 2)

    def canvas():
        return np.full((H, W), -1, np.int16)

    def put(cv, a, ox=0, oy=0, only=None):
        for y in range(a.shape[0]):
            for x in range(a.shape[1]):
                v = a[y, x]
                if v >= 0:
                    X, Y = x + pad + ox, y + pad + oy
                    if 0 <= X < W and 0 <= Y < H:
                        cv[Y, X] = only if only is not None else v
    frames = []
    # 0: 실루엣 white
    cv = canvas(); put(cv, idx, only=31); frames.append(_idx_to_rgba(cv))
    # 1~5: magenta / cyan 분리
    for d in (2, 2, 3, 4, 4):
        cv = canvas()
        put(cv, idx, -d, 0, only=9)
        put(cv, idx, d, 0, only=13)
        put(cv, idx, 0, 0)
        frames.append(_idx_to_rgba(cv))
    # 6~: 4×4 블록 파티클
    bt = threshold_map((w + block - 1) // block, (h + block - 1) // block, seed + 11)
    parts = []
    for by in range(0, h, block):
        for bx in range(0, w, block):
            blk = idx[by:by + block, bx:bx + block]
            if (blk >= 0).sum() < block * block // 3:
                continue
            col = _mode_color(blk)
            x0, y0 = bx + pad + block / 2, by + pad + block / 2
            start = int(bt[by // block, bx // block] * 10)
            ang = np.arctan2(y0 - cy, x0 - cx) + rng.uniform(-0.5, 0.5)
            sp = rng.uniform(0.5, 2.0)
            parts.append(dict(bx=bx, by=by, blk=blk, col=col, x=x0, y=y0, start=start, vx=sp * np.cos(ang), vy=sp * np.sin(ang) - 0.5,
                              life=rng.randint(20, 30)))
    for t in range(n_scatter):
        cv = canvas()
        for p in parts:
            age = t - p['start']
            if age < 0:
                put_blk = p['blk']
                for yy in range(put_blk.shape[0]):
                    for xx in range(put_blk.shape[1]):
                        if put_blk[yy, xx] >= 0:
                            cv[p['by'] + yy + pad, p['bx'] + xx + pad] = put_blk[yy, xx]
                continue
            if age >= p['life']:
                continue
            x = p['x'] + p['vx'] * age
            y = p['y'] + p['vy'] * age + 0.5 * 0.05 * age * age
            col = ramp_down(p['col'], age // 8)
            size = block if age < p['life'] * 0.55 else (block - 1 if age < p['life'] * 0.8 else block - 2)
            x0, y0 = int(round(x - size / 2)), int(round(y - size / 2))
            for yy in range(size):
                for xx in range(size):
                    X, Y = x0 + xx, y0 + yy
                    if 0 <= X < W and 0 <= Y < H:
                        cv[Y, X] = col
        frames.append(_idx_to_rgba(cv))
    return frames


def dissolve_reduced(sprite, steps=2):
    """효과 줄이기: 램프 −1, −2 로 2단 페이드 후 제거(마지막은 빈 프레임)."""
    idx = _rgba_to_idx(sprite)
    out = []
    for s in range(1, steps + 1):
        a = idx.copy()
        m = a >= 0
        a[m] = np.vectorize(lambda v: ramp_down(int(v), s))(a[m])
        out.append(_idx_to_rgba(a))
    out.append(Image.new('RGBA', sprite.size, (0, 0, 0, 0)))
    return out


def build_mask_sheet(path=None, n=12, size=64):
    ms = mask_frames(n, size)
    sh = Image.new('RGBA', (size * n, size), (0, 0, 0, 0))
    px = sh.load()
    for k, m in enumerate(ms):
        ys, xs = np.nonzero(m)
        for y, x in zip(ys, xs):
            px[k * size + x, y] = PAL[31] + (255,)
    path = path or os.path.join(pxlib.ROOT, 'assets', 'fx', 'fx_dissolve_mask.png')
    pxlib.save(sh, path)
    with open(os.path.splitext(path)[0] + '.json', 'w', encoding='utf-8') as fh:
        json.dump(dict(id='fx_dissolve_mask', kind='fx', size=[size, size], frames=n, ticks=1,
                       note='흰색(T31)=남는 픽셀. 프레임 k 는 스프라이트에 apply_mask 로 적용. 코드: tools/sprites/dissolve.py'), fh, ensure_ascii=False)
    return sh


def demo(sprites, out):
    rows = []
    for sp in sprites:
        fr = dissolve_frames(sp)
        pick = [0, 2, 5, 7, 10, 14, 18, 22, 26, 30, 34]
        rows.append([fr[i] for i in pick])
    W = rows[0][0].width
    H = rows[0][0].height
    sh = Image.new('RGBA', (W * len(rows[0]) * 2, H * len(rows) * 2), (29, 20, 70, 255))
    for r, row in enumerate(rows):
        for c, f in enumerate(row):
            sh.alpha_composite(pxlib.upscale(f, 2), (c * W * 2, r * H * 2))
    sh.save(out)


if __name__ == '__main__':
    build_mask_sheet()
    srcs = sys.argv[1:] or [os.path.join(pxlib.ROOT, 'assets', 'relics', 'relic_neon_heart.png'),
                           os.path.join(pxlib.ROOT, 'assets', 'consum', 'consum_trip_candy.png')]
    ims = [Image.open(p).convert('RGBA') for p in srcs if os.path.exists(p)]
    if ims:
        demo(ims, os.path.join(pxlib.ROOT, 'out', 'art', 'dissolve_demo.png'))
    print('ok')
