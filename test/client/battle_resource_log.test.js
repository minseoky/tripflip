// K11 자원 기록·말풍선 레이아웃·툴팁 문구·해설 동적 문구(순수 모듈).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { loadRealContent, hasRealContent } from '../helpers/content_loader.js';
import {
  createResState, recordChange, recentLines, pushBubble, tickResState, highlightCause, streakNote, layoutBubbles, fitText,
  BUBBLE_TICKS, BUBBLE_ANCHOR, BUBBLE_H, MAX_STACK, STACK_MAX, resLabelRect,
} from '../../src/client/battle/resource_log.js';
import { resonanceTiers, resonanceLines, mojoLines, resourceSources, baseMojo } from '../../src/client/battle/res_tips.js';
import { conceptsFromEvents } from '../../src/client/explain/detect.js';
import { CONCEPT_BY_ID, conceptWithInfo, sentencesOf } from '../../src/client/explain/concepts.js';
import { createExplainQueue } from '../../src/client/explain/logic.js';
import { createBattle } from '../../src/shared/battle.js';

const real = hasRealContent();
const measure = (s) => [...String(s)].reduce((a, ch) => a + (ch.charCodeAt(0) > 0x2000 ? 11 : 6), 0);
const RES = { kind: 'resonance', label: '공명 ×4', ref: 'k1' };
const TURN = { kind: 'turn', label: '턴 시작 충전', ref: null };
const COLORS = { head: 'h', text: 't', on: 'on', off: 'off', dim: 'd', src: 's' };

describe('resource_log — 기록·말풍선', () => {
  test('recentLines: 최근 3건을 새것 먼저, 원인 포함', () => {
    const R = createResState();
    recordChange(R, 'mojo', 3, TURN, 1);
    recordChange(R, 'mojo', -1, { kind: 'toss', label: '코인 던지기' }, 1);
    recordChange(R, 'mojo', 1, RES, 1);
    recordChange(R, 'mojo', -1, { kind: 'toss', label: '코인 던지기' }, 1);
    assert.deepEqual(recentLines(R, 'mojo', 3), ['−1 코인 던지기', '+1 공명 ×4', '−1 코인 던지기']);
    assert.deepEqual(recentLines(R, 'luck'), []);
  });

  test('같은 원인의 연속 증가는 한 줄로 합친다(턴 시작 +3 한 번)', () => {
    const R = createResState();
    recordChange(R, 'mojo', 1, RES, 2);
    recordChange(R, 'mojo', 1, RES, 2);
    assert.deepEqual(recentLines(R, 'mojo', 3), ['+2 공명 ×4']);
  });

  test('말풍선: 증가만, 원인 불명은 없음, 같은 문구는 합치고, 자원당 최대 2개, 70틱 뒤 사라짐', () => {
    const R = createResState();
    assert.equal(pushBubble(R, 'mojo', RES, -1), null);
    assert.equal(pushBubble(R, 'mojo', { kind: 'unknown' }, 1), null);
    const b = pushBubble(R, 'mojo', RES, 1);
    assert.equal(b.text, '← 공명 ×4 보너스');
    pushBubble(R, 'mojo', RES, 1);
    assert.equal(R.bubbles.length, 1);
    assert.equal(R.bubbles[0].delta, 2);
    pushBubble(R, 'mojo', TURN, 3);
    pushBubble(R, 'mojo', { kind: 'coin', label: '코인 「별자리표」' }, 1);
    assert.equal(R.bubbles.filter((x) => x.res === 'mojo').length, MAX_STACK);
    for (let i = 0; i < BUBBLE_TICKS; i++) tickResState(R);
    assert.equal(R.bubbles.length, 0);
  });

  test('원인 코인·유물 하이라이트는 틱이 지나면 꺼진다', () => {
    const R = createResState();
    highlightCause(R, { kind: 'relic', ref: 'REL_x' }, 3);
    highlightCause(R, { kind: 'resonance', ref: 'k2' }, 3);
    assert.equal(R.hl.relic.REL_x, 3);
    assert.equal(R.hl.coin.k2, 3);
    for (let i = 0; i < 3; i++) tickResState(R);
    assert.deepEqual(R.hl, { relic: {}, coin: {} });
  });

  test('공명 보상 내역: 이벤트 수치를 그대로 한 줄로', () => {
    assert.equal(streakNote({ streakAt: 4, bonus: 2, draw: 1, mojo: 1, calls: 0 }).text, '이 코인 판돈 +2 · 코인 1장 뽑기 · 모조 +1');
    assert.equal(streakNote({ streakAt: 2, bonus: 3, draw: 0, mojo: 0, calls: 0 }).text, '이 코인 판돈 +3');
    assert.equal(streakNote({ streakAt: 2, bonus: 0, draw: 0, mojo: 0, calls: 0 }), null);
  });

  test('레이아웃: 모든 자원·최대 개수의 말풍선이 화면 안, 서로·고정 HUD 와 겹치지 않는다', () => {
    const R = createResState();
    const longs = [
      { kind: 'relic', label: '유물 「트리플 왕관」' }, { kind: 'coin', label: '코인 「아주아주 긴 이름의 코인」' }, RES, TURN, { kind: 'species', label: '종족 패시브 「지지」' },
    ];
    for (const res of ['mojo', 'luck', 'trip', 'calls']) for (const c of longs.slice(0, 3)) { const b = pushBubble(R, res, c, 1); b.t = 20; }
    const rects = layoutBubbles(R, measure);
    assert.equal(rects.length, Object.values(STACK_MAX).reduce((a, b) => a + b, 0));
    for (const r of rects) {
      assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= 640 && r.y + r.h <= 360, JSON.stringify(r));
      assert.ok(r.w <= BUBBLE_ANCHOR[r.b.res].maxW, `${r.b.res} 폭 ${r.w}`);
    }
    const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) assert.ok(!hit(rects[i], rects[j]), `${rects[i].b.res}/${rects[j].b.res}`);
    // 고정 HUD: 손패 띠(y≥292 & x≥120), 콜 버튼(48..80 × 292..336), 모조 구슬(6..32 × 289..329), 정보 줄(170..470 × 273..297), 테이블(150..358 × 140..236)
    const fixed = [{ x: 48, y: 292, w: 32, h: 44 }, { x: 6, y: 289, w: 28, h: 40 }, { x: 200, y: 273, w: 240, h: 24 }, { x: 150, y: 140, w: 208, h: 96 }, { x: 0, y: 52, w: 28, h: 116 }, { x: 2, y: 30, w: 50, h: 24 }, { x: 0, y: 168, w: 50, h: 36 }];
    for (const r of rects) for (const f of fixed) assert.ok(!hit(r, f), `${r.b.res} 말풍선이 고정 HUD ${JSON.stringify(f)} 와 겹침 ${JSON.stringify(r)}`);
  });

  test('reduceFx: 말풍선이 떠오르지 않는다(위치 고정)', () => {
    const R = createResState();
    pushBubble(R, 'mojo', RES, 1);
    const ys = [];
    for (let i = 0; i < 40; i++) { R.bubbles[0].t = i; ys.push(layoutBubbles(R, measure, { reduce: true })[0].y); }
    assert.equal(new Set(ys).size, 1);
    const ys2 = [];
    for (let i = 0; i < 40; i++) { R.bubbles[0].t = i; ys2.push(layoutBubbles(R, measure)[0].y); }
    assert.ok(new Set(ys2).size > 1);
  });

  test('fitText·resLabelRect', () => {
    assert.equal(fitText('가나다', 100, measure), '가나다');
    assert.ok(fitText('가나다라마바사아자차', 50, measure).endsWith('…'));
    const r = resLabelRect({ x: 100, y: 200 }, 4);
    assert.ok(r.w > 0 && r.h >= 12 && BUBBLE_H > 0);
  });
});

