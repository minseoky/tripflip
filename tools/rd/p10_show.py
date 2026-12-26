#!/usr/bin/env python3
"""python3 tools/rd/p10_show.py id [id ...] → 원본 캡션 파일들에서 캡션·팔레트 출력"""
import sys, json, glob, os
root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
allc = {}
for f in sorted(glob.glob(os.path.join(root, "data/rd/captions_*.json"))):
    if "_r1" in f or "_r2" in f: continue
    for k, v in json.load(open(f, encoding="utf-8")).items():
        allc[k] = (os.path.basename(f), v)
for i in sys.argv[1:]:
    f, v = allc[i]
    print("##", i, f, "pal=%s" % (len(v["palette"]) if v.get("palette") else None), "seed=%s" % v.get("seed"))
    print(v["caption"]); print()
