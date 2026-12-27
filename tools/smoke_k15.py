"""FX7(K15) 스모크: 적 턴 연출(예고·돌진·명중·복귀)과 하단 문구 체류 시간.
시간을 멈추고(freeze) 6틱(=100ms)씩 진행하며 프레임을 캡처한다 → out/fx7/<시나리오>/f000.png … + 측정 JSON(out/fx7/measure_<LABEL>.json).
사용: docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/smoke_k15.py BASE=http://localhost:8257 LABEL=after
LABEL=before 는 변경 전 코드(git worktree)로 같은 시나리오를 재서 비교용 수치를 만든다."""
import json
import os
import sys
import time

for _a in sys.argv[1:]:
    if '=' in _a and not _a.startswith('http'):
        _k, _v = _a.split('=', 1)
        os.environ[_k] = _v
os.environ.setdefault('BASE', 'http://localhost:8257')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import k6_lib  # noqa: E402
from k6_lib import K6  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

LABEL = os.environ.get('LABEL', 'after')
ONLY = os.environ.get('ONLY', '')
OUT = '/w/out/fx7' if os.path.isdir('/w') else os.path.abspath('out/fx7')
os.makedirs(OUT, exist_ok=True)
k6_lib.OUT = OUT
checks = []
measure = {}

INJECT = """
async ({species, seed, enemies, pouch}) => {
  const tf = window.__tf; const ctx = tf.ctx;
  const rr = await import('/src/shared/run.js');
  const bt = await import('/src/shared/battle.js');
  let { run } = rr.createRun(ctx.content, { seed, speciesId: species, dose: 0 });
  if (pouch) run = { ...run, pouch: { ...run.pouch, cards: pouch.map((id, i) => ({ inst: 'q' + (i + 1), id, up: { H: 0, T: 0 }, merged: false })) } };
  const { state, events } = bt.createBattle(ctx.content, {
    rng: { toss: run.rng.toss, bust: run.rng.bust, combat: run.rng.combat },
    kind: enemies.length === 1 && enemies[0].startsWith('BOSS') ? 'boss' : 'normal', speciesId: run.speciesId, player: { hp: run.hp, maxHp: run.maxHp }, pouch: run.pouch.cards,
    enemies, relics: run.relics, items: run.items, modifiers: run.modifiers, flags: run.flags,
  });
  run = { ...run, screen: 'battle', battle: state, rng: { ...run.rng, toss: state.rng.toss, bust: state.rng.bust, combat: state.rng.combat } };
  ctx.state.commitRun(run);
  tf.scenes.go('battle', { events });
  return { ok: true, enemies: state.enemies.map((e) => e.id) };
}
"""
IDLE = "() => { const s = window.__tf.k2.state(); return !s.busy && s.canAct && s.flights === 0 && !s.resolving; }"
SNAP = """() => { const S = window.__tf.k2.S; const e = S.dir.efx; const c = e && e.cur;
  return { tick: S.tick, busy: S.dir.busy, resolving: S.resolving, phase: c ? c.phase : null, kind: c ? c.kind : null, name: c ? c.name : null, who: c ? c.instId : null,
    hp: S.disp.player.hp, pops: window.__tf.ctx.fx.state().pops, turn: S.disp.turn, note: S.res && S.res.note ? S.res.note.t : null }; }"""


def check(name, ok, extra=''):
    checks.append((name, bool(ok)))
    print(('PASS ' if ok else 'FAIL ') + name + (f'  {extra}' if extra else ''), flush=True)


