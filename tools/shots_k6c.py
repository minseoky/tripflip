"""K6: 런 화면 코치마크(맵·보상·상점·휴식·이벤트·주머니·코인 상세·도감) 단계별 캡처. 사용: python3 tools/shots_k6c.py BASE=... VP=pc|land|port"""
import os
import time

import k6_lib
from k6_lib import K6
from playwright.sync_api import sync_playwright

VP = os.environ.get('VP', 'pc')


def main():
    with sync_playwright() as p:
        q = K6(p, VP)
        q.boot()
        q.page.evaluate("() => window.__tf.state.patchSettings({ bgm: 0, sfx: 0, tutorialDone: true })")
        q.go('hub')
        res = {}
        q.inject('map', wait=1.0)
        time.sleep(4.5)  # 막 도입 연출
        res['map'] = q.run_coach(f'{VP}_c_map')
        q.push('pouchView', {'mode': 'view'}, wait=0.8)
        res['pouch'] = q.run_coach(f'{VP}_c_pouch')
        card = q.page.evaluate("() => window.__tf.state.run.pouch.cards[3]")
        q.push('coinDetail', {'card': card}, wait=0.8)
        res['coinDetail'] = q.run_coach(f'{VP}_c_coindetail')
        q.pop(); q.pop()
        q.push('codex', wait=1.0)
        res['codex'] = q.run_coach(f'{VP}_c_codex')
        q.pop()
        for kind in ['shop', 'rest', 'event']:
            q.inject(kind, wait=1.5)
            res[kind] = q.run_coach(f'{VP}_c_{kind}')
        q.inject('combat', wait=1.5)
        q.page.evaluate('() => window.__tf.autoWin()')
        time.sleep(2.0)
        res['reward'] = q.run_coach(f'{VP}_c_reward')
        print(res)
        print('seen', q.page.evaluate('() => window.__tf.state.settings.tutorialSeen'))
        print('errors', q.errors)
        q.close()


main()
