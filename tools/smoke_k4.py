#!/usr/bin/env python3
"""K4 오디오 스모크(실제 Chromium): audio.js 가 브라우저에서 SFX·BGM 을 렌더·재생하는지, 렌더 시간과 AudioContext 상태를 잰다.
사용: STORE_DIR=out/qa_store_k4 PORT=8234 COOKIE_SECURE=false node src/server/server.js &
      docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/smoke_k4.py"""
import json, os, sys
from playwright.sync_api import sync_playwright

BASE = 'http://localhost:8234'
JS = """
async () => {
  const { createAudio } = await import('/src/client/audio.js');
  const out = {};
  const a = createAudio({ storage: { getItem: () => null, setItem: () => {} } });
  a.unlock();
  out.workerPreload = typeof Worker !== 'undefined';
  await new Promise((r) => setTimeout(r, 100));
  out.sfxOk = !!a.playSfx('sfx_coin_land', { semitones: 2 });
  const spin = a.playSfx('sfx_coin_spin');
  out.spinOk = !!spin;
  const t0 = performance.now();
  a.playBgm('bgm_title');
  let waited = 0;
  while (a.getState().bgm !== 'bgm_title' && waited < 60000) { await new Promise((r) => setTimeout(r, 50)); waited += 50; }
  out.titleMs = Math.round(performance.now() - t0);
  out.state1 = a.getState();
  // 프레임 지연: 렌더 중 메인 스레드 최대 정지
  const t1 = performance.now();
  let maxGap = 0, last = performance.now();
  const iv = setInterval(() => { const n = performance.now(); maxGap = Math.max(maxGap, n - last); last = n; }, 4);
  a.playBgm('bgm_house', { fade: 0.5 });
  waited = 0;
  while (a.getState().bgm !== 'bgm_house' && waited < 60000) { await new Promise((r) => setTimeout(r, 50)); waited += 50; }
  clearInterval(iv);
  out.houseMs = Math.round(performance.now() - t1);
  out.houseMaxGapMs = Math.round(maxGap);
  a.setBgmStage(2);
  out.state2 = a.getState();
  spin.stop();
  return out;
}
"""

with sync_playwright() as p:
    b = p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
    pg = b.new_context(bypass_csp=os.environ.get('BYPASS_CSP', '1') == '1').new_page()
    logs = []
    pg.on('console', lambda m: logs.append(m.text) if m.type in ('error', 'warning') else None)
    pg.on('pageerror', lambda e: logs.append(f'pageerror {e}'))
    pg.goto(BASE + '/')
    pg.wait_for_timeout(500)
    res = pg.evaluate(JS)
    print(json.dumps(res, ensure_ascii=False, indent=1))
    print('콘솔 경고/오류:', [l for l in logs if 'audio' in l.lower() or 'pageerror' in l])
    b.close()
    ok = res['sfxOk'] and res['state1']['bgm'] == 'bgm_title' and res['state2']['bgm'] == 'bgm_house' and res['state2']['stage'] == 2
    sys.exit(0 if ok else 1)
