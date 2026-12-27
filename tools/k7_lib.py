"""K7 공용: 보상 화면 겹침·상황 해설 캡처용 도우미(K6 도구 위에 얹는다)."""
import os
import sys
import time

for _a in sys.argv[1:]:
    if '=' in _a and not _a.startswith('http'):
        _k, _v = _a.split('=', 1)
        os.environ[_k] = _v
os.environ.setdefault('BASE', 'http://localhost:8238')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import k6_lib  # noqa: E402
from k6_lib import K6  # noqa: E402

OUT = '/w/out/k7' if os.path.isdir('/w') else os.path.abspath('out/k7')
os.makedirs(OUT, exist_ok=True)
k6_lib.OUT = OUT

LONGEST_JS = """() => {
  const c = window.__tf.ctx.content;
  const list = window.__tf.ctx.raw.coins.coins || window.__tf.ctx.raw.coins;
  const len = (id) => { const v = c.coinView({ id, up: { H: 0, T: 0 }, merged: false }); return ['H', 'T', 'E'].reduce((s, f) => s + (v.faces[f] ? (v.faces[f].text || '').length : 0), 0); };
  return list.map((x) => x.id).sort((a, b) => len(b) - len(a)).slice(0, 8);
}"""

# 정예 전투를 이긴 뒤 보상(코인 n장 + 자동 유물 + 소모품 + 골드)을 원하는 구성으로 덮어쓰고 보상 씬을 다시 연다.
REWARD_JS = """async ({ coins, relics, relicAuto, item }) => {
  const tf = window.__tf; const ctx = tf.ctx;
  const run = ctx.state.run;
  const rw = { ...run.reward, coins, relics, relicAuto, item, gold: 38, taken: { coins: false, relic: false, item: false } };
  const r2 = { ...run, reward: rw };
  ctx.state.run = r2;
  tf.scenes.go('reward');
  return true;
}"""


class K7(K6):
    def elite_reward(self, coins, relics=None, relic_auto=True, item='ITM_trip_candy', wait=1.6):
        self.inject('elite', wait=1.5)
        self.page.evaluate('() => window.__tf.autoWin()')
        time.sleep(1.5)
        self.page.evaluate(REWARD_JS, {'coins': coins, 'relics': relics or [], 'relicAuto': relic_auto, 'item': item})
        time.sleep(wait)

    def longest_coins(self):
        return self.page.evaluate(LONGEST_JS)

    def hover(self, x, y):
        px, py = self.pt(x, y)
        self.page.mouse.move(px, py)
        time.sleep(0.5)
