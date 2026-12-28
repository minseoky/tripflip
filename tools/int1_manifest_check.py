"""INT1: coins.json ↔ assets_manifest.json ↔ assets/coins/*.png 전수 대조."""
import json, os, collections, sys

m = json.load(open('data/assets_manifest.json'))
A = m['assets']
print('manifest', len(A))
ids = [a['id'] for a in A]
dups = [k for k, v in collections.Counter(ids).items() if v > 1]
print('dups', dups[:20], len(dups))
coins = json.load(open('data/v2/coins.json'))['coins']
print('coins', len(coins))
byid = {a['id']: a for a in A}
keys = collections.Counter(tuple(sorted(a.keys())) for a in A if a['id'].startswith('coin_'))
for k, v in keys.items():
    print(v, k)
miss, pend, nofile, badsize = [], [], [], []
for c in coins:
    for s in 'ht':
        i = c['art'] + '_' + s
        a = byid.get(i)
        if not a:
            miss.append(i)
            continue
        if a.get('pending'):
            pend.append(i)
        f = a.get('file')
        if not f or not os.path.exists(f):
            nofile.append((i, f))
        if (a.get('w'), a.get('h')) != (32, 32):
            badsize.append((i, a.get('w'), a.get('h')))
print('missing', miss[:20], len(miss))
print('pending', pend[:20], len(pend))
print('nofile', nofile[:20], len(nofile))
print('badsize', badsize[:20], len(badsize))
art = set(c['art'] for c in coins)
extra = [a['id'] for a in A if a['id'].startswith('coin_') and a['id'].rsplit('_', 1)[0] not in art]
print('extra coin_*', extra[:40], len(extra))
disk = [f[:-4] for f in os.listdir('assets/coins') if f.endswith('.png')]
print('disk not in manifest', [x for x in disk if x not in byid][:20])
print('coin dup art', [k for k, v in collections.Counter(c['art'] for c in coins).items() if v > 1])
allp = [a['id'] for a in A if a.get('pending')]
print('pending any', allp[:30], len(allp))
