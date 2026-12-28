// FX26 — 정보 위계(P2 중재자·하단 한 줄)·점진적 공개 스케줄·한 줄 힌트 큐·손패 위험 배지 정합·압축 표기 풀어쓰기.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createP2Arbiter, P2_ORDER, holdsP2, pickHintRow, visibleP2, tierOfLayer, P } from '../../src/client/gfx/infohier.js';
import { Z } from '../../src/client/gfx/zlayers.js';
import { createSchedule, validateSchedule, hintSeen, hintSeenPatch, triggersFromEvents, HINT_BITS } from '../../src/client/explain/schedule.js';
import { createHintQueue, seenPatchAll, HINT_LIFE, hintLine } from '../../src/client/battle/v2/hints.js';
import { badgeModel, handBadges, breakdownText, badgeSentence } from '../../src/client/battle/v2/bustbadge.js';
import { oddsBarModel } from '../../src/client/battle/v2/oddsbar.js';
import { gaugeTipLines } from '../../src/client/battle/v2/tips.js';
import { unfoldFace, unfoldLines, readRepeat, SYMBOL_GUIDE } from '../../src/client/gfx/coinfaces.js';
import { AUTO_COACH_KEYS, shouldCoach } from '../../src/client/tutorial/progress.js';
import { battleRun, loadRawV2, V2, useMeasure } from '../helpers/c1_v2.js';

const doc = JSON.parse(readFileSync(new URL('../../data/v2/concepts_schedule.json', import.meta.url), 'utf8'));
const kws = JSON.parse(readFileSync(new URL('../../data/v2/keywords.json', import.meta.url), 'utf8')).keywords;

describe('정보 위계: P2 중재자', () => {
  test('동시에 이기는 P2 는 1개 — 튜토리얼 > 해설 카드 > 원인 말풍선 > 툴팁 > 힌트', () => {
    assert.deepEqual([...P2_ORDER], ['tutorial', 'explain', 'cause', 'tooltip', 'hint']);
    const a = createP2Arbiter();
    for (const k of P2_ORDER) a.want(k);
    assert.equal(a.winner(), 'tutorial');
    assert.deepEqual(a.waiting(), ['explain', 'cause', 'tooltip', 'hint']);
    a.want('tutorial', false);
    assert.equal(a.winner(), 'explain');
    a.want('explain', false);
    assert.equal(a.winner(), 'cause');
    a.want('cause', false);
    assert.equal(a.winner(), 'tooltip');
    assert.equal(a.allowed('hint'), false);
    a.want('tooltip', false);
    assert.equal(a.allowed('hint'), true);
  });
  test('승자가 사라지면 기다리던 것이 올라온다(잃지 않는다) · 모르는 종류는 오류', () => {
    const a = createP2Arbiter();
    a.want('tooltip'); a.want('hint');
    assert.equal(a.winner(), 'tooltip');
    a.want('tooltip', false);
    assert.equal(a.winner(), 'hint');
    assert.throws(() => a.want('banner'));
  });
  test('연출 tier ≥ 3 이면 말풍선·툴팁·힌트는 보류, 튜토리얼·해설 카드는 유지', () => {
    assert.equal(holdsP2(2), false);
    assert.equal(holdsP2(3), true);
    assert.equal(holdsP2(4), true);
    const a = createP2Arbiter();
    a.hold(true);
    a.want('cause'); a.want('tooltip'); a.want('hint');
    assert.equal(a.winner(), null);
    a.want('explain');
    assert.equal(a.winner(), 'explain');
    a.hold(false);
    a.want('explain', false);
    assert.equal(a.winner(), 'cause');
  });
  test('하단 안내 줄은 1줄: 가장 중요한(prio 작은) 것, 같으면 최근', () => {
    assert.equal(pickHintRow([]), null);
    assert.equal(pickHintRow([{ text: 'a', prio: 3 }, { text: 'b', prio: 1 }, { text: 'c', prio: 5 }]).text, 'b');
    assert.equal(pickHintRow([{ text: 'a', prio: 2 }, { text: 'b', prio: 2 }]).text, 'b');
  });
  test('layerLog 에서 그려진 P2 만 센다 · 계층→단계 매핑은 zlayers 와 일치', () => {
    const log = [{ id: 'overlay', rect: { x: 0, y: 0, w: 1, h: 1 } }, { id: 'tooltip', rect: { x: 0, y: 0, w: 1, h: 1 } }, { id: 'hintLine', rect: null }, { id: 'explain', rect: { x: 1, y: 1, w: 2, h: 2 } }];
    assert.deepEqual(visibleP2(log), ['tooltip', 'explain']);
    assert.equal(tierOfLayer(Z.WORLD), P.P0);
    assert.equal(tierOfLayer(Z.HUD), P.P0);
    assert.equal(tierOfLayer(Z.BANNER), P.P1);
    assert.equal(tierOfLayer(Z.TOOLTIP), P.P2);
    assert.equal(tierOfLayer(Z.EXPLAIN_CARD), P.P2);
  });
});

