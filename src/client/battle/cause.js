// 자원 변화의 원인 추적(순수·DOM 없음). 한 번의 dispatch 가 낸 이벤트 배열(계약 §8.12·§8 "이벤트 묶음 순서")을 순서대로 읽어
// 자원 변화 이벤트(mojo·luck·trip·calls·foresight·draw·block·heal·status(player)) 마다 원인 {kind, label, ref} 를 붙인다.
//  kind: turn(턴 시작) · resonance(공명) · toss(던지기 비용·결과) · coin(코인 즉시 효과) · payout(정산 중 코인 효과) · relic · species · vision · item · enemy · unknown
// 엔진 순서: turnStart → (blockReset) → mojo/luck(턴 시작 충전) → trigger(turnStart)… → draw
//           toss → [status hex] [foresight] [mojo −비용] [calls −1] [luck ±5] [trip] → streak → draw·mojo·calls(공명 보상) → trigger(streak) → 코인 즉시 효과 → trigger(tossed…)
//           itemUsed|relicUsed → 효과 · cashoutStart → payout(inst) → 그 코인 효과 … → cashoutEnd
export const RES_EVENTS = new Set(['mojo', 'luck', 'trip', 'calls', 'foresight', 'draw', 'block', 'heal', 'status']);

const UNKNOWN = Object.freeze({ kind: 'unknown', label: '', ref: null });

// 자원 이벤트 → 효과 op 이름(트리거가 실제로 그 자원을 만지는지 확인하는 데 쓴다)
const OP_OF = Object.freeze({ mojo: 'mojo', luck: 'luck', trip: 'trip', calls: 'calls', foresight: 'foresee', draw: 'draw', block: 'block', heal: 'heal', status: 'apply' });

/** 효과 목록(if·repeat 안까지)에 쓰인 op 집합. */
function opsOf(effects, set = new Set()) {
  for (const e of effects || []) { set.add(e.op); if (e.op === 'if') opsOf(e.then, set); if (e.op === 'repeat') opsOf(e.effects, set); }
  return set;
}

const safe = (fn) => { try { return fn(); } catch { return null; } };

/** 이름 사전: content 로 코인·유물·종족·소모품 이름을 찾는다(없으면 id). */
function namer(content) {
  const nm = (get, id) => { const d = content ? safe(() => get(id)) : null; return d && d.name ? d.name : id; };
  return {
    coin: (id) => nm((x) => content.getCoin(x), id),
    relic: (id) => nm((x) => content.getRelic(x), id),
    species: (id) => nm((x) => content.getSpecies(x), id),
    item: (id) => nm((x) => content.getItem(x), id),
  };
}

/**
 * events → Map<event, cause>. 자원 변화가 아닌 이벤트는 넣지 않는다.
 * opts.coinIdx(inst → 코인 객체)로 코인 이름을 찾고, 없으면 toss/payout 이벤트의 id 를 쓴다.
 */
