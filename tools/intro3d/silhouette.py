"""INTRO2 손 실루엣 테스트 — 렌더된 흑백 실루엣(손만 흰색, 팔·소매 제외)에서 손가락이 몇 개로 구분되는지 센다.

usage:
  bash tools/intro3d/render.sh --frames <목록> --silhouette R --prefix sil_R_ --out out/intro2/sil
  python3 tools/intro3d/silhouette.py --dir out/intro2/sil --checks assets/intro3d/timeline.json --out out/intro2/silhouette.json
판정(프레임마다):
  1) 마스크 → 정확한 유클리드 거리 변환(Felzenszwalb) → 손바닥 내접원 반지름 rp(= DT 최댓값), 중심 = argmax
  2) 손바닥 = 반지름 ρ = 0.62·rp 원판으로 열기(opening) — 손가락(반폭 < ρ)은 지워지고 손바닥은 남는다
  3) 손가락 후보 = 마스크 − (손바닥을 2 px 넓힌 것), 연결 성분 중 길이(최대 지름) ≥ 0.6·rp 이고 넓이 ≥ 0.12·rp² 인 것
  기대 수(timeline.silhouetteChecks[].expect) 이상이면 통과. 디버그 이미지(성분별 색)를 같은 폴더에 sil_dbg_*.png 로 남긴다.
"""
import argparse, glob, json, os, re
import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
INF = 1e12
LEN_K, AREA_K = 0.6, 0.12   # 손가락 성분 최소 길이·넓이(손바닥 내접원 반지름 rp 기준). 0.9/0.25 는 위에서 내려다본(단축된) 손가락을 놓쳤다(r1 검토)


def edt1d(f):
    n = len(f); v = np.zeros(n, int); z = np.zeros(n + 1); d = np.zeros(n)
    k = 0; v[0] = 0; z[0] = -INF; z[1] = INF
    for q in range(1, n):
        s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k])
        while s <= z[k]:
            k -= 1
            s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k])
        k += 1; v[k] = q; z[k] = s; z[k + 1] = INF
    k = 0
    for q in range(n):
        while z[k + 1] < q:
            k += 1
        d[q] = (q - v[k]) ** 2 + f[v[k]]
    return d


def edt(mask):
    """mask True 픽셀에서 가장 가까운 False 까지의 거리(px)."""
    f = np.where(mask, INF, 0.0)
    tmp = np.array([edt1d(col) for col in f.T]).T
    return np.sqrt(np.array([edt1d(row) for row in tmp]))


def label(mask):
    """4-연결 성분 번호(최소 번호 전파, 수렴까지 반복)."""
    big = np.iinfo(np.int64).max
    lab = np.where(mask, np.arange(mask.size, dtype=np.int64).reshape(mask.shape) + 1, 0)
    while True:
        nb = np.where(lab > 0, lab, big)
        m = nb.copy()
        m[1:] = np.minimum(m[1:], nb[:-1]); m[:-1] = np.minimum(m[:-1], nb[1:])
        m[:, 1:] = np.minimum(m[:, 1:], nb[:, :-1]); m[:, :-1] = np.minimum(m[:, :-1], nb[:, 1:])
        m = np.where(mask, m, 0)
        if np.array_equal(m, lab):
            return lab
        lab = m


