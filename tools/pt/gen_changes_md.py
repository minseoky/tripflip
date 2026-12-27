#!/usr/bin/env python3
"""out/pt/changes.json → docs/playtest/AI_changes.md"""
import json, collections
d = json.load(open('out/pt/changes.json', encoding='utf-8'))
cnt = collections.Counter(x['c'] for x in d)
cl = lambda s: s.replace('|', '∣')
with open('docs/playtest/AI_changes.md', 'w', encoding='utf-8') as w:
    w.write(f'# AI 티 윤문 변경 기록 (총 {len(d)}건)\n\n분류별: ' + ', '.join(f'{k} {v}' for k, v in cnt.most_common()) + '\n\n')
    w.write('의미·수치·키워드 용어·ID 는 그대로이고 문구만 바뀌었다. 위치는 데이터 키(`<ID>`) 또는 소스 줄 번호다.\n')
    for c in dict.fromkeys(x['c'] for x in d):
        w.write(f'\n## {c}\n\n| # | 위치 | 전 | 후 | 이유 |\n|---|---|---|---|---|\n')
        for i, x in enumerate([y for y in d if y['c'] == c], 1):
            w.write(f"| {i} | {x['f'].split('/')[-1]} {x['where']} | {cl(x['o'])} | {cl(x['n'])} | {cl(x['r'])} |\n")
print(len(d))
