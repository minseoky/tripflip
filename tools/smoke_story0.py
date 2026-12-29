"""STORY0 캡처(v2): 종족 선택 부제 · 도감 종족 로어("형태의 기억") · 하우스 전투 컷인(관리자 대사) · 허브 → out/story0/*.png.
사용: docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/smoke_story0.py BASE=http://127.0.0.1:8340 [VP=pc|land]"""
import os
import sys
import time

sys.path.insert(0, '/w/tools' if os.path.isdir('/w') else 'tools')
for a in sys.argv[1:]:
    if a.startswith('BASE='):
        os.environ['BASE'] = a[5:]
    if a.startswith('VP='):
        os.environ['VP'] = a[3:]
import qa2_lib  # noqa: E402
from qa2_lib import Q  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

OUT = '/w/out/story0' if os.path.isdir('/w') else os.path.abspath('out/story0')
os.makedirs(OUT, exist_ok=True)
qa2_lib.OUT = OUT
VP = os.environ.get('VP', 'pc')
checks = []


def check(name, ok, extra=''):
    checks.append((name, bool(ok)))
    print(('PASS ' if ok else 'FAIL ') + name + (f'  {extra}' if extra else ''), flush=True)


with sync_playwright() as p:
    q = Q(p, VP)
    q.page.add_init_script('window.__tfStory = true')
    q.boot(rules='2')
    q.quiet()
    # 1) 종족 선택: 부제에 "외계인" 이 없다
    q.go('speciesSelect')
    subs = q.page.evaluate("() => { const c = window.__tf.ctx; const sp = (c.raw2 && c.raw2.species) || c.raw.species; return sp.species.map(s => s.subtitle); }")
    check('종족 부제 6종에 외계인 없음', len(subs) == 6 and all('외계인' not in s for s in subs), str(subs))
    q.shot('species_select')
    # 2) 도감 종족 탭: 로어(형태의 기억) 가 보인다
    q.page.evaluate("() => { const tf = window.__tf; tf.state.codex({ species: ['SP_glim', 'SP_moog', 'SP_carapace', 'SP_zizi', 'SP_null', 'SP_echo'] }); }")
    q.go('codex')
    q.click('종족')
    time.sleep(0.5)
    q.shot('codex_species')
    lore = q.page.evaluate("() => (window.__tf.ctx.raw.lore || {}).species || {}")
    check('도감 종족 로어 6종 "몸" 언급', all('몸' in (lore.get(k) or '') for k in ['SP_glim', 'SP_moog', 'SP_carapace', 'SP_zizi', 'SP_null', 'SP_echo']), str(list(lore.keys())))
    # 3) 하우스 전투 컷인(첫 만남): 관리자 대사
    q.page.evaluate("() => window.__tf.state.patchSettings({ tutorialSeen: {} })")
    r = q.inject(kind='boss', act=4, seed=11, wait=1.4)
    for i, w in enumerate([0.2, 0.8, 1.2]):
        time.sleep(w)
        q.shot(f'house_cutin_{i}')
    check('하우스 전투 진입', q.scene() == 'battle', f'{q.scene()} {r}')
    # 4) 허브(세계관 팁)
    q.go('hub')
    q.shot('hub')
    check('콘솔 오류 없음', not q.errors, str(q.errors[:3]))
    q.close()

bad = [n for n, ok in checks if not ok]
print(f'\n{len(checks) - len(bad)}/{len(checks)} 통과')
sys.exit(1 if bad else 0)
