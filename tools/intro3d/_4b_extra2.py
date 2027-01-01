#!/usr/bin/env python3
"""INTRO4B 임시: 남은 수치 — 깜빡임 중 카메라 변화, C3 끝/C4 시작 손 화면 위치, C6 카메라 경로, chair/furniture 트랙 키."""
import json, math
BA = json.load(open('out/intro4b/body_anchor.json')); R = BA['rows']
TL = json.load(open('assets/intro3d/timeline_1500.json'))
def d3(a, b): return math.dist(a, b)
print('## 깜빡임(553–561) 전후 카메라: 552 vs 562')
for f in (552, 562):
    print(f, 'yaw', R[f]['cam']['yaw'], 'pitch', R[f]['cam']['pitch'], 'pos', R[f]['cam']['pos'], 'R palm scr', R[f]['hands']['R']['scr']['palm'][:2], 'R wrist', R[f]['hands']['R']['wrist'])
print('cam move 552→562', round(d3(R[552]['cam']['pos'], R[562]['cam']['pos']), 4), 'm; pitch Δ', round(R[562]['cam']['pitch'] - R[552]['cam']['pitch'], 2))
print('\n## C3 끝 → C4 시작: 오른손 손바닥·중지끝 화면 좌표(비율) 500–512')
for f in (500, 503, 506, 509, 510, 512, 520):
    h = R[f]['hands']['R']; print(f, 'palm', h['scr']['palm'][:2], 'midTip', h['scr']['midTip'][:2], 'wrist world', h['wrist'], 'wristToCam', h['wristToCam_m'], 'pose', h['pose'])
print('\n## C6 카메라 경로(900→1109)')
tot = sum(d3(R[f - 1]['cam']['pos'], R[f]['cam']['pos']) for f in range(901, 1110))
print('path length', round(tot, 3), 'm; 900', R[900]['cam']['pos'], '975', R[975]['cam']['pos'], '1109', R[1109]['cam']['pos'])
print('dist to window center 900', round(d3(R[900]['cam']['pos'], [0, 1.43, -2]), 3), '975', round(d3(R[975]['cam']['pos'], [0, 1.43, -2]), 3), '1109', round(d3(R[1109]['cam']['pos'], [0, 1.43, -2]), 3))
print('\n## 트랙 키')
for k in ('chair.visible', 'furniture.slide', 'glim.sprite', 'glim.view', 'marker.form', 'counter.lower', 'carpet.extend', 'floor.fill', 'hand.visible', 'handL.visible', 'cam.shake', 'hand.tremor', 'lofi.globalHeight'):
    t = TL['tracks'].get(k); print(k, t['interp'] if t else None, json.dumps(t['keys'])[:300] if t else None)
print('\n## 핸드헬드(카메라)·손떨림 진폭 합(mm·도)')
print('handheld', TL['handheld']); print('tremor', TL['handTremor'])
