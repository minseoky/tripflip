// FX65: 피해 이벤트 → 타격 연출 배정(순수). 정본 docs/HIT_FX.md §3.4·§6.2·§7.1, 배정표 data/v2/hit_fx.json.
//  resolveHitFx(ev, ctx) → { fx, tone, pitch, level, source, face, jackpot, hit } | null
//   null = 기존 연출(적 → 플레이어, 터짐·녹음·자해, 알 수 없는 출처, 배정 없음·'default').
//  ctx = { table, events, index, coinOf(inst) → {id, face?}|null, hpOf?(target) }
export const LEVELS = Object.freeze(['small', 'normal', 'big', 'crit']);
export const LEVEL_NO = Object.freeze({ small: 0, normal: 1, big: 2, crit: 3 });

/** 배정표 로더 가드: 모양이 틀리면 null(→ 모든 피해가 기존 연출). ctx.raw2.hit_fx 에서 읽는다. */
export function hitFxTableOf(src) {
  const t = src && (src.raw2 ? src.raw2.hit_fx : src);
  if (!t || typeof t !== 'object' || !t.archetypes || typeof t.archetypes !== 'object' || !t.coins) return null;
  return t;
}

/** 피해량 4단계(§3.4). amount = hpLoss + blocked. 처치(hp 0)는 치명. 전부 막히면 'blocked', 피해 0 이면 null. */
export function levelOf(ev) {
  const hpLoss = ev.hpLoss || 0;
  const amount = ev.amount ?? hpLoss + (ev.blocked || 0);
  if (hpLoss <= 0) return (ev.blocked || 0) > 0 ? 'blocked' : null;
  if (hpLoss >= 30 || ev.hp === 0) return 'crit';
  if (hpLoss >= 15 || amount >= 20) return 'big';
  if (hpLoss >= 5) return 'normal';
  return 'small';
}

const isEntry = (e) => e && typeof e === 'object' && typeof e.fx === 'string';

/** 출처 역추적: 이 damage 앞에서 가장 가까운 유물 trigger / itemUsed. toss·payout·turnStart 를 만나면 끊는다. */
export function lastSource(events, index) {
  for (let j = index - 1; j >= 0; j--) {
    const e = events[j];
    if (!e) continue;
    if (e.t === 'trigger' && e.source === 'relic') return { type: 'relic', id: e.id };
    if (e.t === 'itemUsed') return { type: 'item', id: e.id };
    if (e.t === 'turnStart' || e.t === 'toss' || e.t === 'payout' || e.t === 'enemyMove') return null;
  }
  return null;
}

/** 코인 착지 면: 앞선 payout/toss 이벤트의 face, 없으면 코인 객체의 face. */
export function faceOfInst(events, index, inst, coin) {
  for (let j = index - 1; j >= 0; j--) {
    const e = events[j];
    if (e && e.inst === inst && (e.t === 'payout' || e.t === 'toss' || e.t === 'land') && e.face) return e.face;
    if (e && (e.t === 'turnStart')) break;
  }
  return (coin && coin.face) || null;
}

/** 다단 히트 몇 번째 타인가: 바로 앞에서 같은 source·inst·target 의 damage 가 이어진 수 + 1. */
export function hitIndexOf(events, index, ev) {
  if (!(ev.hits > 1)) return { i: 0, n: 1 };
  let c = 0;
  for (let j = index - 1; j >= 0; j--) {
    const e = events[j];
    if (e && e.t === 'damage' && e.source === ev.source && e.inst === ev.inst && e.target === ev.target) c++;
    else break;
  }
  return { i: Math.min(c, ev.hits - 1), n: ev.hits };
}

/** 배정 항목(Entry | {H,T}) 에서 면에 맞는 Entry. */
function pick(entry, face) {
  if (!entry) return null;
  if (isEntry(entry)) return entry;
  const f = face === 'T' ? 'T' : 'H';
  return entry[f] || entry[f === 'H' ? 'T' : 'H'] || null;
}

export function resolveHitFx(ev, ctx) {
  const table = ctx && ctx.table;
  if (!table || !ev || ev.t !== 'damage') return null;
  const level = levelOf(ev);
  if (!level) return null;
  const kinds = table.kinds || {};
  let entry = null;
  let source = null;
  let face = null;
  if (ev.kind === 'spikes') {
    // 가시 반격: 적(source)이 플레이어를 가시로 때린다 — 연출은 적 몸에서 플레이어 쪽(§6.2)
    entry = kinds.spikes;
    source = { type: 'kind', id: 'spikes' };
  } else if (ev.target === 'player' || ev.kind !== 'attack') return null; // 적 → 플레이어·터짐·녹음·nonAttack·자해: 기존
  else if (ev.inst) {
    const coin = ctx.coinOf ? ctx.coinOf(ev.inst) : null;
    if (!coin) return null;
    face = faceOfInst(ctx.events || [], ctx.index ?? 0, ev.inst, coin);
    entry = pick(table.coins[coin.id], face);
    source = { type: 'coin', id: coin.id };
  } else {
    const src = lastSource(ctx.events || [], ctx.index ?? 0);
    if (!src) return null; // 종족 패시브·알 수 없는 출처
    entry = (src.type === 'relic' ? table.relics : table.items) && (src.type === 'relic' ? table.relics : table.items)[src.id];
    source = src;
  }
  if (!isEntry(entry) || entry.fx === (table.default || 'default') || !table.archetypes[entry.fx]) return null;
  const tones = (table.archetypes[entry.fx] || {}).tones || [];
  const out = {
    fx: entry.fx,
    tone: tones.includes(entry.tone) ? entry.tone : tones[0],
    pitch: Number.isInteger(entry.pitch) ? entry.pitch : 0,
    level,
    source,
    face,
    jackpot: false,
    hit: hitIndexOf(ctx.events || [], ctx.index ?? 0, ev),
  };
  // 잭팟 면 규칙(§6.2): 배정 원형 위에 금화 코어를 덧씌우고 소리는 jackpot 으로 교체, 단계는 최소 '큼'
  if (face === 'J' && table.faces && table.faces.J && source.type === 'coin') {
    out.jackpot = true;
    if (level !== 'blocked' && LEVEL_NO[level] < LEVEL_NO.big) out.level = 'big';
  }
  return out;
}

/** 유물 정의에 무작위 적 피해가 있나(고르기 큐 대상). 정의 전체를 훑는다 — op:'damage' 의 target:'randomEnemy'. */
export function relicTargetsRandom(def) {
  const walk = (x) => {
    if (!x || typeof x !== 'object') return false;
    if (Array.isArray(x)) return x.some(walk);
    if (x.op === 'damage' && x.target === 'randomEnemy') return true;
    return Object.values(x).some(walk);
  };
  return walk(def);
}
