#!/usr/bin/env python3
"""AI2 개명 적용기. data/*.json 의 name 은 정확히 일치할 때만, 문서·매니페스트는 ID 가 있는 줄에서만 치환.
추가로 ID 없이 이름만 나오는 줄(EXTRA)을 개별 치환. 사용: rename_ai2.py [--dry]"""
import json, os, re, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
# (파일, ID, 전, 후)
R = [
    ('coins', 'GLM_oracle_eye', '신탁의 눈', '미리보기 눈알'),
    ('coins', 'NUL_void_drum', '공허 북', '먹통 북'),
    ('coins', 'UNC_void_coin', '공허 코인', '수줍은 코인'),
    ('coins', 'UNC_time_warp', '시간 왜곡', '접힌 시계'),
    ('coins', 'UNC_prophecy', '예언', '점괘 쪽지'),
    ('coins', 'RAR_fate_dial', '운명 다이얼', '눈금 없는 다이얼'),
    ('coins', 'RAR_infinity_coin', '무한 코인', '눌러앉은 코인'),
    ('relics', 'REL_void_pupil', '공허 눈동자', '윙크 눈동자'),
    ('relics', 'REL_void_dial', '공허 다이얼', '왼끝 다이얼'),
    ('relics', 'REL_monks_calm', '수도승의 고요', '수도승 방석'),
    ('relics', 'REL_edge_lord', '가장자리 군주', '가장자리 왕관'),
    ('relics', 'REL_prophets_tongue', '예언자의 혀', '선수 치는 혀'),
    ('relics', 'REL_infinite_bag', '무한 가방', '밑 빠진 가방'),
    ('relics', 'REL_greed_engine', '탐욕 엔진', '과속 엔진'),
    ('relics', 'REL_chill_stone', '냉정의 돌', '차가운 돌'),
    ('relics', 'REL_callers_ring', '콜러의 반지', '콜 반지'),
    ('events', 'EV_sand_oracle', '모래 신탁', '모래 점쟁이'),
]
# ID 없는 줄: (파일, 전, 후)
EXTRA = [
    ('docs/GDD.md', '공허 북', '먹통 북'),
    ('docs/GDD.md', '(녹는 시계: 트립 캔디 2 / 시간 왜곡 코인)', '(녹는 시계: 트립 캔디 2 / 접힌 시계 코인)'),
    ('docs/GDD.md', 'safe 5(무그·냉정의 돌)', 'safe 5(무그·차가운 돌)'),
    ('docs/RULES.md', '`modifiers.noTrip`(수도승의 고요)', '`modifiers.noTrip`(수도승 방석)'),
    ('docs/DATA_SCHEMA.md', '| `noTrip` | 트립이 오르지 않음(수도승의 고요) |', '| `noTrip` | 트립이 오르지 않음(수도승 방석) |'),
    ('docs/DATA_SCHEMA.md', '뒷면 특화·조건(눌 공허 북)', '뒷면 특화·조건(눌 먹통 북)'),
    ('src/shared/battle.js', '트립이 오르지 않는 유물(수도승의 고요)', '트립이 오르지 않는 유물(수도승 방석)'),
    ('data/events.json', '(시간 왜곡 코인 획득)', '(접힌 시계 코인 획득)'),
    ('tools/bot/relic_ev.mjs', '냉정의 돌(safe 5)', '차가운 돌(safe 5)'),
    ('test/helpers/fixtures.js', "name: '수도승의 고요'", "name: '수도승 방석'"),
    ('test/shared/battle_edge.test.js', 'noTrip 유물(수도승의 고요)', 'noTrip 유물(수도승 방석)'),
]
DOC_FILES = ['docs/GDD.md', 'docs/ART_BIBLE.md', 'docs/DATA_SCHEMA.md', 'data/assets_manifest.json']
dry = '--dry' in sys.argv
cache = {}


def rd(p):
    if p not in cache:
        cache[p] = open(os.path.join(ROOT, p), encoding='utf-8').read()
    return cache[p]


log = []
for fn, id_, old, new in R:
    p = f'data/{fn}.json'
    t = rd(p)
    needle = f'"name": "{old}"'
    # 해당 ID 근처(같은 객체)의 name 만: ID 뒤 가장 가까운 name
    i = t.index(f'"id": "{id_}"')
    j = t.index('"name": "', i)
    k = t.index('"', j + 9)
    assert t[j + 9:k] == old, (id_, t[j + 9:k])
    cache[p] = t[:j + 9] + new + t[k:]
    for dp in DOC_FILES:
        lines = rd(dp).split('\n')
        n = 0
        for x, l in enumerate(lines):
            if id_ in l and old in l:
                lines[x] = l.replace(old, new)
                n += 1
        cache[dp] = '\n'.join(lines)
        if n:
            log.append((id_, dp, n))
for f, o, n in EXTRA:
    t = rd(f)
    assert o in t, (f, o)
    cache[f] = t.replace(o, n)
    log.append(('extra', f, o[:20]))
for x in log:
    print(x)
if not dry:
    for p, t in cache.items():
        open(os.path.join(ROOT, p), 'w', encoding='utf-8').write(t)
    for p in ('data/coins.json', 'data/relics.json', 'data/events.json', 'data/assets_manifest.json'):
        json.load(open(os.path.join(ROOT, p), encoding='utf-8'))
print('done', 'DRY' if dry else '')
