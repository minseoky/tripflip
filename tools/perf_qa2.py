"""QA2 성능·안정: 프레임 시간(rAF)·메모리(런 3회 후)·탭 비활성/복귀·창 크기 변경·4K 정수배·오디오 자동재생/BGM 미리 렌더.
사용: sh tools/pw.sh perf_qa2.py   (결과는 표준 출력, 스크린샷 out/qa2/perf_*.png)"""
import os
import sys
import time
from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(__file__))
import qa2_lib  # noqa: E402
from qa2_lib import Q, BASE  # noqa: E402
from k2_lib import K2  # noqa: E402
import k2_bot as bot  # noqa: E402
import random  # noqa: E402
import math  # noqa: E402

checks = []


def check(name, ok, extra=''):
    checks.append((name, bool(ok)))
    print(('PASS ' if ok else 'FAIL ') + name + (f'  {extra}' if extra else ''), flush=True)


FRAME_JS = """(ms) => new Promise((resolve) => {
  const d = []; let last = performance.now(); const t0 = last;
  function f(t) { d.push(t - last); last = t; if (t - t0 < ms) requestAnimationFrame(f); else resolve(d); }
  requestAnimationFrame(f);
})"""


def frame_stats(page, ms=4000):
    d = page.evaluate(FRAME_JS, ms)[2:]
    d.sort()
    n = len(d)
    return {'n': n, 'mean': sum(d) / n, 'p95': d[int(n * 0.95)], 'max': d[-1], 'slow': sum(1 for x in d if x > 33.4)}


