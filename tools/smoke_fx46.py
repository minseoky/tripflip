"""FX46 스모크: 막 전환 화면(막 소개 + 하우스 쪽지)이 실제 보스 조합마다 맞는 문구를 그리는지 캡처 → out/fx46/*.png.
1→2막 보스 2종×2종 전 조합 + 2→3막 한 조합 + 3→4막 + 옛 세이브(lastBossId 없음) 폴백.
사용: docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/smoke_fx46.py BASE=http://127.0.0.1:8323 [VP=pc|land]"""
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
for a in sys.argv[1:]:
    if a.startswith('BASE='):
        os.environ['BASE'] = a[5:]
    if a.startswith('VP='):
        os.environ['VP'] = a[3:]
import qa2_lib  # noqa: E402
from qa2_lib import Q  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

OUT = '/w/out/fx46' if os.path.isdir('/w') else os.path.abspath('out/fx46')
os.makedirs(OUT, exist_ok=True)
qa2_lib.OUT = OUT
VP = os.environ.get('VP', 'pc')
checks = []


def check(name, ok, extra=''):
    checks.append((name, bool(ok)))
    print(('PASS ' if ok else 'FAIL ') + name + (f'  {extra}' if extra else ''), flush=True)


# 직전 막 보스를 prev 로 못 박고 보스 보상 → proceed(막 전환) → 현재 막 보스를 cur 로 바꿔 intro 를 그린다. prev=None 이면 옛 세이브(lastBossId 없음).
JS = """
async ([act, prev, cur, wipe]) => {
  const tf = window.__tf;
  const r = tf.run();
  r.map.bossId = prev;
  r.screen = 'reward';
  r.reward = { kind: 'boss' };
  const ok = tf.act({ type: 'proceed' });
  const n = tf.run();
  if (wipe) delete n.lastBossId;
  n.map.bossId = cur;
  return { ok, act: n.act, last: n.lastBossId || null };
}
"""

COMBOS = [
    (1, 'BOSS_slime_croupier', 'BOSS_mirage_twins', False),
    (1, 'BOSS_slime_croupier', 'BOSS_sand_dealer', False),
    (1, 'BOSS_moon_moth', 'BOSS_mirage_twins', False),
    (1, 'BOSS_moon_moth', 'BOSS_sand_dealer', False),
    (2, 'BOSS_mirage_twins', 'BOSS_bishop_404', False),
    (2, 'BOSS_sand_dealer', 'BOSS_choir_static', False),
    (3, 'BOSS_choir_static', 'BOSS_the_house', False),
    (1, 'BOSS_moon_moth', 'BOSS_sand_dealer', True),
]

with sync_playwright() as p:
    q = Q(p, VP)
    q.boot(rules='2')
    q.quiet()
    for act, prev, cur, wipe in COMBOS:
        q.inject(kind='map', act=act, seed=7 + act)
        res = q.page.evaluate(JS, [act, prev, cur, wipe])
        time.sleep(0.9)
        tag = f"a{act}_{prev.replace('BOSS_', '')}_{cur.replace('BOSS_', '')}{'_old' if wipe else ''}"
        q.shot(tag)
        check(f'{tag} 막 전환·lastBossId', res['ok'] and res['act'] == act + 1 and (res['last'] == prev) != wipe, str(res))
    check('콘솔 오류 없음', not q.errors, str(q.errors[:3]))
    q.close()

bad = [n for n, ok in checks if not ok]
print(f'\n{len(checks) - len(bad)}/{len(checks)} 통과')
sys.exit(1 if bad else 0)
