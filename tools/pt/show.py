#!/usr/bin/env python3
"""코퍼스에서 cat 과 key 정규식으로 골라 출력. 사용: show.py <corpus_dir> <cat> <key_regex>"""
import json, re, sys, os
d, cat, rx = sys.argv[1:4]
for l in open(os.path.join(d, 'all.jsonl'), encoding='utf-8'):
    r = json.loads(l)
    if r['cat'] == cat and re.search(rx, r['key']):
        k = re.sub(r'^[a-z_]+\[\d+\]', '', r['key'])
        print(f"{k} | {r['text']}")
