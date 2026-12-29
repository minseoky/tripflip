"""UIQ7: smoke_fx45 battle_hand/detail 실패 원인 — coinTipLast rows 덤프. usage: python3 tools/uiq7_probe_fx45.py BASE"""
import sys
import time
import json
sys.path.insert(0, '/w/tools')
from fx41_lib import session  # noqa: E402


def go(s):
    s.js("await __ua.node('combat', {}); await __ua.sleep(2500);")
    for _ in range(24):
        if s.page.evaluate("() => window.__tf.c1 ? window.__tf.c1.rects().hand.length : 0"):
            break
        time.sleep(0.5)
    time.sleep(0.8)
    h = s.page.evaluate("() => window.__tf.c1.rects()")['hand'][1]
    s.shift_move(h['cx'], h['cy'], 0.9)
    t = s.page.evaluate("() => { const t = window.__tf.coinTipLast; return t ? { level: t.level, name: t.name, rows: t.rows.map(r => r.kind), keys: Object.keys(t) } : null; }")
    print(json.dumps(t, ensure_ascii=False))
    print(json.dumps(s.tips(), ensure_ascii=False)[:700])
    print(json.dumps(s.page.evaluate("() => window.__tf.lumpLast")))
    r = s.page.evaluate('''async () => {
      const m = await import('/src/client/gfx/coins.js');
      const tf = window.__tf; const ctx = tf.ctx;
      const view = ctx.contentV2.coinView({ id: 'BAS_jab', up: { H: 0, T: 0 }, merged: false });
      const out = {};
      for (const c of [false, 'mid', true]) { const mm = m.coinTipModel(view, { level: 'detail', compact: c }); out[String(c)] = [mm.w, mm.h, mm.rows.map(r => r.kind).join(',')]; }
      return out; }''')
    print(json.dumps(r, ensure_ascii=False))


session(go, sys.argv[1], 'probe7', 'pc')
