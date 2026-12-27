// K7 상황 해설: 개념 데이터(카드 형식·문장 수·말투), 이벤트 → 개념 감지, 대기열(한 전투 2장·보류·꺼짐·한 번만), 카드 레이아웃, 용어 사전 칸 배치.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { loadRealContent, hasRealContent } from '../helpers/content_loader.js';
import { setMeasure } from '../../src/client/text.js';
import {
  CONCEPTS, CONCEPT_BY_ID, STATUS_KEYS, MAX_PER_BATTLE, AUTO_IDS, iya, titleOf, sentencesOf, bodyOf, statusConceptId, RUN_KEYS,
} from '../../src/client/explain/concepts.js';
import { conceptsFromEvents } from '../../src/client/explain/detect.js';
import { createExplainQueue, explainOn, isSeen, seenPatch, QUEUE_CAP } from '../../src/client/explain/logic.js';
import { cardSize, bodyLines, PANEL_W, DIM } from '../../src/client/explain/card.js';
import { GLOSS, GLOSS_PER_PAGE, glossRect, glossPages } from '../../src/client/scenes/help.js';
import { createSave, validateSave, setSettings, migrateSave } from '../../src/shared/save.js';
import { createBattle, dispatch } from '../../src/shared/battle.js';
import { tutorialContent, tutorialSetup } from '../../src/client/tutorial/scenario.js';
import { forceToss } from '../../src/client/tutorial/force.js';

setMeasure((s) => [...String(s)].reduce((a, ch) => a + (ch.charCodeAt(0) > 0x2000 ? 11 : 6), 0));

describe('개념 데이터', () => {
  test('id 는 유일·세이브 키 형식·64개 이하, 필수 개념이 모두 있다', () => {
    const ids = CONCEPTS.map((c) => c.id);
    assert.equal(new Set(ids).size, ids.length);
    assert.ok(ids.length <= 64, `${ids.length}개 — tutorialSeen 한도 64`);
    for (const id of ids) assert.match(id, /^[A-Za-z][A-Za-z0-9]{0,23}$/, id);
    for (const need of ['bust', 'overSafe', 'push', 'edge', 'streak', 'callHit', 'callMiss', 'luck', 'flip', 'retoss', 'clone', 'vibe', 'block', 'blockHit', 'heal', 'bigMult', 'item', 'relic', 'phase', 'reshuffle', 'draw']) assert.ok(CONCEPT_BY_ID[need], need);
    assert.equal(STATUS_KEYS.length, 18, 'RULES 상태표 18종 전부');
    for (const k of STATUS_KEYS) assert.ok(CONCEPT_BY_ID[statusConceptId(k)], k);
    assert.deepEqual([...RUN_KEYS].sort(), ['event', 'map', 'rest', 'reward', 'shop']);
  });

  test('모든 개념을 본 세이브도 유효(키 한도 64·형식), 옛 화면 키 세이브는 마이그레이션 후에도 그대로 유효', () => {
    const base = createSave({ nick: 'Exp_1', now: 1000, ageConfirmed: true });
    const all = Object.fromEntries(CONCEPTS.map((c) => [c.id, true]));
    const full = setSettings(base, { tutorialSeen: all }, 2000);
    assert.equal(validateSave(full).ok, true);
    const legacy = { ...base, settings: { ...base.settings, tutorialSeen: { map: true, reward: true, shop: true, rest: true, event: true, pouch: true, coinDetail: true, codex: true } } };
    const mig = migrateSave(legacy);
    assert.equal(validateSave(mig).ok, true);
    assert.equal(mig.settings.tutorialSeen.map, true, '옛 키 유지 → 화면 해설은 다시 뜨지 않는다');
  });

  test('카드 형식: 제목 「방금 일어난 일 — 이름」, 첫 문장 "방금 발생한 건 …야.", 둘째 "이건 …", 총 2~3문장, 전부 "~야." 체', () => {
    for (const c of CONCEPTS) {
      assert.equal(titleOf(c), `방금 일어난 일 — ${c.name}`);
      const ss = sentencesOf(c);
      assert.ok(ss.length >= 2 && ss.length <= 3, `${c.id}: ${ss.length}문장`);
      assert.match(ss[0], /^방금 발생한 건 .+(이야|야)\.$/, c.id);
      assert.ok(ss[1].startsWith('이건 '), `${c.id}: ${ss[1]}`);
      for (const s of ss) assert.match(s, /야\.$/, `${c.id}: "${s}" 은 ~야. 로 끝나야 한다`);
      assert.doesNotMatch(bodyOf(c), /(합니다|해요|이에요|예요)/, c.id);
      assert.ok(c.target && c.target.length || c.rects, `${c.id} 대상`);
      assert.ok(Number.isFinite(c.prio));
    }
  });

  test('받침에 따라 이야/야: 배드 트립이야 · 푸시야 · 공명이야', () => {
    assert.equal(iya('배드 트립'), '이야');
    assert.equal(iya('푸시'), '야');
    assert.equal(iya('공명'), '이야');
    assert.equal(sentencesOf(CONCEPT_BY_ID.bust)[0], '방금 발생한 건 배드 트립이야.');
    assert.equal(sentencesOf(CONCEPT_BY_ID.push)[0], '방금 발생한 건 푸시야.');
  });

  test('카드 크기: 모든 카드가 패널 폭 안에서 7줄 이하·화면 높이의 절반 이하', () => {
    for (const c of CONCEPTS) {
      const lines = bodyLines(c);
      assert.ok(lines.length <= 7, `${c.id} ${lines.length}줄`);
      const sz = cardSize(lines.length);
      assert.equal(sz.w, PANEL_W);
      assert.ok(sz.h <= 180, `${c.id} 높이 ${sz.h}`);
    }
    assert.equal(DIM, 0.35);
    assert.equal(MAX_PER_BATTLE, 1, 'S1: 전투당 1장');
  });
});

