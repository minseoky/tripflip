#!/usr/bin/env python3
"""python3 tools/rd/p10_unprefix.py <src_dir> <dst_dir> → tf_ 떼고 복사(파일 이동)"""
import sys, os, shutil
s, d = sys.argv[1], sys.argv[2]
n = 0
for b in sorted(os.listdir(s)):
    if b.startswith("tf_"):
        shutil.move(os.path.join(s, b), os.path.join(d, b[3:])); n += 1
print(n, "moved")
