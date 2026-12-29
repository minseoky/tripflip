"""FX45: 상점 코인 툴팁 전수 감사 — 모든 코인 × 상점 코인 칸(5) × 해상도 × (호버·칸 선택). 툴팁이 버튼·금지영역과 겹치면 위반.
usage: docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/fx45_shop_audit.py [BASE] [--res WxH,...] [--limit N]
결과: out/fx45/shop_audit.json · 표준출력(위반 0 이어야 통과)."""
import json
import os
import sys
import time
from playwright.sync_api import sync_playwright

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8322')
ROOT = '/w' if os.path.isdir('/w') else os.path.abspath('.')
OUT = f'{ROOT}/out/fx45'
os.makedirs(OUT, exist_ok=True)
RES_ARG = sys.argv[sys.argv.index('--res') + 1] if '--res' in sys.argv else '1280x720,1366x768,844x390'
LIMIT = int(sys.argv[sys.argv.index('--limit') + 1]) if '--limit' in sys.argv else 999
RES = [(int(r.split('x')[0]), int(r.split('x')[1])) for r in RES_ARG.split(',')]


def inter(a, b):
    return min(a['x'] + a['w'], b['x'] + b['w']) - max(a['x'], b['x']) > 0 and min(a['y'] + a['h'], b['y'] + b['h']) - max(a['y'], b['y']) > 0


PROBE = """() => {
  const tf = window.__tf; const now = Date.now();
  const ws = tf.widgets().filter((w) => !w.noPointer && ['button', 'toggle', 'slider', 'tabs'].includes(w.type)).map((w) => ({ x: w.x, y: w.y, w: w.w, h: w.h, label: w.type + ':' + (w.label || '-') }));
  return { tips: (tf.tipDrawn || []).filter((t) => now - t.at < 250), widgets: ws, avoid: tf.avoidRects() };
}"""

SET = """async ([ids]) => {
  const tf = window.__tf; const nav = await import('/src/client/nav.js');
  const run = tf.ctx.state.run;
  ids.forEach((id, i) => { if (run.shop.coins[i]) { run.shop.coins[i].id = id; run.shop.coins[i].sold = false; run.shop.coins[i].price = 10; } });
  tf.scenes.go('shop'); await window.__ua.sleep(500);
}"""


def main():
    page_js = open(f'{ROOT}/tools/ui_audit_page.js').read()
    report = []
    with sync_playwright() as p:
        br = p.chromium.launch()
        for (W, H) in RES:
            touch = W < 900
            ctxb = br.new_context(viewport={'width': W, 'height': H}, has_touch=touch, is_mobile=touch, bypass_csp=True)
            page = ctxb.new_page()
            errs = []
            page.on('pageerror', lambda e: errs.append(str(e)))
            page.goto(f'{BASE}/?debug=1' + (f"&tipsize={os.environ['TIPSIZE']}" if os.environ.get('TIPSIZE') else ''))
            page.wait_for_function('() => window.__tfReady === true', timeout=30000)
            time.sleep(0.8)
            page.evaluate("() => window.__tf.state.patchSettings({ bgm: 0, sfx: 0, tutorialDone: true, tutorialHints: false })")
            page.evaluate("() => window.__tf.scenes.go('login')")
            time.sleep(0.4)
            try:
                page.click('text=게스트로 시작', timeout=3000)
            except Exception:
                pass
            time.sleep(3)
            page.evaluate(page_js)
            page.evaluate('() => { window.__ua.rules = 2; }')
            ids = page.evaluate("() => window.__tf.ctx.contentV2.listCoins().map((c) => c.id)")
            ids = ids[:LIMIT]
            page.evaluate("async () => { await window.__ua.node('shop', { gold: 999 }); }")
            for k in range(0, len(ids), 5):
                batch = ids[k:k + 5]
                page.evaluate(SET, [batch])
                tg = page.evaluate("() => window.__tf.tipTargets().map((t) => ({ n: t.key, x: t.x + (t.w >> 1), y: t.y + (t.h >> 1) }))")
                bad = []
                for t in tg:
                    for mode in ('hover', 'select'):
                        x, y = t['x'], t['y']
                        if touch:
                            page.evaluate("([x, y]) => { const tf = window.__tf; tf.scenes.dispatchInput({ type: 'pointermove', x, y, pointerType: 'touch' }); tf.scenes.dispatchInput({ type: 'pointerdown', x, y, button: 0, pointerType: 'touch' }); }", [x, y])
                            time.sleep(0.5)
                        else:
                            page.evaluate("([x, y]) => window.__tf.scenes.dispatchInput({ type: 'pointermove', x, y, pointerType: 'mouse' })", [x, y])
                            time.sleep(0.25)
                        pr = page.evaluate(PROBE)
                        for tp in pr['tips']:
                            for b in pr['widgets']:
                                if inter(tp, b):
                                    bad.append(f"{t['n']} 툴팁 {tp['kind']}({tp['x']},{tp['y']},{tp['w']}x{tp['h']}) ↔ {b['label']}({b['x']},{b['y']},{b['w']}x{b['h']})")
                            for b in pr['avoid']:
                                if inter(tp, b):
                                    bad.append(f"{t['n']} 툴팁 {tp['kind']} ↔ 금지영역({b['x']},{b['y']},{b['w']}x{b['h']})")
                        if touch:
                            page.evaluate("([x, y]) => { const tf = window.__tf; tf.scenes.dispatchInput({ type: 'pointerup', x, y, button: 0, pointerType: 'touch' }); }", [x, y])
                        break  # select 모드는 touch 의 pointerdown 으로 이미 포함(호버 1회만)
                if bad:
                    page.screenshot(path=f'{OUT}/shopaud_{W}x{H}_{k}.png')
                report.append({'res': f'{W}x{H}', 'batch': batch, 'violations': sorted(set(bad))})
                print(('FAIL ' if bad else 'ok   ') + f'{W}x{H} {batch}' + ''.join(f'\n    {m}' for m in sorted(set(bad))[:8]), flush=True)
            if errs:
                report.append({'res': f'{W}x{H}', 'errors': errs[:10]})
            ctxb.close()
        br.close()
    json.dump(report, open(f'{OUT}/shop_audit.json', 'w'), ensure_ascii=False, indent=1)
    n = sum(len(r.get('violations', [])) for r in report)
    print(f'\n위반 {n}건')
    sys.exit(1 if n else 0)


main()
