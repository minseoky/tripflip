"""③ 판정 보강: 의심 프레임의 고주파 왕복이 에일리어싱인지 내용 이동인지 기준본(고배율 슈퍼샘플)과 비교.

usage:
  python3 tools/intro3d/osc_reference.py list --metrics out/intro1/metrics_r5.json      # 기준본으로 그릴 프레임 목록(n-1,n,n+1)
  bash tools/intro3d/render.sh --frames <목록> --ss 3 --out out/intro1/frames_ref --timing ''
  python3 tools/intro3d/osc_reference.py judge --metrics out/intro1/metrics_r5.json --test out/intro1/frames --ref out/intro1/frames_ref
판정: 같은 타일에서 test 의 왕복 크기 − ref 의 왕복 크기 > 0.06 이면 에일리어싱(렌더 결함), 아니면 내용 이동(기준본도 같은 왕복).
"""
import argparse, json, os, sys
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
from frame_metrics import luma, box_down, tile_hf  # noqa: E402

ALIAS_MARGIN = 0.06


def osc_tiles(d, n):
    h = [tile_hf(box_down(luma(np.asarray(Image.open(f'{d}/f_{k:04d}.png').convert('RGB')).astype(np.float32)), 2)) for k in (n - 1, n, n + 1)]
    d0, d1 = h[1] - h[0], h[2] - h[1]
    return np.where(d0 * d1 < 0, np.minimum(abs(d0), abs(d1)), 0) / (np.mean(h, 0) + 1)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('cmd')
    ap.add_argument('--metrics', required=True)
    ap.add_argument('--test', default='out/intro1/frames')
    ap.add_argument('--ref', default='out/intro1/frames_ref')
    ap.add_argument('--out', default=None)
    a = ap.parse_args()
    m = json.load(open(a.metrics))
    frames = m['3_hf_oscillation']['unexcused']
    if a.cmd == 'list':
        s = sorted({k for n in frames for k in (n - 1, n, n + 1)})
        print(','.join(map(str, s)))
        return
    rows, alias = [], []
    for n in frames:
        t, r = osc_tiles(a.test, n), osc_tiles(a.ref, n)
        i = int(np.argmax(t))
        excess = float((t - r).max())
        rows.append({'frame': n, 'test_max': round(float(t.max()), 4), 'ref_same_tile': round(float(r[i]), 4), 'max_excess_over_ref': round(excess, 4), 'tile_xy1080': [int(i % 16) * 120, int(i // 16) * 120]})
        if excess > ALIAS_MARGIN:
            alias.append(n)
    res = {'margin': ALIAS_MARGIN, 'checked': len(frames), 'aliasing_frames': alias, 'rows': rows}
    out = a.out or a.metrics.replace('.json', '_osc_ref.json')
    json.dump(res, open(out, 'w'), indent=1)
    print(json.dumps({k: v for k, v in res.items() if k != 'rows'}))
    for r in rows:
        print(r)


if __name__ == '__main__':
    main()
