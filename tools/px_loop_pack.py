"""PX3: record.mjs 가 뽑은 PNG 시퀀스 → 루프 시트 + far 정지 프레임(같은 팔레트).

    python3 tools/px_loop_pack.py <frames_dir> <slug> <x,y,w,h> --fps 8 --cols 8 [--out assets/bg_px_candidates/<slug>] [--max 96]

- frames_dir/*.png 를 이름순으로 읽는다(마지막 프레임이 t=T 의 비교용이면 --drop-last).
- 프레임 0 의 전체 화면을 bg_<slug>_far.png 로(정지 폴백), 영역 x,y,w,h 를 모든 프레임에서 잘라 bg_<slug>_loop.png(격자 시트, 가로 cols 칸)로 쓴다.
  둘은 하나의 팔레트(P 모드, ≤ max 색)를 공유 → 프레임 0 의 영역은 far 와 바이트 동일.
- bg_<slug>_loop.json: { id, kind, frames, fps, x, y, w, h, cols, seconds }
"""
import glob
import json
import os
import sys
import numpy as np
from PIL import Image


def main():
    a = sys.argv[1:]
    opt = {"--fps": 8, "--cols": 8, "--max": 96}
    out = None
    drop_last = False
    pos = []
    i = 0
    while i < len(a):
        if a[i] in opt:
            opt[a[i]] = int(a[i + 1]); i += 2
        elif a[i] == "--out":
            out = a[i + 1]; i += 2
        elif a[i] == "--drop-last":
            drop_last = True; i += 1
        else:
            pos.append(a[i]); i += 1
    fdir, slug, reg = pos
    x, y, w, h = [int(v) for v in reg.split(",")]
    out = out or os.path.join("assets", "bg_px_candidates", slug)
    os.makedirs(out, exist_ok=True)
    files = sorted(glob.glob(os.path.join(fdir, "*.png")))
    if drop_last:
        files = files[:-1]
    frames = [np.array(Image.open(f).convert("RGB")) for f in files]
    n = len(frames)
    allc = np.unique(np.concatenate([f.reshape(-1, 3) for f in frames]), axis=0)
    print("%d frames, %d unique colors" % (n, len(allc)))
    maxc = opt["--max"]
    if len(allc) > maxc:
        # 모든 프레임의 색 분포로 공동 팔레트(중앙절단) → 각 프레임 최근접 매핑
        cat = np.concatenate([f[::2, ::2].reshape(-1, 3) for f in frames[:: max(1, n // 12)]])
        big = Image.fromarray(cat.reshape(1, -1, 3))
        q = big.quantize(colors=maxc, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
        pal = np.array(q.getpalette()[: maxc * 3]).reshape(-1, 3).astype(np.int32)
        print("reduced to %d colors" % len(pal))
    else:
        pal = allc.astype(np.int32)

    def index(rgb):
        flat = rgb.reshape(-1, 3).astype(np.int32)
        key = flat[:, 0] * 65536 + flat[:, 1] * 256 + flat[:, 2]
        pk = pal[:, 0] * 65536 + pal[:, 1] * 256 + pal[:, 2]
        order = np.argsort(pk)
        pos_ = np.searchsorted(pk[order], key)
        pos_ = np.clip(pos_, 0, len(pk) - 1)
        exact = pk[order][pos_] == key
        res = np.zeros(len(key), np.uint8)
        res[exact] = order[pos_[exact]]
        if (~exact).any():
            miss = flat[~exact]
            d = ((miss[:, None, :] - pal[None, :, :]) ** 2).sum(-1)
            res[~exact] = d.argmin(1)
        return res.reshape(rgb.shape[:2])

    def save_p(arr, path):
        im = Image.fromarray(arr, "P")
        flat = [int(v) for c in pal for v in c]
        im.putpalette(flat + [0] * (768 - len(flat)))
        im.save(path, optimize=True)
        return os.path.getsize(path)

    idx = [index(f) for f in frames]
    far_sz = save_p(idx[0], os.path.join(out, "bg_%s_far.png" % slug))
    cols = opt["--cols"]
    rows = (n + cols - 1) // cols
    sheet = np.zeros((rows * h, cols * w), np.uint8)
    for k in range(n):
        r, c = divmod(k, cols)
        sheet[r * h:(r + 1) * h, c * w:(c + 1) * w] = idx[k][y:y + h, x:x + w]
    sh_sz = save_p(sheet, os.path.join(out, "bg_%s_loop.png" % slug))
    meta = {"id": "bg_%s_loop" % slug, "kind": "bg", "title": "타이틀 far 루프 시트(움직이는 영역만; 프레임 0 = far)", "frames": n, "fps": opt["--fps"],
            "seconds": round(n / opt["--fps"], 3), "x": x, "y": y, "w": w, "h": h, "cols": cols, "rows": rows,
            "size": [w, h], "sheet": [cols * w, rows * h]}
    with open(os.path.join(out, "bg_%s_loop.json" % slug), "w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False, indent=1)
    print("far %d B, loop sheet %dx%d %d B (%.2f MB), colors %d" % (far_sz, cols * w, rows * h, sh_sz, sh_sz / 1e6, len(pal)))


if __name__ == "__main__":
    main()
