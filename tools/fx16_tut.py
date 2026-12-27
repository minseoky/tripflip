"""FX16: v2 튜토리얼 전투를 pt 세션(fx16)으로 끝까지 진행하며 단계마다 캡처한다.  usage: python3 tools/fx16_tut.py [stop_at_id]
단계 id 를 읽어 해당 행동(던지기 드래그·정산·다음)을 한다. 캡처: out/pt/fx16/shots 에 pt.sh 가 남김, 단계별 경로를 출력."""
import json, subprocess, sys, time

S = 'fx16'
stop = sys.argv[1] if len(sys.argv) > 1 else None


def pt(*a):
    r = subprocess.run(['tools/pt.sh', S, *a], capture_output=True, text=True).stdout.strip().splitlines()
    return json.loads(r[-1]) if r else {}


def cur():
    v = pt('eval', "() => JSON.stringify(window.__tf.tutorial && window.__tf.tutorial())").get('value')
    return json.loads(v) if v and v != 'null' else None


def coin_xy(d):
    h = d['holes'][0]
    return (h['x'] + h['w'] // 2) * 2, (h['y'] + 20) * 2


seen = set()
for _ in range(60):
    d = cur()
    if not d:
        print('tutorial inactive'); break
    sid = d['id']
    if sid == stop:
        print('stop at', sid, pt('shot').get('shot')); break
    if d['phase'] != 'show':
        time.sleep(0.4); continue
    key = (sid, d['phase'])
    shot = pt('shot').get('shot')
    if sid not in seen:
        print(sid, shot); seen.add(sid)
    if d['kind'] == 'info':
        b = d['buttons']['next']
        pt('click', str((b['x'] + b['w'] // 2) * 2), str((b['y'] + b['h'] // 2) * 2))
    elif sid == 'cashout':
        pt('click', '1180', '635')
    else:
        x, y = coin_xy(d)
        pt('drag', str(x), str(y), '500', '380')
    pt('wait', '1800')
