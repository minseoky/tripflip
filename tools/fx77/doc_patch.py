"""FX77: docs/JACKPOT_AUDIT.md 갱신(멱등 아님 — 한 번만). 눌 코인 6행·원칙·§3.3·§5 를 고치고 §7 을 덧붙인다."""
import re

p = 'docs/JACKPOT_AUDIT.md'
s = open(p, encoding='utf8').read()
if '## 7. FX77' in s:
    raise SystemExit('이미 적용됨')

LINES = {
    'NUL_inverse_coin': ('FX77 눌 예외 — 징크스 유지', ''),
    'NUL_black_cat': ('FX77 눌 예외 — 징크스 유지', ''),
    'NUL_hush': ('FX77 눌 예외 — 징크스 유지', ''),
    'NUL_midnight': ('FX77 눌 예외 — 징크스 유지', ''),
    'NUL_shadow_tab': ('R3(저주 추가만) + FX77 눌 징크스 유지', '★ 잭팟: 징크스 2 · 피해 4+판의 저주×4'),
    'NUL_puppet': ('R1 + FX77 눌 징크스 유지', '★ 잭팟: 직전 코인이 뒷면이면 뒤집기 · 징크스 1 · 직전 코인 복제 · 피해 2'),
}
out = []
for l in s.split('\n'):
    m = re.match(r'\| (NUL_\w+) \|', l)
    if m and m.group(1) in LINES:
        cells = l.split(' | ')
        cells[5], last = LINES[m.group(1)]
        cells[-1] = f'{last} |' if last else ' |'
        l = ' | '.join(cells)
    out.append(l)
s = '\n'.join(out)

def sub(a, b):
    global s
    assert a in s, a
    s = s.replace(a, b, 1)

sub('| R3 대가 | **잭팟은 대가를 치르지 않는다** —', '| R3 대가 | **잭팟은 대가를 치르지 않는다(눌 코인의 징크스는 예외 — FX77, §7)** —')
sub('### 3.3 엔진 가드("잭팟 코인은 뒤집히지 않는다") — 채택 안 함', '### 3.3 엔진 가드("잭팟 코인은 뒤집히지 않는다") — FX76 에서는 채택 안 함 → **FX77 에서 채택**(§7)')
sub('- **엔진 가드**(§3.3): 다른 코인의', '- ~~**엔진 가드**(§3.3)~~ → FX77 에서 채택(§7). 당시 기록: 다른 코인의')
sub('- **뒷면 전략의 징크스**: 눌 코인', '- ~~**뒷면 전략의 징크스**~~ → FX77 에서 눌 예외로 확정(§7). 당시 기록: 눌 코인')

s = s.rstrip('\n') + '\n' + open('tools/fx77/doc_section7.md', encoding='utf8').read()
open(p, 'w', encoding='utf8').write(s)
print('ok')
