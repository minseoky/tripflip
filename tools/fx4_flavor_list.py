#!/usr/bin/env python3
"""FX4: 윤문 후보 목록 — 코인·유물·적 flavor 중 (≤2문장·≤45자) 또는 (2문장 이상 + 마지막 문장 ≤14자) 인 것. 사용: python3 tools/fx4_flavor_list.py coins|relics|enemies [N]"""
import json
import os
import re
import sys

R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data')
which = sys.argv[1]
fn = {'coins': 'coins.json', 'relics': 'relics.json', 'enemies': 'enemies.json'}[which]
items = json.load(open(os.path.join(R, fn), encoding='utf8'))[which]


def sents(t):
    return [s.strip() for s in re.split(r'(?<=[.!?…”』])\s+', t) if s.strip()]


for i, it in enumerate(items):
    f = it.get('flavor')
    if not f:
        continue
    ss = sents(f)
    poetic = len(ss) <= 2 and len(f) <= 45
    punch = len(ss) >= 2 and len(ss[-1]) <= 14
    tag = ('P' if poetic else '-') + ('U' if punch else '-')
    txt = it.get('text') or it.get('mechanic') or ''
    print(f"{tag} {it['id']} {it['name']} | {f} || {txt[:70]}")
