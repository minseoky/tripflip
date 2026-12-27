// 전투 해설 카드가 가리킬 UI 사각형(전투 세션 S 에서 계산). 좌표 원천은 tutorial/battle_rects.js(= layout.js·battle/geom.js 상수).
import * as R from '../tutorial/battle_rects.js';

/** 대상 이름 → 사각형 목록. item = { id, at }(상태이상은 at 으로 내 쪽/적 쪽을 가른다). */
export function battleTargets(S, names, item = {}) {
  const live = () => S.disp.enemies.find((e) => e.alive) || S.disp.enemies[0];
  const enemyX = () => { const e = live(); const u = e ? S.stage.unit(e.instId) : null; return u ? Math.round(u.actor.x) : R.enemyCx(1, 0); };
  const enemyHead = () => { const e = live(); const h = e ? S.stage.head(e.instId) : null; return h ? h.y : 100; };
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
      case 'items': out.push(R.itemsRect()); break;
      case 'relics': out.push(R.relicsRect()); break;
      case 'enemyIntent': out.push(R.enemyIntentRect(enemyX(), enemyHead()), R.enemyHpRect(enemyX(), enemyHead())); break;
      case 'status': out.push(item.at === 'player' ? R.playerStatusRect() : R.enemyNameRect(enemyX())); break;
      default: break;
    }
  }
  return out;
}
