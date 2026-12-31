"""INTRO3E: 1500 f 정본(timeline_1500.json)의 목록 표(컷·flicker·의도 단계·의도 변화·오디오 큐·자막 훅·실루엣·홀드)를 마크다운으로.
schema.md §2.5 의 표는 이 출력을 그대로 붙인 것(수치 손편집 금지 — 바뀌면 다시 생성해 교체).
usage: python3 tools/intro3d/intro3e_tables.py [assets/intro3d/timeline_1500.json] > out/intro3/e/tables.md
"""
import json, sys

t = json.load(open(sys.argv[1] if len(sys.argv) > 1 else 'assets/intro3d/timeline_1500.json'))
out = []
P = out.append


def fr(x):
    f = x.get('frames') or [x.get('frame')]
    return f'{f[0]}' if len(f) == 1 else (f'{f[0]}–{f[-1]}' if f == list(range(f[0], f[-1] + 1)) else '·'.join(map(str, f)))


cut_of = lambda f: next((c['id'] for c in t['cutTable'] if c['start'] <= f <= c['end']), '영상 뒤')
P('**컷**(`cutTable`, 하드 컷 = `cutIn`):')
P('')
P('| 컷 | 프레임 | 길이 | 진입 | 샷 |')
P('|---|---|---|---|---|')
for c in t['cutTable']:
    shots = [s for s in t['shots'] if c['start'] <= s['start'] <= c['end']]
    sh = ' · '.join(f"{s['id']} {s['start']}–{s['end']}" + (' (점프컷)' if s.get('jump') else '') for s in shots)
    P(f"| {c['id']} | {c['start']}–{c['end']} | {c['end'] - c['start'] + 1} f | {'컷' if c['cutIn'] else '연속'} | {sh} |")
P('')
P(f"**의도된 flicker**({len(t['flicker'])}건, 지표 ①②③ 예외 — 프레임과 복귀 +1·+2):")
P('')
P('| 이름 | 컷 | 프레임 | 광원 배율 |')
P('|---|---|---|---|')
for e in t['flicker']:
    P(f"| `{e['name']}` | {cut_of(e['frames'][0])} | {fr(e)} | {' · '.join(map(str, e['gain']))} |")
P('')
P(f"**의도된 단계**(`intendedSteps`, {len(t['intendedSteps'])}건):")
P('')
P('| 이름 | 컷 | 프레임 | 내용 |')
P('|---|---|---|---|')
for s in t['intendedSteps']:
    extra = ', '.join(f'{k} {s[k]}' for k in ('grid', 'shadeSteps', 'globalHeight', 'bits') if k in s)
    note = s.get('note', '')
    P(f"| `{s['name']}` | {cut_of(s['frame'])} | {fr(s)} | {'; '.join(x for x in (extra, note) if x)} |")
P('')
P(f"**의도된 연속 변화**(`intendedChanges`, {len(t['intendedChanges'])}건 — `maxAbsDL` 이 있으면 구간 안 프레임당 |ΔL| ≤ 값, 없으면 한 방향일 때 ① 예외):")
P('')
P('| 이름 | 프레임 | maxAbsDL | 내용 |')
P('|---|---|---|---|')
for s in t['intendedChanges']:
    P(f"| `{s['name']}` | {s['frames'][0]}–{s['frames'][1]} | {s.get('maxAbsDL', '단조')} | {s.get('note', '')} |")
P('')
P(f"**오디오 큐 마커**(`audioCues`, {len(t['audioCues'])}개 — 이름만, 영상에 소리 없음):")
P('')
P('| 이름 | 프레임 | 컷 |')
P('|---|---|---|')
by = {}
for a in t['audioCues']:
    by.setdefault(a['name'], []).append(a['frame'])
for n, fs in sorted(by.items(), key=lambda kv: min(kv[1])):
    fs = sorted(fs)
    cs = sorted({cut_of(f) for f in fs}, key=lambda c: int(c[1:]))
    P(f"| `{n}` | {' · '.join(map(str, fs))}{f' (×{len(fs)})' if len(fs) > 3 else ''} | {'·'.join(cs)} |")
P('')
P('**자막 훅**(`textHooks` — 프레임·문구 키만. 글자는 영상에 굽지 않고 게임이 `flavor.json` 에서 읽어 얹음):')
P('')
P('| id | 프레임 | 문구 키 | 자리 |')
P('|---|---|---|---|')
for h in t['textHooks']:
    P(f"| {h['id']} | {h['from']}–{h['to'] if h['to'] is not None else '(영상 뒤 카드)'} | `{h['key']}` | {h.get('slot', '하단 1/3(논리 y 300–340, 21:9 안전 안)')} |")
P('')
P('**실루엣 검사**(`silhouetteChecks` + 정준 `silhouetteCanonical`(양손 × 손등/손바닥) + `silhouetteCanonicalExtra`):')
P('')
P('| 손 | 프레임 | 기대 | 봉지 | 이유 |')
P('|---|---|---|---|---|')
for c in t['silhouetteChecks']:
    exp = f"≤ {c['expectMax']}" if c.get('expectMax') is not None else (f"≥ {c['expect']}" if c['expect'] < 5 else f"{c['expect']}")
    P(f"| {c['hand']} | {' · '.join(map(str, c['frames']))} | {exp} | {'포함' if c.get('bag') else ''} | {c.get('why', '')} |")
for e in t['silhouetteCanonicalExtra']:
    exp = f"≤ {e['expectMax']}" if e.get('expectMax') is not None else e['expect']
    P(f"| R 정준 `{e['pose']}` {e['view']} | — | {exp} | {'포함' if e.get('bag') else ''} | 대조군(INTRO3A) |")
P('')
P(f"**홀드**(`holdFrames`, 바이트 동일): {' · '.join(map(str, t['holdFrames']))}")
print('\n'.join(out))
