// S1 Rules v2 1단계(용어·표시 단순화, 규칙 변경 없음): 판정 한 단어·호버 한 줄, 적 의도 한 단어, "던질 수 없음" 한 줄, 도움말 1화면(data/help.json), 도즈 숨김, 사전 회색 목록.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rollVerdict, rollDetailLine } from '../../src/client/battle/bust_text.js';
import { intentWord, intentNumber } from '../../src/client/battle/model.js';
import { cantTossLine } from '../../src/client/battle/cant_toss.js';
import { helpOf, HELP_FALLBACK } from '../../src/client/scenes/help.js';
import { challengeOpen, PASSIVE_ICON } from '../../src/client/scenes/speciesselect.js';
import { createExplain } from '../../src/client/explain/index.js';
import { CONCEPTS } from '../../src/client/explain/concepts.js';

describe('판정 표시(31/20 → 안전!/배드 트립!)', () => {
  test('결과는 한 단어, 원시 수치는 호버 한 줄에만', () => {
    assert.equal(rollVerdict(false), '안전!');
    assert.equal(rollVerdict(true), '배드 트립!');
    assert.doesNotMatch(rollVerdict(true) + rollVerdict(false), /\d/);
    assert.match(rollDetailLine({ r: 31, pBust: 20, bust: false }), /안전.*31.*20/);
    assert.match(rollDetailLine({ r: 7, pBust: 20, bust: true }), /배드 트립.*7.*20/);
    assert.equal(rollDetailLine(null), null);
  });
});

describe('적 의도: 아이콘 + 숫자 + 한 단어', () => {
  test('공격/방어/강화/방해/소환 한 단어, 숨은 의도는 단어 없음', () => {
    assert.equal(intentWord({ icon: 'attack', damage: 6, times: 1 }), '공격');
    assert.equal(intentWord({ icon: 'defend' }), '방어');
    assert.equal(intentWord({ icon: 'buff' }), '강화');
    assert.equal(intentWord({ icon: 'debuff' }), '방해');
    assert.equal(intentWord({ icon: 'vibe' }), '방해');
    assert.equal(intentWord({ icon: 'summon' }), '소환');
    assert.equal(intentWord({ icon: 'unknown', hidden: true }), '');
    assert.equal(intentWord(null), '');
    assert.equal(intentNumber({ icon: 'attack', damage: 6, times: 1 }), '6');
  });
});

describe('"던질 수 없음": 이유 + 해결 방법 한 줄', () => {
  test('모든 이유가 한 줄·해결 동사를 포함한다', () => {
    for (const r of ['noPush', 'tableFull', 'pendingChoice', 'noCalls', 'notInHand', 'battleOver', 'zzz']) {
      const s = cantTossLine(r);
      assert.ok(s && !s.includes('\n') && s.length <= 40, `${r}: ${s}`);
    }
    assert.match(cantTossLine('noPush'), /모조가 부족해요.*정산/);
    assert.match(cantTossLine('noPush', { noTrip: true }), /수도승 방석.*정산/);
    assert.match(cantTossLine('tableFull'), /정산/);
  });
});

describe('도움말 1화면 · 종족 선택 · 사전', () => {
  const help = JSON.parse(readFileSync(new URL('../../data/help.json', import.meta.url), 'utf8'));
  test('data/help.json 은 5문장, 아이콘이 있고 helpOf 가 그대로 돌려준다', () => {
    assert.equal(help.lines.length, 5);
    for (const l of help.lines) { assert.ok(l.icon && l.text.length > 10 && l.text.length <= 120); assert.doesNotMatch(l.text, /(합니다|이다\.$)/); }
    assert.equal(helpOf({ help }), help);
    assert.equal(helpOf({}), HELP_FALLBACK);
  });
  test('도전 모드(Trip Depth)는 진엔딩(스토리 승리 3회, DP1) 전에는 숨김, 종족 6 모두 패시브 아이콘', () => {
    assert.equal(challengeOpen({ story: { clears: { major: 2, challenge: 5 } } }), false);
    assert.equal(challengeOpen({ story: { clears: { major: 3, challenge: 0 } } }), true);
    assert.equal(Object.keys(PASSIVE_ICON).length, 6);
  });
  test('용어 사전: 못 만난 개념도 이름은 보이고(회색) 본문만 잠긴다', () => {
    const ex = createExplain({ state: { settings: { tutorialSeen: { bust: true } }, patchSettings() {} }, content: null, now: () => 0 });
    const list = ex.glossary();
    assert.equal(list.length, CONCEPTS.length);
    assert.ok(list.every((e) => e.name && e.name !== '???'));
    assert.equal(list.find((e) => e.id === 'bust').seen, true);
    const unseen = list.find((e) => e.id === 'push');
    assert.equal(unseen.seen, false);
    assert.match(unseen.title, /아직 만나지 못했어요/);
  });
});
