"""FX43 스모크: 도감 코인 상세 카드 위치(집게·따라쟁이 곰팡이 + 전 코인 × PC 1280·1366·터치 844) — codex_tip_audit.py 를 캡처와 함께 돌린다.
usage: bash tools/fx43_srv.sh start; docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/smoke_fx43.py [BASE]
결과 캡처: out/fx43/after_*_{집게,따라쟁이 곰팡이}.png"""
import runpy
import sys

sys.argv = [sys.argv[0], *[a for a in sys.argv[1:] if a.startswith('http')], '--shots', '--prefix=after']
runpy.run_path('/w/tools/codex_tip_audit.py', run_name='__main__')
