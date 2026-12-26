#!/usr/bin/env python3
"""python3 tools/rd/p10_prefix.py <queue_dir> → 잡 파일명·id 앞에 tf_ 부착(이미 있으면 건너뜀)"""
import sys, os, json, glob
d = sys.argv[1]
for f in sorted(glob.glob(os.path.join(d, "*.json"))):
    b = os.path.basename(f)
    if b.startswith("tf_"): continue
    j = json.load(open(f, encoding="utf-8")); j["id"] = "tf_" + j["id"]
    json.dump(j, open(os.path.join(d, "tf_" + b), "w", encoding="utf-8"), ensure_ascii=False)
    os.remove(f)
print(len(os.listdir(d)))
