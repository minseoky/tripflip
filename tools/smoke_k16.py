"""K16(FX10) 스모크: UI 감사(범위·가림·겹침·필수 버튼) + 이어하기 일관성의 요약 실행. 위반·불일치 0 이어야 통과.
사용: bash tools/fx10_srv.sh start
      docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/smoke_k16.py [BASE]"""
import os
import subprocess
import sys

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8260'
ROOT = '/w' if os.path.isdir('/w') else os.path.abspath('.')


def run(name, args):
    p = subprocess.run([sys.executable, f'{ROOT}/tools/{args[0]}'] + args[1:], capture_output=True, text=True)
    tail = [ln for ln in p.stdout.splitlines() if ln.strip()][-1:]
    bad = [ln for ln in p.stdout.splitlines() if ln.startswith(('FAIL', 'DIFF', 'ERR'))]
    print(('PASS ' if p.returncode == 0 else 'FAIL ') + name + '  ' + (tail[0] if tail else ''))
    for ln in bad[:10]:
        print('   ' + ln)
    return p.returncode == 0


ok = run('ui_audit (1280x720·844x390·390x844, 이벤트 25종 × 선택·pick)', ['ui_audit.py', BASE, '--quick', '--res', '1280x720,844x390,390x844'])
ok = run('resume_audit (이어하기 복원 일관성)', ['resume_audit.py', BASE]) and ok
sys.exit(0 if ok else 1)
