"""FX21: v2 튜토리얼 전투를 pt 세션(fx21, PC 1280x720)으로 진행하며 단계마다 캡처. fx16_tut.py 의 세션 이름만 다르다. usage: python3 tools/fx21_tut.py"""
import json, subprocess, time

S = 'fx21'


def pt(*a):
    r = subprocess.run(['tools/pt.sh', S, *a], capture_output=True, text=True).stdout.strip().splitlines()
    return json.loads(r[-1]) if r else {}


def cur():
    v = pt('eval', "() => JSON.stringify(window.__tf.tutorial && window.__tf.tutorial())").get('value')
    return json.loads(v) if v and v != 'null' else None


seen = set()
for _ in range(60):
    d = cur()
    if not d:
        print('tutorial inactive'); break
    sid = d['id']
    if d['phase'] != 'show':
        time.sleep(0.4); continue
    shot = pt('shot').get('shot')
    if sid not in seen:
        print(sid, shot); seen.add(sid)
    if d['kind'] == 'info':
        b = d['buttons']['next']
        pt('click', str((b['x'] + b['w'] // 2) * 2), str((b['y'] + b['h'] // 2) * 2))
    elif sid == 'cashout':
        pt('click', '1180', '635')
    else:
        h = d['holes'][0]
        pt('drag', str((h['x'] + h['w'] // 2) * 2), str((h['y'] + 20) * 2), '500', '380')
    pt('wait', '1800')