describe('점진적 공개 스케줄', () => {
  const ids = kws.map((k) => k.id);
  test('개념 40개(키워드 36 + UI 4)가 한 번씩, 필드 검증 통과', () => {
    assert.equal(doc.concepts.length, 40);
    assert.deepEqual(validateSchedule(doc, ids), []);
    for (const c of doc.concepts) assert.ok(HINT_BITS.includes(c.id), `HINT_BITS 에 없음: ${c.id}`);
  });
  test('첫 전투에는 열기·터짐·정산·던지기(+기본 용어)만 핵심 — 나머지는 자동 노출 상한 1 이하', () => {
    const sc = createSchedule(doc);
    for (const id of ['heat', 'bust', 'cashout', 'toss']) assert.equal(sc.get(id).stage, 'core');
    for (const id of ['streak', 'melt', 'jackpot', 'flip', 'clone']) { assert.equal(sc.get(id).stage, 'occurrence'); assert.equal(sc.get(id).maxShows, 1); }
    assert.equal(sc.hiddenInFirstBattle('ui_next_goal', 0), true);
    assert.equal(sc.hiddenInFirstBattle('ui_next_goal', 1), false);
    assert.equal(sc.hiddenInFirstBattle('ui_streak_label', 0), true);
  });
  test('본 기록은 키 하나(비트마스크) — tutorialSeen 64개 한도를 먹지 않는다', () => {
    let s = {};
    for (const id of HINT_BITS) { const p = hintSeenPatch(s, id); s = { ...s, ...p }; }
    assert.equal(Object.keys(s.tutorialSeen).length, 1);
    for (const id of HINT_BITS) assert.equal(hintSeen(s, id), true, id);
    assert.equal(hintSeen({}, 'streak'), false);
    assert.equal(hintSeen(s, '없는개념'), false);
    const t = { tutorialSeen: { kwcoin: true, ...hintSeenPatch({}, 'jackpot').tutorialSeen } };
    assert.equal(hintSeen(t, 'jackpot'), true);
    assert.equal(hintSeen(t, 'streak'), false);
    assert.equal(hintSeenPatch(t, 'streak').tutorialSeen.kwcoin, true, '다른 기록을 지우지 않는다');
    const key = Object.keys(s.tutorialSeen)[0];
    assert.match(key, /^[A-Za-z][A-Za-z0-9]{0,23}$/, '세이브 키 규칙');
  });
  test('사건 → trigger: 잭팟·연속·상태·의도·뒤집기', () => {
    const evs = [{ t: 'jackpot' }, { t: 'streak', streakAt: 1 }, { t: 'streak', streakAt: 3 }, { t: 'status', status: 'melt', delta: 2, value: 2 }, { t: 'status', status: 'weak', delta: -1, value: 0 },
      { t: 'intent', instId: 'e1', view: { icon: 'defend', hidden: false } }, { t: 'intent', instId: 'e1', view: { icon: 'attack', hidden: false } }, { t: 'drawStop', reason: 'handFull' }, { t: 'drawStop', reason: 'empty' }, { t: 'flip' }];
    assert.deepEqual(triggersFromEvents(evs), ['jackpot', 'streak', 'status:melt', 'intent:defend', 'drawEmpty', 'flip']);
  });
  test('due: 안 본 것·상한>0 만 — 본 뒤에는 다시 나오지 않는다', () => {
    const sc = createSchedule(doc);
    assert.deepEqual(sc.due('streak', {}), ['streak', 'ui_streak_label'].filter((x) => sc.get(x).maxShows > 0 && sc.get(x).trigger === 'streak'));
    assert.deepEqual(sc.due('streak', hintSeenPatch({}, 'streak')).includes('streak'), false);
    assert.deepEqual(sc.due('battleStart', {}), [], '핵심 개념은 자동 힌트가 없다');
    assert.deepEqual(sc.due('jackpot', {}, new Set(['jackpot'])), []);
  });
});

