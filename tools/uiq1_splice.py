"""UIQ1 보조: 파일의 [start 마커, end 마커) 구간을 새 텍스트 파일 내용으로 바꾼다.  usage: python3 tools/uiq1_splice.py <file> <startMarker> <endMarker> <newTextFile>"""
import sys

path, a, b, new = sys.argv[1:5]
s = open(path).read()
i = s.index(a)
j = s.index(b, i)
open(path, 'w').write(s[:i] + open(new).read() + s[j:])
print('spliced', path, i, j)
