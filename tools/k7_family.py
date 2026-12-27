"""K7: 보상 화면과 같은 계열(상점 진열·이벤트 결과·휴식 카드)의 가장자리 겹침 점검용 캡처(pc·모바일 가로)."""
import time

import k7_lib
from k7_lib import K7, OUT
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    for vp in ('pc', 'land'):
        q = K7(p, vp)
        q.boot(wait=1.0)
        q.page.evaluate("() => window.__tf.state.patchSettings({ bgm: 0, sfx: 0, tutorialDone: true, tutorialHints: false })")
        q.inject('shop', wait=1.8)
        q.shot('k7_family_shop')
        # 상점 코인 하나에 올려 툴팁
        q.hover(200, 90)
        q.shot('k7_family_shop_hover')
        q.inject('rest', wait=1.8)
        q.shot('k7_family_rest')
        q.hover(100, 250)
        q.shot('k7_family_rest_hover')
        q.inject('event', wait=1.8)
        q.shot('k7_family_event')
        q.hover(320, 300)
        q.shot('k7_family_event_hover')
        q.close()