describe('한 줄 힌트 큐', () => {
  const sc = createSchedule(doc);
  const mk = (over = {}) => {
    const seen = [];
    const q = createHintQueue({ schedule: sc, getSettings: () => ({}), kwOf: (id) => kws.find((k) => k.id === id), onSeen: (ids) => seen.push(ids), ...over });
    return { q, seen };
  };
  test('사건 → 한 줄 문구(키워드 이름·요약), 처음 그려진 순간에 기록, 수명이 끝나면 사라진다', () => {
    const { q, seen } = mk();
    assert.equal(q.offer([{ t: 'jackpot' }]), 1);
    assert.equal(q.head().text, hintLine(kws.find((k) => k.id === 'jackpot')));
    assert.match(q.head().text, /^「잭팟」 /);
    for (let i = 0; i < HINT_LIFE - 1; i++) assert.equal(q.shown(), null);
    assert.deepEqual(seen, [['jackpot']], '기록은 처음 한 번');
    assert.equal(q.shown().id, 'jackpot');
    assert.equal(q.head(), null);
  });
  test('같은 사건을 또 받아도 큐에 다시 들어가지 않는다(이후 재노출 금지) · 큐 상한 2', () => {
    const { q } = mk();
    q.offer([{ t: 'jackpot' }]);
    assert.equal(q.offer([{ t: 'jackpot' }]), 0);
    assert.equal(q.offer([{ t: 'flip' }, { t: 'clone' }, { t: 'streak', streakAt: 2 }]), 1, '상한 2 까지만');
    assert.equal(q.size(), 2);
  });
  test('이미 본 개념·꺼진 상태에서는 아무것도 안 올린다', () => {
    const { q } = mk({ getSettings: () => hintSeenPatch({}, 'jackpot') });
    assert.equal(q.offer([{ t: 'jackpot' }]), 0);
    const off = mk({ enabled: () => false });
    assert.equal(off.q.offer([{ t: 'jackpot' }]), 0);
  });
  test('연속 힌트는 연속 표시(UI 개념)도 함께 "봄" 으로 기록한다', () => {
    const { q, seen } = mk();
    q.offer([{ t: 'streak', streakAt: 2 }]);
    q.shown();
    assert.deepEqual(seen[0], ['streak', 'ui_streak_label']);
    const p = seenPatchAll({}, seen[0]);
    assert.equal(hintSeen(p, 'streak') && hintSeen(p, 'ui_streak_label'), true);
  });
});

describe('손패 위험 배지 = 던지기 직전 막대 = 엔진 드라이런', () => {
  useMeasure((ch) => (/[가-힯]/.test(ch) ? 10 : 5));
  test('손패 모든 코인 × 열기 0~10 × 종족: 배지 == 막대 합계 == tossOdds.bustTotal(= 면별 합산)', () => {
    let checked = 0;
    for (const sp of loadRawV2().species.species.map((s) => s.id)) {
      for (const seed of [3, 7]) {
        const { content, battle } = battleRun({ species: sp, seed });
        for (let heat = 0; heat <= 10; heat++) {
          const b = { ...battle, player: { ...battle.player, heat } };
          const oddsOf = (inst) => V2.tossOdds(content, b, { inst });
          const badges = handBadges(b.hand.map((c) => c.inst), oddsOf);
          for (const c of b.hand) {
            const od = oddsOf(c.inst);
            if (!od) { assert.equal(badges.has(c.inst), false); continue; }
            const bar = oddsBarModel(od, content.coinView(c)).total;
            const sum = ['H', 'T', 'J'].filter((f) => od.faces[f]).reduce((a, f) => a + od.odds[f] * od.bustByFace[f], 0);
            const bd = badges.get(c.inst);
            assert.equal(bd.pct, bar.pct, `${sp} ${c.id} 열기 ${heat}: 배지 ≠ 막대`);
            assert.equal(bd.pct, od.bustTotal, `${sp} ${c.id} 열기 ${heat}: 배지 ≠ 드라이런`);
            assert.equal(bd.pct, Math.round(sum / 10000), `${sp} ${c.id} 열기 ${heat}: 면별 합산 ≠ 배지`);
            checked++;
          }
        }
      }
    }
    assert.ok(checked > 300, `검증한 코인 수 ${checked}`);
  });
  test('안전·보통·위험 구분: 최소는 안전, 최대는 위험, 전부 같으면 모두 보통', () => {
    const od = (pct, by) => ({ bustTotal: pct, uncertain: false, bustByFace: by });
    const m = handBadges(['a', 'b', 'c'], (i) => ({ a: od(0, { H: 0, T: 0 }), b: od(4, { H: 5, T: 2 }), c: od(20, { H: 30, T: 5 }) })[i]);
    assert.deepEqual([...m.values()].map((x) => x.kind), ['safe', 'mid', 'risk']);
    const same = handBadges(['a', 'b'], () => od(4, { H: 4, T: 4 }));
    assert.deepEqual([...same.values()].map((x) => x.kind), ['mid', 'mid']);
    assert.equal(handBadges(['a'], () => od(9, { H: 9, T: 9 })).get('a').kind, 'mid');
    assert.equal(handBadges(['a'], () => null).size, 0);
  });
  test('호버 분해 문구: "앞면이면 N% · 뒷면이면 M%" + "이 코인을 던지면 터질 확률 N%"', () => {
    const b = badgeModel({ bustTotal: 4, uncertain: false, bustByFace: { H: 5, T: 2, J: 0 } });
    assert.equal(breakdownText(b), '앞면이면 5% · 뒷면이면 2%');
    assert.equal(badgeSentence(b), '이 코인을 던지면 터질 확률 4%');
    assert.equal(badgeSentence({ ...b, approx: true }), '이 코인을 던지면 터질 확률 약 4%');
  });
  test('열기 게이지 툴팁: 한 칸 더 오르면 터짐 변화 한 줄', () => {
    const lines = gaugeTipLines({ heat: 3, row: { bust: 12, mult: 170 }, nextRow: { bust: 20, mult: 190 }, carryNext: 1 });
    assert.ok(lines.some((l) => l.text === '한 칸 더 오르면 터질 확률 12% → 20%'));
    assert.ok(!gaugeTipLines({ heat: 10, row: { bust: 95, mult: 330 }, carryNext: 5 }).some((l) => /한 칸 더/.test(l.text)), '열기 10 은 더 오르지 않는다');
  });
});