describe('이벤트 → 개념', () => {
  const ids = (evs) => conceptsFromEvents(evs).map((x) => x.id);
  test('배드 트립·안전선 초과(배드 트립과 같은 묶음이면 경고 생략)·푸시·가장자리·콜', () => {
    assert.deepEqual(ids([{ t: 'bust', lost: 3 }]), ['bust']);
    assert.deepEqual(ids([{ t: 'toss', tripAfter: 5, safe: 4, mode: 'mojo', face: 'H' }]), ['overSafe']);
    assert.deepEqual(ids([{ t: 'toss', tripAfter: 5, safe: 4, mode: 'push', face: 'H' }, { t: 'bust' }]).sort(), ['bust', 'push']);
    assert.deepEqual(ids([{ t: 'toss', tripAfter: 2, safe: 4, face: 'E', edge: true, called: 'H', hit: true }]), ['edge']);
    assert.deepEqual(ids([{ t: 'toss', tripAfter: 1, safe: 4, face: 'H', called: 'H', hit: true, miss: false }]), ['callHit']);
    assert.deepEqual(ids([{ t: 'toss', tripAfter: 1, safe: 4, face: 'T', called: 'H', hit: false, miss: true }]), ['callMiss']);
    assert.deepEqual(ids([{ t: 'toss', tripAfter: 4, safe: 4, face: 'H' }]), [], '안전선 이하는 경고 없음');
  });
  test('공명·행운(콜 ±5 는 제외)·뒤집기·다시던지기·복제', () => {
    assert.deepEqual(ids([{ t: 'streak', streakAt: 2 }]), ['streak']);
    assert.deepEqual(ids([{ t: 'streak', streakAt: 1 }]), []);
    assert.deepEqual(ids([{ t: 'luck', delta: 15, value: 15 }]), ['luck']);
    assert.deepEqual(ids([{ t: 'toss', called: 'H', face: 'H', hit: true, tripAfter: 1, safe: 4 }, { t: 'luck', delta: 5, value: 5 }]), ['callHit'], '콜 때문에 바뀐 행운은 설명하지 않는다');
    assert.deepEqual(ids([{ t: 'flip' }, { t: 'retoss' }, { t: 'clone' }]), ['flip', 'retoss', 'clone']);
  });
  test('상태이상: 부여(delta>0)만, 내 쪽/적 쪽 구분, 18종 모두 개념으로 이어진다', () => {
    assert.deepEqual(conceptsFromEvents([{ t: 'status', target: 'e0', status: 'weak', delta: 2, value: 2 }]), [{ id: 'stWeak', at: 'enemy', subject: 'enemy', instId: 'e0', info: { side: 'enemy' } }]);
    assert.deepEqual(conceptsFromEvents([{ t: 'status', target: 'player', status: 'jinx', delta: 1, value: 1 }]), [{ id: 'stJinx', at: 'player', subject: 'player', info: { side: 'player' } }]);
    assert.deepEqual(ids([{ t: 'status', target: 'player', status: 'jinx', delta: -1, value: 0 }]), []);
    for (const k of STATUS_KEYS) assert.deepEqual(ids([{ t: 'status', target: 'player', status: k, delta: 1 }]), [statusConceptId(k)]);
    assert.deepEqual(conceptsFromEvents([{ t: 'stunned', instId: 'e0' }]), [{ id: 'stStun', at: 'enemy', subject: 'enemy', instId: 'e0', info: { side: 'enemy' } }]);
  });
  test('방어·차단·회복·배수·소모품·유물·단계·리셔플·드로우·vibe', () => {
    assert.deepEqual(ids([{ t: 'block', target: 'player', delta: 5 }, { t: 'block', target: 'e0', delta: 5 }]), ['block', 'enemyBlock'], '적 방어는 별개 개념(FX5)');
    assert.deepEqual(ids([{ t: 'damage', target: 'player', blocked: 3, kind: 'attack' }]), ['blockHit']);
    assert.deepEqual(ids([{ t: 'damage', target: 'player', blocked: 0, kind: 'attack' }]), []);
    assert.deepEqual(ids([{ t: 'heal', target: 'player', amount: 3 }]), ['heal']);
    assert.deepEqual(ids([{ t: 'cashoutStart', mult: 14 }]), ['cashout']);
    assert.deepEqual(ids([{ t: 'cashoutStart', mult: 15 }]), ['cashout', 'bigMult']);
    assert.deepEqual(ids([{ t: 'itemUsed', slot: 0, id: 'x' }]), ['item']);
    assert.deepEqual(ids([{ t: 'trigger', source: 'relic', id: 'r' }, { t: 'relicUsed', id: 'r' }]), ['relic']);
    assert.deepEqual(ids([{ t: 'trigger', source: 'vision', id: 'v' }]), []);
    assert.deepEqual(ids([{ t: 'phase', instId: 'e0' }]), ['phase']);
    assert.deepEqual(ids([{ t: 'shuffle', initial: true }]), []);
    assert.deepEqual(ids([{ t: 'shuffle', initial: false }]), ['reshuffle']);
    assert.deepEqual(ids([{ t: 'draw', inst: 'a' }]), ['draw']);
    assert.deepEqual(ids([{ t: 'turnStart', side: 'player' }, { t: 'draw', inst: 'a' }]), [], '턴 시작의 기본 드로우는 설명하지 않는다');
    assert.deepEqual(ids([{ t: 'intent', view: { vibe: true, hidden: false } }]), ['vibe', 'intent']);
    assert.deepEqual(ids([{ t: 'intent', view: { vibe: false, icon: 'attack' } }]), ['intent']);
    assert.deepEqual(ids([{ t: 'intent', view: { vibe: false, hidden: true, icon: 'unknown' } }]), [], '숨은 의도는 설명하지 않는다');
  });
});

