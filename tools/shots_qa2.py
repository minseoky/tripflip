"""QA2 시각 전수 캡처: 모든 씬을 3개 뷰포트로 out/qa2/<vp>_<name>.png 에 저장.
사용: docker run --rm --network host -e BASE=http://localhost:8236 -e GROUPS=meta,run,battle,events -e VPS=pc,land,port -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/shots_qa2.py"""
import os
import sys
import time
from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(__file__))
from qa2_lib import Q, VPS  # noqa: E402

GROUPS = os.environ.get('GROUPS', 'meta,run,battle,events').split(',')
SEL = os.environ.get('VPS', 'pc,land,port').split(',')
ONLY = os.environ.get('ONLY')  # 쉼표 구분 이름 접두사 필터


def want(name):
    return not ONLY or any(name.startswith(o) for o in ONLY.split(','))


def meta(q):
    q.go('title', wait=1.5); q.shot('title')
    q.go('login', wait=0.8); q.shot('login')
    q.go('hub', wait=1.0); q.shot('hub')
    q.go('speciesSelect', wait=1.0); q.shot('species')
    q.go('hub', wait=0.3)
    q.push('settings'); q.shot('settings'); q.pop()
    q.push('credits'); q.shot('credits'); q.pop()
    q.go('daily'); q.shot('daily')
    q.go('hub', wait=0.3)
    q.push('account'); q.shot('account'); q.pop()
    q.push('stats', wait=1.5); q.shot('stats'); q.pop()
    q.push('codex', wait=1.0)
    for i, label in enumerate(['coins', 'relics', 'items', 'enemies', 'species', 'ach']):
        q.page.evaluate('''(i) => { for (const u of window.__tf.ctx.debugUis || []) for (const w of u.widgets()) if (w.type === 'tabs' && w.y === 38 && w.x === 12) { w.active = i; w.onChange(w.items[i].id, i, w); return true; } }''', i)
        time.sleep(0.5)
        q.shot(f'codex_{i}_{label}')
    q.pop()
    for v, sp in [(True, 'SP_glim'), (False, 'SP_null')]:
        q.page.evaluate("""async ([victory, sp]) => { const m = await import('/src/client/meta/fake.js'); const c = window.__tf.ctx;
          window.__tf.scenes.go('result', { summary: m.fakeSummary(c.content, { victory, dose: 1, speciesId: sp }), run: m.fakeRun(c.content, { victory, dose: 1, speciesId: sp }) }); }""", [v, sp])
        time.sleep(1.0); q.shot(f'result_{"win" if v else "lose"}_a')
        time.sleep(4.5); q.shot(f'result_{"win" if v else "lose"}_b')
    q.go('hub', wait=0.5)


def runs(q):
    for act in [1, 2, 3, 4]:
        q.inject('map', act=act, species='SP_null' if act >= 3 else 'SP_glim', wait=4.5); q.shot(f'map_a{act}')
    q.inject('map', act=1, wait=4.5)
    q.push('pouchView', {'mode': 'run'}); q.shot('pouch_run'); q.pop()
    q.push('relicView', {}); q.shot('relics_run'); q.pop()
    for act in [1, 3]:
        for kind in ['shop', 'rest', 'event']:
            r = q.inject(kind, act=act)
            time.sleep(0.5); q.shot(f'{kind}_a{act}')
    q.inject('shop', act=1); time.sleep(0.5)
    # 코인 상세는 상점 첫 코인 클릭 대신 push
    cid = q.page.evaluate("() => window.__tf.state.run.pouch.cards[3]")
    q.push('coinDetail', {'card': cid}); q.shot('coindetail'); q.pop()
    # 보상
    q.inject('combat', act=1, wait=1.5)
    q.page.evaluate('() => window.__tf.autoWin()'); time.sleep(1.8); q.shot('reward_combat')
    q.inject('elite', act=2, wait=1.5)
    q.page.evaluate('() => window.__tf.autoWin()'); time.sleep(1.8); q.shot('reward_elite')
    q.inject('boss', act=1, wait=1.5)
    q.page.evaluate('() => window.__tf.autoWin()'); time.sleep(1.8); q.shot('reward_boss')


def battles(q):
    for act in [1, 2, 3, 4]:
        for kind in ['combat', 'elite', 'boss']:
            for sp in ['SP_glim', 'SP_null']:
                if sp == 'SP_null' and act < 3 and kind == 'combat' and act != 1:
                    continue
                name = f'battle_a{act}_{kind}_{sp[3:]}'
                if not want(name):
                    continue
                r = q.inject(kind, act=act, species=sp, wait=0.5)
                if not r or not r.get('ok'):
                    print('skip', name, r); continue
                time.sleep(3.0 if kind != 'boss' else 4.5)
                q.shot(name)


def events(q):
    ids = q.page.evaluate("() => window.__tf.ctx.raw.events.events ? window.__tf.ctx.raw.events.events.map(e => e.id) : window.__tf.ctx.raw.events.map(e => e.id)")
    for i, eid in enumerate(ids):
        if not want(eid):
            continue
        act = 1 + (i % 3)
        q.inject('map', act=act, species='SP_null' if i % 2 else 'SP_glim')
        q.page.evaluate('(id) => window.__tf.openEvent(id)', eid)
        time.sleep(0.9)
        q.shot(f'ev_{eid[3:]}_0')
        # 첫 선택지 선택
        ws = q.page.evaluate("() => window.__tf.widgets().filter(w => w.type === 'button' && !w.disabled).map(w => w.label)")
        if ws:
            q.click(ws[0]); time.sleep(2.0); q.shot(f'ev_{eid[3:]}_1')


def main():
    with sync_playwright() as p:
        for tag in SEL:
            q = Q(p, tag)
            q.boot(wait=1.5)
            q.quiet()
            time.sleep(3.0)
            for g in GROUPS:
                try:
                    {'meta': meta, 'run': runs, 'battle': battles, 'events': events}[g](q)
                except Exception as e:
                    print(tag, g, 'ERR', e)
            print(tag, 'errors', q.errors[:5], 'external', q.external[:3], '404', q.notfound[:3])
            q.close()


main()
