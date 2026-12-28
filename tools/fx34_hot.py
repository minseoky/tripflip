"""FX34 보조: 전투 핫 영역·판·손패 사각형 덤프(배치 설계용).
usage: docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/fx34_hot.py [BASE] [판위장수]"""
import sys
import json
sys.path.insert(0, '/w/tools')
import fx34_lib as L

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8310')
N = int(next((a for a in sys.argv[1:] if a.isdigit()), '4'))


def go(s):
    L.open_battle(s, N)
    r = s.page.evaluate("() => window.__tf.c1.rects()")
    for h in r['hot']:
        print('hot', h['kind'], h['x'], h['y'], h['w'], h['h'], h.get('id') or '')
    print('table', [(t['x'], t['y'], t['face']) for t in r['table']])
    print('hand', [(t['cx'], t['cy']) for t in r['hand']])
    print('oddsBar', json.dumps(r['oddsBar']))
    s.shot('hot')


L.session(go, BASE, 'hot', 'pc')
