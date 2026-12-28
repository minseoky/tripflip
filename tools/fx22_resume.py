"""FX22 이어하기: (a) 저주가 손에 대기 중일 때 (b) 첫 토스로 저주가 던져진 뒤 새로고침 → 복원 상태 동일.
usage: BASE=http://localhost:8285 python3 tools/fx22_resume.py"""
import sys
import time
sys.path.insert(0, '/w/tools')
from playwright.sync_api import sync_playwright
import c1_lib as L

fails = 0


def check(ok, msg):
    global fails
    print(('  ok  ' if ok else 'FAIL  ') + msg)
    if not ok:
        fails += 1


def reload_resume(page, c):
    time.sleep(1.5)
    page.reload()
    page.wait_for_function('() => window.__tfReady === true', timeout=30000)
    time.sleep(1.5)
    ok = page.evaluate("async () => { const m = await import('/src/client/resume.js'); return m.resumeRun(window.__tf.ctx); }")
    time.sleep(2.0)
    return ok


with sync_playwright() as pw:
    b = pw.chromium.launch()
    ctx = b.new_context(viewport={'width': 1280, 'height': 720}, bypass_csp=True)
    page = ctx.new_page()
    c = L.C1(page)
    c.boot(rules=True)
    c.start_battle(seed=7, pouch=['CUR_mimic_mold', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_shell'])
    c.wait_idle()
    time.sleep(0.5)
    before = c.state()
    check(before['table'] == 0 and before['hand'] == 5, f'시작: 판 0 · 손 5(저주 대기) {before["table"]}/{before["hand"]}')
    ok = reload_resume(page, c)
    after = c.state()
    check(bool(ok) and after is not None and after['table'] == 0 and after['hand'] == 5, f'대기 중 이어하기: 판 0 · 손 5 {after and (after["table"], after["hand"])}')
    hand_ids = page.evaluate("() => window.__tf.c1.S.disp.hand.map((h) => h.id)")
    check('CUR_mimic_mold' in hand_ids, '이어하기 뒤 저주가 손에 있다')
    rc = c.rects()
    jab = next(h for h in rc['hand'] if h['id'] == 'BAS_jab')
    c.drag_up(jab['cx'], jab['cy'], dy=-90)
    c.wait_idle()
    time.sleep(0.5)
    before = c.state()
    check(before['table'] >= 2, f'첫 토스 뒤 저주까지 판에 {before["table"]}')
    ok = reload_resume(page, c)
    after = c.state()
    check(bool(ok) and after is not None and after['table'] == before['table'] and after['realHeat'] == before['realHeat'] and after['hand'] == before['hand'],
          f'토스 뒤 이어하기 일치(판 {before["table"]}/{after and after["table"]}, 열기 {before["realHeat"]}/{after and after["realHeat"]})')
    check(not c.errors, f'콘솔 오류 없음 {c.errors[:3]}')
    b.close()
print('FAILS:', fails)
sys.exit(1 if fails else 0)
