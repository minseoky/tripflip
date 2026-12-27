#!/usr/bin/env python3
"""윤문 일괄 적용기. 사용: apply_edits.py <edits.json> [--dry]
edits.json = [{f: 파일(레포 상대), o: 원문, n: 새 문구, c: 분류, r: 이유}, ...]
- data/*.json: 원문은 문자열 값 전체와 정확히 일치해야 한다(따옴표 포함 검색, 1곳만).
- src/**/*.js·README: 원문은 부분 문자열이며 파일 안에서 1곳만 있어야 한다.
이미 적용된 항목(n 이 있고 o 가 없음)은 건너뛴다. 결과는 out/pt/changes.json 에 누적되고
docs/playtest/AI_changes.md 표로 다시 쓴다."""
import json, os, sys, re

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
edits = json.load(open(sys.argv[1], encoding='utf-8'))
dry = '--dry' in sys.argv
corpus = {}
cp = os.path.join(ROOT, 'out', 'pt', 'corpus_before', 'all.jsonl')
for l in open(cp, encoding='utf-8'):
    r = json.loads(l)
    corpus.setdefault((r['file'], r['text']), r['key'])

esc = lambda s: json.dumps(s, ensure_ascii=False)[1:-1]
texts = {}
done, errs = [], []
for e in edits:
    path = os.path.join(ROOT, e['f'])
    if e['f'] not in texts:
        texts[e['f']] = open(path, encoding='utf-8').read()
    t = texts[e['f']]
    isjson = e['f'].endswith('.json')
    needle = '"' + esc(e['o']) + '"' if isjson else e['o']
    repl = '"' + esc(e['n']) + '"' if isjson else e['n']
    cnt = t.count(needle)
    if cnt == 0:
        if t.count(repl) >= 1:
            done.append({**e, 'where': e.get('w', ''), 'status': 'already'})
            continue
        errs.append(('NOTFOUND', e['f'], e['o'][:50]))
        continue
    if cnt > 1:
        errs.append(('MULTI', e['f'], e['o'][:50], cnt))
        continue
    pos = t.index(needle)
    line = t.count('\n', 0, pos) + 1
    texts[e['f']] = t.replace(needle, repl, 1)
    where = e.get('w') or (corpus.get((e['f'].split('/')[-1], e['o'])) if isjson else f'L{line}')
    done.append({**e, 'where': where or f'L{line}', 'status': 'applied'})

if errs:
    for x in errs:
        print('ERR', x)
    sys.exit(1)
if not dry:
    for f, t in texts.items():
        open(os.path.join(ROOT, f), 'w', encoding='utf-8').write(t)
    out = os.path.join(ROOT, 'out', 'pt', 'changes.json')
    prev = json.load(open(out, encoding='utf-8')) if os.path.exists(out) else []
    seen = {(p['f'], p['o']) for p in prev}
    for d in done:
        if (d['f'], d['o']) not in seen:
            prev.append(d)
    json.dump(prev, open(out, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(done), 'ok', sum(1 for d in done if d['status'] == 'already'), 'already', 'DRY' if dry else '')
