p = 'docs/playtest/FIXES.md'
add = """
## CX1
- CX1 | 고침 | shared/save.js(`codex.events` 방문 ID 집합·`codex.evPick` 선택 번호 0~9, 선택 키라 옛 세이브·서버 호환, validate/merge/단조성/addCodex), runscreens/flow.js(eventStarted 방문 즉시·eventChoice 선택 기록), meta/model.js(`이벤트` 탭·`eventRecap`), scenes/codex.js(발견한 것만·총량/완성률/미발견 필터 비노출·확률 선택지는 성공/실패 둘 다 표기) | test/client/cx1_event_codex.test.js, 캡처 out/cx1/*.png(pc·touch), npm test(잔여 실패는 다른 작업의 데이터/린트 변경: 린트 error 26·ART1·FX32), v2_content_check·smoke_sw1·resume_audit 통과
- CX1 | 메모 | 데이터에 `hidden`/스토리 표지가 없어 별도 처리 없음 — 탭이 방문 목록만 만들므로 저주·미발견 이벤트는 방문 전 존재 자체가 안 드러남. 확률 선택지의 성공/실패는 기록하지 않음(1바이트 한도)
"""
with open(p, 'a', encoding='utf-8') as f:
    f.write(add)
p = 'docs/CLIENT_API.md'
s = open(p, encoding='utf-8').read()
a = 'state.codex({coins, relics, items, enemies, species})'
assert a in s
s = s.replace(a, 'state.codex({coins, relics, items, enemies, species, events, evPick})', 1)
s = s.replace('// 도감 합집합 추가', '// 도감 합집합 추가(events=방문 이벤트 ID, evPick={ID:선택번호})', 1)
open(p, 'w', encoding='utf-8').write(s)
