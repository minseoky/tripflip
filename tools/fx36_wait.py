"""FX36: 로그 파일에 문자열이 나타날 때까지(최대 N초) 기다린다. usage: python3 tools/fx36_wait.py <파일> <문자열> [초=540]"""
import sys
import time

path, needle = sys.argv[1], sys.argv[2]
limit = int(sys.argv[3]) if len(sys.argv) > 3 else 540
t0 = time.time()
while time.time() - t0 < limit:
    try:
        if needle in open(path, encoding='utf-8', errors='replace').read():
            print('found')
            sys.exit(0)
    except FileNotFoundError:
        pass
    time.sleep(5)
print('timeout')
