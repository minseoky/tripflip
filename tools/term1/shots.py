"""TERM1 캡처: 바뀐 문구가 화면에 맞게 들어가는지(면 텍스트 24자·툴팁·도감·주머니 더미 탭·결과 화면 버튼).
usage: docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/term1/shots.py http://localhost:8312 pc|touch
캡처: out/term1/<mode>_*.png"""
import sys
import time
sys.path.insert(0, '/w/tools')
from fx30_lib import session

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8312')
ARGS = [a for a in sys.argv[1:] if not a.startswith('http')]
MODE = ARGS[0] if ARGS else 'pc'


def go(s):
    def n(x):
        return f'{MODE}_{x}'
    touch = MODE == 'touch'
    # ① 코인 도감: 판 위 코인 수 코인(울림통 ECH_resonator)·손의 코인 수(저글러 UNC_juggler)·직전 코인(따라쟁이 곰팡이 CUR_mimic_mold)·좀먹은 구멍
    for cid in ['ECH_resonator', 'UNC_juggler', 'CUR_mimic_mold', 'CUR_moth_hole', 'CUR_rust_lock']:
        try:
            s.js(f"window.__tf.scenes.go('coindetail', {{ id: '{cid}', from: 'codex' }}); await __ua.sleep(600);")
            time.sleep(0.4)
            s.shot(n(f'detail_{cid}'))
        except Exception as e:
            print('detail fail', cid, e)
    # ② 전투: 손 코인 호버 툴팁(면 텍스트)·정산 호버(배수 문구)
    try:
        s.js("await __ua.battle({ coins: ['ECH_resonator', 'UNC_juggler', 'CUR_mimic_mold', 'COM_ash_broom', 'GLM_rewrite'] }); await __ua.sleep(1500);")
        time.sleep(0.6)
        s.shot(n('battle'))
        ws = s.widgets()
        hand = [w for w in ws if w['l'] and w['l'].startswith('hand')]
        if hand:
            w = hand[0]
            s.move(w['x'] + w['w'] / 2, w['y'] + w['h'] / 2) if not touch else s.click(w['x'] + w['w'] / 2, w['y'] + w['h'] / 2)
            s.shot(n('battle_hand_tip'))
        cash = [w for w in ws if w['l'] and '정산' in w['l']]
        if cash:
            w = cash[0]
            s.move(w['x'] + w['w'] / 2, w['y'] + w['h'] / 2) if not touch else s.click(w['x'] + w['w'] / 2, w['y'] + w['h'] / 2)
            s.shot(n('battle_cashout_tip'))
    except Exception as e:
        print('battle fail', e)
    # ③ 주머니 더미 탭(뽑을 더미·버린 더미)
    try:
        s.js("window.__tf.scenes.go('pouchview', { tab: 'draw' }); await __ua.sleep(500);")
        time.sleep(0.4)
        s.shot(n('pouch_draw'))
    except Exception as e:
        print('pouch fail', e)


session(go, BASE, 'term1', MODE)
