// 전투 이벤트(계약 §8.12) → "방금 일어난 일" 개념 후보(순수). 한 번의 행동(또는 시작 연출)이 낳은 이벤트 묶음을 받아
// [{ id, at, subject, instId?, info? }] 을 돌려준다. 사건 주체(FX5): subject = at = 사건이 실제로 일어난 쪽('player'|'enemy'), 적이면 instId(다중 적 구분).
// 이벤트 target 은 'player' 이거나 적 instId(계약 §8.12). 주체가 없는 사건(테이블·게이지 등 내 쪽 UI)은 at 이 null. 이미 본 개념·한도는 logic.js 가 걸러 낸다.
import { statusConceptId, STATUS_KEYS } from './concepts.js';
import { attributeCauses } from '../battle/cause.js';
import { streakNote } from '../battle/resource_log.js';

const isStatus = new Set(STATUS_KEYS);
const isPlayer = (t) => t === 'player';

export function conceptsFromEvents(events, opts = {}) {
  const out = [];
  const seen = new Set();
  const add = (id, at = null, info = null, instId = null) => {
    if (seen.has(id)) return;
    seen.add(id);
    out.push({ id, at, ...(at ? { subject: at } : {}), ...(at === 'enemy' && instId ? { instId } : {}), ...(info ? { info } : {}) });
  };
  const list = events || [];
  const causes = attributeCauses(list, opts.content || null);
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
      case 'streak': if (e.streakAt >= 2) { const n = streakNote(e); add('streak', null, { n: e.streakAt, text: n ? n.text : '' }); } break;
      case 'luck': if (e.delta && !tossWithCall) { const c = causes.get(e); add('luck', null, c && c.kind !== 'unknown' && c.kind !== 'turn' ? { label: c.label, delta: e.delta } : null); } break;
      case 'mojo': if (e.delta > 0) { const c = causes.get(e); if (c && c.kind !== 'unknown') add('mojoRefill', null, { kind: c.kind, label: c.label, delta: e.delta }); } else if (e.delta < 0 && e.value === 0) add('pushReady'); break; // JA-06: 첫 푸시 가능 순간에 푸시 안내
      case 'flip': add('flip'); break;
      case 'retoss': add('retoss'); break;
      case 'clone': add('clone'); break;
      case 'intent': if (e.view && e.view.vibe && !e.view.hidden) add('vibe', 'enemy', null, e.instId); if (e.view && !e.view.hidden && e.view.icon !== 'unknown') add('intent', 'enemy', null, e.instId); break;
      case 'block': if (e.delta > 0) { if (isPlayer(e.target)) add('block', 'player'); else add('enemyBlock', 'enemy', null, e.target); } break;
      case 'damage': if (isPlayer(e.target) && e.blocked > 0 && e.kind === 'attack') add('blockHit', 'player'); break; // 내 공격이 적 방어에 막힌 일은 enemyBlock 카드가 맡는다(tutorialSeen 64키 한도)
      case 'heal': if (e.amount > 0) { if (isPlayer(e.target)) add('heal', 'player', { side: 'player' }); else add('heal', 'enemy', { side: 'enemy' }, e.target); } break;
      case 'cashoutStart': add('cashout'); if (e.mult >= 15) add('bigMult'); break;
      case 'itemUsed': add('item'); break;
      case 'relicUsed': add('relic'); break;
      case 'trigger': if (e.source === 'relic') add('relic'); break;
      case 'phase': add('phase', 'enemy', null, e.instId); break;
      case 'shuffle': if (e.initial === false) add('reshuffle'); break;
      case 'draw': if (!turnBatch) add('draw'); break;
      case 'status':
        if (e.delta > 0 && isStatus.has(e.status)) {
          const side = isPlayer(e.target) ? 'player' : 'enemy';
          add(statusConceptId(e.status), side, { side }, side === 'enemy' ? e.target : null);
        }
        break;
      case 'stunned': add(statusConceptId('stun'), 'enemy', { side: 'enemy' }, e.instId); break;
      default: break;
    }
  }
  return out;
}
