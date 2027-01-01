#!/usr/bin/env python3
"""INTRO4A 임시: URL 들을 받아 out/intro4a/web/ 에 저장하고 크기·앞부분을 출력. usage: _4a_fetch.py name=url ..."""
import sys, os, re, urllib.request
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'out', 'intro4a', 'web')
os.makedirs(OUT, exist_ok=True)
for arg in sys.argv[1:]:
    name, url = arg.split('=', 1)
    try:
        req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (intro4a research)'})
        data = urllib.request.urlopen(req, timeout=40).read()
    except Exception as e:
        print(name, 'FAIL', e)
        continue
    p = os.path.join(OUT, name)
    open(p, 'wb').write(data)
    print(name, len(data))
    if name.endswith(('.html', '.htm')):
        t = re.sub(r'<(script|style)[\s\S]*?</\1>', ' ', data.decode('utf8', 'ignore'))
        t = re.sub(r'<[^>]+>', ' ', t)
        t = re.sub(r'\s+', ' ', t)
        open(p + '.txt', 'w').write(t)
