"""FX61 탐침: run 구조(덱·상점·휴식) 키 확인. usage: docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/fx61_probe.py [BASE]"""
import sys
sys.path.insert(0, '/w/tools')
from fx41_lib import session

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8357')


def go(s):
    s.js("await __ua.node('shop', {gold: 400}); await __ua.sleep(700);")
    print('run keys', s.js("return Object.keys(__ua.tf().ctx.state.run)"))
    print('shop', s.js("const r = __ua.tf().ctx.state.run; return JSON.stringify(r.shop).slice(0, 600)"))
    print('deck', s.js("const r = __ua.tf().ctx.state.run; return JSON.stringify((r.deck || r.coins || r.pouch || []).slice(0, 3))"))
    print('scenes', s.js("return Object.keys(__ua.tf().scenes || {}).join()"))


session(go, BASE, 'probe', 'pc')
