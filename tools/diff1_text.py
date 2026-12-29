#!/usr/bin/env python3
"""DIFF1 마지막 단계: 열기 이월 제거에 맞춘 문구 정정(멱등). 상수·heatUp 켜기와 같은 단계에서 한 번에 적용한다."""
from pathlib import Path
import subprocess

R = Path(__file__).resolve().parent.parent
EDITS = [
    ('data/v2/tips.json', '턴이 바뀌면 열기가 3 줄어요. 남은 열기는 게이지에 어둡게 보여요.', '열기는 턴이 바뀌어도 그대로 남아요. 식히기나 터짐으로만 내려가요.'),
    ('data/v2/keywords.json', '턴이 바뀌면 3 줄어서 8이 5가 돼요. 최대 10.', '턴이 바뀌어도 그대로 남고, 식히기나 터짐으로만 내려가요. 최대 10.'),
    ('data/v2/glossary.json', '턴이 바뀌면 3 줄어 넘어온다.', '턴이 바뀌어도 그대로 남고 식히기·터짐으로만 내려간다.'),
    ('src/client/explain/concepts_v2.js', '열기는 턴이 바뀌면 3 줄어서 8 이 5 가 돼요.', '열기는 턴이 바뀌어도 그대로 남아요.'),
    ('docs/TERMS.md', '넘어온 열기(지난 턴에서 3 줄어 넘어온 몫)', '넘어온 열기(지난 턴에서 그대로 남은 몫)'),
    ('docs/RULES_V2.md', "| `HEAT_MAX` / `HEAT_CARRY_MODE` / `HEAT_DECAY_FLAT` / `HEAT_CARRY_PCT` | 10 / 'flat' / 3 / 50 (", "| `HEAT_MAX` / `HEAT_CARRY_MODE` / `HEAT_DECAY_FLAT` / `HEAT_CARRY_PCT` | 10 / 'flat' / 3 / 50 (**DIFF1: 실제 게임은 `tuning.json` 이 `HEAT_DECAY_FLAT` 을 0 으로 덮어써 열기가 턴이 바뀌어도 그대로 남는다 — 식히기·유물·터짐으로만 내려간다. 되돌리기 = 3**; "),
]
for f, a, b in EDITS:
    p = R / f
    s = p.read_text()
    if b in s:
        print('이미 적용', f)
    elif a in s:
        p.write_text(s.replace(a, b, 1))
        print('고침', f)
    else:
        print('못 찾음', f)
# 키워드 내장 복사본 동기화
kw = (R / 'data/v2/keywords.json').read_text()
js = R / 'src/shared/v2/keywords.js'
src = js.read_text()
import json
a = src.index('const KEYWORDS_JSON = ')
z = src.index('const HELP_JSON = ')
src = src[:a] + 'const KEYWORDS_JSON = ' + json.dumps(json.loads(kw), ensure_ascii=False, indent=2) + ';\n' + src[z:]
js.write_text(src)
print('keywords.js 동기화')
