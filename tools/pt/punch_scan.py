#!/usr/bin/env python3
"""분류·필드별 반전형 끝문장(2문장 이상, 마지막 문장 14자 이하)·시적 한 줄(<=2문장·<=45자) 비율과 목록.
사용: punch_scan.py <corpus_dir> [--list 분류키(예: events.resultText)]"""
import json, os, re, sys
from collections import defaultdict

d = sys.argv[1]
rows = [json.loads(l) for l in open(os.path.join(d, 'all.jsonl'), encoding='utf-8')]


def sents(t):
    t = re.sub(r'\s+', ' ', t)
    return [s for s in re.split(r'(?<=[.!?…”])\s+', t) if s.strip()]


def field(r):
    k = re.sub(r'\[\d+\]', '', r['key'])
    k = re.sub(r'<[^>]+>', '', k)
    return r['cat'] + '.' + k.split('.')[-1]


g = defaultdict(list)
for r in rows:
    if not r['file'].endswith('.json'):
        continue
    if r['cat'] in ('misc', 'keywords'):
        continue
    ss = sents(r['text'])
    if len(r['text']) < 12:
        continue
    g[field(r)].append((r, ss))
print('분류.필드 | 산문수 | 반전형 | 비율 | 시적한줄(<=2문장,<=45자) | 비율')
res = []
for k, v in g.items():
    if len(v) < 8:
        continue
    p = [x for x in v if len(x[1]) >= 2 and len(x[1][-1].rstrip('.!?…”')) <= 14]
    po = [x for x in v if len(x[1]) <= 2 and len(x[0]['text']) <= 45]
    res.append((len(p) / len(v), k, len(v), len(p), len(po)))
for ratio, k, n, p, po in sorted(res, reverse=True):
    print(f'{k} | {n} | {p} | {ratio:.0%} | {po} | {po/n:.0%}')
if '--list' in sys.argv:
    for want in sys.argv[sys.argv.index('--list') + 1].split(','):
        for r, ss in g.get(want, []):
            if len(ss) >= 2 and len(ss[-1].rstrip('.!?…”')) <= 14:
                print(r['file'], r['key'], '|', r['text'])
