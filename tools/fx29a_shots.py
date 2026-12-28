"""FX29a 캡처: 일반/상세 툴팁·토스 직후 포인터 유지·터짐 결과 패널·위계·상태 표시. PC(1280x720)·터치(844x390).
usage: bash tools/fx29a_srv.sh start; docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/fx29a_shots.py [BASE] [tag] [pc|touch]"""
import os
import sys
import time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import c1_lib
from c1_lib import C1
from playwright.sync_api import sync_playwright

c1_lib.BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8302')
args = [a for a in sys.argv[1:] if not a.startswith('http')]
TAG = args[0] if args else 'a'
MODE = args[1] if len(args) > 1 else 'pc'
OUT = '/w/out/fx29a' if os.path.isdir('/w') else os.path.abspath('out/fx29a')
os.makedirs(OUT, exist_ok=True)
c1_lib.OUT = OUT

SET_STATUS = """() => {
  const S = window.__tf.c1.S;
  S.disp.player.statuses = { strength: 2, spikes: 3, weak: 2, vulnerable: 1, ember: 2 };
  for (const e of S.disp.enemies) e.statuses = { weak: 2, strength: 1, melt: 3 };
}"""
PANEL = "() => { const S = window.__tf.c1.S; const b = S.bustPanel; return b ? { at: b.at, tick: S.tick, dismissed: b.dismissed, report: b.report } : null; }"
TIPS = "() => (window.__tf.tipDrawn || []).map((t) => t.kind + ':' + t.x + ',' + t.y + ',' + t.w + 'x' + t.h)"


def run(p, w, h, touch):
    br = p.chromium.launch()
    ctx = br.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch, bypass_csp=True)
    page = ctx.new_page()
    c = C1(page)
    c.boot()
    c.start_battle(species='SP_moog')
    time.sleep(0.8)
    page.evaluate(SET_STATUS)
    time.sleep(0.4)
    c.shot(TAG + '_10_status_row')
    if not touch:
        c.move(60, 262)  # 플레이어 상태 줄(힘)
        time.sleep(0.6)
        c.shot(TAG + '_11_status_tip')
        c.move(330, 312)
        time.sleep(0.5)
        c.shot(TAG + '_12_normal_tip')
        time.sleep(1.2)
        c.shot(TAG + '_13_detail_tip')
    # 토스: 코인 선택 → 던지기 버튼 클릭(포인터는 버튼 위에 남는다)
    c.click(285, 312)
    time.sleep(0.4)
    c.shot(TAG + '_20_selected')
    page.evaluate("() => window.__tf.c1.force({ face: 'H', bust: false })")
    c.click(592, 286)
    time.sleep(0.3)
    c.wait_idle()
    time.sleep(1.0)
    c.shot(TAG + '_21_after_toss_pointer_on_throw')
    print(TAG, 'tips after toss (pointer still):', page.evaluate(TIPS))
    c.move(560, 272)
    time.sleep(0.5)
    c.shot(TAG + '_22_after_move')
    print(TAG, 'tips after move:', page.evaluate(TIPS))
    # 터짐: 열기를 올리고 터지게 고정
    page.evaluate("() => window.__tf.c1.setHeat(8)")
    c.click(325, 312)
    time.sleep(0.3)
    print(page.evaluate("() => JSON.stringify(window.__tf.c1.force({ face: 'H', bust: true }))")[:200])
    c.click(592, 286)
    for i in range(4):
        time.sleep(0.9)
        c.shot(TAG + '_30_bust_t' + str(i))
    print(TAG, 'panel', page.evaluate(PANEL))
    time.sleep(2.6)
    c.shot(TAG + '_31_bust_late')
    print(TAG, 'panel late', page.evaluate(PANEL))
    print(TAG, 'errors', [e for e in c.errors if '404' not in e][:3])
    br.close()


with sync_playwright() as p:
    if MODE == 'touch':
        run(p, 844, 390, True)
    else:
        run(p, 1280, 720, False)