export function attributeCauses(events, content, opts = {}) {
  const out = new Map();
  const names = namer(content);
  const idOf = new Map(); // inst → coin id
  const coinIdx = opts.coinIdx || null;
  const coinName = (inst) => {
    const id = idOf.get(inst) || (coinIdx && coinIdx.get(inst) && coinIdx.get(inst).id) || null;
    return id ? names.coin(id) : null;
  };
  const coinCause = (inst, prefix = '코인') => {
    const n = coinName(inst);
    return n ? { kind: 'coin', label: `${prefix} 「${n}」`, ref: inst } : { kind: 'coin', label: prefix, ref: inst };
  };
  for (const e of events || []) if ((e.t === 'toss' || e.t === 'payout') && e.inst) idOf.set(e.inst, e.id);

  const TURN = { kind: 'turn', label: '턴 시작 충전', ref: null };
  let cur = UNKNOWN;
  let base = UNKNOWN; // 트리거가 끼어들기 직전의 원인(그 트리거의 효과가 아닌 자원 변화는 이쪽 것)
  let tossEv = null;
  let reward = null; // 공명 보상 잔여 { n, inst, mojo, draw, calls }
  let trigOn = null;
  let tailRank = -1; // toss 꼬리(hex→예지→모조비용→콜→행운→트립)에서 마지막으로 본 순번

  for (const e of events || []) {
    switch (e.t) {
      case 'turnStart':
        reward = null; tossEv = null; trigOn = null;
        cur = e.side === 'player' ? TURN : { kind: 'enemy', label: '적 행동', ref: e.instId };
        base = cur;
        break;
      case 'turnEnd': cur = { kind: 'unknown', label: '', ref: null }; reward = null; break;
      case 'toss':
        tossEv = e; reward = null; trigOn = null; tailRank = -1;
        cur = { kind: 'toss', label: '코인 던지기', ref: e.inst };
        base = cur;
        break;
      case 'streak':
        reward = { n: e.streakAt, inst: e.inst, mojo: e.mojo || 0, draw: e.draw || 0, calls: e.calls || 0 };
        cur = coinCause(e.inst);
        base = cur;
        break;
      case 'trigger':
        reward = null; trigOn = e.on;
        if (e.owner !== 'player') cur = { kind: 'enemy', label: '적 효과', ref: e.owner };
        else if (e.source === 'relic') cur = { kind: 'relic', label: `유물 「${names.relic(e.id)}」`, ref: e.id };
        else if (e.source === 'species') cur = { kind: 'species', label: `종족 패시브 「${names.species(e.id)}」`, ref: e.id };
        else if (e.source === 'vision') cur = { kind: 'vision', label: '비전', ref: e.id };
        else cur = UNKNOWN;
        if (cur.kind === 'relic' || cur.kind === 'species') {
          const def = content ? safe(() => (e.source === 'relic' ? content.getRelic(e.id) : content.getSpecies(e.id))) : null;
          const ts = def && def.triggers ? def.triggers.filter((t) => t.on === e.on) : null;
          if (ts && ts.length) { const ops = new Set(); for (const t of ts) opsOf(t.effects, ops); cur = { ...cur, ops }; }
        }
        break;
      case 'itemUsed': reward = null; cur = { kind: 'item', label: `소모품 「${names.item(e.id)}」`, ref: e.id }; base = cur; break;
      case 'relicUsed': reward = null; cur = { kind: 'relic', label: `유물 「${names.relic(e.id)}」`, ref: e.id }; base = cur; break;
      case 'cashoutStart': reward = null; cur = { kind: 'payout', label: '정산', ref: null }; base = cur; break;
      case 'payout': cur = { ...coinCause(e.inst, '정산: 코인'), kind: 'payout' }; base = cur; break;
      case 'cashoutEnd': cur = UNKNOWN; break;
      case 'drawStop': if (reward) reward.draw = 0; break;
      default: break;
    }
    if (!RES_EVENTS.has(e.t)) continue;
    if (e.t === 'status' && e.target !== 'player') continue;
    if ((e.t === 'block' || e.t === 'heal') && e.target !== 'player') continue;
    if (cur.kind === 'toss') {
      const rk = tailRank0(e);
      if (rk < 0 || rk <= tailRank) { cur = coinCause(tossEv ? tossEv.inst : cur.ref); base = cur; } // 꼬리를 벗어난 자원 변화 = 코인 즉시 효과
      else tailRank = rk;
    }
    let c = cur;
    if (c.ops && !c.ops.has(OP_OF[e.t])) c = base; // 이 트리거의 효과가 아니다 → 트리거 직전의 원인(예: 코인 즉시 효과)
    // 공명 보상은 streak 직후 draw → mojo → calls 순서로 나온다(해당 필드가 남아 있을 때만).
    if (reward) {
      if (e.t === 'draw' && reward.draw > 0) { reward.draw--; c = { kind: 'resonance', label: `공명 ×${reward.n}`, ref: reward.inst }; }
      else if (e.t === 'mojo' && reward.mojo > 0 && e.delta > 0) { reward.draw = 0; reward.mojo--; c = { kind: 'resonance', label: `공명 ×${reward.n}`, ref: reward.inst }; }
      else if (e.t === 'calls' && reward.calls > 0 && e.delta > 0) { reward.draw = 0; reward.mojo = 0; reward.calls--; c = { kind: 'resonance', label: `공명 ×${reward.n}`, ref: reward.inst }; }
      else if (e.t !== 'draw') { reward.draw = 0; }
    }
    if (c.kind === 'turn' && e.t === 'luck') c = { kind: 'turn', label: '턴 시작 기본값', ref: null };
    else if (c.kind === 'toss') c = tossCause(e, tossEv);
    else if (c.kind === 'turn' && e.t === 'draw') c = { kind: 'turn', label: '턴 시작 드로우', ref: null };
    else if (c.kind === 'relic' && e.t === 'draw' && trigOn === 'turnStart') c = { kind: 'turn', label: '턴 시작 드로우', ref: null };
    // [FX9] 이번 토스로 얻은 냉정이 그 토스의 트립 가산을 되돌림(RULES §3.3-7a, trip 이벤트 cause: 'chill')
    if (e.t === 'trip' && e.cause === 'chill') c = { kind: 'coin', label: `냉정 덕분에 트립 +${Math.max(0, (tossEv ? tossEv.tripGain : 1) + e.delta)}`, ref: tossEv ? tossEv.inst : null };
    out.set(e, c);
  }
  return out;
}

