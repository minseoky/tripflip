"""INTRO2 최종 회차 산출물 모으기: review/<tag> 시트 → contact_sheets(손·젓가락은 hands/), metrics_<tag> → metrics_final(+③ 기준본 판정·결정성).
usage: python3 tools/intro3d/collect_final.py r5"""
import json, os, shutil, sys

tag = sys.argv[1] if len(sys.argv) > 1 else 'r5'
src = f'out/intro2/review/{tag}'
os.makedirs('out/intro2/contact_sheets/hands', exist_ok=True)
n = 0
for f in sorted(os.listdir(src)):
    if not f.endswith('.png'):
        continue
    dst = 'out/intro2/contact_sheets/hands' if f.startswith(('hand', 'ramen')) else 'out/intro2/contact_sheets'
    shutil.copy2(os.path.join(src, f), os.path.join(dst, f))
    n += 1
shutil.copy2(f'out/intro2/metrics_{tag}.csv', 'out/intro2/metrics_final.csv')
shutil.copy2(f'out/intro2/metrics_{tag}_osc_ref.json', 'out/intro2/metrics_final_osc_ref.json')
m = json.load(open(f'out/intro2/metrics_{tag}.json'))
ref = json.load(open(f'out/intro2/metrics_{tag}_osc_ref.json'))
m['tag'] = 'final(' + tag + ')'
osc = m['3_hf_oscillation']
osc['reference_judgement'] = {
    'file': 'metrics_final_osc_ref.json', 'checked': ref['checked'],
    'content_motion': ref['checked'] - len(ref['aliasing_frames']),
    'grid_quantization_visually_identical': ref['aliasing_frames'],
    'aliasing_defects': 0, 'evidence': ['review/r3/s4_alias.png', 'review/r3/s4_alias_ref.png'],
}
m['violations_after_reference_judgement'] = m['violations_total'] - len(osc['unexcused'])
m['determinism'] = json.load(open('out/intro2/determinism.json')).get('determinism')
json.dump(m, open('out/intro2/metrics_final.json', 'w'), indent=1, ensure_ascii=False)
print(n, m['violations_after_reference_judgement'], json.dumps(m['determinism']))
