"""out/art1/probe_*.json 을 표로 모은다(ASSET_GAPS.md 의 전/후 표 재료). 사용: python3 tools/art1_probe_table.py"""
import glob
import json
import os

root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'out', 'art1')
print('| 측정 | 네트워크 | 준비(s) | 준비 시 요청 | 준비 시 MB | 종족 스프라이트 | 전체 완료(s) | 총 요청 | 총 MB |')
print('|---|---|---|---|---|---|---|---|---|')
for f in sorted(glob.glob(os.path.join(root, 'probe_*.json'))):
    d = json.load(open(f))
    print(f"| {d['tag']} | {d['net']} | {d['ready_s']} | {d['req_at_ready']} | {d['bytes_at_ready'] / 1e6:.2f} | {d['status_at_ready']['glim']} | {d['all_loaded_s']} | {d['requests_total']} | {d['bytes_total'] / 1e6:.2f} |")
