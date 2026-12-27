#!/usr/bin/env python3
"""FX4(JA-14): data/species.json 에 한 줄 요약 pitch 를 넣는다(종족 선택 화면이 수치 설명 desc 위에 먼저 보여 준다). 멱등."""
import json
import os

P = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'species.json')
d = json.load(open(P, encoding='utf8'))
PITCH = {
    'SP_glim': '미리 보고 예측해요: 행운과 콜의 달인',
    'SP_moog': '조심스러운 버섯: 위험에 강해요',
    'SP_carapace': '단단한 껍질: 막고 되받아쳐요',
    'SP_zizi': '손이 많은 번개: 같은 면을 이어요',
    'SP_null': '뒷면 전문: 어두울수록 강해요',
    'SP_echo': '둘이 되는 젤리: 복제로 판을 채워요',
}
out = []
for s in d['species']:
    n = {}
    for k, v in s.items():
        n[k] = v
        if k == 'subtitle':
            n['pitch'] = PITCH[s['id']]
    n['pitch'] = PITCH[s['id']]
    out.append(n)
d['species'] = out
open(P, 'w', encoding='utf8').write(json.dumps(d, ensure_ascii=False, indent=2) + '\n')
print('ok')
