"""INTRO2 마무리: 450 전수 결정성 검증 상태를 기록하고 verify_full 프레임 PNG 를 지운다(해시는 렌더 프로세스 메모리에서 비교하므로 PNG 불필요).
usage: python3 tools/intro3d/note_determinism.py"""
import glob, json, os

n = 0
for f in glob.glob('out/intro2/verify_full/*.png'):
    os.remove(f); n += 1
print('deleted', n)
res = None
if os.path.exists('out/intro2/determinism_full.json'):
    res = json.load(open('out/intro2/determinism_full.json')).get('determinism')
if res:
    note = f"450프레임 전수 재검증(최종 코드): 역순 {'동일' if res['reverse_order_same'] else '불일치'} · 새 프로세스 {'동일' if res['fresh_process_same'] else '불일치'}(`determinism_full.json`)."
else:
    note = ('450프레임 전수 재검증(최종 코드, `render.sh --frames 0-449 --verify --out out/intro2/verify_full`)은 호스트 부하(load ~24)로 '
            '이 기록 시점에 아직 진행 중 — 끝나면 `out/intro2/determinism_full.json` 에 결과가 남는다(프레임 PNG 는 해시 비교에 쓰이지 않아 미리 삭제). '
            '4회차 전수 검증은 역순 450/450 동일, 새 프로세스 단계만 컵 소스 수정 뒤 실행되어 컵이 보이는 프레임이 달랐다(코드가 바뀐 것 — 컵이 안 보이는 210–279 는 동일).')
m = json.load(open('out/intro2/metrics_final.json'))
m['determinism_full_450'] = res or {'status': 'in progress at report time', 'result_file': 'out/intro2/determinism_full.json',
                                    'r4_full_verify': {'reverse_order_same_450': True, 'fresh_process_mismatch_cause': 'props.js cup inner wall edited between passes'}}
json.dump(m, open('out/intro2/metrics_final.json', 'w'), indent=1, ensure_ascii=False)
p = 'out/intro2/review_round_5.md'; s = open(p).read()
s = s.replace('**역순 재렌더·새 프로세스 재렌더 바이트 동일**(`determinism.json`).', '**역순 재렌더·새 프로세스 재렌더 바이트 동일**(`determinism.json`). ' + note, 1)
open(p, 'w').write(s)
p = 'out/intro2/report.md'; s = open(p).read()
old = [l for l in s.splitlines() if l.startswith('- **결정성 전수 검증**')]
if old:
    s = s.replace(old[0], '- **결정성 전수 검증**: ' + note)
open(p, 'w').write(s)
p = 'docs/INTRO3D.md'; s = open(p).read()
s = s.replace('| 가드 | 관절 0 · 충돌 0 · 실루엣 14/14 · 좌우 테스트 27/27 |', '| 가드 | 관절 0 · 충돌 0 · 실루엣 14/14 · 좌우 테스트 27/27 |\n| 결정성 | 최종 코드 표본 14프레임 역순·새 프로세스 바이트 동일. ' + note + ' |', 1)
open(p, 'w').write(s)
print(note[:80])
