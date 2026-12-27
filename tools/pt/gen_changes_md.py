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
# FX4 라운드 요약(손으로 쓴 부분)은 별도 파일에 두고 재생성 때 뒤에 붙인다.
import os
extra = 'docs/playtest/AI_changes_fx4.md'
if os.path.exists(extra):
    with open('docs/playtest/AI_changes.md', 'a', encoding='utf-8') as w:
        w.write(open(extra, encoding='utf-8').read())

extra2 = 'docs/playtest/AI_changes_ai2.md'
if os.path.exists(extra2):
    with open('docs/playtest/AI_changes.md', 'a', encoding='utf-8') as w:
        w.write(open(extra2, encoding='utf-8').read())
