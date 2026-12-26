"""K2 툴팁 검수: 마우스를 올려(호버) 의도·상태·유물·소모품·게이지·행운·모조·콜·더미·손패 코인 툴팁을 확대 캡처한다."""
import os
import sys
import time
from playwright.sync_api import sync_playwright
sys.path.insert(0, '/w/tools') if os.path.isdir('/w') else sys.path.insert(0, 'tools')
from k2_lib import K2  # noqa: E402

TARGETS = [
    ('intent', 'e0intent'), ('enemy', 'e0hp'), ('relic', 'relic0'), ('relic2', 'relic1'), ('item', 'item0'), ('gauge', (14, 110)), ('luck', (20, 40)),
    ('mojo', (14, 310)), ('call', 'callH'), ('pile', (20, 348)), ('hand', 'hand1'), ('cashout', 'cashout'), ('hp', (50, 10)),
]

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 1280, 'height': 720}, bypass_csp=True)
    page = ctx.new_page()
    k = K2(page)
    k.boot()
    k.start_battle('SP_glim', 7, 1, 'combat', items=['ITM_trip_candy', 'ITM_luck_drop', None], relics=['REL_flip_glove'])
    time.sleep(0.5)
    rc = k.rects()
    # 상태를 하나 만들어 둔다: 첫 토스(행운 +) 후 정산 전
    page.evaluate("() => { const S = window.__tf.k2.S; S.disp.enemies[0].statuses = { weak: 2, strength: 1 }; S.disp.player.statuses = { ...S.disp.player.statuses, jinx: 1 }; }")
    pos = {
        'e0intent': (rc['enemies'][0]['cx'] - 8, 80), 'e0hp': (rc['enemies'][0]['cx'], 100), 'relic0': (rc['relics'][0]['cx'], rc['relics'][0]['cy']),
        'relic1': (rc['relics'][1]['cx'] if len(rc['relics']) > 1 else 240, 13), 'item0': (rc['items'][0]['cx'], rc['items'][0]['cy']),
        'callH': (rc['callH']['cx'], rc['callH']['cy']), 'hand1': (rc['hand'][1]['cx'], rc['hand'][1]['cy']), 'cashout': (rc['cashout']['cx'], rc['cashout']['cy']),
    }
    for name, tgt in TARGETS:
        x, y = pos[tgt] if isinstance(tgt, str) else tgt
        k.move(x - 30, y - 30)
        time.sleep(0.05)
        k.move(x, y)
        time.sleep(0.5)
        k.crop(f'tip_{name}', 0, 0, 640, 360, 2)
    # 적 상태 아이콘 툴팁(발 아래)
    ex = rc['enemies'][0]['cx']
    k.move(ex - 10, 262)
    time.sleep(0.2)
    k.move(ex - 9, 263)
    time.sleep(0.5)
    k.crop('tip_status', 0, 0, 640, 360, 2)
    print('errors', k.errors[:5])
    b.close()
