"""INTRO3B: SCENARIO.md 의 'INTRO3 기계 검사 블록' JSON 을 해석본 timeline(C1–C4 shots[].hands)으로 다시 쓴다(멱등).
usage: node ... resolve_timeline.mjs --out out/intro3/b/timeline_resolved.json && python3 tools/intro3d/intro3b_scenario_block.py
"""
import json, os, re

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
t = json.load(open(os.path.join(ROOT, 'out/intro3/b/timeline_resolved.json')))
shots = [s for s in t['shots'] if s['start'] <= 629]
lines = ['{']
for i, s in enumerate(shots):
    tail = ',' if i < len(shots) - 1 else ''
    if not s['hands']:
        lines.append(f'  "{s["id"]}": []{tail}')
        continue
    lines.append(f'  "{s["id"]}": [')
    for j, h in enumerate(s['hands']):
        lines.append('    ' + json.dumps(h, ensure_ascii=False) + (',' if j < len(s['hands']) - 1 else ''))
    lines.append('  ]' + tail)
lines.append('}')
p = os.path.join(ROOT, 'assets/intro3d/SCENARIO.md')
md = open(p).read()
head = '### 기계 검사 블록(INTRO3)'
i = md.index(head)
a = md.index('```json\n', i) + len('```json\n')
b = md.index('```', a)
md = md[:a] + '\n'.join(lines) + '\n' + md[b:]
open(p, 'w').write(md)
print('blocks', len(shots))
