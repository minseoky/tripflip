// v2 전투 이벤트 → "방금 일어난 일" 개념 후보(순수). 자동 카드는 4장뿐이라(열기·터짐·정산·의도) 감지도 네 가지다.
// 항목 모양은 detect.js 와 같다: [{ id, at, subject?, instId?, info? }].
const isPlayer = (t) => t === 'player';

export function conceptsFromEventsV2(events) {
  const out = [];
  const seen = new Set();
  const add = (id, at = null, info = null, instId = null) => {
    if (seen.has(id)) return;
    seen.add(id);
    out.push({ id, at, ...(at ? { subject: at } : {}), ...(at === 'enemy' && instId ? { instId } : {}), ...(info ? { info } : {}) });
  };
  const list = events || [];
  const bustChecks = list.filter((e) => e.t === 'bustCheck' && e.bust);
  for (const e of list) {
    switch (e.t) {
      case 'bust': add('bust2', null, bustChecks.length ? { pct: bustChecks[bustChecks.length - 1].pBust } : null); break;
      case 'heat': if (e.cause === 'face' && e.delta > 0 && e.value >= 2) add('heat2'); break;
      case 'cashoutStart': add('cashout2'); break;
      case 'intent': if (e.view && !e.view.hidden && e.view.icon !== 'unknown' && !isPlayer(e.instId)) add('intent2', 'enemy', null, e.instId); break;
      default: break;
    }
  }
  return out;
}
