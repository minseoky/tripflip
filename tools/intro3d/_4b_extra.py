#!/usr/bin/env python3
"""INTRO4B 임시: body_anchor.json 에서 추가 수치(컷 시작 yaw, C4 팬 속도, C5 카메라 표류, C3 왼손 정지, 손 크기) + 손가락 분리(피부 색 거리 마스크)."""
import json, math, sys
import numpy as np
from PIL import Image

BA = json.load(open('out/intro4b/body_anchor.json'))
R = BA['rows']
W, H = 960, 540
def d3(a, b): return math.dist(a, b)

print('## 컷 시작 프레임 카메라(yaw=방위, pitch, fov, pos)')
for cid, s, e, cut in [(c['id'], c['start'], c['end'], c['cutIn']) for c in BA['cutTable']]:
    r = R[s]['cam']
    print(f"{cid} f{s}: yaw {r['yaw']} pitch {r['pitch']} fov {r['fov']} pos {r['pos']} cut={cut}")

print('\n## C4 고개 팬(584–629): 프레임별 yaw 변화(°/f) → 내부 240 px 환산(px/f = Δyaw/fov×240)')
for f in range(584, 630):
    a, b = R[f - 1]['cam'], R[f]['cam']
    dy = b['yaw'] - a['yaw']; dy = (dy + 180) % 360 - 180
    px = abs(dy) / b['fov'] * 240
    if abs(dy) > 1.0: print(f"f{f}: Δyaw {dy:+.2f}°  ≈ {px:.1f} 내부px/f  ({abs(dy)*30:.0f}°/s) body.yaw {R[f]['body']['yaw']}")
tot = (R[629]['cam']['yaw'] - R[584]['cam']['yaw'] + 180) % 360 - 180
print('total yaw 584→629:', round(tot, 1), '° in 45 f (1.5 s)')

print('\n## C5 카메라 표류(눈을 떠남)')
for f in (630, 700, 750, 800, 850, 866, 899):
    r = R[f]
    print(f"f{f}: cam {r['cam']['pos']} eye {r['body']['eye']} cam↔eye {r['body']['camToEye_m']} m, R shoulder {r['hands']['R']['shoulder']} vs body {r['body']['shoulderR']} diff {r['hands']['R']['shoulderVsBody_m']} m, wristToCam {r['hands']['R']['wristToCam_m']}")
p0, p1 = R[630]['cam']['pos'], R[899]['cam']['pos']
print('cam 630→899 vector', [round(b - a, 3) for a, b in zip(p0, p1)], 'dist', round(d3(p0, p1), 3))
print('dist to window center (0,1.3,-2): 630', round(d3(p0, [0, 1.3, -2]), 3), '899', round(d3(p1, [0, 1.3, -2]), 3))
s0, s1 = R[630]['hands']['R']['shoulder'], R[899]['hands']['R']['shoulder']
print('R shoulder 630→899 vector', [round(b - a, 3) for a, b in zip(s0, s1)], 'dist', round(d3(s0, s1), 3))

print('\n## C3 왼손 정지(330–509): 화면 손바닥 좌표 범위(px@960)')
xs = [R[f]['hands']['L']['scr']['palm'][0] * W for f in range(330, 510)]
ys = [R[f]['hands']['L']['scr']['palm'][1] * H for f in range(330, 510)]
print('L palm x', round(min(xs), 1), round(max(xs), 1), 'y', round(min(ys), 1), round(max(ys), 1))
ws = [R[f]['hands']['L']['wrist'] for f in range(330, 510)]
print('L wrist world range (m):', [round(max(w[i] for w in ws) - min(w[i] for w in ws), 4) for i in range(3)])

print('\n## 손 크기(손바닥 중심→중지 끝 화면 길이, 내부 240 px 기준) 컷별 대표')
for f in (345, 368, 390, 480, 520, 542, 575, 629, 680, 765, 850):
    h = R[f]['hands']['R']
    L = math.hypot((h['scr']['midTip'][0] - h['scr']['palm'][0]) * 240, (h['scr']['midTip'][1] - h['scr']['palm'][1]) * 135)
    print(f"f{f}: palm→midTip {L:.1f} 내부px, wristToCam {h['wristToCam_m']} m, palm scr {h['scr']['palm'][:2]}")

print('\n## C4 1인칭 손 카메라 거리(최소) 530–552')
print(min((R[f]['hands']['R']['wristToCam_m'], f) for f in range(526, 553)))

# 손가락 분리: 피부 색 거리 마스크(손바닥 중심 4×4 블록 색을 기준색으로)
def internal(f):
    a = np.asarray(Image.open(f'out/intro4b/frames/f_{f:04d}.png').convert('RGB'), dtype=np.float32)
    return a.reshape(135, 4, 240, 4, 3).mean(axis=(1, 3))
def runs(line):
    out, cur, n = [], line[0], 0
    for v in line:
        if v == cur: n += 1
        else: out.append((cur, n)); cur, n = v, 1
    out.append((cur, n)); return out
print('\n## 손가락 분리(내부 240×135): 손가락을 가로지르는 선의 피부 런/틈 런(px)')
for f, hand, ref in [(345, 'R', None), (400, 'L', None), (575, 'R', None), (629, 'R', None), (660, 'R', None), (680, 'R', None)]:
    a = internal(f); h = R[f]['hands'][hand]
    px, py = h['scr']['palm'][0] * 240, h['scr']['palm'][1] * 135
    tx, ty = h['scr']['midTip'][0] * 240, h['scr']['midTip'][1] * 135
    refc = a[int(py), int(px)]
    m = np.linalg.norm(a - refc, axis=2) < 45
    dx, dy = tx - px, ty - py; L = math.hypot(dx, dy); dx, dy = dx / L, dy / L
    res = []
    for frac in (0.55, 0.7, 0.85):
        cx, cy = px + dx * L * frac, py + dy * L * frac
        nx, ny = -dy, dx
        line = []
        for t in range(-30, 31):
            x, y = int(round(cx + nx * t)), int(round(cy + ny * t))
            line.append(bool(m[y, x]) if 0 <= x < 240 and 0 <= y < 135 else False)
        rr = runs(line)
        # 가운데 근처 연속 구간만(손 바깥 배경은 제외): 첫 피부 런부터 마지막 피부 런까지
        idx = [i for i, (v, n) in enumerate(rr) if v]
        if idx: rr = rr[idx[0]:idx[-1] + 1]
        res.append({'frac': frac, 'skin': [n for v, n in rr if v], 'gap': [n for v, n in rr if not v]})
    print(f, hand, 'refcolor', [int(c) for c in refc], 'palmLen', round(L, 1), json.dumps(res))
