"""C1 보조: 정확히 한 번 나오는 문자열을 바꾼다(파일을 그 순간 다시 읽어 S1 의 동시 편집을 덮지 않게).
usage: python3 tools/c1_sub.py FILE  OLD  NEW   (줄바꿈은 인자에 실제 개행으로 넣는다 — 백슬래시 n 은 그대로 둔다)"""
import sys

path, old, new = sys.argv[1], sys.argv[2], sys.argv[3]
s = open(path, encoding='utf-8').read()
n = s.count(old)
if n != 1:
    print(f'ERR {path}: "{old[:60]}" appears {n} times')
    sys.exit(1)
open(path, 'w', encoding='utf-8').write(s.replace(old, new))
print('ok', path)
