"""FX25: tempo_audit 결과 JSON 두 개를 비교표(마크다운)로 출력. usage: python3 tools/tempo_table.py before after [out.md]"""
import json
import sys

a = json.load(open(f'out/fx25/tempo_{sys.argv[1]}.json'))
b = json.load(open(f'out/fx25/tempo_{sys.argv[2]}.json'))


def s(v):
    return sum(v) if v else 0


def row(name, k):
    x = a['cases'][name]
    y = b['cases'][name]
    return f'| {name} | {x["tosses"]}/{y["tosses"]} | {x[k]} | {y[k]} | {(y[k] - x[k]) / max(1, x[k]) * 100:+.0f}% |'


lines = ['| 지표 | 전 | 후 | 변화 |', '|---|---|---|---|']
la, lb = a['agg']['lock']['mean'], b['agg']['lock']['mean']
lines.append(f'| 일반 토스 입력 불가(평균) | {la} 틱 = {la / 60:.2f}s | {lb} 틱 = {lb / 60:.2f}s | {(lb - la) / la * 100:+.0f}% |')
la, lb = a['agg']['lock']['max'], b['agg']['lock']['max']
lines.append(f'| 입력 불가 최대 | {la} 틱 | {lb} 틱 | |')
for key, nm in (('cashLock', '마지막 토스 → 정산 가능'), ('settle', '정산 → 적 턴 → 입력 복귀')):
    la, lb = a['agg'][key]['mean'], b['agg'][key]['mean']
    lines.append(f'| {nm}(평균) | {la} 틱 = {la / 60:.1f}s | {lb} 틱 = {lb / 60:.1f}s | {(lb - la) / la * 100:+.0f}% |')
ta, tb = a['tot']['fx'], b['tot']['fx']
lines.append(f'| 연출 합계(5전투) | {ta} 틱 = {ta / 60:.0f}s | {tb} 틱 = {tb / 60:.0f}s | {(tb - ta) / ta * 100:+.0f}% |')
pa, pb = ta / a['tot']['tosses'], tb / b['tot']['tosses']
lines.append(f'| 토스당 연출 | {pa:.0f} 틱 | {pb:.0f} 틱 | {(pb - pa) / pa * 100:+.0f}% |')
lines += ['', '| 전투 | 토스 전/후 | 연출 전(틱) | 연출 후(틱) | 변화 |', '|---|---|---|---|---|']
for name in a['cases']:
    if 'err' not in a['cases'][name] and name in b['cases']:
        lines.append(row(name, 'total'))
out = '\n'.join(lines)
print(out)
if len(sys.argv) > 3:
    open(sys.argv[3], 'w').write(out + '\n')