describe('res_tips — 툴팁 문구(실제 콘텐츠)', { skip: !real }, () => {
  const mk = async (o = {}) => {
    const content = await loadRealContent();
    const pouch = Array.from({ length: 8 }, (_, i) => ({ inst: `k${i + 1}`, id: 'BAS_jab', up: { H: 0, T: 0 }, merged: false }));
    const { state } = createBattle(content, { seed: 1, kind: 'normal', speciesId: null, player: { hp: 70, maxHp: 70 }, pouch, enemies: ['EN_slime_slot'], relics: [], items: [null, null, null], flags: [], ...o });
    return { content, state };
  };

  test('공명 단계표: constants·streakBonus 보정을 읽는다(트리플 왕관 없음 = +2, 핀 보정 유물 = +3)', async () => {
    const { content, state } = await mk();
    assert.deepEqual(resonanceTiers(content, state).map((t) => [t.n, t.text]), [[2, '이 코인 판돈 +2'], [3, '코인 1장 뽑기'], [4, '모조 +1'], [5, '콜 +1']]);
    const relic = content.listRelics().find((r) => r.modifiers && r.modifiers.streakBonus === 1);
    assert.ok(relic, 'streakBonus 유물');
    const b = await mk({ relics: [relic.id] });
    assert.equal(resonanceTiers(content, b.state)[0].text, '이 코인 판돈 +3');
  });

  test('공명 툴팁: 제목·단계 4줄·현재 단계까지 강조색', async () => {
    const { content, state } = await mk();
    const lines = resonanceLines(content, state, 3, COLORS);
    assert.equal(lines[0].text, '공명 ×3');
    const tiers = lines.filter((l) => /^×\d/.test(l.text));
    assert.equal(tiers.length, 4);
    assert.deepEqual(tiers.map((l) => l.color), ['on', 'on', 'off', 'off']);
    assert.match(lines[1].text, /체인/);
  });

  test('모조 툴팁: 제목 "모조 n/기본 m", 충전 요인(턴 시작·공명·종족·유물·코인), 최근 변화 3줄, 푸시 설명', async () => {
    const { content, state } = await mk({ speciesId: 'SP_zizi', relics: ['REL_triple_crown'] });
    const R = createResState();
    recordChange(R, 'mojo', 3, TURN, 1);
    recordChange(R, 'mojo', -1, { kind: 'toss', label: '코인 던지기' }, 1);
    recordChange(R, 'mojo', 1, RES, 1);
    const lines = mojoLines(content, state, R, 3, COLORS).map((l) => l.text);
    assert.equal(lines[0], `모조 3/기본 ${baseMojo(content, state)}`);
    assert.ok(lines.includes('모조는 이렇게 차요'));
    assert.ok(lines.some((l) => l.startsWith('턴 시작: 자동으로 기본')));
    assert.ok(lines.some((l) => l.startsWith('공명 ×4: 모조 +1')));
    assert.ok(lines.some((l) => l.includes('종족 「지지」')), '종족 패시브 나열');
    assert.ok(lines.some((l) => l.includes('유물 「트리플 왕관」')), '유물 나열');
    const i = lines.indexOf('최근 변화');
    assert.deepEqual(lines.slice(i + 1, i + 4), ['+1 공명 ×4', '−1 코인 던지기', '+3 턴 시작']);
    assert.ok(lines.some((l) => l.includes('푸시')));
  });

  test('자원 요인 탐색: 모조 콩 코인·모조 소다 소모품', async () => {
    const { content, state } = await mk({ pouch: [{ inst: 'k1', id: 'COM_mojo_bean', up: { H: 0, T: 0 }, merged: false }], items: ['ITM_mojo_soda', null, null] });
    const src = resourceSources(content, state, 'mojo').map((s) => s.who);
    assert.ok(src.includes('코인 「모조 콩」'));
    assert.ok(src.includes('소모품 「모조 소다」'));
  });
});

