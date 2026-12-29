// 열기 변화의 원인 표시(v2 · K11 cause.js 단순화). 자원이 열기 하나뿐이므로 원인도 몇 가지뿐이다:
//   "← 코인 「이름」 🔥2"(던진 면) · "← 잔열"(턴이 바뀌며 3 줄고 남은 열기) · "← 불씨"(불씨 상태) · "← 유물 「이름」"/"← 코인 「이름」"(효과로 오르내림).
// 입력 이벤트 배열을 훑어 heat 이벤트 → 원인 { kind, label, ref } 사전을 만든다(순수).

const nameOfCoin = (content, id) => { try { return content.getCoin(id).name; } catch { return id; } };
const nameOfRelic = (content, id) => { try { return content.getRelic(id).name; } catch { return id; } };

/** 원인 문구: kind face|carry|ember|coin|relic|bust|enemy|other. */
export function causeLabel(c) {
  switch (c.kind) {
    case 'face': return `← 코인 「${c.name}」 🔥${c.heat}`;
    case 'carry': return `← 넘어온 열기${c.from !== undefined ? ` ${c.from} → ${c.to}` : ''}${c.ember ? ' · 불씨' : ''}`; // 줄어든 턴만 8 → 5 (RULE1)
    case 'ember': return '← 불씨';
    case 'coin': return `← 코인 「${c.name}」`;
    case 'relic': return `← 유물 「${c.name}」`;
    case 'bust': return '← 터짐';
    case 'enemy': return `← 달아오름 「${c.name}」`;
    default: return '';
  }
}

/**
 * events 안의 heat 이벤트마다 원인을 붙인다. 반환 Map(event → { kind, label, ref(코인 inst|유물 id|null), name, heat }).
 * opts.coinIdx: inst → 코인 객체(이름·강화 확인용). 원인을 모르면 맵에 넣지 않는다.
 */
export function attributeCausesV2(events, content, { coinIdx = new Map() } = {}) {
  const out = new Map();
  let lastToss = null; // 가장 최근 toss(그 면의 즉시 효과가 이어서 오르내릴 수 있다)
  let trig = null; // 가장 최근 trigger 이벤트
  let emberNow = 0;
  let enemyMove = null; // 가장 최근 적 행동(그 행동이 열기를 올렸다)
  for (const ev of events) {
    if (ev.t === 'status' && ev.target === 'player' && ev.status === 'ember') emberNow = ev.value;
    if (ev.t === 'enemyMove') enemyMove = ev;
    if (ev.t === 'toss') { lastToss = ev; trig = null; }
    else if (ev.t === 'trigger') trig = ev;
    else if (ev.t === 'turnStart' || ev.t === 'cashoutStart') { lastToss = null; trig = null; }
    if (ev.t !== 'heat') continue;
    let c = null;
    if (ev.cause === 'face' && lastToss) {
      const coin = coinIdx.get(lastToss.inst);
      c = { kind: 'face', name: nameOfCoin(content, coin ? coin.id : lastToss.id), heat: lastToss.heatAdded, ref: lastToss.inst };
    } else if (ev.cause === 'carry') c = { kind: 'carry', ember: emberNow > 0, ref: null, ...(ev.delta < 0 ? { from: ev.value - ev.delta, to: ev.value } : {}) };
    else if (ev.cause === 'bust') c = { kind: 'bust', ref: null };
    else if (ev.cause === 'enemy' && enemyMove) c = { kind: 'enemy', name: enemyMove.name, ref: null };
    else if (ev.cause === 'op') {
      if (trig && trig.source === 'relic') c = { kind: 'relic', name: nameOfRelic(content, trig.id), ref: trig.id };
      else if (trig && trig.source === 'species') c = { kind: 'relic', name: trig.id, ref: trig.id };
      else if (lastToss) { const coin = coinIdx.get(lastToss.inst); c = { kind: 'coin', name: nameOfCoin(content, coin ? coin.id : lastToss.id), ref: lastToss.inst }; }
    }
    if (c) out.set(ev, { ...c, label: causeLabel(c) });
  }
  return out;
}
