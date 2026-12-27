"""K7 스모크: ① 정예 보상 겹침 없음(캡처) ② 모든 해설 카드 시트(out/k7/explain_sheet.png) ③ 실제 전투 배드 트립 → 연출 뒤 카드 1회만
④ 설정 「상황 해설」 끄면 안 뜸 ⑤ 저장 → 새로고침 후 본 기록 유지 ⑥ 용어 사전.
사용: docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/smoke_k7.py BASE=http://localhost:8238 [PART=1,2]"""
import base64
import json
import os
import sys
import time

import k7_lib
from k7_lib import K7, OUT
from playwright.sync_api import sync_playwright
import k7_parts

checks = []
PARTS = set((os.environ.get('PART') or '1,2,3,4,5,6').split(','))


def check(name, ok, extra=''):
    checks.append((name, bool(ok)))
    print(('PASS ' if ok else 'FAIL ') + name + (f'  {extra}' if extra else ''), flush=True)


def sheet(q, files, out, cols=4, tw=480, th=270):
    datas = []
    for f in files:
        with open(f, 'rb') as fh:
            datas.append('data:image/png;base64,' + base64.b64encode(fh.read()).decode())
    url = q.page.evaluate("""async ([datas, cols, tw, th]) => {
      const rows = Math.ceil(datas.length / cols);
      const c = document.createElement('canvas'); c.width = cols * tw; c.height = rows * th;
      const g = c.getContext('2d'); g.fillStyle = '#05030f'; g.fillRect(0, 0, c.width, c.height);
      await Promise.all(datas.map((d, i) => new Promise((res) => { const im = new Image(); im.onload = () => { g.drawImage(im, (i % cols) * tw, Math.floor(i / cols) * th, tw, th); res(); }; im.src = d; })));
      return c.toDataURL('image/png');
    }""", [datas, cols, tw, th])
    with open(out, 'wb') as fh:
        fh.write(base64.b64decode(url.split(',')[1]))


def boot(p, vp, hints=False, tutorial=False):
    q = K7(p, vp)
    if tutorial:
        q.page.add_init_script('window.__tfTutorial = true')
    q.boot(wait=1.0)
    q.page.evaluate(f"() => window.__tf.state.patchSettings({{ bgm: 0, sfx: 0, tutorialDone: true, tutorialHints: {'true' if hints else 'false'} }})")
    return q


