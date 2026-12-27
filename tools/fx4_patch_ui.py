#!/usr/bin/env python3
"""FX4: runmap(막 전환 쪽지)·hub(세계관 팁)·boot(로딩 한 줄) 연결. 멱등 아님 — 한 번만 실행."""
import os

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'client', 'scenes')


def edit(name, fn):
    p = os.path.join(ROOT, name)
    s = open(p, encoding='utf8').read()
    s = fn(s)
    open(p, 'w', encoding='utf8').write(s)


def runmap(s):
    return s.replace("import { reachable } from '../../shared/runmap.js';", "import { reachable } from '../../shared/runmap.js';\nimport { actNote } from '../story.js';", 1)


def hub(s):
    o = """      const tips = (ctx.raw.flavor && ctx.raw.flavor.tips) || [];
      tip = tips.length ? tips[(Date.now() / 60000 | 0) % tips.length] : '';
"""
    assert o in s
    s = s.replace(o, "      tip = hubTip(ctx.raw.flavor, (Date.now() / 60000) | 0); // 규칙 팁 2 : 세계관 조각 1\n")
    i = s.index('import ')
    return s[:i] + "import { hubTip } from '../story.js';\n" + s[i:]


def boot(s):
    s = s.replace("const PINGPONG = [0, 1, 2, 3, 4, 3, 2, 1];", """const PINGPONG = [0, 1, 2, 3, 4, 3, 2, 1];
// 로딩 중 세계관 한 줄(데이터가 아직 안 올라온 시점이라 여기에 둔다)
const LOADING_LINES = [
  '하우스는 확률을 팔고, 못 팔면 자기가 가진다.',
  '문어 딜러의 월급은 석 달째 하우스 서랍에 있다.',
  '트립 캔디는 한 알만 먹기로 했다. 늘 그랬다.',
  '가장자리에 서는 코인은 하우스 계산기를 멈춘다.',
  '코인은 편을 들지 않는다. 장점은 이것 하나다.',
];""", 1)
    s = s.replace("  const rnd = mulberry32(99);", "  const rnd = mulberry32(99);\n  const loadingLine = LOADING_LINES[Math.floor(Math.random() * LOADING_LINES.length)];", 1)
    key = "      drawText(g, `${ctx.boot.label || '준비'} 불러오는 중${dots}`, 320, BAR.y + 34, { font: 'sm', align: 'center', color: C.mauve_2, shadow: true });"
    assert key in s
    return s.replace(key, key + "\n      drawText(g, loadingLine, 320, BAR.y + 62, { font: 'sm', align: 'center', color: C.violet_4, shadow: true, maxWidth: 520 });", 1)


edit('runmap.js', runmap)
edit('hub.js', hub)
edit('boot.js', boot)
print('ok')
