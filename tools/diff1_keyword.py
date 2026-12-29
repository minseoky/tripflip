#!/usr/bin/env python3
"""DIFF1: 키워드 「달아오름」(id warmup) 등록 — keywords.json·내장 복사본(keywords.js)·glossary.json·TERMS.md. 멱등."""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
KW = ROOT / 'data/v2/keywords.json'
JS = ROOT / 'src/shared/v2/keywords.js'
GL = ROOT / 'data/v2/glossary.json'
TERMS = ROOT / 'docs/TERMS.md'

ENTRY = {
    'id': 'warmup',
    'name': '달아오름',
    'aliases': [],
    'category': 'intent',
    'group': 'intent',
    'icon': 'icon_intent_heat',
    'short': '적이 내 열기를 올림',
    'long': '적의 행동이 내 열기를 올려요. 의도에 불꽃과 +수치로 미리 보이고, 적이 움직이면 그만큼 올라요. 열기는 최대 10.',
    'scan': True,
}

kw = json.loads(KW.read_text())
if not any(k['id'] == 'warmup' for k in kw['keywords']):
    i = next(n for n, k in enumerate(kw['keywords']) if k['id'] == 'intent_summon')
    kw['keywords'].insert(i + 1, ENTRY)
    kw['_doc'] = kw['_doc'].replace('37항목', '38항목').replace('intent(5)', 'intent(6)')
    KW.write_text(json.dumps(kw, ensure_ascii=False, indent=2) + '\n')
    print('keywords.json +1')

src = JS.read_text()
start = src.index('const KEYWORDS_JSON = ')
end = src.index('const HELP_JSON = ')
src = src[:start] + 'const KEYWORDS_JSON = ' + json.dumps(kw, ensure_ascii=False, indent=2) + ';\n' + src[end:]
if "k('warmup'" not in src:
    src = src.replace("k('intent_hinder', '방해', 'intent'), k('intent_summon', '소환', 'intent'),", "k('intent_hinder', '방해', 'intent'), k('intent_summon', '소환', 'intent'), k('warmup', '달아오름', 'intent'),")
    src = src.replace('  // 의도 5\n', '  // 의도 6\n')
    src = src.replace('키워드 37개(REDESIGN', '키워드 38개(REDESIGN')
JS.write_text(src)
print('keywords.js 동기화')

gl = GL.read_text()
if '"id": "warmup"' not in gl:
    row = '    { "id": "warmup", "name": "달아오름", "keyword": "warmup", "def": "적의 행동이 내 열기를 올리는 의도. 의도에 불꽃과 +수치로 보인다.", "forms": ["달아오름 +n"], "forbidden": [] },\n'
    anchor = '    { "id": "ember", "name": "불씨"'
    j = gl.index(anchor)
    k = gl.index('\n', j) + 1
    gl = gl[:k] + row + gl[k:]
    GL.write_text(gl)
    print('glossary +1')

t = TERMS.read_text()
if '**달아오름**' not in t:
    line = '| 적의 행동이 내 열기를 올림(DIFF1) | **달아오름**(키워드 warmup) | 달아오름 +n(의도 칩·툴팁) · 적이 달아올려요 | — |\n'
    anchor = '| 판 위 코인이 효과를 내는 것 | **정산**'
    j = t.index(anchor)
    t = t[:j] + line + t[j:]
    TERMS.write_text(t)
    print('TERMS +1')