class K15(K6):
    def start(self, **kw):
        self.page.evaluate("() => { window.__k2FreezeOnEnter = false; if (window.__tf.k2) delete window.__tf.k2; }")
        r = self.page.evaluate(INJECT, kw)
        t0 = time.time()
        while time.time() - t0 < 15 and not self.page.evaluate("() => !!window.__tf.k2"):
            time.sleep(0.05)
        return r

    def idle(self, timeout=30):
        try:
            self.page.wait_for_function(IDLE, timeout=timeout * 1000)
            return True
        except Exception:
            return False

    def freeze(self):
        self.page.evaluate("() => window.__tf.k2.freeze()")

    def thaw(self):
        self.page.evaluate("() => window.__tf.k2.thaw()")

    def step(self, n):
        self.page.evaluate("(n) => window.__tf.k2.step(n)", n)

    def snap(self):
        return self.page.evaluate(SNAP)

    def enemy_turn(self, name, per=6, max_frames=70, skip_at=None, shot_from=0):
        """시간을 멈추고 턴 종료 → per 틱씩 진행하며 캡처. 반환 = {ticks_total, frames, ...}."""
        d = f'{OUT}/{name}'
        os.makedirs(d, exist_ok=True)
        for f in os.listdir(d):
            os.remove(f'{d}/{f}')
        self.freeze()
        self.page.keyboard.press(' ')  # 테이블이 비어 있으면 턴 종료
        time.sleep(0.15)
        frames = []
        first_act = None
        last_act = 0
        ticks = 0
        skipped = False
        for i in range(max_frames):
            self.step(per)
            ticks += per
            s = self.snap()
            if first_act is None and s['phase']:
                first_act = ticks
            if s['phase']:
                last_act = ticks
            frames.append({k: s[k] for k in ('phase', 'kind', 'name', 'hp', 'pops')})
            if i >= shot_from:
                self.page.screenshot(path=f'{d}/f{i:03d}.png')
            if skip_at is not None and i == skip_at and not skipped:
                self.page.keyboard.press(' ')  # 연출 건너뛰기(입력 잠금 없음)
                skipped = True
            if not s['busy'] and not s['resolving'] and ticks > 12:
                break
        return {'ticks': ticks, 'first_act': first_act, 'act_ticks': (last_act - first_act) if first_act else 0, 'frames': frames}


def boot(p, tag):
    q = K15(p, tag)
    q.boot()
    q.page.evaluate("() => window.__tf.state.patchSettings({ bgm: 0, sfx: 0, tutorialDone: true, tutorialHints: false })")
    return q


SCEN = [
    ('e1', ['EN_spore_puff']),
    ('e2', ['EN_mush_knight', 'EN_drip_bat']),
    ('e3', ['EN_gloop_twins', 'EN_neon_tadpole', 'EN_cap_dancer']),
]


def part_turns(p):
    q = boot(p, 'pc')
    for name, ens in SCEN:
        if ONLY and ONLY != name:
            continue
        for turn in (1, 2):
            r = q.start(species='SP_glim', seed=7, enemies=ens)
            q.page.evaluate("() => { window.__tf.state.patchSettings({ fastAnim: false, animSpeed: 1, reduceFx: false }) }")
            q.idle()
            time.sleep(0.6)
            if turn == 2:  # 한 턴을 넘기고 두 번째 적 턴도 본다(의도가 바뀐다)
                q.enemy_turn(f'{name}_warm', per=60, max_frames=40)
                q.thaw()
                q.idle()
                time.sleep(0.4)
            m = q.enemy_turn(f'{name}_t{turn}')
            measure[f'{name}_t{turn}'] = {'ticks': m['ticks'], 'sec': round(m['ticks'] / 60, 2), 'first_act': m['first_act'], 'act_ticks': m['act_ticks'], 'enemies': r['enemies']}
            check(f'{name} 턴{turn}: 적 턴이 끝난다', m['ticks'] < 70 * 6, f"{m['ticks']}틱 ({m['ticks'] / 60:.2f}s)")
            q.thaw()
            q.idle()
    q.ctxb.close()


def part_boss(p):
    q = boot(p, 'pc')
    r = q.start(species='SP_glim', seed=7, enemies=['BOSS_slime_croupier'])
    q.idle()
    time.sleep(0.8)
    m = q.enemy_turn('boss_t1', max_frames=60)
    measure['boss_t1'] = {'ticks': m['ticks'], 'sec': round(m['ticks'] / 60, 2), 'enemies': r['enemies']}
    q.ctxb.close()


