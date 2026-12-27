#!/usr/bin/env python3
"""edits.json 중 파일명에 <부분문자열> 이 들어간 항목의 o/n 을 맞바꿔 <출력>에 쓴다(되돌리기용).
사용: reverse_edits.py <edits.json> <부분문자열> <출력.json>"""
import json, sys
e = json.load(open(sys.argv[1], encoding='utf-8'))
r = [{**x, 'o': x['n'], 'n': x['o']} for x in e if sys.argv[2] in x['f']]
json.dump(r, open(sys.argv[3], 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(r))
