"""FX4: 보스 페이즈 전환 대사·격파 대사 캡처(체력을 50% 아래로 깎아 두고 한 번 던져 정산).
사용: docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/fx4_phase.py http://127.0.0.1:8254 [pc|mobile] [BOSS_ID act]"""
import os
import sys
import time
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8254'
WHICH = sys.argv[2] if len(sys.argv) > 2 else 'pc'
ACT = int(sys.argv[3]) if len(sys.argv) > 3 else 1
HP = float(sys.argv[4]) if len(sys.argv) > 4 else 0.42
SPECIES = sys.argv[5] if len(sys.argv) > 5 else 'SP_zizi'
os.environ['BASE'] = BASE
sys.path.insert(0, '/w/tools')
from k2_lib import K2  # noqa: E402
import k2_lib  # noqa: E402

OUT = '/w/out/fx4'
os.makedirs(OUT, exist_ok=True)
VP = {'pc': ({'width': 1280, 'height': 720}, False), 'mobile': ({'width': 844, 'height': 390}, True)}[WHICH]

SET_HP = """(hp) => {
  const S = window.__tf.k2.S;
  for (const e of S.run.battle.enemies) { e.hp = Math.max(1, Math.min(e.hp, Math.floor(e.maxHp * hp))); }
  for (const e of S.disp.enemies) { e.hp = Math.max(1, Math.min(e.hp, Math.floor(e.maxHp * hp))); }
  return S.disp.enemies.map((e) => [e.id, e.hp, e.maxHp]);
}"""

with sync_playwright() as p:
    b = p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
    vp, touch = VP
    ctx = b.new_context(viewport=vp, bypass_csp=True, device_scale_factor=1, has_touch=touch, is_mobile=touch)
    ctx.add_init_script('window.__tfStory = true')
    page = ctx.new_page()
    k = K2(page)
    k.boot()
    page.evaluate("() => window.__tf.state.patchSettings({ tutorialSeen: { cutBossslimecroupier: true, cutBossthehouse: true, cutBossmoonmoth: true } })")
    r = k.start_battle(SPECIES, 3, ACT, 'boss')
    print('start', r)
    time.sleep(0.5)
    print(page.evaluate(SET_HP, HP))
    for turn in range(6):
        s = k.state()
        print(turn, s['screen'], [(e['id'], e['hp'], e['phase']) for e in s['enemies']])
        if s['screen'] != 'battle':
            break
        rc = k.rects()
        if rc['hand']:
            c = rc['hand'][0]
            k.drag_up(c['cx'], c['cy'])
            time.sleep(1.2)
        k.click(rc['cashout']['cx'], rc['cashout']['cy'], wait=0.2)
        for i in range(10):
            time.sleep(0.25)
            page.screenshot(path=f'{OUT}/{WHICH}_a{ACT}_t{turn}_{i}.png')
            st = k.state()
            if st and st['screen'] != 'battle':
                break
    page.screenshot(path=f'{OUT}/{WHICH}_a{ACT}_end.png')
    for j in range(4):
        time.sleep(3.0)
        print('scene', page.evaluate("() => window.__tf.scene()"))
        page.screenshot(path=f'{OUT}/{WHICH}_a{ACT}_after{j}.png')
        k.click(320, 200, wait=0.3)
    print('errors', k.errors[:5])
    b.close()
