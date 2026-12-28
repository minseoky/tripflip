"""TERM1 캡처: 바뀐 문구가 화면에 맞게 들어가는지(면 텍스트 24자·툴팁·코인 상세·주머니 더미 탭·결과 화면 버튼).
usage: docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/term1/shots.py http://localhost:8312 pc|touch
캡처: out/term1/<mode>_*.png"""
import sys
import time
sys.path.insert(0, '/w/tools')
from fx30_lib import session

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8312')
ARGS = [a for a in sys.argv[1:] if not a.startswith('http')]
MODE = ARGS[0] if ARGS else 'pc'
POUCH = ['ECH_resonator', 'UNC_juggler', 'CUR_mimic_mold', 'CUR_moth_hole', 'CUR_rust_lock', 'COM_ash_broom', 'GLM_rewrite', 'ECH_crowd', 'CAR_breakwater']


def go(s):
    def n(x):
        return f'{MODE}_{x}'
    touch = MODE == 'touch'
    hover = s.click if touch else s.move
    # ① 코인 상세: 판 위 코인 수(울림통)·손의 코인 수(저글러)·직전 코인(따라쟁이 곰팡이)·손에서 코인 1장 소멸(좀먹은 구멍·녹슨 자물쇠 heldText)
    for cid in ['ECH_resonator', 'UNC_juggler', 'CUR_mimic_mold', 'CUR_moth_hole', 'CUR_rust_lock']:
        try:
            s.js("await __ua.newRun({ rules: 2, pouch: %s });" % POUCH)
            info = s.js(f"__ua.tf().scenes.push('coinDetail', {{ coinId: '{cid}' }}); await __ua.sleep(700); return __ua.sceneInfo();")
            print('scene', cid, info)
            time.sleep(0.4)
            s.shot(n(f'detail_{cid}'))
        except Exception as e:
            print('detail fail', cid, e)
    # ② 전투: 손 코인 요약·호버 툴팁·정산 호버(배수 문구)·주머니 더미 탭
    try:
        r = s.js("return await __ua.node('combat', { rules: 2, pouch: %s });" % POUCH)
        print('node', r)
        time.sleep(1.8)
        s.shot(n('battle'))
        # 손 코인(640×360 논리 좌표: 5장이 x≈240·280·320·360·400, y≈311) → 1·4번째 호버, 정산 버튼(592,318) 호버, 주머니 버튼(28,345)
        for i, x in enumerate([240, 360]):
            hover(x, 311)
            time.sleep(0.6)
            s.shot(n(f'battle_hand_tip{i}'))
        hover(592, 318)
        time.sleep(0.6)
        s.shot(n('battle_cashout_tip'))
        s.click(28, 345)
        time.sleep(0.8)
        s.shot(n('pouch_all'))
        s.js("await __ua.tab(1);")
        time.sleep(0.5)
        s.shot(n('pouch_draw'))
    except Exception as e:
        print('battle fail', e)


session(go, BASE, 'term1', MODE)
