#!/usr/bin/env python3
"""P10 라운드 N 캡션 수정: 원본 captions_*.json 의 해당 항목을 (old→new) 치환으로 고쳐 data/rd/captions_r<N>.json 에 쓰고 원본도 갱신.
python3 tools/rd/p10_make_r1.py   (EDITS = 라운드 1)"""
import json, glob, os, sys
root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import importlib
_m = importlib.import_module(sys.argv[1] if len(sys.argv) > 1 else "p10_edits_r1")
EDITS, ROUND = _m.EDITS, _m.ROUND
files = {}
where = {}
for f in sorted(glob.glob(os.path.join(root, "data/rd/captions_*.json"))):
    b = os.path.basename(f)
    if b.startswith("captions_r") or "_r1" in b or "_r2" in b: continue
    files[f] = json.load(open(f, encoding="utf-8"))
    for k in files[f]: where[k] = f
out = {}
for i, reps in EDITS.items():
    v = files[where[i]][i]
    for old, new in reps:
        if old not in v["caption"] and new in v["caption"]: continue  # 이미 적용됨(재실행)
        assert old in v["caption"], (i, old[:50])
        v["caption"] = v["caption"].replace(old, new)
    out[i] = v
for f, d in files.items():
    json.dump(d, open(f, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
json.dump(out, open(os.path.join(root, "data/rd/captions_r%d.json" % ROUND), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(len(out), "captions")
