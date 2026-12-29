"""RS1 캡처: 결과 화면(승리/터짐 패배/적 패배) 기본·자세히·패인 보기. usage: python3 tools/rs1_shots.py BASE pc|touch  (먼저 node tools/rs1_make_summaries.mjs)"""
import sys
import json
import time
sys.path.insert(0, '/w/tools')
from fx41_lib import session, ROOT

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8331')
MODE = next((a for a in sys.argv[1:] if a in ('pc', 'touch')), 'pc')
DATA = json.load(open(f'{ROOT}/out/rs1/summaries.json'))
GOTO = '([sm, dl]) => { window.__tf.state.defeatLog = dl; window.__tf.scenes.go("result", { summary: sm }); }'


def go(s):
    s.out = f'{ROOT}/out/rs1'
    cases = [('win', 'deep', True), ('bust', 'bust', False), ('enemy', 'enemy', False)]
    for tag, key, win in cases:
        d = DATA[key]
        sm = d['summary']
        if win:
            sm = dict(sm, victory=True, outcome='victory')
        s.page.evaluate(GOTO, [sm, None if win else d['defeatLog']])
        time.sleep(1.0)
        for _ in range(3):  # 사망 카드·점수 연출 건너뛰기
            s.click(320, 200, 0.5)
        time.sleep(1.2)
        s.shot(f'{MODE}_{tag}_main')
        if s.wclick('자세히', 0.5):
            time.sleep(0.5)
            s.shot(f'{MODE}_{tag}_detail')
            if MODE == 'pc':
                s.move(410, 96, 0.7)
                s.shot(f'{MODE}_{tag}_detail_tip')
            s.wclick('자세히', 0.3)
        if not win and s.wclick('패인 보기', 0.5):
            time.sleep(0.4)
            s.shot(f'{MODE}_{tag}_cause')


session(go, BASE, 'rs1', MODE)
