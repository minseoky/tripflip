"""FX56 이벤트 참조 카드 스모크+캡처. out/fx56/<tag>_<mode>_*.png
usage: docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/fx56_shots.py http://127.0.0.1:8352 pc|touch [이벤트id,...]
검사: ① 칩·구절·미리보기 호버/탭 → 카드가 뜨고 화면 안 ② 카드가 선택지 버튼과 겹치지 않음 ③ 칩 탭은 선택지를 실행하지 않음(이벤트 선택 전 상태 유지)
④ 버튼 본체 탭은 기존 동작(선택됨)."""
import os
import sys
import time
from playwright.sync_api import sync_playwright

ROOT = '/w' if os.path.isdir('/w') else os.path.abspath('.')
sys.path.insert(0, f'{ROOT}/tools')
from fx30_lib import S  # noqa: E402

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://127.0.0.1:8352')
MODE = next((a for a in sys.argv[1:] if a in ('pc', 'touch')), 'pc')
ONLY = next((a for a in sys.argv[1:] if a.startswith('EV_')), '')
EVENTS = ONLY.split(',') if ONLY else ['EV_ominous_gift', 'EV_broken_stained_glass', 'EV_gacha_machine', 'EV_curse_market', 'EV_vending_alien']
OUT = f'{ROOT}/out/fx56'
FAILS = []
touch = MODE == 'touch'


def tip_last(s, kinds=('lines', 'coin')):
    return s.page.evaluate("(k) => (window.__tf.tipDrawn || []).filter(t => k.includes(t.kind) && Date.now() - t.at < 500).slice(-1)[0] || null", list(kinds))


def raw_chips(s):
    return s.page.evaluate("() => window.__tf.rawWidgets().filter(w => w.type === 'refchip').map(w => ({x: w.rect.x, y: w.rect.y, w: w.rect.w, h: w.rect.h, name: w.ref ? w.ref.name : '외', more: !!w.more}))")


def choice_btns(s):
    return s.page.evaluate("() => window.__tf.rawWidgets().filter(w => w.idx !== undefined).map(w => ({x: w.x, y: w.y, w: w.w, h: w.h, idx: w.idx}))")


def tips(s, prefix):
    return s.page.evaluate("(p) => window.__tf.tipTargets().filter(t => t.key.startsWith(p))", prefix)


def check(name, s, ok, why=''):
    print(('PASS' if ok else 'FAIL'), name, why)
    if not ok:
        FAILS.append(name)


def card_ok(name, s, btns):
    t = tip_last(s)
    ok = bool(t) and t['x'] >= 0 and t['y'] >= 0 and t['x'] + t['w'] <= 640 and t['y'] + t['h'] <= 360
    why = '카드 없음' if not t else ''
    if t and ok:
        for b in btns:
            if t['x'] < b['x'] + b['w'] and b['x'] < t['x'] + t['w'] and t['y'] < b['y'] + b['h'] and b['y'] < t['y'] + t['h']:
                ok = False
                why = f"선택지 {b['idx'] + 1} 가림 {t}"
    elif t:
        why = f'화면 밖 {t}'
    check(name, s, ok, why)
    return t


def chosen(s):
    return s.page.evaluate("() => { const e = window.__tf.ctx.state.run.event; return e ? e.chosen : 'left'; }")


def go(s):
    for eid in EVENTS:
        tag = f'{eid[3:]}_{MODE}'
        s.js(f"await __ua.event('{eid}', null, {{gold: 200}}); await __ua.sleep(2600);")
        time.sleep(0.5)
        s.shot(f'{tag}_0idle')
        btns = choice_btns(s)
        chips = raw_chips(s)
        more = [c for c in chips if c['more']]
        chips = [c for c in chips if not c['more']]
        check(f'{tag}_chips', s, len(chips) > 0, f'칩 {len(chips)}')
        if more:
            m = more[0]
            s.click(m['x'] + m['w'] / 2, m['y'] + m['h'] / 2, 0.5)
            after = [c for c in raw_chips(s) if not c['more']]
            check(f'{tag}_more_expand', s, len(after) > len(chips) and chosen(s) is None, f'칩 {len(chips)}→{len(after)}')
            s.shot(f'{tag}_1more')
            chips = after
            if not touch:
                s.move(320, 20, 0.3)
        for k, c in enumerate(chips[:3]):
            cx, cy = c['x'] + c['w'] / 2, c['y'] + c['h'] / 2
            if touch:
                s.click(cx, cy, 0.5)
            else:
                s.move(cx, cy, 0.6)
            card_ok(f'{tag}_chip{k}', s, btns)
            s.shot(f'{tag}_1chip{k}')
            check(f'{tag}_chip{k}_no_exec', s, chosen(s) is None, '칩이 선택지를 실행함')
            if k == 0 and not touch:
                s.move(320, 20, 0.3)
        if not touch:
            for k, t in enumerate(tips(s, 'ev_ph_')[:2]):
                s.move(t['x'] + t['w'] / 2, t['y'] + t['h'] / 2, 0.6)
                card_ok(f'{tag}_phrase{k}', s, btns)
                s.shot(f'{tag}_2phrase{k}')
        pv = tips(s, 'ev_pv_')
        for k, t in enumerate(pv[:2]):
            if touch:
                s.click(t['x'] + t['w'] / 2, t['y'] + t['h'] / 2, 0.5)
            else:
                s.move(t['x'] + t['w'] / 2, t['y'] + t['h'] / 2, 0.6)
            card_ok(f'{tag}_preview{k}', s, btns)
            s.shot(f'{tag}_3preview{k}')
            check(f'{tag}_preview{k}_no_exec', s, chosen(s) is None)
        # 버튼 본체(칩 줄 밖, 오른쪽 끝) → 기존 동작: 선택됨
        b = btns[0]
        s.click(b['x'] + b['w'] - 30, b['y'] + 7, 1.4)
        check(f'{tag}_body_exec', s, chosen(s) is not None, '버튼 본체 탭이 실행되지 않음')
        time.sleep(1.2)
        s.shot(f'{tag}_4result')
        # 결과 칩: 유물·소모품·코인 칩 호버/탭
        for k, t in enumerate([x for x in tips(s, 'ev_ref')][:2]):
            if touch:
                s.click(t['x'] + t['w'] / 2, t['y'] + t['h'] / 2, 0.5)
            else:
                s.move(t['x'] + t['w'] / 2, t['y'] + t['h'] / 2, 0.6)
            s.shot(f'{tag}_5resultchip{k}')


with sync_playwright() as p:
    br = p.chromium.launch()
    vw, vh = (844, 390) if touch else (1280, 720)
    ctx = br.new_context(viewport={'width': vw, 'height': vh}, has_touch=touch, is_mobile=touch, bypass_csp=True)
    page = ctx.new_page()
    s = S(page, touch, BASE, OUT, MODE)
    s.boot()
    go(s)
    print('errors', s.errs[:5])
    print('FAILS', FAILS)
    br.close()