def part1_reward(p):
    for vp in ('pc', 'land'):
        q = boot(p, vp)
        top = q.longest_coins()
        print('가장 긴 설명 코인:', top[:4])
        # 3택: 가장 긴 코인을 맨 오른쪽에 / 4택
        for n in (3, 4):
            coins = [top[(i + 3) % len(top)] for i in range(n - 1)] + [top[0]]
            q.elite_reward(coins, relics=['REL_insurance'], relic_auto=True, item='ITM_trip_candy')
            q.shot(f'k7_reward_{n}coins')
            cw = min(136, 416 // n)
            x0 = 12 + ((416 - cw * n) >> 1)
            q.hover(x0 + (n - 1) * cw + cw // 2, 112 + 64)
            q.shot(f'k7_reward_{n}coins_hover_last')
        # 보스형: 유물 3택 + 소모품
        q.elite_reward([top[0], top[1], top[2]], relics=['REL_insurance', 'REL_chill_stone', 'REL_hot_sauce'], relic_auto=False, item='ITM_mojo_soda')
        q.shot('k7_reward_bosspick')
        check(f'[{vp}] 보상 캡처 5장 저장', all(os.path.exists(f'{OUT}/{vp}_k7_reward_{s}.png') for s in ('3coins', '3coins_hover_last', '4coins', '4coins_hover_last', 'bosspick')))
        check(f'[{vp}] 콘솔 에러 0', not q.errors, str(q.errors[:3]))
        q.close()


BATTLE_IDS_JS = "() => window.__tf.explain.glossary().filter((e) => e.group !== 'run').map((e) => e.id)"
CARD_JS = "() => window.__tf.explain.card()"


def part2_sheet(p):
    """모든 해설 카드를 디버그 훅으로 강제 표시해 캡처 → 시트. 전투 개념(glossary 의 run 그룹 제외)은 실제 전투 화면에서, 화면 해설 5장은 각 화면에서."""
    q = boot(p, 'pc')
    q.inject('combat', wait=3.2)
    files = []
    ids = q.page.evaluate(BATTLE_IDS_JS)
    st_names = {}
    for cid in ids:
        at = 'player' if cid in ('stJinx', 'stHex', 'stGlitch', 'stTilt', 'stDazed', 'stMelt', 'stFrail', 'stBlessed', 'stChill', 'stHype', 'stRegen') else 'enemy'
        ok = q.page.evaluate('([i, a]) => window.__tf.explain.force(i, a)', [cid, at])
        time.sleep(0.45)
        d = q.page.evaluate(CARD_JS)
        check(f'카드 표시: {cid}', ok and d and d['id'] == cid)
        if d:
            pnl = d['panel']
            inside = pnl['x'] >= 0 and pnl['y'] >= 0 and pnl['x'] + pnl['w'] <= 640 and pnl['y'] + pnl['h'] <= 360
            overlap = any(pnl['x'] < h['x'] + h['w'] and h['x'] < pnl['x'] + pnl['w'] and pnl['y'] < h['y'] + h['h'] and h['y'] < pnl['y'] + pnl['h'] for h in d['holes'])
            check(f'  {cid}: 카드가 화면 안·대상(하이라이트)을 가리지 않음', inside and not overlap, f"{pnl} {d['holes']}")
            st_names[cid] = d['title']
        path = f'{OUT}/card_{cid}.png'
        q.page.screenshot(path=path)
        files.append(path)
        q.page.keyboard.press('Enter')
        time.sleep(0.25)
        if q.page.evaluate(CARD_JS):
            q.page.keyboard.press('Enter')
            time.sleep(0.2)
    check('모든 전투 카드를 닫을 수 있다', q.page.evaluate(CARD_JS) is None)
    q.close()
    # 화면 해설 5장
    for kind, scene, key in (('map', None, 'map'), ('combat', 'reward', 'reward'), ('shop', None, 'shop'), ('rest', None, 'rest'), ('event', None, 'event')):
        q = boot(p, 'pc')
        q.inject(kind, wait=1.8)
        if kind == 'combat':
            q.page.evaluate('() => window.__tf.autoWin()')
            time.sleep(2.0)
        time.sleep(2.6 if kind == 'map' else 0.8)
        ok = q.page.evaluate('(i) => window.__tf.explain.force(i)', key)
        time.sleep(0.5)
        d = q.page.evaluate(CARD_JS)
        check(f'화면 카드 표시: {key}', ok and d and d['id'] == key and len(d['holes']) >= 1, str(d and d['holes']))
        if d:
            pnl = d['panel']
            overlap = any(pnl['x'] < h['x'] + h['w'] and h['x'] < pnl['x'] + pnl['w'] and pnl['y'] < h['y'] + h['h'] and h['y'] < pnl['y'] + pnl['h'] for h in d['holes'])
            check(f'  {key}: 카드가 대상을 가리지 않음', not overlap, f"{pnl} {d['holes']}")
        path = f'{OUT}/card_{key}.png'
        q.page.screenshot(path=path)
        files.append(path)
        q.close()
    sheet(q, files, f'{OUT}/explain_sheet.png', cols=6, tw=320, th=180) if False else None
    q = boot(p, 'pc')
    screens = 5  # 위 for 의 화면 해설 수
    sheet(q, files, f'{OUT}/explain_sheet.png', cols=6, tw=320, th=180)
    for k in range(0, len(files), 8):
        sheet(q, files[k:k + 8], f'{OUT}/explain_sheet_{k // 8 + 1}.png', cols=2, tw=640, th=360)
    q.close()
    check(f'해설 카드 시트 저장({len(files)}장)', os.path.exists(f'{OUT}/explain_sheet.png') and len(ids) > 0 and len(files) == len(ids) + screens)


def main():
    with sync_playwright() as p:
        if '1' in PARTS:
            part1_reward(p)
        if '2' in PARTS:
            part2_sheet(p)
        if '3' in PARTS:
            k7_parts.part3_bust(p, boot, check)
        if '4' in PARTS:
            k7_parts.part4_off(p, boot, check)
        if '5' in PARTS:
            k7_parts.part5_mobile(p, boot, check)
        if '6' in PARTS:
            k7_parts.part6_glossary(p, boot, check)
    bad = [c for c in checks if not c[1]]
    print(f'\n{len(checks) - len(bad)}/{len(checks)} 통과')
    sys.exit(1 if bad else 0)


main()
