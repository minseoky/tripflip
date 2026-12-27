import fs from 'node:fs';
let s;
const rep = (a, b) => { if (!s.includes(a)) throw new Error('missing: ' + a.slice(0, 50)); s = s.replace(a, () => b); };
let f = 'test/client/story.test.js';
s = fs.readFileSync(f, 'utf8');
rep("test('tutorialSeen 64키 한도: 해설 개념 + 화면 해설 8 + 컷 키 9 가 한도 안에 든다', () => {\n  assert.ok(CONCEPTS.length + 8 + 2 + reps.length <= 64, `${CONCEPTS.length}+8+${2 + reps.length}`);",
  "test('tutorialSeen 64키 한도: 해설 개념(런 화면 5 포함) + 그 밖의 화면 해설 3 + 컷 키 9 가 한도 안에 든다', () => {\n  assert.ok(CONCEPTS.length + 3 + 2 + reps.length <= 64, `${CONCEPTS.length}+3+${2 + reps.length}`);");
fs.writeFileSync(f, s);
f = 'test/client/explain_dead_target.test.js';
s = fs.readFileSync(f, 'utf8');
rep("const q = createExplainQueue({ getSettings: () => ({}) });\n    q.offer([...conceptsFromEvents([{ t: 'block'", "const q = createExplainQueue({ getSettings: () => ({}), max: 3 });\n    q.offer([...conceptsFromEvents([{ t: 'block'");
fs.writeFileSync(f, s);
f = 'src/client/explain/concepts.js';
s = fs.readFileSync(f, 'utf8');
rep("tip: '트립이 높을수록 세게 들어가지만, 정산 전에 배드 트립이 나면 전부 사라져.'", "tip: '트립이 높을수록 세게 들어가지만, 정산하기 전에 배드 트립이 나면 전부 사라지는 게 규칙이야.'");
fs.writeFileSync(f, s);
