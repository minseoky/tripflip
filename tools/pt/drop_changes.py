#!/usr/bin/env python3
"""out/pt/changes.json 에서 특정 파일의 기록을 지운다. 사용: drop_changes.py <파일 부분 문자열>"""
import json, sys, os
p = os.path.join(os.path.dirname(__file__), '..', '..', 'out', 'pt', 'changes.json')
d = json.load(open(p, encoding='utf-8'))
k = [x for x in d if sys.argv[1] not in x['f']]
json.dump(k, open(p, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(d), '->', len(k))
