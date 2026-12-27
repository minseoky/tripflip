"""팔레트 사이클링 시뮬레이터 — bg_<slug>.json 스펙대로 프레임을 렌더한다.

    python3 tools/sprites/cyclepreview.py act1 act2 ...   # 또는 all
→ out/art/<slug>_cycle.png        (프레임 6장 시트, 0.5초 간격)
  out/art/<slug>_cycle_mask.png   (사이클 그룹별 영역 색칠 — 어디가 흐르는지)

클라이언트 구현의 레퍼런스: LUT(33항목)를 틱마다 돌려 레이어를 다시 쓴다(§6.4).
`render(meta, layers, t, mult, reduce_fx)` 는 test_flash_safety.py 가 그대로 쓴다.
"""
import os
import sys
import json
import math
import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, "bg"))
import bglib as B  # noqa: E402

BGDIR = os.path.join(B.ROOT, "assets", "bg")
OUT = os.path.join(B.ROOT, "out", "art")


def list_slugs():
    # *_loop.json 은 루프 시트(프레임 스펙)이지 레이어 세트가 아니다
    return sorted(f[3:-5] for f in os.listdir(BGDIR) if f.startswith("bg_") and f.endswith(".json") and not f.endswith("_loop.json"))


def load(slug):
    with open(os.path.join(BGDIR, "bg_%s.json" % slug), encoding="utf-8") as f:
        meta = json.load(f)
    layers = {l["name"]: B.load_layer(os.path.join(BGDIR, l["file"])) for l in meta["layers"]}
    return meta, layers


def step_of(c, t, mult):
    return int(math.floor(t * c["fps"] * mult + 1e-9))


def make_lut(cycles, layer, t, mult):
    lut = np.arange(33, dtype=np.uint8)
    for c in cycles:
        if c["layer"] != layer:
            continue
        idx, n = c["indices"], len(c["indices"])
        s = step_of(c, t, mult)
        for k in range(n):
            lut[idx[k]] = idx[(k - c["dir"] * s) % n]
    return lut


def wobble_rows(meta, t):
    w = meta.get("wobble")
    if not w:
        return None
    o = np.zeros(B.H, dtype=np.int64)
    y0, y1 = w["y0"], w["y1"]
    ys = np.arange(y0, y1)
    o[y0:y1] = np.round(w["amp"] * np.sin(ys / w.get("ydiv", 12.0) + 2 * math.pi * t / w["period_s"])).astype(np.int64)
    return o


def render(meta, layers, t=0.0, mult=1.0, reduce_fx=False):
    """합성 인덱스 배열(far→mid→near). reduce_fx 면 사이클·물결 정지."""
    out = None
    for name in ("far", "mid", "near"):
        if name not in layers:
            continue
        a = layers[name]
        if not reduce_fx:
            a = make_lut(meta["cycles"], name, t, mult)[a]
            if name == "far":
                o = wobble_rows(meta, t)
                if o is not None:
                    a = B.rows_offset(a, o)
        if out is None:
            out = a.copy()
        else:
            m = a != B.T
            out[m] = a[m]
    return out


def sheet(slug, n=6, dt=0.5):
    meta, layers = load(slug)
    frames = [B.to_rgb(render(meta, layers, k * dt)) for k in range(n)]
    cols, rows = 2, (n + 1) // 2
    sh = Image.new("RGB", (B.W * cols + 4 * (cols + 1), B.H * rows + 4 * (rows + 1)), (60, 64, 90))
    d = ImageDraw.Draw(sh)
    for k, f in enumerate(frames):
        x, y = 4 + (k % cols) * (B.W + 4), 4 + (k // cols) * (B.H + 4)
        sh.paste(Image.fromarray(f), (x, y))
        d.text((x + 4, y + 4), "t=%.1fs" % (k * dt), fill=(255, 255, 255))
    os.makedirs(OUT, exist_ok=True)
    p = os.path.join(OUT, "%s_cycle.png" % slug)
    sh.save(p)
    # 마스크: 그룹별 색
    base = B.to_rgb(render(meta, layers, 0, reduce_fx=True)) // 3
    cols_ = [(255, 60, 60), (60, 255, 60), (80, 140, 255), (255, 255, 60), (255, 60, 255), (60, 255, 255)]
    for gi, c in enumerate(meta["cycles"]):
        m = np.isin(layers[c["layer"]], c["indices"])
        base[m] = cols_[gi % len(cols_)]
    Image.fromarray(base.astype(np.uint8)).save(os.path.join(OUT, "%s_cycle_mask.png" % slug))
    return p


if __name__ == "__main__":
    args = sys.argv[1:] or ["all"]
    slugs = list_slugs() if args == ["all"] else args
    for s in slugs:
        print(sheet(s))
