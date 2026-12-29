// RS1: 결과 화면 모델(스탯 칸 8개·자세히 데이터) + 패인의 터질 확률 한 줄(운 vs 판단 임계값).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { resultStatCells, resultDetail } from '../../src/client/meta/model.js';
import { bustOddsLine, defeatCause, BUST_LUCK_MAX, BUST_RISK_MIN } from '../../src/client/battle/v2/turnlog.js';
import { summarizeEvents, createTurnLog } from '../../src/client/battle/turnlog.js';

const parts = { kills: 0, elites: 0, bosses: 0, floors: 0, hp: 0, gold: 0, jackpots: 0, heat: 0, time: 0 };
const sum = (stats, extra = {}) => ({ score: { parts, total: 0 }, floors: 3, timeSec: 125, stats: { tosses: 10, heads: 6, tails: 3, jackpots: 1, maxStreak: 2, busts: 1, ...stats }, relics: ['R1', 'R2'], pouch: ['A', 'A', 'B'], ...extra });

describe('RS1 결과 모델', () => {
  test('스탯 칸 8개: 앞·뒷면 개수와 최대 배율', () => {
    const c = resultStatCells(sum({ maxMult: 245 }));
    assert.equal(c.length, 8);
    assert.equal(c.find((x) => x.label === '앞·뒷면').value, '6·3');
    assert.equal(c.find((x) => x.label === '앞면률').value, '60%');
    assert.equal(c.find((x) => x.label === '최대 배율').value, '×2.45');
  });
  test('옛 세이브(키 없음)는 배율을 - 로, 상세는 빈 값·0', () => {
    const s = sum({});
    assert.equal(resultStatCells(s).find((x) => x.label === '최대 배율').value, '-');
    const d = resultDetail({ ...s, pouch: undefined, relics: undefined });
    assert.deepEqual([d.uses, d.pouch, d.relics, d.damage, d.block], [[], [], [], 0, 0]);
  });
  test('자세히: 사용 횟수 상위 N·동률 이름순·주머니 장수 묶음·유물 이름', () => {
    const names = { A: '가', B: '나', C: '다', D: '라' };
    const d = resultDetail(sum({ coinUses: { A: 1, B: 5, C: 5, D: 2 }, damageDealt: 70, blockGained: 12 }), (k, id) => (k === 'relic' ? `유물${id}` : names[id]), { top: 3 });
    assert.deepEqual(d.uses.map((u) => u.id), ['B', 'C', 'D']);
    assert.equal(d.usesMore, 1);
    assert.deepEqual(d.pouch.map((p) => [p.id, p.n]), [['A', 2], ['B', 1]]);
    assert.deepEqual(d.relics, ['유물R1', '유물R2']);
    assert.deepEqual([d.damage, d.block], [70, 12]);
  });
});

describe('RS1 패인: 그 토스는 n% 였다', () => {
  test('임계값: ≤25% 운 / ≥40% 판단 / 사이는 사실만', () => {
    assert.equal(BUST_LUCK_MAX, 25);
    assert.equal(BUST_RISK_MIN, 40);
    assert.equal(bustOddsLine(12).kind, 'luck');
    assert.equal(bustOddsLine(12).text, '그 토스는 터질 확률 12% 였어요. 드물게 걸린 거예요.');
    assert.equal(bustOddsLine(25).kind, 'luck');
    assert.equal(bustOddsLine(33).kind, 'mid');
    assert.equal(bustOddsLine(40).kind, 'risk');
    assert.equal(bustOddsLine(56).text, '터질 확률 56% 에서 한 번 더 던졌어요.');
    assert.equal(bustOddsLine(undefined), null);
    assert.equal(bustOddsLine(0), null);
  });
  test('턴 기록이 bustCheck 확률을 터짐에 붙이고, 터짐 패배 원인에 한 줄이 실린다', () => {
    const ev = [{ t: 'bustCheck', pBust: 56, bust: true }, { t: 'bust', lost: 3, selfDamage: 9 }];
    assert.equal(summarizeEvents(ev).bust.pBust, 56);
    assert.deepEqual(summarizeEvents([{ t: 'bust', lost: 1, selfDamage: 0 }]).bust, { lost: 1, selfDamage: 0 }); // v1: 키 없음
    const log = createTurnLog();
    log.feed(ev, 2);
    const cause = defeatCause(log);
    assert.equal(cause.headline, '터짐으로 쓰러졌어요');
    assert.equal(cause.odds.kind, 'risk');
  });
});
