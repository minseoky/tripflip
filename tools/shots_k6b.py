"""K6: 설정·도움말·허브(튜토리얼 버튼)·런 화면 코치마크 캡처. 사용: python3 tools/shots_k6b.py BASE=... VP=pc|land|port"""
import os
import time

import k6_lib
from k6_lib import K6, OUT
from playwright.sync_api import sync_playwright

VP = os.environ.get('VP', 'pc')


def main():
    with sync_playwright() as p:
        q = K6(p, VP)
        q.boot()
        q.page.evaluate("() => window.__tf.state.patchSettings({ bgm: 0, sfx: 0, tutorialDone: true })")
        q.go('hub')
        time.sleep(0.5)
        q.shot('hub')
        q.push('settings', {'returnTo': 'hub'})
        time.sleep(0.5)
        q.shot('settings')
        q.pop()
        q.push('help')
        time.sleep(0.4)
        q.shot('help1')
        q.click('다음')
        time.sleep(0.4)
        q.shot('help2')
        print('errors', q.errors)
        q.close()


main()