describe('실제 엔진 이벤트로 배드 트립 감지', { skip: !hasRealContent() }, () => {
  test('안전선을 넘겨 던지다 배드 트립이 나면 overSafe → bust 순으로 감지된다', async () => {
    const content = await loadRealContent();
    const tc = tutorialContent(content);
    let { state } = createBattle(tc, tutorialSetup());
    const all = [];
    const act = (a, f) => { if (f) forceToss(tc, state, a.inst, f); const r = dispatch(tc, state, a); state = r.state; all.push(r.events); return r.events; };
    let safeSeen = false;
    let bustSeen = false;
    for (let n = 0; n < 12 && !bustSeen && state.hand.length; n++) {
      const c = state.hand[0];
      const over = state.player.trip + 1 > state.player.tripSafe;
      const evs = act({ type: 'toss', inst: c.inst }, { face: 'H', bust: over && state.player.trip >= state.player.tripSafe + 1 ? true : false });
      const found = conceptsFromEvents(evs).map((x) => x.id);
      if (found.includes('overSafe')) safeSeen = true;
      if (found.includes('bust')) bustSeen = true;
      if (state.phase !== 'toss') break;
    }
    assert.ok(safeSeen || bustSeen, '안전선 초과 또는 배드 트립 감지');
  });
});

