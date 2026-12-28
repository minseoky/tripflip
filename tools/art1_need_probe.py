"""전투 진입 시 필요한 에셋(코인·유물·소모품 전부) 로드 시간 측정 — ready 직후 호출. BASE=... 사용: tools/art1_need_probe.py BASE=http://localhost:8304"""
import sys
import time

from playwright.sync_api import sync_playwright

args = dict(a.split('=', 1) for a in sys.argv[1:] if '=' in a)
BASE = args.get('BASE', 'http://localhost:8304')
with sync_playwright() as p:
    br = p.chromium.launch()
    for i in range(3):
        cx = br.new_context(viewport={'width': 1280, 'height': 720}, bypass_csp=True)
        page = cx.new_page()
        page.goto(f'{BASE}/?debug=1')
        page.wait_for_function('() => window.__tfReady === true', timeout=60000)
        time.sleep(float(args.get('WAIT', '1.0')))
        ms = page.evaluate("""async () => {
          const a = window.__tf.ctx.assets; const t = performance.now();
          const f = (x) => (x.kind === 'coin' || x.kind === 'relic' || x.kind === 'consum' || x.id.startsWith('bg_act')) && a.status(x.id) !== 'loaded';
          const n = window.__tf.ctx.manifest.assets.filter(f).length;
          await a.load(f, { priority: 8 });
          return [n, Math.round(performance.now() - t)];
        }""")
        print(BASE, 'run', i, 'need/ms', ms, flush=True)
        cx.close()
    br.close()
