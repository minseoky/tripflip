#!/usr/bin/env python3
"""이름 짓기 감사(AI2): 조어 패턴 분포. 사용: name_audit.py [--list]
분류별 이름을 모아 `X의 Y`·접두/접미 반복·추상 한자어·외래어 비율·같은 접두 군집을 센다."""
import json, os, re, sys
from collections import Counter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))


def load(fn, key):
    d = json.load(open(os.path.join(ROOT, 'data', fn), encoding='utf-8'))
    d = d.get(key, d) if isinstance(d, dict) else d
    return d


cats = {
    '코인': [x['name'] for x in load('coins.json', 'coins')],
    '유물': [x['name'] for x in load('relics.json', 'relics')],
    '적': [x['name'] for x in load('enemies.json', 'enemies') if x.get('kind') != 'boss' or True],
    '보스': [x['name'] for x in load('bosses.json', 'bosses')],
    '이벤트': [x['name'] for x in load('events.json', 'events')],
    '종족': [x['name'] for x in load('species.json', 'species')],
    '업적': [x['name'] for x in load('achievements.json', 'achievements')],
}
# 추상·시적 한자어 목록(만능 수식어 후보)
ABSTRACT = ['공허', '고요', '운명', '신탁', '예언', '탐욕', '군주', '특이점', '무한', '심연', '영원', '태고', '환영', '허상', '왜곡', '파쇄', '균열', '잔상', '여왕', '시종', '성배']
# 외래 조어(영어 음차)
LOAN = re.compile(r'(글리치|바이브|스파크|펄스|글리터|플립|토큰|블링크|오버|더블|트리플|헤즈|와일드|잭팟|레버|포인터|배터리|엔진|다이얼|칩|카드|슬롯|딜러|마임|캐시|스캔|프리즘|프랙탈|픽셀|에러|404|오버플로|세라핌|가고일|소프라노|알토|베이스|스핑크스|골렘|럭키|세븐|리토스|콜|하우스|클로버|다트|펜치|왜곡|도즈)')

print('분류 | 개수 | X의 Y | 외래 조어 | 추상 한자어 | 3음절 한자어형(공백 없는 3글자) | 접두 군집(2회+) | 접미 군집(2회+)')
allnames = []
for c, names in cats.items():
    names = list(dict.fromkeys(names))
    allnames += names
    n = len(names)
    uy = [x for x in names if re.search(r'\S의 \S', x)]
    loan = [x for x in names if LOAN.search(x)]
    ab = [x for x in names if any(a in x for a in ABSTRACT)]
    tri = [x for x in names if re.fullmatch(r'[가-힣]{3}', x)]
    first = Counter(x.split()[0] for x in names if ' ' in x)
    last = Counter(x.split()[-1] for x in names if ' ' in x)
    pre = {k: v for k, v in first.items() if v >= 2}
    suf = {k: v for k, v in last.items() if v >= 2}
    print(f'{c} | {n} | {len(uy)} | {len(loan)} ({len(loan)*100//n}%) | {len(ab)} | {len(tri)} | {pre} | {suf}')
    if '--list' in sys.argv:
        print('   X의Y:', uy)
        print('   추상:', ab)
        print('   3음절:', tri)
tot = len(allnames)
print('전체', tot, 'X의Y', sum(1 for x in allnames if re.search(r'\S의 \S', x)),
      '추상', sum(1 for x in allnames if any(a in x for a in ABSTRACT)))
