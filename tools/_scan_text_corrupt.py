import json, subprocess, os, glob, re
os.chdir('/home/agent/work/tripflip')
OLD = '23d4650'
files = sorted(glob.glob('data/v2/*.json')) + ['data/flavor.json', 'data/lore.json']
def walk(o, p, out):
    if isinstance(o, dict):
        for k, v in o.items(): walk(v, p + [k], out)
    elif isinstance(o, list):
        for i, v in enumerate(o): walk(v, p + [i], out)
    elif isinstance(o, str):
        out[tuple(p)] = o
def idmap(path):
    pass
rows = []
for f in files:
    try:
        old = json.loads(subprocess.check_output(['git', 'show', f'{OLD}:{f}'], stderr=subprocess.DEVNULL).decode())
        new = json.load(open(f, encoding='utf-8'))
    except Exception:
        continue
    a = {}; b = {}
    walk(old, [], a); walk(new, [], b)
    for k, v in b.items():
        o = a.get(k)
        if o is None or o == v: continue
        # 옛 문구가 새 문구에 통째로 들어 있고 5자 이상 늘었는데 늘어난 부분이 반복 패턴이면 의심
        if o in v and len(v) - len(o) >= 4:
            add = v.replace(o, '', 1)
            if re.search(r'(\S{1,4})(\s*\1){2,}', add) or len(add) >= 12:
                rows.append((f, '/'.join(map(str, k)), o, v))
for r in rows[:60]:
    print(r[0], r[1], '\n  옛:', r[2][:90], '\n  새:', r[3][:150])
print('suspects', len(rows))
