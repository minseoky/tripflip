"""FX27 캡처: 4~5 선택지 이벤트(PC 1280×720 · 터치 844×390) + 키워드 툴팁. 결과 out/fx27/*.png
사용: bash tools/fx27_srv.sh start; docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/fx27_shots.py [BASE]"""
import json
import sys
import time
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8298'
OUT = '/w/out/fx27'
page_js = open('/w/tools/ui_audit_page.js').read()
LONG = '아주 긴 선택지 문구가 두 줄로 넘어가는 경우를 확인한다 — 코인 한 면을 강화하고 열기를 올린 뒤 별빛 조각을 받는다 (취약 2턴)'

# 5개로 늘린 가짜 선택지: /data/v2/events.json 응답을 가로채 EV_overdue_notice 에 선택지를 덧붙인다(파일은 건드리지 않는다)
def patched_events(route):
    resp = route.fetch()
    d = json.loads(resp.text())
    L = d['events'] if isinstance(d, dict) else d
    for e in L:
        if e['id'] == 'EV_overdue_notice':
            base = e['choices'][2]
            mk = lambda label, extra=None: {**json.loads(json.dumps(base)), 'label': label, **(extra or {})}
            e['choices'] = e['choices'][:3] + [mk('네 번째 선택지'), mk(LONG)]
            e['choices'][4]['require'] = {'all': [{'var': 'gold', 'op': '>=', 'value': 500}]}
    route.fulfill(status=200, body=json.dumps(d, ensure_ascii=False), content_type='application/json')


with sync_playwright() as p:
    br = p.chromium.launch()
    for (W, H, touch, tag) in [(1280, 720, False, 'pc'), (844, 390, True, 'touch')]:
        ctx = br.new_context(viewport={'width': W, 'height': H}, has_touch=touch, is_mobile=touch, bypass_csp=True)
        page = ctx.new_page()
        page.route('**/data/v2/events.json', patched_events)
        page.goto(f'{BASE}/?debug=1')
        page.wait_for_function('() => window.__tfReady === true', timeout=30000)
        time.sleep(0.8)
        page.evaluate("() => window.__tf.state.patchSettings({ bgm: 0, sfx: 0, tutorialDone: true, tutorialHints: false })")
        page.evaluate("() => window.__tf.scenes.go('login')")
        time.sleep(0.4)
        try:
            page.click('text=게스트로 시작', timeout=3000)
        except Exception:
            pass
        time.sleep(3)
        page.evaluate(page_js)
        page.evaluate('(v) => { window.__ua.rules = v; }', 2)
        for eid in ('EV_debt_octopus', 'EV_ominous_gift'):
            page.evaluate(f"async () => {{ await __ua.event('{eid}', null, {{gold: 200}}); }}")
            time.sleep(2.5)
            page.screenshot(path=f'{OUT}/{eid}_{tag}.png')
        try:
            page.evaluate("async () => { await __ua.event('EV_overdue_notice', null, {gold: 200}); }")
            time.sleep(2.5)
            page.screenshot(path=f'{OUT}/five_{tag}.png')
            ws = page.evaluate("() => window.__tf.widgets().filter(w => w.type === 'button').map(w => [w.label.slice(0, 12), w.y, w.h])")
            print(tag, ws)
        except Exception as e:  # noqa: BLE001
            print('five err', str(e)[:200])
        ctx.close()
    br.close()
