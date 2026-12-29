#!/usr/bin/env python3
"""DIFF1: data/v2/tuning.json 에 heatUp 블록을 쓴다(멱등). 후보·수치는 여기 표가 정본, enabled 는 마지막 원자 단계에서만 True.
사용: python3 tools/diff1_tuning_heatup.py [--enable] [--scale N]  (--scale: 모든 n 에 곱함 — 측정용, 기본 표 그대로)"""
import json
import sys
from pathlib import Path

P = Path(__file__).resolve().parent.parent / 'data/v2/tuning.json'

MOVES = [
    {'file': 'enemies', 'id': 'EL_dune_colossus', 'move': 'stomp', 'n': 1,
     'mechanic': '짓밟기 18 에 달아오름 +1 이 따라온다. 장벽(방어 20)·흡수(힘 +3)의 3턴 주기, 힘이 두 번 쌓이는 6턴 전에 끝낸다.'},
    {'file': 'bosses', 'id': 'BOSS_sand_dealer', 'move': 'storm', 'n': 1,
     'mechanic': '시간 뒤집기(징크스 2·방어 10) 턴엔 뒷면 코인부터. 모래 폭풍 6×3 은 달아오름 +1 을 달고 온다. 절반에 힘 +2·불씨 2, 충전 다음 턴 올인 22 는 방어 필수.'},
    {'file': 'bosses', 'id': 'BOSS_choir_static_bass', 'move': 'low', 'n': 2,
     'mechanic': '베이스 — 저음 진동(불씨 1·달아오름 +2) / 12 / 모두 힘 +1 순환. 셋 다 강해지기 전에 먼저 처치, 진동 다음 턴은 열기가 높게 시작한다.'},
    {'file': 'enemies', 'id': 'EL_pit_boss', 'move': 'nudge', 'n': 2,
     'mechanic': '터진 다음 턴에 판돈 회수 20. 부추기기(불씨 1·달아오름 +2)가 오면 열기부터 식힌다. 터지지 않는 것이 유일한 대응.'},
    {'file': 'bosses', 'id': 'BOSS_the_house', 'move': 'tilt', 'n': 3,
     'mechanic': '터지면 다음 턴 9×3, 축복 3 이상 정산엔 하우스 룰(징크스 1). 조작된 동전(징크스 4) 턴은 뒷면 코인, 틸트 유도(불씨 2·달아오름 +3) 턴엔 열기를 먼저 식힌다.'},
    {'file': 'bosses', 'id': 'BOSS_the_house', 'move': 'rake2', 'n': 2},
]

j = json.loads(P.read_text())
enable = '--enable' in sys.argv
scale = float(sys.argv[sys.argv.index('--scale') + 1]) if '--scale' in sys.argv else 1
moves = [dict(m, n=max(1, round(m['n'] * scale))) for m in MOVES]
prev = j.get('heatUp', {})
j['heatUp'] = {
    '_note': "DIFF1 안 B — 적 달아오름. enabled:false 면 아무 일도 없다(중립 스위치). 켜면 지정한 적 행동 끝에 {op:'heat', n, target:'player'} 가 붙고 도감 mechanic 이 바뀐다. 표 정본: tools/diff1_tuning_heatup.py, 후보·이유: docs/playtest/FIXES.md DIFF1.",
    'enabled': enable or bool(prev.get('enabled', False)),
    'moves': moves,
}
P.write_text(json.dumps(j, ensure_ascii=False, indent=2) + '\n')
print('heatUp', 'ON' if j['heatUp']['enabled'] else 'OFF', len(moves), 'moves')
