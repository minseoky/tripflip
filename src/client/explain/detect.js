// 전투 이벤트(계약 §8.12) → "방금 일어난 일" 개념 후보(순수). 한 번의 행동(또는 시작 연출)이 낳은 이벤트 묶음을 받아
// [{ id, at }] 을 돌려준다. at = 상태이상이 걸린 쪽('player'|'enemy', 대상 UI 선택용). 이미 본 개념·한도는 logic.js 가 걸러 낸다.
import { statusConceptId, STATUS_KEYS } from './concepts.js';

const isStatus = new Set(STATUS_KEYS);

export function conceptsFromEvents(events) {
  const out = [];
  const seen = new Set();
  const add = (id, at = null) => { if (!seen.has(id)) { seen.add(id); out.push({ id, at }); } };
  const list = events || [];
  const has = (t) => list.some((e) => e.t === t);
  const turnBatch = has('turnStart');
  const hasBust = list.some((e) => e.t === 'bust');
  const tossWithCall = list.some((e) => e.t === 'toss' && e.called);

  for (const e of list) {
    switch (e.t) {
      case 'bust': add('bust'); break;
      case 'toss':
        if (e.tripAfter > e.safe && !hasBust) add('overSafe');
        if (e.mode === 'push') add('push');
        if (e.edge || e.face === 'E') add('edge');
        if (e.called && e.hit && e.face !== 'E') add('callHit');
        if (e.called && e.miss) add('callMiss');
        break;
      case 'streak': if (e.streakAt >= 2) add('streak'); break;
      case 'luck': if (e.delta && !tossWithCall) add('luck'); break;
      case 'flip': add('flip'); break;
      case 'retoss': add('retoss'); break;
      case 'clone': add('clone'); break;
      case 'intent': if (e.view && e.view.vibe && !e.view.hidden) add('vibe'); break;
      case 'block': if (e.target === 'player' && e.delta > 0) add('block'); break;
      case 'damage': if (e.target === 'player' && e.blocked > 0 && e.kind === 'attack') add('blockHit'); break;
      case 'heal': if (e.target === 'player' && e.amount > 0) add('heal'); break;
      case 'cashoutStart': if (e.mult >= 15) add('bigMult'); break;
      case 'itemUsed': add('item'); break;
      case 'relicUsed': add('relic'); break;
      case 'trigger': if (e.source === 'relic') add('relic'); break;
      case 'phase': add('phase'); break;
      case 'shuffle': if (e.initial === false) add('reshuffle'); break;
      case 'draw': if (!turnBatch) add('draw'); break;
      case 'status':
        if (e.delta > 0 && isStatus.has(e.status)) add(statusConceptId(e.status), e.target === 'player' ? 'player' : 'enemy');
        break;
      case 'stunned': add(statusConceptId('stun'), 'enemy'); break;
      default: break;
    }
  }
  return out;
}
