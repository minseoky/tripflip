#!/usr/bin/env python3
"""FX4: 적 로어(lore.json)와 도감 flavor/quote 가 얼마나 겹치는지 덤프(DY-30)."""
import json
import os

R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data')
lore = json.load(open(os.path.join(R, 'lore.json'), encoding='utf8'))
en = {e['id']: e for e in json.load(open(os.path.join(R, 'enemies.json'), encoding='utf8'))['enemies']}
bs = {e['id']: e for e in json.load(open(os.path.join(R, 'bosses.json'), encoding='utf8'))['bosses']}
allm = dict(en)
allm.update(bs)
rows = list(lore['enemies'].items()) + list(lore['bosses'].items())


def toks(s):
    return set(w for w in s.replace('.', ' ').replace(',', ' ').split() if len(w) > 1)


for k, v in rows:
    e = allm.get(k) or {}
    f = e.get('flavor') or ''
    a, b = toks(v), toks(f)
    j = len(a & b) / max(1, len(a | b))
    print(f'{j:.2f} {k}\n  L: {v}\n  F: {f}\n  Q: {e.get("quote")}')
