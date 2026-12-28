"""D3 스모크: 저주 4시점(첫 토스 뒤·정산 끝·터질 때·손에 남으면) 전투 화면 캡처 → out/d3/*.png.
usage: docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/smoke_d3.py [pc|land|port] [장면…]
BASE 환경변수(기본 http://localhost:8286). 장면: hand tip first cash bust held ledger reduce"""
import os
import sys
import time
sys.path.insert(0, '/w/tools')
os.environ.setdefault('BASE', 'http://localhost:8286')
from playwright.sync_api import sync_playwright
import c1_lib as L

MODE = sys.argv[1] if len(sys.argv) > 1 else 'pc'
ONLY = set(sys.argv[2:])
VPS = {'pc': {'width': 1280, 'height': 720}, 'land': {'width': 844, 'height': 390}, 'port': {'width': 390, 'height': 844}}
OUT = '/w/out/d3' if os.path.isdir('/w') else os.path.abspath('out/d3')
os.makedirs(OUT, exist_ok=True)
errors = []


def want(n):
    return not ONLY or n in ONLY


with sync_playwright() as pw:
    b = pw.chromium.launch()
    kw = {'viewport': VPS[MODE], 'bypass_csp': True}
    if MODE != 'pc':
        kw.update({'has_touch': True, 'is_mobile': True, 'device_scale_factor': 2})
    page = b.new_context(**kw).new_page()
    c = L.C1(page)
    c.boot()
    page.on('pageerror', lambda e: errors.append(str(e)))

    def shot(n):
        page.screenshot(path=f'{OUT}/{MODE}_{n}.png')

    def fresh(pouch, seed=7, hp=None):
        r = c.start_battle(seed=seed, pouch=pouch, hp=hp)
        if not r.get('ok'):
            print('start fail', r)
        time.sleep(0.9)
        return r

    def hand_inst(cid):
        return page.evaluate("(id) => { const h = window.__tf.c1.rects().hand.find((x) => x.id === id); return h ? h.inst : null; }", cid)

    def force(face=None, bust=None, inst=None):
        return page.evaluate("(o) => window.__tf.c1.force(o)", {'face': face, 'bust': bust, 'inst': inst})

    def throw(cid):
        i = hand_inst(cid)
        page.evaluate("(i) => window.__tf.c1.throwCoin(i)", i)

    def cashout():
        r = c.rects()['cashout']
        c.click(r['cx'], r['cy'], wait=0.05)

    def series(name, n=10, dt=0.28):
        for k in range(n):
            shot(f'{name}_{k}')
            time.sleep(dt)

    def hover(cid):
        h = next(x for x in c.rects()['hand'] if x['id'] == cid)
        c.move(h['cx'], h['cy'])
        time.sleep(0.5)

    if want('hand') or want('tip'):
        fresh(['CUR_lead_slug', 'CUR_late_fee', 'CUR_ominous_clap', 'CUR_rust_lock', 'BAS_jab'])
        shot('hand')
        for cid in ['CUR_lead_slug', 'CUR_late_fee', 'CUR_ominous_clap', 'CUR_rust_lock']:
            hover(cid)
            shot('tip_' + cid)
        # 지원 코인 시너지
        fresh(['COM_curse_candle', 'CUR_lead_slug', 'CUR_hot_coal', 'BAS_jab', 'BAS_shell'])
        hover('COM_curse_candle')
        shot('tip_synergy')

    if want('first'):
        fresh(['CUR_lead_slug', 'CUR_bad_vibe', 'BAS_jab', 'BAS_shell', 'BAS_penny'])
        force(face='H', bust=False, inst=hand_inst('BAS_jab'))
        throw('BAS_jab')
        series('first', 8, 0.25)

    if want('cash'):
        fresh(['CUR_late_fee', 'CUR_tab_ledger', 'BAS_jab', 'BAS_shell', 'BAS_penny'])
        force(face='H', bust=False, inst=hand_inst('BAS_jab'))
        throw('BAS_jab')
        c.wait_idle()
        shot('cash_before')
        cashout()
        series('cash', 12, 0.25)

    if want('bust'):
        fresh(['CUR_ominous_clap', 'CUR_ash_pile', 'BAS_jab', 'BAS_shell', 'BAS_penny'])
        page.evaluate("() => window.__tf.c1.setHeat(9)")
        force(face='H', bust=True, inst=hand_inst('BAS_jab'))
        throw('BAS_jab')
        series('bust', 14, 0.25)

    if want('held'):
        fresh(['CUR_rust_lock', 'CUR_wet_fuse', 'BAS_jab', 'BAS_shell', 'BAS_penny'])
        shot('held_before')
        cashout()
        series('held', 10, 0.25)

    if want('ledger'):
        fresh(['CUR_tab_ledger', 'BAS_jab', 'BAS_shell', 'BAS_penny', 'BAS_jab'])
        force(face='H', bust=False, inst=hand_inst('BAS_jab'))
        throw('BAS_jab')
        c.wait_idle()
        cashout()
        series('ledger', 10, 0.25)

    if want('reduce'):
        page.evaluate("() => window.__tf.state.patchSettings({ reduceFx: true })")
        fresh(['CUR_late_fee', 'CUR_rust_lock', 'CUR_lead_slug', 'BAS_jab', 'BAS_shell'])
        shot('reduce_hand')
        force(face='H', bust=False, inst=hand_inst('BAS_jab'))
        throw('BAS_jab')
        series('reduce_first', 5, 0.25)
        cashout()
        series('reduce_cash', 8, 0.25)

    b.close()
print('errors:', errors[:5] if errors else 'none')