/** toss 꼬리 이벤트의 순번(꼬리가 아니면 −1). 순서는 battle.js 의 토스 처리 순서. */
function tailRank0(e) {
  switch (e.t) {
    case 'status': return e.status === 'hex' ? 0 : -1;
    case 'foresight': return 1;
    case 'mojo': return e.delta < 0 ? 2 : -1;
    case 'calls': return e.delta < 0 ? 3 : -1;
    case 'luck': return 4;
    case 'trip': return 5;
    default: return -1;
  }
}

/** 던지기 직후 꼬리 이벤트(비용·콜·행운·트립)의 라벨. */
function tossCause(e, tossEv) {
  const base = { kind: 'toss', ref: tossEv ? tossEv.inst : null };
  if (!tossEv) return { ...base, label: '코인 던지기' };
  switch (e.t) {
    case 'calls': return { ...base, label: '콜 사용' };
    case 'luck': return { ...base, label: tossEv.hit ? '콜 적중' : tossEv.miss ? '콜 빗나감' : '콜' };
    case 'trip': return { ...base, label: tossEv.mode === 'push' ? '푸시 던지기' : '코인 던지기' };
    default: return { ...base, label: '코인 던지기' };
  }
}

/** 말풍선 문구("← …"). 라벨이 없는 원인(unknown)은 null. */
export function bubbleText(cause, delta = 1) {
  if (!cause || cause.kind === 'unknown') return null;
  switch (cause.kind) {
    case 'resonance': return `← ${cause.label} 보너스`;
    case 'turn': return `← ${delta < 0 ? '턴 시작 초기화' : cause.label}`;
    case 'species': return '← 종족 패시브';
    default: return cause.label ? `← ${cause.label}` : null;
  }
}

/** 「최근 변화」 한 줄: "+1 공명 ×4" · "-1 코인 던지기" · "+3 턴 시작". */
export function logLine(entry) {
  const sign = entry.delta > 0 ? `+${entry.delta}` : `${entry.delta}`.replace('-', '−');
  const c = entry.cause;
  let why = '';
  if (c && c.kind !== 'unknown') why = c.kind === 'turn' ? (entry.delta < 0 ? '턴 시작 초기화' : '턴 시작') : c.kind === 'species' ? '종족 패시브' : c.label;
  return why ? `${sign} ${why}` : sign;
}
