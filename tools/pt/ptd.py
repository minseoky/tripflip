#!/usr/bin/env python3
"""페르소나 플레이테스트용 상주 브라우저 데몬(Playwright, lunch-pw 컨테이너 안에서 실행).
tools/pt.sh 가 명령 파일(JSON)을 out/pt/<세션>/cmd/ 에 쓰면 이 데몬이 실행하고 결과를 res/ 에 쓴다.
사람처럼 화면 좌표(페이지 픽셀)로 마우스/터치/키보드 입력을 보내고, 매 동작 후 스크린샷을 저장한다."""
import json, os, sys, time, traceback
from playwright.sync_api import sync_playwright

sess, base, vw, vh, mode = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), sys.argv[5]  # mode: mouse|touch
base, _, extra_qs = base.partition('?')  # BASE 에 "?rules=1" 을 붙이면 접속 URL 에 그대로 이어진다(기본 = 규칙 인자 없음 = v2 기본 경로)
root = f'/w/out/pt/{sess}'
for d in ('cmd', 'res', 'shots'):
    os.makedirs(f'{root}/{d}', exist_ok=True)
n_shot = [0]

def shot(page, tag):
    n_shot[0] += 1
    p = f'{root}/shots/{n_shot[0]:04d}_{tag}.png'
    page.screenshot(path=p)
    return p

def info(page):
    try:
        return page.evaluate("""() => { const tf = window.__tf; if (!tf) return {note:'no hook'};
          const r = tf.state && tf.state.run; const s = {scene: tf.scene(), stack: tf.scenes.stack ? tf.scenes.stack() : null};
          if (r) Object.assign(s, {screen: r.screen, act: r.act, hp: r.hp, maxHp: r.maxHp, gold: r.gold, floors: r.stats && r.stats.floors, relics: r.relics.length, pouch: r.pouch.cards.length});
          const w = tf.widgets ? tf.widgets().slice(0, 40).map(x => ({l: x.label, x: x.x, y: x.y, w: x.w, h: x.h})) : [];
          s.widgets = w; return s; }""")
    except Exception as e:
        return {'error': str(e)[:200]}

def run():
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
        ctx_args = dict(viewport={'width': vw, 'height': vh}, bypass_csp=True, device_scale_factor=1)
        if mode == 'touch':
            ctx_args.update(has_touch=True, is_mobile=True)
        ctx = b.new_context(**ctx_args)
        ctx.add_init_script('window.__tfTutorial = true;')
        page = ctx.new_page()
        logs = []
        page.on('console', lambda m: logs.append(f'[{m.type}] {m.text[:240]}') if m.type in ('error', 'warning') else None)
        page.on('pageerror', lambda e: logs.append('[pageerror] ' + str(e)[:300]))
        page.goto(f'{base}/?debug=1' + (f'&{extra_qs}' if extra_qs else '')); page.wait_for_function('() => window.__tfReady === true', timeout=30000)
        time.sleep(1.0)
        open(f'{root}/ready', 'w').write('ok')
        while True:
            files = sorted(os.listdir(f'{root}/cmd'))
            if not files:
                time.sleep(0.1); continue
            f = files[0]; cmd = json.load(open(f'{root}/cmd/{f}')); os.remove(f'{root}/cmd/{f}')
            out = {'ok': True}
            try:
                a = cmd['a']; args = cmd.get('args', [])
                if a == 'quit':
                    json.dump({'ok': True}, open(f"{root}/res/{cmd['id']}.json", 'w')); break
                elif a == 'shot': pass
                elif a in ('click', 'tap'):
                    x, y = float(args[0]), float(args[1])
                    if a == 'tap' and mode == 'touch': page.touchscreen.tap(x, y)
                    else:
                        page.mouse.move(x, y); time.sleep(0.05); page.mouse.down(); time.sleep(0.05); page.mouse.up()
                elif a == 'move':
                    page.mouse.move(float(args[0]), float(args[1]))
                elif a == 'drag':
                    x1, y1, x2, y2 = map(float, args[:4])
                    page.mouse.move(x1, y1); page.mouse.down()
                    for i in range(1, 13):
                        page.mouse.move(x1 + (x2 - x1) * i / 12, y1 + (y2 - y1) * i / 12); time.sleep(0.02)
                    page.mouse.up()
                elif a == 'longpress':
                    x, y = float(args[0]), float(args[1]); ms = int(args[2]) if len(args) > 2 else 600
                    page.mouse.move(x, y); page.mouse.down(); time.sleep(ms / 1000); page.mouse.up()
                elif a == 'key': page.keyboard.press(args[0])
                elif a == 'type': page.keyboard.type(args[0], delay=40)
                elif a == 'wait': time.sleep(float(args[0]) / 1000)
                elif a == 'reload':
                    page.reload(); page.wait_for_function('() => window.__tfReady === true', timeout=30000)
                elif a == 'resize':
                    page.set_viewport_size({'width': int(args[0]), 'height': int(args[1])})
                elif a == 'eval':
                    out['value'] = page.evaluate(args[0])
                elif a == 'evalfile':
                    out['value'] = page.evaluate(open(args[0]).read())
                elif a == 'info': pass
                else: out = {'ok': False, 'err': f'unknown {a}'}
                settle = float(cmd.get('settle', 0.35)); time.sleep(settle)
                if a != 'quit':
                    out['shot'] = shot(page, a if a != 'drag' else 'drag')
                    out['info'] = info(page)
                    out['logs'] = logs[-6:]; logs.clear()
            except Exception as e:
                out = {'ok': False, 'err': str(e)[:400], 'tb': traceback.format_exc()[-400:]}
                try: out['shot'] = shot(page, 'err')
                except Exception: pass
            json.dump(out, open(f"{root}/res/{cmd['id']}.json", 'w'), ensure_ascii=False)
        b.close()

if __name__ == '__main__':
    run()