def part_modes(p):
    # 2× 속도 · 효과 줄이기 · 스킵 · 모바일(844×390)
    for tag, name, patch, skip_at in [('pc', 'mode_2x', {'fastAnim': True, 'animSpeed': 2}, None), ('pc', 'mode_reduce', {'reduceFx': True}, None),
                                       ('pc', 'mode_skip', {}, 6), ('land', 'mode_mobile', {}, None)]:
        if ONLY and ONLY != name:
            continue
        q = boot(p, tag)
        q.start(species='SP_glim', seed=7, enemies=['EN_gloop_twins', 'EN_neon_tadpole', 'EN_cap_dancer'])
        q.page.evaluate("(s) => window.__tf.state.patchSettings({ fastAnim: false, animSpeed: 1, reduceFx: false, ...s })", patch)
        q.idle()
        time.sleep(0.6)
        m = q.enemy_turn(name, skip_at=skip_at)
        measure[name] = {'ticks': m['ticks'], 'sec': round(m['ticks'] / 60, 2)}
        hp_ok = m['frames'][-1]['hp'] is not None
        check(f'{name}: 끝까지 진행', hp_ok, f"{m['ticks']}틱")
        if skip_at is not None:
            st = q.page.evaluate("() => window.__tf.k2.state()")
            check('스킵: 입력 한 번으로 적 턴이 끝나고 다음 입력을 받는다', not st['busy'] and m['ticks'] < 6 * 14, f"{m['ticks']}틱")
        q.ctxb.close()


NOTE_JS = "() => { const R = window.__tf.k2.S.res; return { note: R.note ? { t: R.note.t, life: R.note.life || null, n: R.note.n } : null, notes: (R.notes || []).length, bubbles: R.bubbles.map((b) => ({ text: b.text, t: b.t, life: b.life || null })) }; }"


def part_notice(p):
    """공명 ×4 → 하단 문구(공명 보상 한 줄)가 몇 틱 떠 있는지 잰다(시간을 멈춘 채 사라질 때까지 진행)."""
    q = boot(p, 'pc')
    q.start(species='SP_zizi', seed=11, enemies=['EN_moon_snail'])
    q.idle()
    time.sleep(0.8)
    r = None
    for i in range(4):
        q.page.evaluate("(f) => window.__tf.k2.force({ face: f })", 'H')
        rc = q.rects()
        c = rc['hand'][0]
        q.drag_up(c['cx'], c['cy'], dy=-90)
        time.sleep(0.2)
        q.idle()
        r = q.page.evaluate(NOTE_JS)
        if r['note']:
            break
    check('공명 문구가 떴다', bool(r and r['note']), str(r))
    if r and r['note']:
        q.freeze()
        q.page.screenshot(path=f'{OUT}/notice_a.png')
        t_seen = r['note']['t']
        n = 0
        shot_at = {40, 100, 150}
        while n < 600:
            q.step(1)
            n += 1
            s = q.page.evaluate(NOTE_JS)
            if n in shot_at:
                q.page.screenshot(path=f'{OUT}/notice_t{n:03d}.png')
            if not s['note']:
                break
        measure['notice_streak'] = {'ticks_after_first_seen': n + t_seen, 'sec': round((n + t_seen) / 60, 2), 'life': r['note']['life']}
        check('공명 문구 체류 ≥ 2.2s', (n + t_seen) >= 132 or LABEL == 'before', f'{n + t_seen}틱 ({(n + t_seen) / 60:.2f}s)')
    q.ctxb.close()


def main():
    with sync_playwright() as p:
        if not ONLY or ONLY.startswith('e'):
            part_turns(p)
        if not ONLY or ONLY == 'boss':
            part_boss(p)
        if not ONLY or ONLY.startswith('mode'):
            part_modes(p)
        if not ONLY or ONLY == 'notice':
            part_notice(p)
    with open(f'{OUT}/measure_{LABEL}.json', 'w') as f:
        json.dump(measure, f, ensure_ascii=False, indent=1)
    print(json.dumps(measure, ensure_ascii=False))
    bad = [n for n, ok in checks if not ok]
    print(f'{len(checks) - len(bad)}/{len(checks)} 통과', bad)
    sys.exit(1 if bad else 0)


if __name__ == '__main__':
    main()
