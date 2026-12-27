"""K6 시각 점검: 게스트 → 허브 모달 → 튜토리얼 전투를 UI 입력으로 진행하며 단계마다 캡처(out/k6/<뷰포트>_sNN_<id>.png).
사용: docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/shots_k6.py BASE=http://localhost:8237 VP=pc"""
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
        q.page.evaluate("() => window.__tf.state.patchSettings({ bgm: 0, sfx: 0 })")
        time.sleep(0.5)
        q.shot('hub_modal')
        q.click('네')
        time.sleep(2.5)
        seen = q.run_tutorial(shots=True)
        print(len(seen), [s[0] for s in seen])
        time.sleep(1.0)
        q.shot('after_tutorial_hub')
        print('scene', q.scene(), 'errors', q.errors)
        q.close()


main()