describe('해설 카드 — 원인 포함 문구', { skip: !real }, () => {
  test('mojoRefill: 턴 시작 충전·공명·코인 원인을 본문에 넣는다(2~3문장, ~야.)', () => {
    const c = CONCEPT_BY_ID.mojoRefill;
    assert.ok(c);
    for (const info of [{ kind: 'turn', label: '턴 시작 충전', delta: 3 }, { kind: 'resonance', label: '공명 ×4', delta: 1 }, { kind: 'coin', label: '코인 「모조 콩」', delta: 1 }, { kind: 'species', label: '종족 패시브 「지지」', delta: 1 }]) {
      const ss = sentencesOf(conceptWithInfo(c, info));
      assert.ok(ss.length >= 2 && ss.length <= 3);
      for (const s of ss) assert.match(s, /야\.$/, s);
    }
    assert.match(sentencesOf(conceptWithInfo(c, { kind: 'resonance', label: '공명 ×4', delta: 1 }))[1], /공명 ×4/);
    assert.match(sentencesOf(conceptWithInfo(c, { kind: 'coin', label: '코인 「모조 콩」', delta: 1 }))[1], /모조 콩/);
    assert.match(sentencesOf(conceptWithInfo(c, { kind: 'turn', label: '턴 시작 충전', delta: 3 }))[1], /턴이 시작/);
  });

  test('streak 해설은 이번 보상 내역을 넣는다(체인 병기)', () => {
    const c = conceptWithInfo(CONCEPT_BY_ID.streak, { n: 4, text: '이 코인 판돈 +2 · 모조 +1' });
    const ss = sentencesOf(c);
    assert.match(ss[1], /4번 이어져서\(체인\)/);
    assert.match(ss[2], /「이 코인 판돈 \+2 · 모조 \+1」/);
    for (const s of ss) assert.match(s, /야\.$/);
  });

  test('이벤트 → 개념: mojo 증가(원인 있음)는 mojoRefill + info, 감소·불명은 없음, streak 는 info.text', async () => {
    const content = await loadRealContent();
    const evs = [{ t: 'turnStart', side: 'player', turn: 1 }, { t: 'mojo', value: 3, delta: 3 }];
    const got = conceptsFromEvents(evs, { content });
    assert.deepEqual(got.map((x) => x.id), ['mojoRefill']);
    assert.equal(got[0].info.kind, 'turn');
    assert.deepEqual(conceptsFromEvents([{ t: 'mojo', value: 2, delta: -1 }], { content }), []);
    assert.deepEqual(conceptsFromEvents([{ t: 'mojo', value: 2, delta: 1 }], { content }), [], '원인을 모르면 해설하지 않는다');
    const s = conceptsFromEvents([{ t: 'streak', streakAt: 4, inst: 'k1', bonus: 2, draw: 1, mojo: 1, calls: 0 }], { content });
    assert.equal(s[0].info.text, '이 코인 판돈 +2 · 코인 1장 뽑기 · 모조 +1');
  });

  test('해설 큐가 info 를 운반한다', () => {
    const st = { tutorialSeen: {} };
    const q = createExplainQueue({ getSettings: () => st });
    q.offer([{ id: 'mojoRefill', at: null, info: { kind: 'turn', label: '턴 시작 충전', delta: 3 } }], 5);
    assert.deepEqual(q.next(), { id: 'mojoRefill', at: null, ts: 5, info: { kind: 'turn', label: '턴 시작 충전', delta: 3 } });
  });
});
