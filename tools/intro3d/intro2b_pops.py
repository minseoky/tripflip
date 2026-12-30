"""INTRO2B 의도 외 팝핑 검사: 전 프레임 MAD(내부 격자) 가 이웃 중앙값의 2.5배 & +1.2 넘는 프레임(컷·flicker·의도 단계 제외)
과 국소 팝(16×9 타일 하나의 MAD 가 앞뒤 프레임 타일 MAD 의 4배 & > 6 — v3 f60 왼벽 얼룩 같은 한 프레임 결함) 목록.
usage: python3 tools/intro3d/intro2b_pops.py [--json out/intro2b/pops.json]"""
import argparse, json
import numpy as np
from PIL import Image

LV = {1: 360, 2: 216, 3: 135}


def grid(v, n):
    a = np.asarray(Image.open(f'out/intro2b/frames_v{v}/f_{n:04d}.png').convert('L')).astype(np.float32)
    k = 1080 // LV[v]
    return a[k // 2::k, k // 2::k]


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--json', default='out/intro2b/pops.json'); a = ap.parse_args()
    tl = json.load(open('assets/intro3d/timeline.json'))
    excl = set()
    for s in tl['shots']:
        if s.get('cutIn'): excl.add(s['start'])
    for fl in tl['flicker']:
        for f in fl['frames']: excl.update({f, f + 1, f + 2})
    for s in tl['intendedSteps']: excl.update({s['frame'], s['frame'] + 1})
    out = {}
    for v in LV:
        prev = grid(v, 0); mads = [0.0]; tiles = [None]
        for n in range(1, 450):
            cur = grid(v, n); d = np.abs(cur - prev)
            mads.append(float(d.mean()))
            h, w = d.shape
            tiles.append(d[: h // 9 * 9, : w // 16 * 16].reshape(9, h // 9, 16, w // 16).mean(axis=(1, 3)))
            prev = cur
        glob, loc = [], []
        for n in range(2, 449):
            if n in excl or n + 1 in excl: continue
            nb = np.median(mads[max(1, n - 3):n] + mads[n + 1:n + 4])
            if mads[n] > 2.5 * nb and mads[n] > nb + 1.2: glob.append([n, round(mads[n], 2), round(float(nb), 2)])
            # 국소 팝: n 에서 바뀌고 n+1 에서 되돌아감(타일이 두 번 크게 바뀌고 앞뒤 프레임은 조용)
            t0, t1, tp, tn = tiles[n], tiles[n + 1], tiles[n - 1], tiles[min(n + 2, 449)]
            calm = np.maximum(tp, tn)
            m = (t0 > 6) & (t1 > 6) & (t0 > 4 * calm) & (t1 > 4 * calm)
            if m.any(): loc.append([n, int(m.sum())])
        out[f'v{v}'] = {'global_spikes': glob, 'local_pops': loc}
        print(f'v{v} ({LV[v]}p): global spikes {len(glob)} {glob[:6]}  local pops {len(loc)} {loc[:8]}')
    json.dump(out, open(a.json, 'w'), indent=1)


if __name__ == '__main__':
    main()
