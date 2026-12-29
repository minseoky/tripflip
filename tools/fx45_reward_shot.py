"""FX45: 보상 카드 요약 줄 캡처. usage: python3 tools/fx45_reward_shot.py BASE [pc|touch] [tag]"""
import sys
sys.path.insert(0, '/w/tools')
import fx41_lib as L

BASE = sys.argv[1]
MODE = sys.argv[2] if len(sys.argv) > 2 else 'pc'
TAG = sys.argv[3] if len(sys.argv) > 3 else 'r'
COINS = ['UNC_hex_doll', 'RAR_cursed_crown', 'COM_fuse']


def run(s):
    s.out = '/w/out/fx45'
    s.js("await __ua.node('combat', {}); __ua.tf().autoWin(); await __ua.sleep(900);"
         f"__ua.tf().ctx.state.run.reward.coins = {COINS!r}; __ua.tf().scenes.go('reward'); await __ua.sleep(900);")
    s.shot(f'reward_{TAG}_{MODE}_idle')
    for i, c in enumerate(L.cells(s)[:3]):
        if MODE == 'touch':
            s.tap(c['x'], c['y'], 0.6)
        else:
            s.move(c['x'], c['y'], 0.7)
        s.shot(f'reward_{TAG}_{MODE}_{i}')


L.session(run, BASE, TAG, MODE)
