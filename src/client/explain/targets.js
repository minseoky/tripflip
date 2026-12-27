// 전투 해설 카드가 가리킬 UI 사각형(전투 세션 S 에서 계산). 좌표 원천은 tutorial/battle_rects.js(= layout.js·battle/geom.js 상수).
import * as R from '../tutorial/battle_rects.js';
import { CONCEPT_BY_ID } from './concepts.js';

/**
 * 사건 주체가 적일 때 가리킬 적: item.instId 가 있으면 그 적(죽었어도 스프라이트가 남아 있으면 그 자리),
 * 없거나 사라졌으면 살아 있는 첫 적 → 첫 적 순으로 대체한다(같은 종류의 영역).
 */
export function subjectEnemy(S, item = {}) {
  const list = S.disp.enemies;
  const byId = item.instId ? list.find((e) => e.instId === item.instId) : null;
  if (byId && S.stage.unit(byId.instId)) return byId;
  return list.find((e) => e.alive) || list[0] || null;
}

/** item 이 가리키는 적이 이미 죽었나(목록에 있고 alive 가 아님). 목록에 없는 instId 는 죽은 것으로 보지 않는다. */
export function subjectDead(S, item = {}) {
  if (item.at !== 'enemy' || !item.instId) return false;
  const e = S.disp.enemies.find((x) => x.instId === item.instId);
  return !!e && !e.alive;
}

/**
 * 카드를 띄우기 직전 검사(FX8): 사건이 일어난 적이 그새 죽었으면 "다음 적" 이 아니라 과거형 일반 설명으로 바꾼다.
 * 상태이상 개념은 info.dead 로 문구를 바꾸고(대상 없는 중앙 카드), 그 적에게만 해당하는 나머지(방어·회복·확률 간섭·단계)는 null(폐기 — 본 기록이 남지 않아 다음에 다시 뜬다).
 */
export function resolveDeadSubject(S, item) {
  if (!item || !subjectDead(S, item)) return item;
  if (!CONCEPT_BY_ID[item.id] || !CONCEPT_BY_ID[item.id].status) return null;
  return { ...item, dead: true, info: { ...(item.info || {}), dead: true } };
}

/** 대상 이름 → 사각형 목록. item = { id, at, subject, instId }(내 쪽/적 쪽은 at·subject, 어느 적인지는 instId). 죽은 적이 대상이면 아무것도 가리키지 않는다. */
export function battleTargets(S, names, item = {}) {
  if (item.dead || subjectDead(S, item)) return [];
  const foe = () => subjectEnemy(S, item);
  const enemyX = () => { const e = foe(); const u = e ? S.stage.unit(e.instId) : null; return u ? Math.round(u.actor.x) : R.enemyCx(1, 0); };
  const enemyHead = () => { const e = foe(); const h = e ? S.stage.head(e.instId) : null; return h ? h.y : 100; };
  const out = [];
  for (const n of names) {
    switch (n) {
      case 'table': out.push(R.tableRect()); break;
      case 'tableLast': out.push(S.disp.table.length ? R.tableCoinRect(S.disp.table.length - 1) : R.tableRect()); break;
      case 'gauge': out.push(R.gaugeRect()); break;
      case 'mojo': out.push(R.mojoRect()); break;
      case 'luck': out.push(R.luckRect()); break;
      case 'call': out.push(R.callRect()); break;
      case 'cashout': out.push(R.cashoutRect(S.disp.table.length > 0)); break;
      case 'hand': out.push(R.handRect(S.disp.hand.length)); break;
      case 'piles': out.push(R.drawPileRect(), R.discardPileRect()); break;
      case 'hp': out.push(R.hpRect(S.stage.head('player').y)); break;
      case 'myBlock': out.push(R.playerBlockRect(S.stage.head('player').y)); break; // 체력 막대가 아니라 방어 배지만
      case 'items': out.push(R.itemsRect(S.disp.items ? S.disp.items.length : 3)); break;
      case 'relics': out.push(R.relicsRect()); break;
      case 'enemyIntent': out.push(R.enemyIntentRect(enemyX(), enemyHead()), R.enemyHpRect(enemyX(), enemyHead())); break;
      case 'healed': out.push(...battleTargets(S, [item.at === 'enemy' ? 'enemyHp' : 'hp'], item)); break; // 회복한 쪽의 체력 막대
      case 'enemyHp': case 'enemyBlock': out.push(R.enemyHpRect(enemyX(), enemyHead())); break; // 적 체력 막대 + 그 왼쪽 방어 배지
      case 'status': out.push(item.at === 'player' ? R.playerStatusRect() : R.enemyNameRect(enemyX())); break;
      default: break;
    }
  }
  return out;
}
