# START1: 6종족 시작 주머니를 jab4+shell3+특화1 로. pouch 필드만 건드린다(멱등).
# 사용: python3 tools/start1_apply.py [--check]  (--check: 왕복 서식 동일성만 확인)
import json, sys
P = 'data/v2/species.json'
raw = open(P, encoding='utf-8').read()
d = json.loads(raw)
SPEC = dict(SP_glim='GLM_star_chart', SP_moog='MOG_ember_cap', SP_carapace='CAR_shell_slam',
            SP_zizi='ZIZ_spark_chain', SP_null='NUL_shade_blade', SP_echo='ECH_twin_coin')
tail = '\n' if raw.endswith('\n') else ''
if '--check' in sys.argv:
    print(json.dumps(d, ensure_ascii=False, indent=2) + tail == raw)
    sys.exit(0)
for s in d['species']:
    s['pouch'] = [dict(id='BAS_jab', count=4), dict(id='BAS_shell', count=3), dict(id=SPEC[s['id']], count=1)]
open(P, 'w', encoding='utf-8').write(json.dumps(d, ensure_ascii=False, indent=2) + tail)

# job_spec.json 의 파생 기록(pouches·pouchCheck)을 새 주머니에 맞춘다. 생성기(out/f6)는 이미 반영된 코인 때문에 못 돌려 직접 맞춘다.
J = 'data/v2/job_spec.json'
jraw = open(J, encoding='utf-8').read()
js = json.loads(jraw)
coins = {c['id']: c for c in json.load(open('data/v2/coins.json', encoding='utf-8'))['coins']}
for s in d['species']:
    js['pouches'][s['id']] = s['pouch']
    cid = SPEC[s['id']]
    cls = [j['tag'] for j in s['jobClasses']]
    c = coins[cid]
    shown = [c['name']] if c.get('job') else []
    js['pouchCheck'][s['id']] = dict(classCoins={t: (shown if c.get('strat') and c['strat'][0] == t else []) for t in cls},
                                      attackCoins=4 + (1 if '"op": "damage"' in json.dumps(c['faces']) else 0))
    print(s['id'], cid, c.get('strat'), c.get('job'), cls)
open(J, 'w', encoding='utf-8').write(json.dumps(js, ensure_ascii=False, indent=2) + ('\n' if jraw.endswith('\n') else ''))