def heap(page):
    return page.evaluate("() => { if (window.gc) window.gc(); return performance.memory ? performance.memory.usedJSHeapSize / 1048576 : -1; }")


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch(args=['--enable-precise-memory-info', '--js-flags=--expose-gc'])
        q = Q(p, 'pc', browser=browser)
        q.boot(wait=1.5)
        q.quiet()
        page = q.page
        page.evaluate("async () => { await window.__tf.ctx.assets.load(() => true); }")
        time.sleep(1.0)

        # ── 프레임 시간 ──
        q.inject('map', act=1, wait=4.5)
        fs = frame_stats(page)
        check(f'맵 프레임: 평균 {fs["mean"]:.1f}ms p95 {fs["p95"]:.1f}ms max {fs["max"]:.0f}ms 느린프레임 {fs["slow"]}/{fs["n"]}', fs['mean'] < 20 and fs['slow'] / fs['n'] < 0.05)
        q.inject('combat', act=1, wait=0.5)
        k = K2(page)
        k.wait_ready(25)
        time.sleep(1.0)
        fs = frame_stats(page)
        check(f'전투(대기) 프레임: 평균 {fs["mean"]:.1f}ms p95 {fs["p95"]:.1f}ms max {fs["max"]:.0f}ms 느린 {fs["slow"]}/{fs["n"]}', fs['mean'] < 20 and fs['slow'] / fs['n'] < 0.05)
        # 던지기 연출 중
        rc = k.rects()
        for c in rc['hand'][:3]:
            k.drag_up(c['cx'], c['cy'], -70, wait=0.0)
        fs = frame_stats(page, 3500)
        check(f'전투(던지기·연출) 프레임: 평균 {fs["mean"]:.1f}ms p95 {fs["p95"]:.1f}ms max {fs["max"]:.0f}ms 느린 {fs["slow"]}/{fs["n"]}', fs['mean'] < 20 and fs['slow'] / fs['n'] < 0.08)
        q.inject('boss', act=4, species='SP_null', wait=0.5)
        k.wait_ready(25)
        time.sleep(1.5)
        fs = frame_stats(page)
        check(f'최종 보스 전투 프레임: 평균 {fs["mean"]:.1f}ms p95 {fs["p95"]:.1f}ms max {fs["max"]:.0f}ms 느린 {fs["slow"]}/{fs["n"]}', fs['mean'] < 22 and fs['slow'] / fs['n'] < 0.08)
        t = page.evaluate("() => { const s = window.__tf.scenes; const g = window.__tf.ctx.renderer.g; const t0 = performance.now(); for (let i = 0; i < 60; i++) { s.update(1/60); s.render(g); } return (performance.now() - t0) / 60; }")
        check(f'전투 update+render CPU {t:.2f}ms/프레임', t < 8)

        # ── 메모리: 런 3회 ──
        base = heap(page)
        samples = [base]
        for run in range(3):
            for act in (1, 2, 3, 4):
                for kind in ('combat', 'shop', 'event', 'boss'):
                    r = q.inject(kind, act=act, species=['SP_glim', 'SP_null', 'SP_moog'][run % 3], seed=run * 10 + act, wait=0.35)
                    if r and r.get('screen') == 'battle':
                        k.wait_ready(25)
                        page.evaluate('() => window.__tf.k3AutoWin()')
                        time.sleep(0.5)
            q.go('hub', wait=0.5)
            samples.append(heap(page))
        grow = samples[-1] - samples[1]
        check(f'메모리: 런 3회 후 힙 {" → ".join(f"{s:.0f}" for s in samples)} MB (2회차→3회차 증가 {grow:.1f}MB)', samples[-1] < samples[0] * 2.2 + 30 and grow < 25)
        caches = page.evaluate("() => window.__tf.ctx.audio.getState().cached.length")
        check(f'BGM 버퍼 캐시 상한(≤3): {caches}', caches <= 3)

        # ── 탭 비활성/복귀 ──
        q.inject('combat', act=1, wait=0.5)
        k.wait_ready(25)
        s0 = k.state()
        other = q.ctxb.new_page()
        other.goto('about:blank')
        other.bring_to_front()
        time.sleep(3.0)
        page.bring_to_front()
        time.sleep(1.0)
        s1 = k.state()
        check('탭 비활성 3초 후 복귀: 전투 상태 유지·정상 입력', s1 and s1['turn'] == s0['turn'] and s1['hp'] == s0['hp'] and s1['canThrow'], f'{s0["turn"]}/{s0["hp"]} vs {s1 and (s1["turn"], s1["hp"])}')
        fs = frame_stats(page, 1500)
        check(f'복귀 후 프레임 정상 mean {fs["mean"]:.1f}ms', fs['mean'] < 25)
        other.close()

        # ── 창 크기 변경 ──
        for (w, h) in [(1280, 720), (1000, 640), (800, 450), (640, 360), (500, 900), (1920, 1080), (2560, 1440), (3840, 2160)]:
            page.set_viewport_size({'width': w, 'height': h})
            time.sleep(0.5)
            v = page.evaluate("() => { const v = window.__tf.ctx.renderer.viewport; const c = document.getElementById('game'); return { scale: v.scale, cw: c.width, ch: c.height, css: [c.getBoundingClientRect().width, c.getBoundingClientRect().height], dpr: devicePixelRatio }; }")
            fit = min(w / 640, h / 360)
            want = fit if (1 <= fit < 4 and fit / math.floor(fit) >= 1.25) else (math.floor(fit) if fit >= 1 else fit)
            integer = abs(v['scale'] - round(v['scale'])) < 1e-6
            kind = '정수' if integer else '소수: 정수배면 25% 이상 낭비되어 꽉 채움'
            check(f'뷰포트 {w}×{h}: 배율 {v["scale"]:.2f}({kind}) 캔버스 {v["cw"]}×{v["ch"]}', abs(v['scale'] - want) < 0.01 and v['cw'] == round(640 * v['scale']) and v['css'][0] <= w + 1 and v['css'][1] <= h + 1)
            if (w, h) in [(1280, 720), (3840, 2160)]:
                page.screenshot(path=f'{qa2_lib.OUT}/perf_vp_{w}.png')
        page.set_viewport_size({'width': 1280, 'height': 720})
        time.sleep(0.4)
        # 4K 정수배(디바이스 배율 2 의 1920×1080 CSS)
        c2 = browser.new_context(viewport={'width': 1920, 'height': 1080}, device_scale_factor=2, bypass_csp=True)
        pg2 = c2.new_page()
        pg2.goto(f'{BASE}/?debug=1&rules=1')
        pg2.wait_for_function('() => window.__tfReady === true', timeout=30000)
        time.sleep(1.0)
        v = pg2.evaluate("() => { const v = window.__tf.ctx.renderer.viewport; const c = document.getElementById('game'); return { scale: v.scale, cw: c.width, ch: c.height }; }")
        check(f'4K(CSS 1920×1080 @2x) 정수배: 배율 {v["scale"]} 캔버스 {v["cw"]}×{v["ch"]}', v['scale'] == 6 and v['cw'] == 3840)
        c2.close()

        # ── 오디오: 자동재생 정책·미리 렌더 ──
        c3 = browser.new_context(viewport={'width': 1280, 'height': 720}, bypass_csp=True)
        pg3 = c3.new_page()
        pg3.goto(f'{BASE}/?debug=1&rules=1')
        pg3.wait_for_function('() => window.__tfReady === true', timeout=30000)
        time.sleep(1.0)
        a0 = pg3.evaluate("() => window.__tf.ctx.audio.getState()")
        check('첫 입력 전: 오디오 잠김(unlocked=false), 제목곡 대기', a0['unlocked'] is False, str(a0))
        pg3.mouse.click(300, 300)
        t0 = time.time()
        while time.time() - t0 < 12:
            a1 = pg3.evaluate("() => window.__tf.ctx.audio.getState()")
            if a1['bgm'] == 'bgm_title':
                break
            time.sleep(0.2)
        check(f'첫 입력 후 BGM 시작: {a1["bgm"]} ({time.time() - t0:.1f}s)', a1['unlocked'] and a1['bgm'] == 'bgm_title')
        # 허브 곡이 타이틀 재생 중 미리 렌더되어 있어 허브 진입 직후 바뀌는가
        pg3.evaluate("() => window.__tf.scenes.go('login')")
        time.sleep(0.3)
        pg3.evaluate("() => window.__tf.scenes.go('hub')")
        t0 = time.time()
        while time.time() - t0 < 10:
            a2 = pg3.evaluate("() => window.__tf.ctx.audio.getState()")
            if a2['bgm'] == 'bgm_hub':
                break
            time.sleep(0.1)
        dt_hub = time.time() - t0
        check(f'허브 곡 전환 지연 {dt_hub:.1f}s (미리 렌더)', a2['bgm'] == 'bgm_hub' and dt_hub < 2.5)
        # 허브에서 1막 곡이 미리 렌더되도록 plan → 런 시작 후 전환 지연
        time.sleep(7.0)  # 허브 진입 0.9s 후 preload 시작, 렌더 완료 대기
        pg3.evaluate("""async () => { const rr = await import('/src/shared/run.js'); const c = window.__tf.ctx;
          const { run } = rr.createRun(c.content, { seed: 4, speciesId: 'SP_glim', dose: 0 }); c.state.commitRun(run); window.__tf.scenes.go('runMap'); }""")
        time.sleep(1.0)
        pg3.evaluate("() => window.__tf.scenes.go('runMap', { noIntro: true })")
        pg3.evaluate("() => window.__tf.ctx.audio.playBgm('bgm_act1')")
        t0 = time.time()
        while time.time() - t0 < 12:
            a3 = pg3.evaluate("() => window.__tf.ctx.audio.getState()")
            if a3['bgm'] == 'bgm_act1':
                break
            time.sleep(0.05)
        dt_act = time.time() - t0
        check(f'1막 곡 전환 지연 {dt_act:.2f}s (허브에서 미리 렌더)', a3['bgm'] == 'bgm_act1' and dt_act < 1.0, str(a3))
        c3.close()

        real_err = [e for e in q.errors if not e.startswith('Failed to load resource')]
        check('콘솔 에러 0', not real_err, str(real_err[:5]))
        check('404 응답 0', not q.notfound, str(q.notfound[:3]))
        q.close()
        browser.close()
    bad = [n for n, ok in checks if not ok]
    print(f'{len(checks) - len(bad)}/{len(checks)} 통과')
    return 1 if bad else 0


sys.exit(main())
