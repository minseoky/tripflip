import fs from 'node:fs';
const f = 'tools/k7_parts.py';
let s = fs.readFileSync(f, 'utf8');
const rep = (a, b) => { if (!s.includes(a)) throw new Error('missing: ' + a.slice(0, 50)); s = s.replace(a, () => b); };
rep("    d = wait_card(q)\n    check('배드 트립 → 「배드 트립」 카드(연출 뒤)', d and d['id'] == 'bust', str(d and d['id']))\n    if d:",
    "    d = wait_card(q)\n    check('S1: 한 전투 1장 — 같은 전투의 배드 트립엔 카드가 더 뜨지 않는다', d is None, str(d and d['id']))\n    if d:");
rep("check('overSafe·bust 가 본 기록에 있다', seen.get('overSafe') and seen.get('bust'))", "check('overSafe 가 본 기록에 있다(bust 는 상한으로 미표시)', seen.get('overSafe') and not seen.get('bust'))");
rep("json.loads(after).get('bust') is True and json.loads(after).get('overSafe') is True", "json.loads(after).get('overSafe') is True");
rep("check('용어 사전에 본 개념이 남아 있다', 'bust' in gl and 'overSafe' in gl, str(len(gl)))", "check('용어 사전에 본 개념이 남아 있다', 'overSafe' in gl, str(len(gl)))");
rep("check('용어 사전: 본 개념 5개는 이름, 나머지는 ???', sum(1 for e in gl if e['seen']) == 5 and all(e['name'] == '???' for e in gl if not e['seen']))", "check('용어 사전: 본 개념 5개는 밝게, 나머지도 이름은 보이고(회색) 본문만 잠김(S1)', sum(1 for e in gl if e['seen']) == 5 and all(e['name'] != '???' and '아직' in e['title'] for e in gl if not e['seen']))");
fs.writeFileSync(f, s);
