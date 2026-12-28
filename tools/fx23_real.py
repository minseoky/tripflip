"""FX23 실제 화면 캡처: python3 tools/fx23_real.py BASE [pc|land] [reduce]  → out/fx23/real_*.png"""
import os
import sys
import time
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8287'
VP = sys.argv[2] if len(sys.argv) > 2 else 'pc'
REDUCE = 'reduce' in sys.argv
SIZES = {'pc': (1280, 720), 'land': (844, 390)}
W, H = SIZES[VP]
OUT = '/w/out/fx23'
os.makedirs(OUT, exist_ok=True)
PAGE_JS = open('/w/tools/ui_audit_page.js').read()
RELICS = ['REL_lucky_antenna', 'REL_insurance', 'REL_greed_engine', 'REL_lead_boots', 'REL_time_loop', 'REL_flip_glove', 'REL_copy_stamp', 'REL_dull_dial',
          'REL_chill_stone', 'REL_edge_lord', 'REL_tax_stamp', 'REL_spore_cap', 'REL_mojo_jar', 'REL_echo_chamber', 'REL_oily_rag', 'REL_big_hand']
tag = f'real_{VP}{"_reduce" if REDUCE else ""}'

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': W, 'height': H}, bypass_csp=True, has_touch=(VP == 'land'), device_scale_factor=(2 if VP == 'pc' else 1))
    pg = ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'diag' not in m.text else None)
    pg.goto(f'{BASE}/?debug=1&rules=2')
    pg.wait_for_function('() => window.__tfReady === true', timeout=30000)
    time.sleep(0.8)
    pg.evaluate("(r) => window.__tf.state.patchSettings({ bgm: 0, sfx: 0, tutorialDone: true, tutorialHints: false, reduceFx: r })", REDUCE)
    pg.evaluate("() => window.__tf.scenes.go('login')")
    time.sleep(0.4)
    try:
        pg.click('text=게스트로 시작', timeout=3000)
    except Exception:
        pass
    time.sleep(3)
    pg.evaluate(PAGE_JS)
    pg.evaluate('() => { window.__ua.rules = 2; }')
    ev = lambda js, a=None: pg.evaluate(js, a) if a is not None else pg.evaluate(js)

    def shot(n):
        pg.screenshot(path=f'{OUT}/{tag}_{n}.png')

    def pt(x, y):
        v = ev("() => window.__ua.canvasRect()")
        return v['x'] + (x + 0.5) * v['w'] / 640, v['y'] + (y + 0.5) * v['h'] / 360

    def move(x, y):
        px, py = pt(x, y)
        pg.mouse.move(px, py)

    # 1) 상점
    ev("async (r) => { await window.__ua.node('shop', { gold: 999, relics: r }); }", RELICS)
    time.sleep(0.9)
    shot('shop')
    ev("() => window.__tf.scenes.dispatchInput({ type: 'pointermove', x: 300, y: 70, pointerType: 'mouse' })")
    # 2) 맵 + 유물 트레이
    ev("async (r) => { await window.__ua.toMap({ relics: r, gold: 50 }); }", RELICS)
    time.sleep(0.6)
    pg.mouse.click(*pt(320, 180))
    time.sleep(0.8)
    shot('map')
    # 더 보기 버튼 근처로 마우스를 이동해 트레이를 연다
    for x in range(380, 470, 8):
        ev("(x) => window.__tf.scenes.dispatchInput({ type: 'pointermove', x, y: 14, pointerType: 'mouse' })", x)
    time.sleep(0.4)
    shot('tray')
    # 3) 유물 보기
    ev("() => window.__tf.scenes.push('relicView', { tab: 'relic', select: 2 })")
    time.sleep(0.6)
    shot('relicview_rare')
    ev("() => window.__tf.scenes.pop && window.__tf.scenes.pop()")
    # 4) 도감
    ev("() => window.__tf.scenes.go('title')")
    time.sleep(0.4)
    ev("() => window.__tf.scenes.push('codex')")
    time.sleep(0.6)
    ev("async () => { await window.__ua.tab(1); }")
    time.sleep(0.5)
    shot('codex_relics')
    # 5) 전투(저주 코인 손패 + 유물 줄)
    ev("async (r) => { await window.__ua.node('combat', { relics: r, pouch: ['CUR_bad_vibe', 'CUR_lead_slug', 'UNC_mirror', 'RAR_golden_edge', 'COM_lucky_clover', 'CUR_hot_coal'] }); }", RELICS[:8])
    time.sleep(2.0)
    shot('battle')
    if VP == 'pc':
        pg.screenshot(path=f'{OUT}/{tag}_battle_hand.png', clip={'x': 420, 'y': 580, 'width': 440, 'height': 120})
    print(tag, 'errors:', errs[:4])
    b.close()
