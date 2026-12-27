#!/usr/bin/env python3
"""이름 의존성 grep. 사용: dep_grep.py 이름1 이름2 ... (out/, .git, node_modules, docs/playtest, briefs 제외)"""
import os, re, sys
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SKIP = ('out', '.git', 'node_modules', 'briefs', '.done', os.path.join('docs', 'playtest'))
files = []
for dp, dn, fn in os.walk(ROOT):
    rel = os.path.relpath(dp, ROOT)
    dn[:] = [d for d in dn if not any(os.path.join(rel, d).lstrip('./').startswith(s) for s in SKIP)]
    for f in fn:
        if f.endswith(('.js', '.mjs', '.json', '.md', '.py', '.html', '.sh')):
            files.append(os.path.join(dp, f))
for name in sys.argv[1:]:
    rx = re.compile(name)
    print('==', name)
    n = 0
    for p in files:
        try:
            for i, l in enumerate(open(p, encoding='utf-8'), 1):
                if rx.search(l):
                    n += 1
                    if n <= 14:
                        print(' ', os.path.relpath(p, ROOT), i, l.strip()[:140])
        except Exception:
            pass
    print('  total', n)
