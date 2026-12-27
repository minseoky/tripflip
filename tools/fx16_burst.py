"""FX16: pt 세션에서 N 번 연속 캡처(간격 ms). usage: python3 tools/fx16_burst.py N [gap_ms]"""
import json, subprocess, sys
n = int(sys.argv[1]); gap = sys.argv[2] if len(sys.argv) > 2 else '250'
for i in range(n):
    r = subprocess.run(['tools/pt.sh', 'fx16', 'shot'], capture_output=True, text=True).stdout.strip().splitlines()
    print(json.loads(r[-1])['shot'].split('/')[-1])
    subprocess.run(['tools/pt.sh', 'fx16', 'wait', gap], capture_output=True)