def analyze(path, dbg_path=None):
    im = np.asarray(Image.open(path).convert('L')) > 127
    ys, xs = np.nonzero(im)
    if len(ys) < 50:
        return {'empty': True, 'fingers': 0}
    y0, y1, x0, x1 = max(ys.min() - 6, 0), ys.max() + 7, max(xs.min() - 6, 0), xs.max() + 7
    m = im[y0:y1, x0:x1]
    sc = 1
    while max(m.shape) / sc > 320:
        sc += 1
    if sc > 1:   # 평균 풀링 축소(실루엣 모양 보존)
        h, w = m.shape[0] // sc * sc, m.shape[1] // sc * sc
        m = m[:h, :w].reshape(h // sc, sc, w // sc, sc).mean((1, 3)) > 0.5
    dt = edt(m)
    rp = float(dt.max())
    rho = 0.62 * rp
    core = dt > rho
    palm = edt(~core) <= rho + 0.5 if core.any() else np.zeros_like(m)
    palm_wide = edt(~palm) <= 2.0 if palm.any() else palm
    fingers = m & ~palm_wide
    lab = label(fingers)
    comps = []
    for l in np.unique(lab[lab > 0]):
        yy, xx = np.nonzero(lab == l)
        area = len(yy)
        pts = np.stack([yy, xx], 1).astype(float)
        c = pts.mean(0)
        ext = 2 * float(np.sqrt(((pts - c) ** 2).sum(1).max()))
        if ext >= LEN_K * rp and area >= AREA_K * rp * rp:
            comps.append({'area': int(area), 'length_px': round(ext * sc, 1), 'center': [int(c[1] * sc + x0), int(c[0] * sc + y0)]})
    if dbg_path:
        rgb = np.zeros(m.shape + (3,), np.uint8)
        rgb[m] = (90, 90, 90); rgb[palm] = (60, 60, 160)
        cols = [(255, 80, 80), (80, 255, 80), (80, 160, 255), (255, 220, 60), (255, 80, 255), (60, 255, 255), (255, 160, 60)]
        k = 0
        for l in np.unique(lab[lab > 0]):
            yy, xx = np.nonzero(lab == l)
            pts = np.stack([yy, xx], 1).astype(float)
            ext = 2 * float(np.sqrt(((pts - pts.mean(0)) ** 2).sum(1).max()))
            if ext >= LEN_K * rp and len(yy) >= AREA_K * rp * rp:
                rgb[yy, xx] = cols[k % len(cols)]; k += 1
            else:
                rgb[yy, xx] = (140, 140, 140)
        Image.fromarray(rgb).resize((rgb.shape[1] * 2, rgb.shape[0] * 2), Image.NEAREST).save(dbg_path)
    return {'empty': False, 'fingers': len(comps), 'palm_radius_px': round(rp * sc, 1), 'scale': sc, 'components': comps, 'box': [int(x0), int(y0), int(x1), int(y1)]}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dir', default='out/intro2/sil')
    ap.add_argument('--checks', default='assets/intro3d/timeline.json')
    ap.add_argument('--out', default='out/intro2/silhouette.json')
    a = ap.parse_args()
    tl = json.load(open(os.path.join(ROOT, a.checks)))
    rows, fails = [], []
    for chk in tl['silhouetteChecks']:
        for f in chk['frames']:
            p = os.path.join(ROOT, a.dir, f"sil_{chk['hand']}_{f:04d}.png")
            if not os.path.exists(p):
                fails.append({'hand': chk['hand'], 'frame': f, 'why': 'missing'}); continue
            r = analyze(p, os.path.join(ROOT, a.dir, f"sil_dbg_{chk['hand']}_{f:04d}.png"))
            r.update({'hand': chk['hand'], 'frame': f, 'expect': chk['expect'], 'expectMax': chk.get('expectMax'),
                      'pass': r['fingers'] >= chk['expect'] and r['fingers'] <= chk.get('expectMax', 99)})
            rows.append(r)
            if not r['pass']:
                fails.append({'hand': chk['hand'], 'frame': f, 'fingers': r['fingers'], 'expect': chk['expect']})
    cn = tl.get('silhouetteCanonical')
    if cn:
        for h in ('right', 'left'):
            for v in ('dorsal', 'palmar'):
                p = os.path.join(ROOT, a.dir, f'canon_{h}_{v}_0000.png')
                if not os.path.exists(p):
                    fails.append({'hand': h, 'view': v, 'why': 'missing'}); continue
                r = analyze(p, os.path.join(ROOT, a.dir, f'canon_dbg_{h}_{v}.png'))
                r.update({'hand': h, 'view': v, 'frame': None, 'expect': cn['expect'], 'pass': r['fingers'] >= cn['expect']})
                rows.append(r)
                if not r['pass']:
                    fails.append({'hand': h, 'view': v, 'fingers': r['fingers'], 'expect': cn['expect']})
    for e in tl.get('silhouetteCanonicalExtra', []):
        tag = f"{e['pose']}_{e['view']}_{'bag' if e.get('bag') else 'nobag'}"
        p = os.path.join(ROOT, a.dir, f'canonx_{tag}_0000.png')
        if not os.path.exists(p):
            fails.append({'canon': tag, 'why': 'missing'}); continue
        r = analyze(p, os.path.join(ROOT, a.dir, f'canonx_dbg_{tag}.png'))
        ok = r['fingers'] >= e['expect'] and r['fingers'] <= e.get('expectMax', 99)
        r.update({'hand': 'right', 'view': tag, 'frame': None, 'expect': e['expect'], 'expectMax': e.get('expectMax'), 'pass': ok})
        rows.append(r)
        if not ok:
            fails.append({'canon': tag, 'fingers': r['fingers'], 'expect': e['expect'], 'expectMax': e.get('expectMax')})
    res = {'checked': len(rows), 'failed': len(fails), 'fails': fails, 'rows': rows}
    json.dump(res, open(os.path.join(ROOT, a.out), 'w'), indent=1)
    print(json.dumps({'checked': len(rows), 'failed': len(fails), 'fails': fails, 'counts': [(r['hand'], r['frame'] if r['frame'] is not None else r.get('view'), r['fingers']) for r in rows]}))


if __name__ == '__main__':
    main()
