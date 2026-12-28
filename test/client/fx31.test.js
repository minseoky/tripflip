// FX31: 상태 풀이(statusExplainer)·코인 면 상태 부여 풀이·툴팁 줄 — 값은 spec(엔진 상수)과 같아야 한다.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { statusExplainer, grantExplainer, findGrants, afterTurn, STATUS_NAMES } from '../../src/client/keywords/status_explain.js';
import { statusTipLines, headsStatusLine } from '../../src/client/battle/v2/tips.js';
import { statusLineV2 } from '../../src/client/battle/v2/model.js';
import { statusGrantLines, unfoldLines } from '../../src/client/gfx/coinfaces.js';
import { carryHeat, DEFAULT_CONSTANTS_V2 as K } from '../../src/shared/v2/index.js';

const texts = (x) => x.text.join(' | ');

describe('statusExplainer', () => {
  test('축복 3겹: 지금 +30%p · 이 코인 60→90% · 턴 끝 2겹(+20%p) · 최대 6겹·5~95%', () => {
    const x = statusExplainer('blessed', 3, { coinBase: 60 });
    const t = texts(x);
    assert.match(t, /앞면 확률 \+30%p \(겹당 \+10%p\)/);
    assert.match(t, /이 코인 앞면 60% → 90%/);
    assert.match(t, /턴 끝에 2겹 → 다음 턴 \+20%p/);
    assert.match(t, /최대 6겹 · 확률 5~95% \| 전투가 끝나면 사라져요/);
    assert.equal(x.head, '축복 3');
  });
  test('축복 1겹은 턴이 끝나면 사라진다, 징크스는 부호 반대', () => {
    assert.match(texts(statusExplainer('blessed', 1)), /턴 끝에 사라져요/);
    const j = texts(statusExplainer('jinx', 2, { coinBase: 60 }));
    assert.match(j, /−20%p/);
    assert.match(j, /60% → 40%/);
    assert.match(j, /다음 턴 −10%p/);
  });
  test('확률은 5~95% 로 고정 — 축복 6겹 + 앞면 60% 는 95%', () => {
    const t = texts(statusExplainer('blessed', 6, { coinBase: 60 }));
    assert.match(t, /60% → 95%\(최대 95%\)/);
    assert.match(t, /이미 최대 6겹/);
    assert.match(texts(statusExplainer('jinx', 6, { coinBase: 20 })), /20% → 5%\(최소 5%\)/);
  });
  test('약화·취약: 겹과 무관한 배수 + 정산 20 예시, 플레이어는 내 턴 끝·적은 행동한 뒤 감소', () => {
    assert.match(texts(statusExplainer('weak', 3)), /×0\.75 \| 예: 정산 20 → 15 \| 턴 끝에 2겹으로/);
    assert.match(texts(statusExplainer('vulnerable', 1, { side: 'enemy' })), /×1\.5 \| 예: 공격 20 → 30 \| 이 적 행동 뒤 사라져요/);
    assert.equal(statusExplainer('weak', 1).lines.find((l) => l.kind === 'example').text, statusExplainer('weak', 9).lines.find((l) => l.kind === 'example').text, '겹이 많아도 같다');
  });
  test('용해: 다음 턴 시작 −n(방어 무시) 후 줄어든다, 총합', () => {
    assert.match(texts(statusExplainer('melt', 3)), /다음 턴 시작에 체력 −3\(방어 무시\) \| 그 뒤 −2, −1 \(끝까지 가면 총 −6\)/);
    assert.match(texts(statusExplainer('melt', 1)), /그 뒤 사라져요/);
    assert.match(texts(statusExplainer('melt', 2, { side: 'enemy' })), /이 적의 다음 행동 전에 체력 −2/);
  });
  test('불씨: 이번 턴엔 이미 반영 · 턴 끝 −1 · 지금 정산하면 다음 시작 열기(잔열 규칙 반영)', () => {
    const x = statusExplainer('ember', 2, { heat: 6, carryHeat: (h, e) => carryHeat(h, e, K) });
    const t = texts(x);
    assert.match(t, /이번 턴 열기에 이미 \+2 반영/);
    assert.match(t, /턴 끝에 1겹 → 다음 턴 열기 \+1 \| 지금 정산: 다음 턴 열기 4로 시작/); // 6−3 + 1
    assert.match(texts(statusExplainer('ember', 1)), /턴 끝에 사라져 다음 턴엔 안 더해져요/);
  });
  test('힘·가시: 줄지 않는다, 수치 의미', () => {
    assert.match(texts(statusExplainer('strength', 2)), /피해 \+2 \| 예: 코인 피해 6 → 8 \| 줄지 않아요/);
    assert.match(texts(statusExplainer('spikes', 3)), /3 피해 \| 예: 3번 맞으면 9 피해/);
  });
  test('afterTurn 은 엔진 PLAYER_DECAY/ENEMY_DECAY 규칙과 같다', () => {
    assert.equal(afterTurn('blessed', 3), 2);
    assert.equal(afterTurn('strength', 3), 3);
    assert.equal(afterTurn('spikes', 3), 3);
    assert.equal(afterTurn('weak', 2, 'enemy'), 1);
    assert.equal(afterTurn('jinx', 1), 0);
  });
  test('8종 모두 풀이가 있고 모르는 키는 null', () => {
    for (const k of Object.keys(STATUS_NAMES)) assert.ok(statusExplainer(k, 2).text.length >= 3, k);
    assert.equal(statusExplainer('hex', 1), null);
  });
});

