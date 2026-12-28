import re
R = '/home/agent/work/tripflip/'


def sub(path, old, new, count=1):
    s = open(R + path).read()
    assert s.count(old) == count, (path, old[:50], s.count(old))
    open(R + path, 'w').write(s.replace(old, new))


sub('src/client/keywords/draw.js', "/** 텍스트(들)에 든 키워드 → 패널용 사전 항목",
    "let kwGate = null;\n/** 패널에 보여도 되는 키워드만 통과시키는 필터(FX26 점진적 공개: 첫 전투에서는 핵심 개념만). null 이면 전부. */\nexport const setKeywordGate = (fn) => { kwGate = fn; };\n\n/** 텍스트(들)에 든 키워드 → 패널용 사전 항목")
sub('src/client/keywords/draw.js', "  if (!tags) { const k = (h) => idx.get(h.id);",
    "  if (kwGate) hits.splice(0, hits.length, ...hits.filter((h) => kwGate(h.id)));\n  if (!tags) { const k = (h) => idx.get(h.id);")
sub('src/client/main.js', "const V2_FILES = ['coins',", "const V2_FILES = ['concepts_schedule', 'coins',")
sub('src/client/main.js', "if (!['achievements', 'constants', 'keywords', 'help', 'tips', 'tuning'].includes(n)) throw e; } }));",
    "if (!['achievements', 'constants', 'keywords', 'help', 'tips', 'tuning', 'concepts_schedule'].includes(n)) throw e; } }));")
