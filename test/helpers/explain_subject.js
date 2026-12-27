// 해설 카드 주체 검증 도우미(FX5): 전투 상태 → 스프라이트 위치를 흉내 낸 S, 사건 주체별 화면 영역, 카드 스포트라이트 사각형 검사.
// 테스트(explain_subject.test.js)와 퍼저(tools/explain_subject_fuzz.mjs)가 함께 쓴다.
import * as R from '../../src/client/tutorial/battle_rects.js';
import { conceptsFromEvents } from '../../src/client/explain/detect.js';
import { CONCEPT_BY_ID, conceptWithInfo } from '../../src/client/explain/concepts.js';
import { battleTargets } from '../../src/client/explain/targets.js';

const HEAD_Y = 108; // 적·플레이어 머리 y(실제 값은 스프라이트마다 다르나 영역 판정에는 충분히 비슷하다)

/** state(배틀 상태)에서 S = { disp, stage } 를 흉내 낸다. 적 위치는 enemyLayout 의 칸을 그대로 쓴다. */
export function mockSession(state) {
  const enemies = state.enemies.map((e) => ({ instId: e.instId, id: e.id, alive: e.alive !== false, hp: e.hp, maxHp: e.maxHp, block: e.block }));
  const xs = new Map(enemies.map((e, i) => [e.instId, R.enemyCx(Math.max(1, enemies.length), i)]));
  return {
    disp: { enemies, table: [], hand: new Array(state.hand ? state.hand.length : 0).fill(0) },
    stage: {
      unit: (id) => (xs.has(id) ? { actor: { x: xs.get(id) } } : null),
      head: (id) => (id === 'player' ? { x: 0, y: HEAD_Y } : { x: xs.get(id) || 500, y: HEAD_Y }),
    },
    _xs: xs,
  };
}

const inter = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const hitsAny = (rects, regions) => rects.some((r) => regions.some((g) => inter(r, g)));

/** 주체별 화면 영역: 몸 + 체력·방어 줄 + 의도 + 발밑 상태 줄. */
export function regionOf(S, who, instId = null) {
  if (who === 'player') return [R.playerBodyRect(), R.hpRect(HEAD_Y), R.playerBlockRect(HEAD_Y), R.playerStatusRect()];
  const cx = S._xs.get(instId);
  return [R.enemyBodyRect(cx), R.enemyHpRect(cx, HEAD_Y), R.enemyIntentRect(cx, HEAD_Y), R.enemyNameRect(cx)];
}

/** 사건 묶음 → 개념 → 스포트라이트 사각형 → 주체 영역 검사. 위반 목록(문자열)을 돌려준다. */
export function checkBatch(S, events, content) {
  const bad = [];
  for (const it of conceptsFromEvents(events, { content })) {
    const c = CONCEPT_BY_ID[it.id];
    if (!it.at) continue; // 주체가 없는 사건(내 쪽 테이블·게이지 등)
    const rects = battleTargets(S, c.target, it);
    const what = conceptWithInfo(c, it.info).what;
    if (!rects.length) { bad.push(`${it.id}: 사각형 없음`); continue; }
    const inst = it.at === 'enemy' ? (it.instId || (S.disp.enemies.find((e) => e.alive) || S.disp.enemies[0]).instId) : null;
    if (it.at === 'enemy' && !it.instId) bad.push(`${it.id}: 적 사건인데 instId 없음`);
    if (!hitsAny(rects, regionOf(S, it.at, inst))) bad.push(`${it.id}: ${it.at}${inst ? `(${inst})` : ''} 영역을 가리키지 않음`);
    const others = [...(it.at === 'enemy' ? [regionOf(S, 'player')] : []), ...(it.at === 'player' ? S.disp.enemies.map((e) => regionOf(S, 'enemy', e.instId)) : []), ...(it.at === 'enemy' ? S.disp.enemies.filter((e) => e.instId !== inst).map((e) => regionOf(S, 'enemy', e.instId)) : [])];
    for (const g of others) if (hitsAny(rects, g)) bad.push(`${it.id}: ${it.at}${inst ? `(${inst})` : ''} 사건인데 다른 쪽 영역도 가리킴`);
    // 문구 주어: 적 사건은 "상대", 내 사건은 "내"/"상대가 내게" 가 들어가야 한다
    if (it.at === 'enemy' && (c.status || it.id.startsWith('enemy')) && !/상대/.test(what)) bad.push(`${it.id}: 적 사건 문구에 '상대' 없음 (${what})`);
    if (it.at === 'player' && !/내|상대가 내게/.test(what) && c.group === 'battle' && ['block', 'blockHit', 'heal'].includes(it.id)) bad.push(`${it.id}: 내 사건 문구에 '내' 없음 (${what})`);
  }
  return bad;
}