describe('코인 면 상태 부여 풀이', () => {
  test('grantExplainer: 앞면 확률 +20%p(이번 턴 끝에 줄어요) · 적 약화', () => {
    assert.equal(grantExplainer('blessed', 2), '앞면 확률 +20%p(내 턴이 끝날 때마다 1겹 줄어요)');
    assert.equal(grantExplainer('jinx', 1), '앞면 확률 −10%p(내 턴이 끝날 때마다 1겹 줄어요)');
    assert.match(grantExplainer('weak', 1, 'enemy'), /적이 주는 피해 ×0\.75/);
    assert.match(grantExplainer('melt', 4, 'enemy'), /적의 턴 시작마다 체력 −4/);
  });
  test('findGrants: "축복 1 · 적 약화 2 · 모든 적 용해 4 · 힘 1" 의 대상 구분', () => {
    const g = findGrants('🔥1 축복 1 · 적 약화 2 · 모든 적 용해 4 · 힘 1');
    assert.deepEqual(g.map((x) => [x.key, x.n, x.who]), [['blessed', 1, 'self'], ['weak', 2, 'enemy'], ['melt', 4, 'enemy'], ['strength', 1, 'self']]);
    assert.deepEqual(findGrants('징크스 제거 · 방어 3'), []);
  });
  test('statusGrantLines / unfoldLines: 면 문구의 상태 부여가 풀려서 나온다', () => {
    const view = { id: 'GLM_wish_bell', name: '소원 종', rarity: 'common', heads: 50, jackpot: 2, faces: { H: { heat: 0, text: '축복 1 · 방어 6' }, T: { heat: 0, text: '축복 1 · 방어 5' } }, tags: [] };
    const lines = statusGrantLines(view);
    assert.deepEqual(lines, ['축복 1 = 앞면 확률 +10%p(내 턴이 끝날 때마다 1겹 줄어요)'], '두 면이 같으면 한 번만');
    const diff = { ...view, faces: { H: { heat: 0, text: '축복 2 · 방어 6' }, T: { heat: 0, text: '적 약화 1' } } };
    assert.deepEqual(statusGrantLines(diff), ['앞면 효과 · 축복 2 = 앞면 확률 +20%p(내 턴이 끝날 때마다 1겹 줄어요)', '뒷면 효과 · 약화 1 = 적이 주는 피해 ×0.75(적이 행동할 때마다 1겹 줄어요)']);
    assert.ok(unfoldLines(view).some((l) => l.startsWith('축복 1 =')));
    const none = { ...view, faces: { H: { heat: 0, text: '피해 6' }, T: { heat: 0, text: '방어 4' } } };
    assert.deepEqual(statusGrantLines(none), []);
  });
});

describe('툴팁 줄', () => {
  const coin = { inst: 7, id: 'BAS_jab' };
  const mkV = (statuses, sel = null) => ({
    content: { constants: K },
    disp: { player: { heat: 5, statuses }, hand: [coin] },
    viewOf: () => ({ heads: 60, merged: false }),
    real: { modifiers: { headsBonus: 0 } },
    selInst: sel,
  });
  test('상태 아이콘 호버: 제목 + 풀이 줄, 고른 코인이 있으면 "이 코인 60% → 90%"', () => {
    const noSel = statusTipLines(mkV({ blessed: 3 }), 'blessed', 3).map((l) => l.text).join('\n');
    assert.match(noSel, /^축복 3/);
    assert.doesNotMatch(noSel, /이 코인/);
    const sel = statusTipLines(mkV({ blessed: 3 }, 7), 'blessed', 3).map((l) => l.text).join('\n');
    assert.match(sel, /이 코인 앞면 60% → 90%/);
  });
  test('적 소유 상태 아이콘은 적 기준(이 적 행동 뒤 감소)', () => {
    const l = statusTipLines(mkV({}), 'weak', 2, 'enemy').map((x) => x.text).join('\n');
    assert.match(l, /이 적 행동 뒤 1겹으로/);
    assert.doesNotMatch(l, /이 코인/);
  });
  test('손 코인 호버 한 줄: 축복 3겹 → 60% → 90%, 상태 없으면 null', () => {
    assert.equal(headsStatusLine(mkV({ blessed: 3 }), coin), '축복 3겹: 앞면 60% → 90%');
    assert.equal(headsStatusLine(mkV({ blessed: 1, jinx: 3 }), coin), '축복 1겹·징크스 3겹: 앞면 60% → 40%');
    assert.equal(headsStatusLine(mkV({}), coin), null);
  });
  test('적 상태 한 줄은 적 기준(행동한 뒤 감소)', () => {
    assert.match(statusLineV2('weak', 2, 'enemy'), /^약화 2: 주는 피해·얻는 방어 ×0\.75 · 이 적 행동 뒤 1겹으로$/);
    assert.match(statusLineV2('melt', 3, 'enemy'), /^용해 3: 이 적의 다음 행동 전에 체력 −3/);
    assert.match(statusLineV2('weak', 3), /3턴 남음/); // 플레이어 쪽(FX29a)은 그대로
  });
});
