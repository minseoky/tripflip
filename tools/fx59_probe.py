"""FX59 프로브: 소모품 구매 전후 코인 칸 픽셀이 프레임마다 어떻게 변하는지 잰다(원인 확정용).
usage: docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/fx59_probe.py [BASE] [gold]"""
import sys
import time
sys.path.insert(0, '/w/tools')
import fx30_lib
from fx30_lib import session

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8355')
GOLD = next((int(a) for a in sys.argv[1:] if a.isdigit()), 999)

PROBE = """() => {
  const cv = document.querySelector('canvas');
  const g = cv.getContext('2d');
  const sx = cv.width / 640, sy = cv.height / 360;
  const hash = (x, y, w, h) => { const d = g.getImageData(Math.round(x * sx), Math.round(y * sy), Math.round(w * sx), Math.round(h * sy)).data; let a = 0; for (let i = 0; i < d.length; i += 4) a = (a * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7) | 0; return a; };
  window.__probe = { log: [], on: true };
  const tick = () => { if (!window.__probe.on) return; window.__probe.log.push([0, 1, 2, 3, 4].map((i) => hash(172 + i * 70 + 11, 54, 48, 84))); requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}"""


def go(s):
    s.js("await __ua.node('shop', {}); await __ua.sleep(900);")
    s.page.evaluate("(g) => { window.__tf.ctx.state.run.gold = g; }", GOLD)
    time.sleep(0.4)
    s.page.evaluate(PROBE)
    time.sleep(0.6)
    s.click(244, 185, 0.3)
    mark = s.page.evaluate("() => window.__probe.log.length")
    s.click(584, 279, 0.0)
    time.sleep(1.2)
    log = s.page.evaluate("() => { window.__probe.on = false; return window.__probe.log; }")
    print('frames', len(log), 'buy at', mark)
    for ci in range(5):
        col = [r[ci] for r in log]
        changes = [i - mark for i in range(1, len(col)) if col[i] != col[i - 1]]
        print('coin', ci, 'changes(rel frames)', changes[:40], 'n=', len(changes))


orig = fx30_lib.S.__init__


def init(self, page, touch, base, out, tag):
    orig(self, page, touch, base, '/w/out/fx59', tag)


fx30_lib.S.__init__ = init
session(go, BASE, 'probe', 'pc')
