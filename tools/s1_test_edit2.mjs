import fs from 'node:fs';
let s;
const rep = (a, b) => { if (!s.includes(a)) throw new Error('missing: ' + a.slice(0, 50)); s = s.replace(a, () => b); };
const f = 'test/client/explain.test.js';
s = fs.readFileSync(f, 'utf8');
rep("CONCEPTS, CONCEPT_BY_ID, STATUS_KEYS, MAX_PER_BATTLE,", "CONCEPTS, CONCEPT_BY_ID, STATUS_KEYS, MAX_PER_BATTLE, AUTO_IDS,");
rep("assert.equal(MAX_PER_BATTLE, 3);", "assert.equal(MAX_PER_BATTLE, 1, 'S1: 전투당 1장');");
rep("assert.deepEqual(ids([{ t: 'cashoutStart', mult: 14 }]), []);\n    assert.deepEqual(ids([{ t: 'cashoutStart', mult: 15 }]), ['bigMult']);",
  "assert.deepEqual(ids([{ t: 'cashoutStart', mult: 14 }]), ['cashout']);\n    assert.deepEqual(ids([{ t: 'cashoutStart', mult: 15 }]), ['cashout', 'bigMult']);");
rep("assert.deepEqual(ids([{ t: 'intent', view: { vibe: false } }]), []);",
  "assert.deepEqual(ids([{ t: 'intent', view: { vibe: false, icon: 'attack' } }]), ['intent']);\n    assert.deepEqual(ids([{ t: 'intent', view: { vibe: false, hidden: true, icon: 'unknown' } }]), [], '숨은 의도는 설명하지 않는다');");
rep("describe('대기열', () => {", `describe('S1: 자동 해설 4장', () => {
  test('자동으로 뜨는 개념은 안전선·배드 트립·정산·적 의도 4장뿐이고 전부 전투 개념이다', () => {
    assert.deepEqual([...AUTO_IDS].sort(), ['bust', 'cashout', 'intent', 'overSafe']);
    for (const id of AUTO_IDS) assert.equal(CONCEPT_BY_ID[id].group, 'battle', id);
  });
  test('자동 큐(autoOnly)는 그 4장만 받고, 나머지 개념(푸시·공명·상태이상…)은 사전에서만 본다', () => {
    const st = {};
    const q = createExplainQueue({ getSettings: () => st, max: MAX_PER_BATTLE, autoOnly: true });
    assert.equal(q.offer(['push', 'edge', 'streak', 'stWeak', 'flip', 'intent', 'cashout', 'bust']), 3);
    assert.equal(q.next().id, 'bust', '배드 트립이 먼저');
    assert.equal(q.next(), null, '한 전투 1장');
    assert.deepEqual(q.pending, []);
  });
  test('사전에는 자동이 아닌 개념도 그대로 남는다(도움말에서만)', () => {
    for (const id of ['push', 'edge', 'streak', 'luck', 'flip', 'clone', 'heal', 'draw', 'stWeak']) assert.ok(CONCEPT_BY_ID[id], id);
  });
});

describe('대기열', () => {`);
fs.writeFileSync(f, s);
