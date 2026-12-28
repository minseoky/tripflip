import json, os, sys
sys.path.insert(0, 'tools/sprites')
import coin_emblems as ce
m = json.load(open('data/assets_manifest.json'))
ids = {e['id']: e for e in m['assets'] if e['id'].startswith('coin_')}
want = {ce.slug(c) + '_' + f for c in ce.COINS for f in 'ht'}
print('missing from manifest:', sorted(want - set(ids)))
extra = sorted(i for i in ids if i.endswith(('_h', '_t')) and i not in want and 'emblem' in ids[i].get('group', ''))
print('manifest but not in COINS (retired?):', extra)
print('pending:', sum(1 for i in ids.values() if i.get('pending')))
files = sorted(f for f in os.listdir('assets/coins') if f.endswith('.png'))
print('png files', len(files), 'orphan files (no COINS):', [f for f in files if f[:-4].endswith(('_h', '_t')) and f[:-4] not in want])
print('dir bytes', sum(os.path.getsize('assets/coins/' + f) for f in os.listdir('assets/coins')))
