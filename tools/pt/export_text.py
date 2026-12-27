#!/usr/bin/env python3
"""플레이어에게 보이는 한국어 문자열을 모아 out/pt/corpus/<분류>.md + all.jsonl 로 쓴다.
사용: python3 tools/pt/export_text.py [출력디렉터리(기본 out/pt/corpus)]
"""
import json, os, re, sys, glob

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'out', 'pt', 'corpus')
HANGUL = re.compile(r'[가-힣]')
SKIP_KEYS = {'id', 'art', 'sprite', 'portrait', 'icon', 'glyph', 'asset', 'file', 'path', 'type', 'trigger', 'effect', 'effects', 'cond', 'when', 'target', 'tags'}

CAT = {
    'coins.json': 'coins', 'relics.json': 'relics', 'enemies.json': 'enemies', 'bosses.json': 'bosses',
    'events.json': 'events', 'species.json': 'species', 'items.json': 'items', 'keywords.json': 'keywords',
    'achievements.json': 'achievements', 'acts.json': 'acts', 'flavor.json': 'flavor', 'lore.json': 'lore',
    'constants.json': 'misc', 'coin_glyphs.json': 'misc',
}
rows = []  # (cat, file, key, text)


def walk(node, path, cat, fn):
    if isinstance(node, str):
        if HANGUL.search(node):
            rows.append((cat, fn, path, node))
    elif isinstance(node, list):
        for i, v in enumerate(node):
            walk(v, f'{path}[{i}]', cat, fn)
    elif isinstance(node, dict):
        ident = node.get('id') if isinstance(node.get('id'), str) else None
        for k, v in node.items():
            if k in ('id',):
                continue
            p = f'{path}.{k}' if path else k
            if ident and path.endswith(']'):
                p = f'{path}<{ident}>.{k}'
            walk(v, p, cat, fn)


for f in sorted(glob.glob(os.path.join(ROOT, 'data', '*.json'))):
    fn = os.path.basename(f)
    if fn not in CAT:
        continue
    walk(json.load(open(f, encoding='utf-8')), '', CAT[fn], fn)

# 하드코딩 UI 문구
STR = re.compile(r'''(?:'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`)''')
for f in sorted(glob.glob(os.path.join(ROOT, 'src', 'client', '**', '*.js'), recursive=True)) + [os.path.join(ROOT, 'src', 'client', 'index.html')]:
    rel = os.path.relpath(f, ROOT)
    if 'bgm' in rel or 'sfx' in rel:
        continue
    cat = 'ui_tutorial' if '/tutorial/' in rel else 'ui_keywords' if '/keywords/' in rel else 'ui_scenes' if '/scenes/' in rel else 'ui_other'
    for ln, line in enumerate(open(f, encoding='utf-8'), 1):
        s = line.strip()
        if s.startswith('//') or s.startswith('*') or s.startswith('/*'):
            continue
        for m in STR.finditer(line):
            t = next(g for g in m.groups() if g is not None)
            if HANGUL.search(t):
                rows.append((cat, rel, f'L{ln}', t))
for fn in ('README.md',):
    for ln, line in enumerate(open(os.path.join(ROOT, fn), encoding='utf-8'), 1):
        if HANGUL.search(line):
            rows.append(('docs_readme', fn, f'L{ln}', line.strip()))

os.makedirs(OUT, exist_ok=True)
for old in glob.glob(os.path.join(OUT, '*.md')):
    os.remove(old)
by = {}
for r in rows:
    by.setdefault(r[0], []).append(r)
for cat, rs in by.items():
    with open(os.path.join(OUT, cat + '.md'), 'w', encoding='utf-8') as w:
        w.write(f'# {cat} ({len(rs)})\n\n| 파일 | 키 | 문자열 |\n|---|---|---|\n')
        for _, fn, key, t in rs:
            w.write(f'| {fn} | {key} | {t.replace("|", "∣").replace(chr(10), " ⏎ ")} |\n')
with open(os.path.join(OUT, 'all.jsonl'), 'w', encoding='utf-8') as w:
    for cat, fn, key, t in rows:
        w.write(json.dumps({'cat': cat, 'file': fn, 'key': key, 'text': t}, ensure_ascii=False) + '\n')

# 이름 목록
names = []
for r in rows:
    if re.search(r'\.name$', r[2]) and r[1].endswith('.json'):
        names.append(r)
with open(os.path.join(OUT, 'names.md'), 'w', encoding='utf-8') as w:
    w.write(f'# 이름 목록 ({len(names)})\n\n')
    for cat in ['species', 'coins', 'relics', 'enemies', 'bosses', 'events', 'items', 'keywords', 'achievements', 'acts']:
        ns = [r for r in names if r[0] == cat]
        w.write(f'## {cat} ({len(ns)})\n' + ', '.join(r[3] for r in ns) + '\n\n')
print({c: len(v) for c, v in by.items()}, 'names', len(names))
