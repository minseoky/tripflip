"""CUR1 캡처: 상점·보상·이벤트(재화 증감)·HUD 툴팁에서 재화 이름 "칩"/"하우스 칩" 이 잘림·겹침 없이 읽히는지.
usage: docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/cur1_shots.py [BASE] [pc|touch]
결과: out/cur1/cur1_<mode>_*.png"""
import sys
import time
sys.path.insert(0, '/w/tools')
from playwright.sync_api import sync_playwright
import fx41_lib
from fx41_lib import S

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8333')
ARGS = [a for a in sys.argv[1:] if not a.startswith('http')]
MODE = ARGS[0] if ARGS else 'pc'


def run(s):
    # 상점: 돈 충분 / 부족(0) — 가격 배지·"칩이 모자라요" 안내
    s.js("await __ua.node('shop', {gold: 400}); await __ua.sleep(900);")
    s.shot(f'cur1_{MODE}_shop_rich')
    s.js("await __ua.node('shop', {gold: 3}); await __ua.sleep(900);")
    s.shot(f'cur1_{MODE}_shop_poor')
    # HUD 재화 툴팁(런 HUD 왼쪽 위)
    s.move(20, 23, 0.9)
    s.shot(f'cur1_{MODE}_hud_tip')
    # 보상 화면(코인 건너뛰기 +칩)
    s.js("await __ua.node('combat', {}); __ua.tf().autoWin(); await __ua.sleep(1400);")
    s.shot(f'cur1_{MODE}_reward')
    # 이벤트: 칩이 오가는 선택지(소원 우물·길 잃은 외계인)
    s.js("await __ua.event('EV_coin_well', null, {gold: 60}); await __ua.sleep(600);")
    s.shot(f'cur1_{MODE}_event_well')
    s.js("await __ua.event('EV_coin_well', 0, {gold: 60}); await __ua.sleep(900);")
    s.shot(f'cur1_{MODE}_event_well_result')
    # 도움말 용어 사전
    s.js("__ua.tf().scenes.go('help'); await __ua.sleep(700);")
    s.shot(f'cur1_{MODE}_help')


with sync_playwright() as p:
    br = p.chromium.launch()
    touch = MODE == 'touch'
    vw, vh = (844, 390) if touch else (1280, 720)
    ctx = br.new_context(viewport={'width': vw, 'height': vh}, has_touch=touch, is_mobile=touch, bypass_csp=True)
    page = ctx.new_page()
    s = S(page, touch, BASE, '/w/out/cur1', f'cur1_{MODE}')
    s.boot()
    run(s)
    print('errors', s.errs[:5])
    br.close()
