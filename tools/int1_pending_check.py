"""INT1: pending:true 항목의 실물 확인(파일 존재·PNG 크기·내용 중복). --apply 면 실물이 정상인 항목의 pending 을 해제한다."""
import json, os, struct, hashlib, collections, sys

apply = '--apply' in sys.argv
p = 'data/assets_manifest.json'
m = json.load(open(p))
good, bad = [], []
hashes = collections.defaultdict(list)
for a in m['assets']:
    if not a.get('pending'):
        continue
    f = a['file']
    if not os.path.exists(f):
        bad.append((a['id'], 'nofile'))
        continue
    b = open(f, 'rb').read()
    w, h = struct.unpack('>II', b[16:24])
    fr = a.get('frames', 1)
    if (w, h) != (a['w'] * fr, a['h']) and (w, h) != (a['w'], a['h'] * fr):
        bad.append((a['id'], 'size %dx%d vs %dx%d x%d' % (w, h, a['w'], a['h'], fr)))
        continue
    hashes[hashlib.md5(b).hexdigest()].append(a['id'])
    good.append(a['id'])
dupe = {k: v for k, v in hashes.items() if len(v) > 1}
print('pending', len(good) + len(bad), 'good', len(good), 'bad', len(bad))
print('bad', bad[:20])
print('같은 내용 중복', [v for v in dupe.values()][:10])
if apply:
    ok = set(good)
    n = 0
    for a in m['assets']:
        if a['id'] in ok:
            del a['pending']
            n += 1
    json.dump(m, open(p, 'w'), ensure_ascii=False, indent=2)
    open(p, 'a').write('\n')
    print('해제', n)