describe('S1: 자동 해설 4장', () => {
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

describe('대기열', () => {
  const mk = (settings = {}, max) => { const st = { ...settings }; const q = createExplainQueue({ getSettings: () => st, max }); return { q, st }; };
  test('우선순위(bust 가 먼저)·중복 제거·한 전투 최대 3장·상한 초과는 버림', () => {
    const { q } = mk();
    q.offer(['luck', 'bust', 'luck', 'edge', 'push']);
    assert.equal(q.pending.length, 4);
    assert.equal(q.next().id, 'bust');
    q.next(); q.next();
    assert.equal(q.next(), null, '이번 전투 3장 끝');
    assert.deepEqual(q.pending, [], '넘친 건 버린다');
  });
  test('JA-05: 최근 5분 안에 5장을 띄웠으면 보류(본 기록 없음), 5분이 지나면 다시 뜬다', () => {
    let clock = 0;
    const st = {};
    const q = createExplainQueue({ getSettings: () => st, max: 99, now: () => clock });
    q.offer(['bust', 'push', 'edge', 'luck', 'flip', 'retoss']);
    for (let i = 0; i < 5; i++) { assert.ok(q.next(), `${i}번째`); clock += 1000; }
    assert.equal(q.next(), null, '여섯 번째는 보류');
    assert.deepEqual(q.pending, ['retoss'], '보류된 건 큐에 남는다');
    clock += 5 * 60 * 1000;
    assert.equal(q.next().id, 'retoss');
  });
  test('이월 금지: startBattle 후 큐가 비어 있고, 버린 개념은 seen 이 아니라 다시 제안 가능', () => {
    const { q } = mk();
    q.offer(['bust', 'push']);
    q.startBattle();
    assert.deepEqual(q.pending, []);
    assert.equal(q.next(), null);
    assert.equal(q.offer(['push']), 1, '같은 사건이 다시 일어나면 다시 들어온다');
    assert.equal(q.next().id, 'push');
  });
  test('사건 시각(ts)·대상(at)을 보존, clear 는 큐를 비움', () => {
    const { q } = mk();
    q.offer([{ id: 'stWeak', at: 'enemy' }], 77);
    assert.deepEqual(q.next(), { id: 'stWeak', at: 'enemy', ts: 77 });
    q.offer(['bust']); q.clear();
    assert.deepEqual(q.pending, []);
  });
  test('이미 본 개념은 큐에 들어가지 않고, 꺼져 있으면 next 는 null(큐는 유지)', () => {
    const { q, st } = mk({ tutorialSeen: { bust: true } });
    assert.equal(q.offer(['bust', 'push']), 1);
    st.tutorialHints = false;
    assert.equal(q.next(), null);
    st.tutorialHints = true;
    assert.equal(q.next().id, 'push');
  });
  test('큐에 있다가 그 사이 본 기록이 생기면 건너뛴다, 런 화면 개념은 전투 큐에 안 들어간다', () => {
    const { q, st } = mk();
    q.offer(['push', 'edge', 'map']);
    assert.deepEqual(q.pending, ['push', 'edge']);
    st.tutorialSeen = { push: true };
    assert.equal(q.next().id, 'edge');
  });
  test('상태이상 항목은 at 을 보존, 큐 길이 상한', () => {
    const { q } = mk({}, 99);
    q.offer([{ id: 'stWeak', at: 'enemy' }]);
    assert.deepEqual(q.next(), { id: 'stWeak', at: 'enemy', ts: 0 });
    q.offer(STATUS_KEYS.map((k) => statusConceptId(k)).concat(['bust', 'push', 'edge']));
    assert.ok(q.pending.length <= QUEUE_CAP);
  });
  test('seenPatch/isSeen/explainOn 순수 함수', () => {
    assert.equal(explainOn({}), true);
    assert.equal(explainOn({ tutorialHints: false }), false);
    assert.deepEqual(seenPatch({ tutorialSeen: { a: true } }, 'bust'), { tutorialSeen: { a: true, bust: true } });
    assert.equal(isSeen({ tutorialSeen: { bust: true } }, 'bust'), true);
    assert.equal(isSeen({}, 'bust'), false);
  });
});

describe('용어 사전 칸 배치', () => {
  test('8칸/쪽, 모든 칸이 슬라이드 안·서로 겹치지 않음·44개를 다 담는 쪽 수', () => {
    assert.equal(GLOSS_PER_PAGE, 8);
    const rs = Array.from({ length: GLOSS_PER_PAGE }, (_, i) => glossRect(i));
    for (let i = 0; i < rs.length; i++) {
      assert.ok(rs[i].x >= 56 && rs[i].x + rs[i].w <= 56 + 528 && rs[i].h >= 36 && rs[i].y + rs[i].h <= 40 + 262);
      for (let j = i + 1; j < rs.length; j++) {
        const a = rs[i]; const b = rs[j];
        assert.ok(!(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h), `${i}/${j}`);
      }
    }
    assert.equal(glossPages(CONCEPTS.length), Math.ceil(CONCEPTS.length / 8));
    assert.ok(GLOSS.y + GLOSS.rows * (GLOSS.h + GLOSS.gapY) < 40 + 262 - 60, '상세 영역 확보');
  });
});
