"""CHAR2 캡처: 글림 첫 실전 전투(축복 힌트·유물 트레이)와 허브 깜빡임. out/char2/<이름>_<해상도>.png
usage: docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/char2/shots.py http://127.0.0.1:8385 pc|touch
새 프로필 상태(tutorialSeen 비움, 튜토리얼은 끝낸 것으로)에서 글림으로 첫 실전 전투를 연다 — 힌트는 첫 턴에 뜨는지 본다.
"""
import json
import os
import sys
import time

sys.path.insert(0, '/w/tools' if os.path.isdir('/w') else 'tools')
from playwright.sync_api import sync_playwright  # noqa: E402
from fx41_lib import S, ROOT  # noqa: E402

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://127.0.0.1:8385')
MODE = next((a for a in sys.argv[1:] if a in ('pc', 'touch')), 'pc')
OUT = f'{ROOT}/out/char2'
RES = '1280x720' if MODE == 'pc' else '844x390'

START = """
async ({species}) => {
  const tf = window.__tf; const ctx = tf.ctx;
  const rules = await import('/src/client/rules.js');
  const v2 = await import('/src/shared/v2/index.js');
  const c2 = ctx.contentV2;
  const { run } = v2.createRun(c2, { seed: 7, speciesId: species, dose: 0 });
  const n = run.map.nodes.filter((x) => x.type === 'combat').sort((a, b) => a.row - b.row)[0];
  run.map.start.push(n.id);
  const r = rules.dispatchRun(c2, run, { type: 'selectNode', node: n.id });
  ctx.state.commitRun(r.run);
  tf.scenes.go('battle', { events: r.battleEvents });
  return r.run.screen;
}
"""


def main():
    res = {}
    with sync_playwright() as p:
        br = p.chromium.launch()
        touch = MODE == 'touch'
        vw, vh = (844, 390) if touch else (1280, 720)
        ctx = br.new_context(viewport={'width': vw, 'height': vh}, has_touch=touch, is_mobile=touch, bypass_csp=True)
        ctx.add_init_script('window.__tfStory = true; window.__tfTutorial = true') # 디버그 모드에서도 실제 튜토리얼·힌트 흐름
        page = ctx.new_page()
        s = S(page, touch, BASE, OUT, MODE)
        s.boot()
        # 새 프로필: 튜토리얼은 끝냄, 본 개념 기록 없음, 힌트 켜짐(기본값)
        page.evaluate("() => window.__tf.state.patchSettings({ tutorialDone: true, tutorialHints: true, tutorialSeen: {}, reduceFx: false, animSpeed: 1 })")

        def shot(name, wait=0.3):
            time.sleep(wait)
            path = f'{OUT}/{name}_{RES}.png'
            page.screenshot(path=path)
            print('shot', path, flush=True)

        for species, tag in (('SP_glim', 'glim'), ('SP_moog', 'moog')):
            page.evaluate("() => window.__tf.state.patchSettings({ tutorialSeen: {} })")
            page.evaluate(START, {'species': species})
            time.sleep(2.0)
            st = page.evaluate("() => (window.__tf.fx26 ? window.__tf.fx26.state() : null)")
            res[tag] = st and {'battleNo': st.get('battleNo'), 'hint': st.get('hint')}
            shot(f'battle_first_{tag}', 0.2)
            time.sleep(1.2)
            shot(f'battle_first_{tag}_b', 0.0)
        # 허브 무대(글림) — 깜빡임 프레임을 얻기 위해 여러 장
        page.evaluate("() => window.__tf.scenes.go('hub')")
        time.sleep(1.0)
        for i in range(6):
            shot(f'hub_blink{i}', 0.45)
        print(json.dumps(res, ensure_ascii=False))
        print('errors', s.errs)
        br.close()


if __name__ == '__main__':
    main()
