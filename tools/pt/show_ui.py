#!/usr/bin/env python3
"""UI 하드코딩 문구를 파일·줄 번호와 함께 출력. 사용: show_ui.py <corpus_dir> <cat> [최소길이]"""
import json, sys, os
d, cat = sys.argv[1:3]
mn = int(sys.argv[3]) if len(sys.argv) > 3 else 8
seen = set()
for l in open(os.path.join(d, 'all.jsonl'), encoding='utf-8'):
    r = json.loads(l)
    if r['cat'] == cat and len(r['text']) >= mn:
        print(f"{r['file'].replace('src/client/', '')}:{r['key']} | {r['text']}")
