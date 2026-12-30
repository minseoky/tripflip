"""VER2 프로브: 정예 보상에서 유물 한 번 수령 → 연속 프레임(코인 카드가 사라졌다 돌아오는지). usage: python3 tools/ver2_relic_seq.py BASE [pc|touch]"""
import sys
import time
sys.path.insert(0, '/w/tools')
from fx30_lib import session

BASE = next(a for a in sys.argv[1:] if a.startswith('http'))
MODE = next((a for a in sys.argv[1:] if a in ('pc', 'touch')), 'pc')


def go(s):
    s.js("await __ua.node('elite', { seed: 7 }); await __ua.sleep(600); __tf.autoWin(); await __ua.sleep(2200);")
    time.sleep(1.5)
    s.shot(f'relicseq_{MODE}_before')
    s.click(536, 120, 0.0)
    for i in range(40):
        s.shot(f'relicseq_{MODE}_{i:02d}')
    print('alpha-log', s.page.evaluate("() => window.__tf.ctx.state.run.reward && window.__tf.ctx.state.run.reward.taken"))


session(go, BASE, 'relicseq', MODE)
