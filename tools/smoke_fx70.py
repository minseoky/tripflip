"""FX70 스모크·캡처: 종족 패시브 → 시작 유물 통합 후 화면.
- 종족 선택 6종(시작 유물 문구가 전부 보이고 아래 블록과 겹치지 않는다)
- 도감 종족 탭(글림·에코)·도감 유물 탭(시작)
- 글림 첫 전투: 열기 띠 툴팁에 배수 출처가 유물 이름으로 나온다, 유물 트레이 호버 툴팁(문구 전체)
usage: bash tools/fx70_srv.sh start; docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/smoke_fx70.py [BASE] [pc|touch]
결과 캡처: out/fx70/<mode>_*.png"""
import sys
import time
sys.path.insert(0, '/w/tools')
import fx41_lib
from fx41_lib import S, verdict, FAILS
from playwright.sync_api import sync_playwright

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8365')
MODE = 'touch' if 'touch' in sys.argv[1:] else 'pc'
OUT = f'{fx41_lib.ROOT}/out/fx70'
IDS = ['glim', 'moog', 'carapace', 'zizi', 'null', 'echo']


def species_select(s):
    s.js("window.__tf.ctx.state.save.unlocks.doseMax = 3; window.__tf.ctx.state.save.unlocks.species = ['SP_glim','SP_moog','SP_carapace','SP_zizi','SP_null','SP_echo']; __ua.tf().scenes.go('speciesSelect'); await __ua.sleep(900);")
    for i, sid in enumerate(IDS):
        s.click(10 + i * 104 + 50, 76, 0.7)
        s.shot(f'{MODE}_species_{sid}')


def codex(s):
    s.js("__ua.tf().scenes.go('codex'); await __ua.sleep(900);")
    s.click(243, 48, 0.8)  # 종족 탭
    s.click(50, 131, 0.8)  # 첫 칸(글림)
    s.shot(f'{MODE}_codex_species_glim')
    s.click(50 + 3 * 72, 131, 0.8)  # 넷째 칸(지지)
    s.shot(f'{MODE}_codex_species_zizi')
    # 유물 탭 → 「시작」 필터: 장황한 둘(뱀장어 코일·윙크 눈동자)
    s.click(86, 48, 0.8)
    s.wclick('시작', 0.8)
    s.click(34 + 3 * 42, 131, 0.8)
    s.shot(f'{MODE}_codex_relic_eel')
    s.click(34 + 4 * 42, 131, 0.8)
    s.shot(f'{MODE}_codex_relic_void')


def battle(s):
    page = s.page
    s.js("await __ua.node('combat', {}); await __ua.sleep(2500);")
    for _ in range(20):
        if page.evaluate("() => window.__tf.c1 ? window.__tf.c1.rects().hand.length : 0"):
            break
        time.sleep(0.5)
    time.sleep(1.0)
    rects = page.evaluate("() => window.__tf.c1.rects()")
    print('RECT KEYS', list(rects.keys()))
    g = rects['gauge']
    s.move(g['x'] + g['w'] / 2, g['y'] + g['h'] / 2, 0.8)
    tip = page.evaluate("() => (window.__tf.tipLast || {}).text || ''")
    verdict('열기 툴팁: 배수 출처가 시작 유물 이름', '「행운 안테나」 0.3' in tip, tip[-100:])
    s.shot(f'{MODE}_glim_gauge_tip')
    relics = rects.get('relics') or []
    if relics:
        r = relics[0]
        print('RELIC RECT', r)
        s.move(r.get('cx', r.get('x', 0) + r.get('w', 0) / 2), r.get('cy', r.get('y', 0) + r.get('h', 0) / 2), 0.8)
        tip = page.evaluate("() => (window.__tf.tipLast || {}).text || ''")
        verdict('유물 트레이 툴팁에 효과 전부', '정산 배수 +0.3' in tip and '앞면 확률 +10%p' in tip, tip[:120])
        s.shot(f'{MODE}_glim_relic_tip')


def main():
    touch = MODE == 'touch'
    with sync_playwright() as p:
        br = p.chromium.launch()
        vw, vh = (844, 390) if touch else (1280, 720)
        ctx = br.new_context(viewport={'width': vw, 'height': vh}, has_touch=touch, is_mobile=touch, bypass_csp=True)
        page = ctx.new_page()
        s = S(page, touch, BASE, OUT, f'fx70_{MODE}')
        s.boot()
        species_select(s)
        codex(s)
        battle(s)
        print('errors', s.errs[:5])
        br.close()
    print('FAILS', FAILS)
    sys.exit(1 if FAILS else 0)


main()
