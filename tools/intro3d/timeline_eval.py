"""timeline.json 평가기 — assets/intro3d/scene/timeline.js 의 파이썬 판(이식 참조 구현).
규칙(schema.md §3): 키 [frame, value, {cut?, stop?}], cut 키에서 독립 구간으로 끊음, interp qh(5차 에르미트·키 가속도 0) / linear / step.
"""
import json, math


def _split(keys):
    parts, cur = [], []
    for k in keys:
        if len(k) > 2 and k[2].get('cut') and cur:
            parts.append(cur); cur = []
        cur.append(k)
    if cur:
        parts.append(cur)
    return parts


def _comp(v, c):
    return v if c < 0 else v[c]


def _vel(keys, i, c):
    k = keys[i]
    if i == 0 or i == len(keys) - 1 or (len(k) > 2 and k[2].get('stop')):
        return 0.0
    a, b = keys[i - 1], keys[i + 1]
    p0, p1, p2 = _comp(a[1], c), _comp(k[1], c), _comp(b[1], c)
    d0, d1 = (p1 - p0) / (k[0] - a[0]), (p2 - p1) / (b[0] - k[0])
    if d0 * d1 <= 0:
        return 0.0
    v = (p2 - p0) / (b[0] - a[0])
    cap = 2 * min(abs(d0), abs(d1))
    return math.copysign(min(abs(v), cap), v)


def eval_track(track, f):
    parts = _split(track['keys'])
    keys = parts[0]
    for p in parts:
        if f >= p[0][0]:
            keys = p
    interp = track.get('interp', 'qh')
    if f <= keys[0][0]:
        return keys[0][1]
    if f >= keys[-1][0]:
        return keys[-1][1]
    i = 0
    while f >= keys[i + 1][0]:
        i += 1
    k0, k1 = keys[i], keys[i + 1]
    h = k1[0] - k0[0]
    s = (f - k0[0]) / h
    vec = isinstance(k0[1], list)
    comps = range(len(k0[1])) if vec else [-1]
    if interp == 'step':
        return k0[1]
    out = []
    for c in comps:
        x0, x1 = _comp(k0[1], c), _comp(k1[1], c)
        if interp == 'linear':
            out.append(x0 + (x1 - x0) * s)
            continue
        s2, s3 = s * s, s * s * s
        s4, s5 = s3 * s, s3 * s2
        H0 = 1 - 10 * s3 + 15 * s4 - 6 * s5
        H1 = s - 6 * s3 + 8 * s4 - 3 * s5
        H4 = -4 * s3 + 7 * s4 - 3 * s5
        H5 = 10 * s3 - 15 * s4 + 6 * s5
        out.append(H0 * x0 + H1 * h * _vel(keys, i, c) + H4 * h * _vel(keys, i + 1, c) + H5 * x1)
    return out if vec else out[0]


def handheld(spec, f, fps):
    o = {}
    for t in spec:
        o[t['axis']] = o.get(t['axis'], 0.0) + t['amp'] * math.sin(2 * math.pi * t['hz'] * f / fps + t['phase'])
    return o


def cut_frames(tl):
    s = set()
    for tr in tl['tracks'].values():
        for k in tr['keys']:
            if len(k) > 2 and k[2].get('cut'):
                s.add(k[0])
    return sorted(s)


def camera(tl, f):
    """손떨림 포함 카메라 위치·타깃·fov(회전 오프셋은 별도 반환)."""
    P = lambda n: eval_track(tl['tracks'][n], f)
    pos, tgt = P('cam.pos'), P('cam.target')
    hh, he = handheld(tl['handheld'], f, tl['meta']['fps']), P('cam.shake')
    pos = [pos[0] + hh.get('x', 0) * he, pos[1] + hh.get('y', 0) * he, pos[2] + hh.get('z', 0) * he]
    rot = [hh.get('yaw', 0) * he, hh.get('pitch', 0) * he, P('cam.roll') + hh.get('roll', 0) * he]
    return {'pos': pos, 'target': tgt, 'fov': P('cam.fov'), 'rot': rot, 'ortho': P('cam.ortho')}


if __name__ == '__main__':
    import sys
    tl = json.load(open(sys.argv[1] if len(sys.argv) > 1 else 'assets/intro3d/timeline.json'))
    for f in (0, 60, 119, 120, 209, 210, 360, 449):
        print(f, camera(tl, f))
