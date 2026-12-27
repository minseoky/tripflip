#!/usr/bin/env python3
"""FX4: 엿보기 렌즈 문구의 번역투('할 수 있다') 제거 — data, changes.json, edits 스크립트를 함께 맞춘다. 1회용."""
import json
import os

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
O = '렌즈 너머로 다음 굴림이 보인다. 안 좋은 게 보여도 바꿀 방법은 아직 없고, 그래도 마음의 준비는 할 수 있다.'
N = '렌즈 너머로 다음 굴림이 보인다. 안 좋은 게 보여도 바꿀 방법은 아직 없다. 대신 마음의 준비 시간은 생긴다.'
for rel in ['data/coins.json', 'tools/fx4_edits.py']:
    p = os.path.join(ROOT, rel)
    s = open(p, encoding='utf8').read()
    assert s.count(O) == 1, rel
    open(p, 'w', encoding='utf8').write(s.replace(O, N))
p = os.path.join(ROOT, 'out', 'pt', 'changes.json')
ch = json.load(open(p, encoding='utf8'))
for c in ch:
    if c['n'] == O:
        c['n'] = N
json.dump(ch, open(p, 'w', encoding='utf8'), ensure_ascii=False, indent=1)
print('ok')
