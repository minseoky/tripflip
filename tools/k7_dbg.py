"""K7 디버그: 해설 카드 버튼 클릭이 먹는지 확인."""
import time

import k7_lib
from k7_lib import K7
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    q = K7(p, 'pc')
    q.page.add_init_script('window.__tfTutorial = true')
    q.boot(wait=1.0)
    q.page.evaluate("() => window.__tf.state.patchSettings({ bgm: 0, sfx: 0, tutorialDone: true, tutorialHints: true })")
    q.page.evaluate("() => window.__tf.state.patchSettings({ tutorialSeen: Object.fromEntries(window.__tf.explain.glossary().map((e) => [e.id, true])) })")
    q.inject('combat', wait=4.0)
    q.page.evaluate("() => window.__tf.explain.force('bust')")
    time.sleep(0.6)
    d = q.page.evaluate("() => window.__tf.explain.card()")
    print('card', d['id'], d['buttons'], d['t'])
    b = d['buttons']['ok']
    print('vp', q.vp())
    q.mclick(b['x'] + b['w'] // 2, b['y'] + b['h'] // 2)
    time.sleep(0.5)
    print('after click', q.page.evaluate("() => window.__tf.explain.card()"))
    q.close()
