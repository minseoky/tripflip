import re, sys
t = open(sys.argv[1], encoding='utf8', errors='ignore').read()
for m in list(re.finditer(sys.argv[2], t, re.I))[:int(sys.argv[3]) if len(sys.argv) > 3 else 3]:
    print('...', t[max(0, m.start() - 150):m.end() + 250].replace('\n', ' '), '\n')
