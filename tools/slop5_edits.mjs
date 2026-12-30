// SLOP5: slop4/edits.json 에 승인 2건(R0122·R0732)을 추가한다. 멱등.
import fs from 'node:fs';
const p = 'tools/slop4/edits.json';
const spec = JSON.parse(fs.readFileSync(p, 'utf8'));
const H = '플립사이드의 모든 확률을 쥔 존재. ';
const add = [
  { uid: 'R0122', old: '직원 배지. 직원은 덜 맞는다. 직원 할인은 없다. 오히려 비싸다.', new: '직원 배지. 직원은 덜 맞는다. 직원 할인은 없다.' },
  { uid: 'R0732', old: '플립사이드의 보관 창구를 혼자 맡은 관리자. 네 코인의 앞면 확률 50% 도 장부에서 빌린 값이다. 규정상 하우스는 항상 이긴다. 오늘까지는.', new: '플립사이드의 보관 창구를 혼자 맡은 관리자. 네 코인의 앞면 확률 50% 도 장부에서 빌린 값이다. 규정상 하우스는 항상 이긴다.' },
  { uid: 'R0732a', old: H + '네 코인의 앞면 확률 50% 도 하우스 장부에서 빌린 값이다. 하우스는 항상 이긴다. 오늘까지는.', new: H + '네 코인의 앞면 확률 50% 도 하우스 장부에서 빌린 값이다. 하우스는 항상 이긴다.' },
  { uid: 'R0732b', old: H + '코인을 조작하고 판돈을 회수하고, 잭팟을 보면 화를 낸다. 네 코인의 앞면 확률 50% 도 하우스 장부에서 빌린 값이다. 하우스는 항상 이긴다. 오늘까지는.', new: H + '코인을 조작하고 판돈을 회수하고, 잭팟을 보면 화를 낸다. 네 코인의 앞면 확률 50% 도 하우스 장부에서 빌린 값이다. 하우스는 항상 이긴다.' },
];
for (const a of add) if (!spec.edits.some((e) => e.uid === a.uid)) spec.edits.push(a);
fs.writeFileSync(p, JSON.stringify(spec, null, 1) + '\n');
