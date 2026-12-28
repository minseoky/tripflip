"""A5: 새 코인이 도감·보상 화면에서 깨지지 않는지 캡처. docker run ... python3 tools/a5_shots.py http://127.0.0.1:PORT"""
import json
import os
import sys
import time

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8291'
os.environ['BASE'] = BASE
sys.path.insert(0, '/w/tools')
from k2_lib import K2  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

spec = json.load(open('/w/data/v2/coin_pool_spec.json', encoding='utf-8'))
NEW = list(spec['glyphs'])
os.makedirs('/w/out/art', exist_ok=True)

REWARD_JS = """
async (ids) => {
  const tf = window.__tf; const ctx = tf.ctx;
  const rl = await import('/src/client/rules.js');
  const v2 = rl.contentOf({ rulesVersion: 2 });
  const eng = (await import('/src/shared/rules.js')).engineFor(2);
  let { run } = eng.createRun(v2, { seed: 5, speciesId: 'SP_glim', dose: 0, rulesVersion: 2 });
  run.reward = { kind: 'normal', gold: 21, coins: ids, item: null, relics: [], relicAuto: false, taken: { coins: false, item: true, relic: true } };
  run.screen = 'reward';
  ctx.state.commitRun(run);
  tf.scenes.go('reward');
}
"""

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 1280, 'height': 720}, bypass_csp=True)
    page = ctx.new_page()
    k = K2(page)
    page.goto(f'{BASE}/?debug=1')
    page.wait_for_function('() => window.__tfReady === true', timeout=30000)
    time.sleep(0.8)
    page.evaluate("() => { window.__tf.state.patchSettings({ bgm: 0, sfx: 0, tutorialDone: true, tutorialHints: false }); window.__tf.scenes.go('login'); }")
    time.sleep(0.4)
    try:
        page.click('text=게스트로 시작', timeout=3000)
    except Exception:
        pass
    time.sleep(3.0)
    page.evaluate("(ids) => { const tf = window.__tf; tf.state.codex({ coins: ids }); tf.scenes.go('codex'); }", NEW + ['BAS_jab'])
    time.sleep(1.0)
    page.screenshot(path='/w/out/art/a5_codex_coins.png')
    # 신규 코인이 많은 쪽(스크롤/그룹)을 한 장 더
    page.evaluate("() => { const w = window.__tf.widgets(); }")
    page.evaluate(REWARD_JS, ['CAR_barnacle', 'NUL_puppet', 'RAR_hydra'])
    time.sleep(1.2)
    page.screenshot(path='/w/out/art/a5_reward_new.png')
    print('errors', k.errors[:5])
    b.close()
