"""ART1 첫 로딩 측정: 캐시 없는 새 컨텍스트로 접속해 __tfReady 까지의 시간·요청 수·전송 바이트, 타이틀 종족 스프라이트가 실물이 된 시각,
백그라운드 로드가 끝나는 시각, 실패 요청 수를 잰다. 네트워크 제한은 CDP(지연+대역폭)로 흉내 낸다.
사용: docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/art1_load_probe.py BASE=http://localhost:8304 [NET=fast|slow|none] [TAG=after]
출력: 한 줄 JSON + out/art1/probe_<TAG>_<NET>.json"""
import json
import os
import sys
import time

from playwright.sync_api import sync_playwright

args = dict(a.split('=', 1) for a in sys.argv[1:] if '=' in a)
BASE = args.get('BASE', os.environ.get('BASE', 'http://localhost:8304'))
NET = args.get('NET', 'fast')
TAG = args.get('TAG', 'run')
OUT = '/w/out/art1' if os.path.isdir('/w') else os.path.abspath('out/art1')
os.makedirs(OUT, exist_ok=True)
# 지연(ms), 다운(바이트/초), 업(바이트/초)
PROFILES = {'none': None, 'fast': (40, 1_500_000, 750_000), 'slow': (150, 250_000, 100_000)}

with sync_playwright() as p:
    br = p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
    ctx = br.new_context(viewport={'width': 1280, 'height': 720}, bypass_csp=True)
    page = ctx.new_page()
    cdp = ctx.new_cdp_session(page)
    cdp.send('Network.enable')
    cdp.send('Network.setCacheDisabled', {'cacheDisabled': True})
    prof = PROFILES.get(NET)
    if prof:
        cdp.send('Network.emulateNetworkConditions', {'offline': False, 'latency': prof[0], 'downloadThroughput': prof[1], 'uploadThroughput': prof[2]})
    reqs = {}
    fails = []
    done_bytes = {'n': 0}
    t0 = time.time()
    marks = {}

    def on_req(e):
        reqs[e['requestId']] = {'url': e['request']['url'], 't': time.time() - t0}

    def on_fin(e):
        done_bytes['n'] += int(e.get('encodedDataLength', 0))
        if e['requestId'] in reqs:
            reqs[e['requestId']]['done'] = time.time() - t0

    def on_fail(e):
        fails.append(reqs.get(e['requestId'], {}).get('url', '?'))

    cdp.on('Network.requestWillBeSent', on_req)
    cdp.on('Network.loadingFinished', on_fin)
    cdp.on('Network.loadingFailed', on_fail)
    errors = []
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(f'{BASE}/?debug=1', wait_until='commit')
    page.wait_for_function('() => window.__tfReady === true', timeout=120000)
    marks['ready_s'] = round(time.time() - t0, 2)
    marks['req_at_ready'] = len(reqs)
    marks['bytes_at_ready'] = done_bytes['n']
    st = page.evaluate("() => { const a = window.__tf.ctx.assets; return { glim: a.status('species_glim'), zizi: a.status('species_zizi'), moog: a.status('species_moog'), relic: a.status('relic_lucky_antenna'), ev: a.status('event_pawn_shop') }; }")
    marks['status_at_ready'] = st
    # 백그라운드 로드 완료(대기·진행 0)까지
    t1 = time.time()
    while time.time() - t1 < 90:
        busy = page.evaluate("() => { const a = window.__tf.ctx.assets; return a.busy ? a.busy() : -1; }")
        if busy == 0:
            break
        time.sleep(0.25)
    marks['all_loaded_s'] = round(time.time() - t0, 2)
    marks['requests_total'] = len(reqs)
    marks['bytes_total'] = done_bytes['n']
    marks['failed'] = len(fails)
    marks['failed_urls'] = sorted(set(fails))[:10]
    marks['stats'] = page.evaluate("() => { const a = window.__tf.ctx.assets; return a.stats ? a.stats() : null; }")
    marks['console_errors'] = len(errors)
    marks['net'] = NET
    marks['tag'] = TAG
    page.screenshot(path=f'{OUT}/probe_{TAG}_{NET}.png')
    br.close()
print(json.dumps(marks, ensure_ascii=False))
json.dump(marks, open(f'{OUT}/probe_{TAG}_{NET}.json', 'w'), ensure_ascii=False, indent=1)
