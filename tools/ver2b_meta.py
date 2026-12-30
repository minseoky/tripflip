"""VER2b: 메타 화면 캡처 — 종족 선택(시작 주머니 8, START1)·스토리/도전 분리(DP1·ST4: 진엔딩 전 w0 / 후 w3)·허브·통계·주머니 보기·도감 업적.
usage: python3 tools/ver2b_wrap.py WxH ver2b_meta.py BASE   → out/ver2b/<WxH>/meta/*.png"""
import sys
import time
sys.path.insert(0, '/w/tools')
from playwright.sync_api import sync_playwright
from fx41_lib import S

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8379'
SAVE = """(n) => { const c = window.__tf.ctx; const s = JSON.parse(JSON.stringify(c.state.save)); s.story.clears.major = n;
  s.records = { SP_glim: { 0: { runs: 4, wins: n, bestScore: 420, bestTimeSec: 600, bestFloor: 12 }, ...(n >= 3 ? { 2: { runs: 2, wins: 1, bestScore: 610, bestTimeSec: 700, bestFloor: 30 } } : {}) } };
  s.unlocks.doseMax = 10; c.state.setSave(s); return 1; }"""

with sync_playwright() as pw:
    br = pw.chromium.launch()
    ctx = br.new_context(viewport={'width': 1280, 'height': 720}, bypass_csp=True)
    page = ctx.new_page()
    touch = page.viewport_size['width'] < 900
    s = S(page, touch, BASE, '/w/out/meta', 'meta')
    s.boot()
    for n in (0, 3):
        page.evaluate(SAVE, n)
        for scene in ('hub', 'speciesSelect', 'stats'):
            page.evaluate(f"() => window.__tf.scenes.go('{scene}')")
            time.sleep(1.2)
            s.shot(f'{scene}_w{n}')
            if n == 3 and scene in ('speciesSelect', 'stats'):
                if s.wclick('AFTER TRIP', 0.8):
                    s.shot(f'{scene}_w{n}_challenge')
        if n == 0:
            page.keyboard.press('ArrowRight')
    # 종족 선택에서 다른 종족(카드 줄 클릭) 두 개
    page.evaluate("() => window.__tf.scenes.go('speciesSelect')")
    time.sleep(1.0)
    ws = [w for w in s.widgets() if w['l'] and w['w'] < 120 and w['y'] < 120]
    print('species widgets', [w['l'] for w in ws][:8])
    for k, w in enumerate(ws[1:3]):
        s.click(w['x'] + w['w'] / 2, w['y'] + w['h'] / 2, 0.8)
        s.shot(f'species_pick{k}')
        # 도전 모드 + Trip Depth 최대(10): 줄이 긴 종족에서 깊이 줄·설명이 출발 버튼·바닥과 겹치지 않는지
        if s.wclick('AFTER TRIP', 0.6):
            for _ in range(10):
                s.wclick('+', 0.25)
            s.shot(f'species_pick{k}_challenge_dmax')
            s.wclick('스토리', 0.4)
    page.evaluate("() => window.__tf.scenes.go('stats')")
    time.sleep(1.0)
    print('stats widgets', [w['l'] for w in s.widgets()])
    if s.wclick('AFTER', 0.8):
        s.shot('stats_w3_challenge')
    # 새 런 → 주머니 보기(시작 8코인)
    s.js("await __ua.newRun({act: 1}); await __ua.sleep(800);")
    page.evaluate("() => window.__tf.scenes.go('pouchView')")
    time.sleep(1.2)
    s.shot('pouch_start')
    print('errors', s.errs[:5])
    br.close()
