"""FX25: 파일이 생기거나 줄 수가 늘 때까지(또는 N초) 기다리는 헬퍼. usage: python3 tools/fx25_wait.py <초> [감시파일 문자열]
감시파일의 내용에 문자열이 나타나면 즉시 반환한다."""
import sys
import time

secs = float(sys.argv[1]) if len(sys.argv) > 1 else 60
path = sys.argv[2] if len(sys.argv) > 2 else None
needle = sys.argv[3] if len(sys.argv) > 3 else None
t0 = time.time()
while time.time() - t0 < secs:
    if path and needle:
        try:
            if needle in open(path, encoding='utf-8', errors='replace').read():
                break
        except FileNotFoundError:
            pass
    time.sleep(2)
print('waited', round(time.time() - t0))