describe('압축 표기 풀어쓰기', () => {
  const view = (h, t) => ({ faces: { H: { heat: 2, text: h }, T: { heat: 0, text: t } }, heads: 55, jackpot: 2, type: 'gamble' });
  test('앞면(해)·뒷면(달) 한 줄씩: 열기 접두와 N×M 을 구조로', () => {
    assert.equal(unfoldFace(view('🔥2 피해 6', '방어 4'), 'H'), '앞면(해): 열기 +2, 피해 6');
    assert.equal(unfoldFace(view('🔥2 피해 6', '방어 4'), 'T'), '뒷면(달): 방어 4');
    assert.equal(unfoldFace(view('🔥3 피해 4×3', '방어 4'), 'H'), '앞면(해): 열기 +3, 피해 4씩 3번');
    assert.equal(unfoldFace(view('🔥1 방어 2 · 축복 1', '방어 4'), 'H'), '앞면(해): 열기 +1, 방어 2, 축복 1');
  });
  test('풀어쓸 게 없는 코인(불꽃·N×M 없음)은 줄을 더하지 않는다', () => {
    assert.deepEqual(unfoldLines(view('피해 6', '방어 4')), []);
    assert.equal(unfoldLines(view('🔥2 피해 6', '방어 4')).length, 2);
    assert.equal(unfoldLines(view('피해 3×2', '방어 4')).length, 2);
  });
  test('화면용 면 문구: "피해 4×3" 은 "4×3회" — 양×횟수', () => {
    assert.equal(readRepeat('🔥3 피해 4×3'), '🔥3 피해 4×3회');
    assert.equal(readRepeat('피해 2+앞면 수×3'), '피해 2+앞면 수×3', '배율 곱은 건드리지 않는다');
    assert.equal(SYMBOL_GUIDE.length, 5);
  });
  test('실제 코인 전수: 풀어쓰기가 비어 있지 않고 길이 24자+열기 접두를 넘지 않는다', () => {
    const { content } = battleRun();
    let n = 0;
    for (const c of loadRawV2().coins.coins) {
      const v = content.coinView({ id: c.id, up: { H: 0, T: 0 }, merged: false });
      for (const l of unfoldLines(v)) { assert.ok(l.length > 6 && l.length <= 60, `${c.id}: ${l}`); n++; }
    }
    assert.ok(n > 20, `풀어쓴 줄 수 ${n}`);
  });
});

describe('첫 방문 안내 삭제', () => {
  test('런 화면 첫 방문 자동 카드는 0장 — 지도·보상·상점·휴식·이벤트 코치 카드 삭제(TXT1c)', () => {
    assert.deepEqual([...AUTO_COACH_KEYS], []);
    assert.equal(shouldCoach({}, 'map'), false, '코치 카드가 없으니 해설 대상도 없다');
  });
});
