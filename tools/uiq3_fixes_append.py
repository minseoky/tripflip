"""UIQ3 진행 기록을 docs/playtest/FIXES.md 끝에 덧붙인다(동시 편집 충돌을 피하려고 append 만). 이미 있으면 건너뜀."""
p = 'docs/playtest/FIXES.md'
s = open(p, encoding='utf-8').read()
if '\n## UIQ3\n' in s:
    print('already')
    raise SystemExit
lines = open('out/uiq3/FIXES_UIQ3.md', encoding='utf-8').read()
with open(p, 'a', encoding='utf-8') as f:
    f.write('\n' + lines.rstrip('\n') + '\n')
print('appended')
