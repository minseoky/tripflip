// Rules v2 — 데이터 이전 migrateContentV2(rawV1) → { content, manual, warnings, counts } (REDESIGN_V2 §6, API_CONTRACT_V2 §14·§15).
// 순수 함수(메모리 변환): 입력 불변·결정론·fs 없음. 면 텍스트 faceText·유형 coinType·면 열기 faceHeatFor 도 여기서 낸다.
// 수동 32건(MANUAL_EXPECTED)은 엔진이 돌 수 있는 자동 대체값으로 변환하고 manual[] 에 보고한다.
// 사람이 다듬은 대체안은 data/v2/manual_resolved.json → applyResolved(content, resolved) 로 덮어쓴다(tools/migrate_v2.mjs).
import { buildKeywordsJson, buildHelpJson, RETIRED_TERMS } from './keywords.js';
import { CURSE_CHIPS } from './constants.js';
import { TERM, SOURCE_TERM } from './terms.js';
import { splitCondFace } from './facecond.js';
import { displayHeatFor, isPrefixHeatOp } from './heatdisplay.js';

function err(code, msg) {
  const e = new Error(msg);
  e.code = code;
  return e;
}
const clone = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export const MANUAL_EXPECTED = Object.freeze({
  coins: Object.freeze(['GLM_oracle_eye', 'UNC_prophecy', 'COM_call_card', 'COM_peek_lens', 'RAR_third_eye', 'UNC_insurance_chip', 'UNC_safety_net', 'RAR_house_key', 'RAR_dealer_glove', 'RAR_infinity_coin']),
  relics: Object.freeze(['REL_callers_ring', 'REL_prophets_tongue', 'REL_double_or_nothing', 'REL_pair_pin', 'REL_crystal_ball', 'REL_infinite_bag', 'REL_monks_calm']),
  items: Object.freeze(['ITM_oracle_lens']),
  enemies: Object.freeze(['EL_sand_sphinx']),
  bosses: Object.freeze(['BOSS_bishop_404', 'BOSS_the_house']),
  events: Object.freeze(['EV_tarot_slug', 'EV_vending_alien', 'EV_zen_garden', 'EV_mirror_booth']),
  species: Object.freeze(['SP_glim', 'SP_moog', 'SP_carapace', 'SP_zizi', 'SP_null', 'SP_echo']),
});

const CALL_IDENTITY = new Set(['GLM_oracle_eye', 'UNC_prophecy', 'COM_call_card', 'COM_peek_lens']);
const RELIC_DESIGNATED = new Set(['REL_infinite_bag', 'REL_monks_calm']);
const EVENT_DESIGNATED = new Set(['EV_vending_alien', 'EV_zen_garden', 'EV_mirror_booth']);

// ---------------------------------------------------------------- 표
const TAGS_V2 = ['strike', 'guard', 'trick', 'combo'];
const STATUS_V2 = ['strength', 'weak', 'vulnerable', 'melt', 'spikes', 'blessed', 'jinx', 'ember'];
const PLAYER_ONLY = new Set(['blessed', 'jinx', 'ember']);
const STATUS_NAME = { strength: '힘', weak: '약화', vulnerable: '취약', melt: '용해', spikes: '가시', blessed: '축복', jinx: '징크스', ember: '불씨' };
const REMOVED_COND_VARS = new Set(['luck', 'playerLuck', 'called', 'hit', 'pushed', 'calls', 'foresight', 'lastFace', 'tripSafe']);
const COND_RENAME = { trip: 'heat', playerTrip: 'playerHeat', edgesOnTable: 'jackpotsOnTable', lastTurnEdges: 'lastTurnJackpots' };
const BAD_SCALE = new Set(['luck', 'mojo', 'callsLeft', 'stacks']);
const MODIFIER_MAP = {
  luckBase: ['headsBonus', 1], luckPerTurn: ['headsBonus', 1], tripSafe: ['safeHeat', 1], tripMulBonus: ['multBonus', 10], mojoPerTurn: ['drawPerTurn', 1],
  firstTurnMojo: ['firstTurnDraw', 1], edgeBonus: ['jackpotBonus', 1], mergedEdgeBonus: ['jackpotBonus', 1], noTrip: ['noHeat', 1], tiltImmune: ['emberImmune', 1],
  ignoreFirstVibe: ['ignoreFirstJinx', 1], vibeReveal: ['hinderReveal', 1],
};
const MODIFIER_DROPPED = new Set(['calls', 'callMulPct', 'streakBonus', 'dazedOnBust', 'startForesight']);
const SOURCE_NAME = {
  // TERM1: 장소 변수(판·손)는 terms.js 의 조사 붙은 형태('판 위 코인 수'·'손의 코인 수')만 쓴다 — '판 코인 수' 류 명사 묶음 금지(docs/TERMS.md)
  heat: '열기', streak: '연속', streakAt: '연속', headsOnTable: '앞면 수', tailsOnTable: '뒷면 수', jackpotsOnTable: '잭팟 수', tableCount: SOURCE_TERM.tableCount,
  block: '방어', missingHp: '잃은 체력', strength: '힘', handSize: SOURCE_TERM.handSize, cursesOnTable: SOURCE_TERM.cursesOnTable, curses: '저주 수',
};
const VAR_NAME = { ...SOURCE_NAME, hp: '체력', hpPct: '체력%', turn: '턴', enemyCount: '적 수', targetHp: '적 체력', face: '면', gold: '칩' };
const CMP_NAME = { '>=': '이상', '<=': '이하', '>': '초과', '<': '미만', '==': '같음', '!=': '아님' };

// 플레이어 문구 용어 치환(순서 중요: 긴 말 먼저). 이름·flavor 에는 쓰지 않는다.
const TERM_SUB = [
  ['배드 트립', '터짐'], ['트립', '열기'], ['안전선', '식힘'], ['가장자리', '잭팟'], ['모조', '뽑기'], ['공명', '연속'], ['리토스', '뒤집기'], ['과열', '열기'],
  ['냉정', '식히기'], ['글리치', '징크스'], ['틸트', '불씨'], ['혼미', '불씨'], ['허약', '약화'], ['표적', '취약'], ['재생', '회복'], ['민첩', '방어'], ['기절', '약화'],
  ['행운', '축복'], ['예지', '뽑기'], ['테이블', '판'],
];
// 수치 의미가 바뀐 문장 규칙(용어 치환 전에 적용): 수정자 이전과 의미를 맞춘다.
const TEXT_RULES = [
  [/정산 배수가 트립 \+(\d+)만큼 오른다(\([^)]*\))?/g, (_, n) => `정산 배수 +${Number(n) / 10}`],
  [/\(배수 \+0\.\d\)/g, () => ''],
  [/\(배수 1\.7 → 2\.6\)/g, () => '(배수 2.2 → 3.0)'],
  [/(기본|턴 시작 시) 행운 ([+−-]?\d+)/g, (_, __, n) => `앞면 확률 ${n}%p`],
  [/확률 간섭\(저주·징크스·글리치·틸트·행운 감소\)/g, () => '나쁜 상태(징크스·불씨)'],
  [/틸트 면역\(안전선이 깎이지 않는다\)/g, () => '불씨 면역(턴 시작 열기가 늘지 않는다)'],
  [/안전선 \+(\d+)/g, (_, n) => `열기 ${n}칸은 공짜`],
  [/안전선 [−-](\d+)/g, (_, n) => `열기 ${n}칸 더 위험`],
  [/푸시 불가, /g, () => ''],
  [/축복 (\d+)\(앞면 \+\d+%, 턴마다 1 감소\)/g, (_, n) => `축복 ${n}(앞면 +${n * 10}%p, 턴마다 1 감소)`],
  [/냉정 (\d+)\([^)]*\)/g, (_, n) => `식히기 ${n}`],
  [/과열 (\d+)\([^)]*\)/g, (_, n) => `열기 +${n}`],
  [/^트립 −(\d+)\./g, (_, n) => `식히기 ${n}.`],
  [/\(트립은 안전선으로, 테이블 유지\)/g, () => '(열기와 판은 그대로)'],
];
const JOSA = { 은: ['은', '는'], 는: ['은', '는'], 이: ['이', '가'], 가: ['이', '가'], 을: ['을', '를'], 를: ['을', '를'] };
function withJosa(word, j) {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  const final = code >= 0 && code % 28 !== 0;
  return word + JOSA[j][final ? 0 : 1];
}
export function termSub(text) {
  if (typeof text !== 'string') return text;
  let t = text;
  for (const [re, f] of TEXT_RULES) t = t.replace(re, f);
  for (const [a, b] of TERM_SUB) t = t.replace(new RegExp(`${a}(은|는|이|가|을|를)?`, 'g'), (_, j) => (j ? withJosa(b, j) : b));
  return t.replace(/(?<![가-힣])콜(?!라)(은|는|이|가|을|를)?/g, (_, j) => (j ? withJosa('뽑기', j) : '뽑기'));
}

// ---------------------------------------------------------------- §15.3 faceHeatFor
export function dmgSum(effects) {
  let d = 0;
  for (const e of effects || []) {
    if (!e || typeof e !== 'object') continue;
    if (e.op === 'damage') d += (e.n || 0) * (e.times ?? 1) * (e.target === 'allEnemies' ? 1.5 : 1);
    else if (e.op === 'if') d += Math.max(dmgSum(e.then), dmgSum(e.else));
    else if (e.op === 'repeat') d += (e.n || 0) * dmgSum(e.effects);
  }
  return d;
}
export function faceHeatFor(face, { coinTrip = 1 } = {}) {
  const df = Math.floor(dmgSum((face && face.payout) || []));
  let h = df >= 9 ? 3 : df >= 6 ? 2 : df >= 1 ? 1 : 0;
  for (const e of (face && face.instant) || []) if (e && e.op === 'trip' && e.n > 0) h += e.n;
  if (coinTrip === 2) h += 1;
  return Math.min(h, 3);
}

// ---------------------------------------------------------------- §15.2 coinType
function hasOp(effects, op) {
  for (const e of effects || []) {
    if (!e || typeof e !== 'object') continue;
    if (e.op === op || hasOp(e.then, op) || hasOp(e.else, op) || hasOp(e.effects, op)) return true;
  }
  return false;
}
export function coinType(coin) {
  if (coin && coin.type) return coin.type;
  const H = (coin && coin.faces && coin.faces.H) || {};
  const T = (coin && coin.faces && coin.faces.T) || {};
  if ((H.heat || 0) >= 2 || (T.heat || 0) >= 2) return 'gamble';
  if (!(H.heat || 0) && !(T.heat || 0) && !hasOp(H.instant, 'heat') && !hasOp(T.instant, 'heat')) return 'safe';
  return 'prep';
}

// ---------------------------------------------------------------- §15.1 faceText
const FLIP_TEXT = { last: `${TERM.thisCoin} 뒤집기`, prev: `${TERM.prevCoin} 뒤집기`, choose: '코인 하나 뒤집기', allTails: '뒷면 전부 뒤집기', allHeads: '앞면 전부 뒤집기', all: `${TERM.onTable} 전부 뒤집기` };
const FLIP_TAILS_TEXT = { last: `${TERM.thisCoin}이 뒷면이면 뒤집기`, prev: `${TERM.prevCoin}이 뒷면이면 뒤집기` };
// FX33: 수치 한 덩어리를 구간별 세그먼트로 — base(기본값) · add(가산항 "+열기×3") · consume("(소진)"). 이어 붙이면 예전 문자열.
function amountParts(base, e) {
  const parts = [{ t: 'base', s: base }];
  const s = e.scale;
  if (s && s.by) {
    const tgt = /^targetStatus:/.test(s.by) ? String(s.by).slice(13) : '';
    const src = SOURCE_NAME[s.by] || (tgt ? `적 ${STATUS_NAME[tgt] || tgt}` : String(s.by));
    parts.push({ t: 'add', s: `+${src}${s.mul > 1 ? `×${s.mul}` : ''}${s.div > 1 ? `÷${s.div}` : ''}` });
    if (s.consume) parts.push({ t: 'consume', s: '(소진)' });
  }
  return parts;
}
const joinSegs = (segs) => segs.map((x) => x.s).join('');
// M1: 패턴 조건을 사람 말로 — 같은 글자만이면 "뒷면 3연속", 섞이면 "앞뒤앞"(판 끝에서 맞춘다)
const FACE_KO = { H: '앞면', T: '뒷면', J: '잭팟' };
const FACE_KO1 = { H: '앞', T: '뒤', J: '잭' };
function patternText(p) {
  const s = String(p);
  if (s.length > 1 && /^(.)\1*$/.test(s)) return `${FACE_KO[s[0]] || s[0]} ${s.length}연속`;
  return [...s].map((ch) => FACE_KO1[ch] || ch).join('');
}
// FX61: 조건 문구 → 끝말. 섞인 패턴(앞뒤앞)은 '순서면', 나머지는 '이면'(받침 없는 말도 이다+면 으로 이면).
const condEnding = (t) => (/^[앞뒤잭]{2,}$/.test(t) ? `${t} 순서면` : `${t}이면`);
function condText(c) {
  if (!c || typeof c !== 'object') return '조건';
  if (c.pattern) return patternText(c.pattern);
  if (c.all) return c.all.map(condText).join(' & ');
  if (c.any) return c.any.map(condText).join(' 또는 ');
  if (c.not) return `${condText(c.not)} 아님`;
  if (c.var === 'face' && c.op === '==' && c.value === 3) return '잭팟';
  return `${VAR_NAME[c.var] || String(c.var)} ${c.value} ${CMP_NAME[c.op] || ''}`.trim();
}
const seg = (t, s) => ({ t, s });
// FX33: 효과 하나 → 세그먼트 배열(순수). 이어 붙이면 면 문구. side = 조건문 안의 자리('good'|'else'|null) — 수치 구간(add·consume)에 붙는다.
function effectSegs(e, names, side = null) {
  const tag = (parts) => (side ? parts.map((p) => (p.t === 'base' ? seg(side, p.s) : { ...p, side })) : parts);
  if (!e || typeof e !== 'object') return [seg(side || 'text', '효과')];
  const n = e.n;
  const one = (s) => [seg(side || 'text', s)];
  switch (e.op) {
    case 'damage': {
      const pre = e.target === 'allEnemies' ? '모든 적 ' : e.target === 'randomEnemy' ? '무작위 적 ' : e._single ? '적 하나 ' : '';
      return tag(amountParts(pre + (e.times > 1 ? `피해 ${n}×${e.times}` : `피해 ${n}`), e));
    }
    case 'block': return tag(amountParts(`방어 ${n}`, e));
    case 'heal': return one(`${e.target === 'allEnemies' ? '모든 적 ' : e.target === 'enemy' ? '적 ' : ''}회복 ${n}`);
    case 'gold': return one(`칩 ${n < 0 ? '−' : '+'}${Math.abs(n)}`);
    case 'loseHp': return one(`체력 −${n}`);
    case 'maxHp': return one(n < 0 ? `최대 체력 −${-n}` : `최대 체력 +${n}`);
    case 'apply': {
      const nm = STATUS_NAME[e.status] || e.status;
      if (PLAYER_ONLY.has(e.status) || e.target === 'self' || e.target === 'player') return one(`${nm} ${n}`);
      return one(`${e.target === 'allEnemies' ? '모든 적 ' : '적 '}${nm} ${e.status === 'strength' && n > 0 ? '+' : ''}${n}`);
    }
    case 'cleanse': return one(e.status === 'debuffs' ? '나쁜 상태 제거' : `${STATUS_NAME[e.status] || e.status} 제거`);
    case 'draw': return one(`뽑기 ${n}`);
    case 'heat': return one(`🔥${n}`); // FX82: 조건·분기 안의 열기 상승(최상위 무조건 heat 는 면 접두 🔥 에 합쳐진다)
    case 'cool': return one(`식히기 ${n}`);
    case 'flip':
      // FX76: 잭팟 편집(flip:'tails')이 붙인 onlyFace — 뒷면인 코인만 뒤집는다
      if (e.onlyFace === 'T') return one(FLIP_TAILS_TEXT[e.target] || '뒷면이면 뒤집기');
      return one(FLIP_TEXT[e.target] || '뒤집기');
    case 'clone': return one(`${e.target === 'prev' ? `${TERM.prevCoin} 복제` : `${TERM.thisCoin} 복제`}${e.n > 1 ? ` ${e.n}` : ''}`);
    case 'vanishCoin':
      if (e.tag === 'curse') return one(`${TERM.inHand} 저주 코인 ${e.n ?? 1}장 소멸`);
      if (e.from === 'hand' && e.select === 'random') return one(`${TERM.hand}에서 코인 ${e.n ?? 1}장 소멸`);
      return one(e.from === 'self' || !e.from ? `${TERM.thisCoin} 소멸` : `코인 소멸 ${e.n ?? 1}`);
    case 'addCoin': return one(`${(names && names[e.coin]) || '코인'} ${e.n > 1 ? `+${e.n}` : '추가'}`); // FX78: 열기 접두가 붙어도 24자 안에 들도록
    case 'summon': return one('소환');
    case 'if': {
      const c = e.cond;
      const first = (e.then || [])[0];
      const cost = c && c.op === '>=' && c.value === 1 && first && first.op === 'vanishCoin' && first.tag === 'curse';
      // 비용이 든 조건("손의 저주 코인 1장 소멸하면 …")은 소멸 효과 자체가 조건 칸에 온다(손에 저주가 있어야 일어난다).
      // FX61: 조건은 끝말(이면·하면·있으면·순서면)로 맺고 "조건이면 성공 혹은 실패" 로 읽는다. 끝말 목록은 facecond.js COND_END 와 같아야 한다.
      const condS = cost ? `${joinSegs(effectSegs(first, names))}하면` : c && c.op === '>=' && c.value === 1 && c.var === 'cursesInHand' ? `${TERM.hand}에 저주 코인이 있으면`
        : c && c.op === '>=' && c.value === 1 && c.var === 'cursesOnTable' ? `${TERM.table}에 저주 코인이 있으면` : condEnding(condText(c));
      const out = [seg('cond', `${condS} `)];
      out.push(...listSegs(cost ? e.then.slice(1) : e.then, names, 'good'));
      if (e.else && e.else.length) {
        // 성공 쪽이 전체 공격이면 실패 쪽 단일 피해는 '적 하나'를 밝힌다(전체 or 단일이 글자에서 갈리게)
        const wide = (e.then || []).some((x) => x.op === 'damage' && x.target === 'allEnemies');
        const els = wide ? e.else.map((x) => (x.op === 'damage' && !x.target ? { ...x, _single: true } : x)) : e.else;
        out.push(seg('or', ' 혹은 '), ...listSegs(els, names, 'else'));
      }
      return out;
    }
    case 'repeat': return one(`(${listText(e.effects, names)})×${n}`);
    default: return one('효과');
  }
}
function listSegs(list, names, side = null) {
  const out = [];
  (list || []).forEach((e, i) => { if (i) out.push(seg(side || 'sep', ' · ')); out.push(...effectSegs(e, names, side)); });
  return out.length ? out : [seg(side || 'text', '없음')];
}
const listText = (list, names) => joinSegs(listSegs(list, names));
// 고정형 저주 면 = "<칩>: 효과 · 효과"(양면 동일), endTurnHeld 의 "남기면" 한 줄 = "손에 남으면: 효과"(CURSE_V2 §7).
export function curseLine(def, names = {}) {
  return `${CURSE_CHIPS[def.timing]}: ${listText(def.effects, names)}`;
}
/** 면 문구 한 줄의 글자 수 한도(조건 문구는 두 줄: 조건이면 / 성공 혹은 실패 — 줄마다 적용). */
export const FACE_LINE_MAX = 24;
/** 면 문구를 줄로 나눈다: "조건이면 성공 혹은 실패" → ["🔥3 뒷면 3연속이면", "전체 피해 12 혹은 피해 4"], 그 밖에는 한 줄. */
export function faceLines(text) {
  const t = String(text || '');
  const sp = splitCondFace(t);
  if (!sp) return [t];
  const head = `${sp.heat}${sp.pre ? `${sp.pre} · ` : ''}${sp.cond}`;
  return [head, t.slice(head.length + 1)];
}
/**
 * FX33: 면 문구 세그먼트 [{t,s}] — t = heat(🔥n) · cond(조건이면) · good(참인 결과) · or(혹은) · else(거짓 결과) · base/add/consume(수치 구간, side 가 있으면 어느 쪽) · sep(·) · text.
 * 이어 붙이면 faceTextPlain 과 같다. 24자 한도는 줄(faceLines)마다 — 넘으면 "모든 적 " 을 "전체 " 로 줄인다.
 */
export function faceText(face, { names = {}, curse = null } = {}) {
  const f = face || {};
  if (curse && curse.mode === 'fixed') return [seg('text', curseLine(curse, names))];
  const segs = [];
  // FX82: 접두 🔥 = 면 열기 + 무조건 즉시 heat op 합(displayHeatFor). 합쳐진 op 는 토막으로 다시 쓰지 않는다.
  const dh = displayHeatFor(f);
  if (dh > 0) segs.push(seg('heat', `🔥${dh} `));
  // FX44: 잭팟 분기(if face==잭팟)는 면 문구에서 빼고(일반 결과만) 잭팟 줄(jackpotSegs)이 따로 말한다.
  const rest = resolveJackpot([...(f.instant || []).filter((e) => !isPrefixHeatOp(e)), ...(f.payout || [])], false);
  if (rest.length || !(dh > 0) || f.heat > 0 && dh === f.heat) segs.push(...listSegs(rest, names));
  else segs[0] = seg('heat', `🔥${dh}`); // 열기 op 뿐인 면은 "🔥n" 만(뒤 공백 없음)
  const lines = faceLines(joinSegs(segs));
  const long = lines.some((l) => [...l].length > FACE_LINE_MAX);
  return long ? segs.map((x) => ({ ...x, s: x.s.replaceAll('모든 적 ', '전체 ') })) : segs;
}
// FX44: 잭팟 분기 = 조건이 정확히 face==잭팟(3)인 if. 엔진은 잭팟(face J)일 때 H·T 두 면의 효과를 다 실행하고 이 분기는 then 쪽이 된다.
const isJackpotIf = (e) => !!e && e.op === 'if' && !!e.cond && e.cond.var === 'face' && e.cond.op === '==' && e.cond.value === 3;
/** 효과 리스트에서 잭팟 분기를 풀어 낸다: jackpot=true 면 then 을 채택, false 면 else(없으면 제거). 순수. */
function resolveJackpot(list, jackpot) {
  const out = [];
  for (const e of list || []) {
    if (isJackpotIf(e)) out.push(...resolveJackpot(jackpot ? e.then : e.else, jackpot));
    else out.push(e);
  }
  return out;
}
// ---------------------------------------------------------------- FX76 잭팟 편집(coin.jackpotEdit)
// 잭팟(J)의 기본은 앞면·뒷면 효과를 둘 다(즉시 H→T, 정산 H→T). 두 효과가 서로 깎는 코인은 데이터 jackpotEdit 로 잭팟 효과를 명시한다:
//   omit: [{ face?: 'H'|'T', op?, status?, target?, from? }] — 그 면(없으면 두 면)의 최상위 효과 중 조건이 모두 맞는 것을 뺀다(op 없으면 면 전체).
//   flip: 'tails'  — 남은 자동 뒤집기(직전 코인·이 코인)는 뒷면인 코인만 뒤집는다(효과에 onlyFace:'T'). 고르기 뒤집기는 건너뛸 수 있어 그대로.
//   add: { instant?: [], payout?: [] } — 잭팟 때만 더하는 효과(두 면 뒤에 붙는다).
// 강화(up)·면 교환(swapped)·면 이식(faceFrom)은 면 단위로 반영된다(coinView 가 면마다 jackpotPart 를 부른다).
export const JACKPOT_EDIT_KEYS = Object.freeze(['omit', 'flip', 'add', 'rule']);
const omitHit = (e, f, omit) => (omit || []).some((o) => (o.face === undefined || o.face === f)
  && (o.op === undefined || o.op === e.op) && (o.status === undefined || o.status === e.status)
  && (o.target === undefined || o.target === e.target) && (o.from === undefined || o.from === e.from));
const tailsFlip = (list) => list.map((e) => (e.op === 'flip' && ['prev', 'last'].includes(e.target) ? { ...e, onlyFace: 'T' } : e));
/** 원래 면 f(H|T)의 잭팟 몫 { instant, payout } — face 는 강화가 반영된 면, edit 는 그 면을 가진 코인의 jackpotEdit. 순수. */
export function jackpotPart(face, f, edit) {
  const fd = face || {};
  const pick = (list) => {
    const kept = (list || []).filter((e) => !(edit && omitHit(e, f, edit.omit)));
    return edit && edit.flip === 'tails' ? tailsFlip(kept) : kept;
  };
  return { instant: pick(fd.instant), payout: pick(fd.payout) };
}
/** 잭팟 때 엔진이 실행하는 효과 { instant, payout, custom }. coin 은 coinView(jackpotFace 가 있으면 그대로) 또는 데이터 {faces, jackpotEdit}. */
export function jackpotFaceOf(coin) {
  if (coin && coin.jackpotFace) return coin.jackpotFace;
  const faces = (coin && coin.faces) || {};
  const edit = (coin && coin.jackpotEdit) || null;
  const H = jackpotPart(faces.H, 'H', edit);
  const T = jackpotPart(faces.T, 'T', edit);
  const add = (edit && edit.add) || {};
  const instant = [...H.instant, ...T.instant, ...(add.instant || [])];
  const payout = [...H.payout, ...T.payout, ...(add.payout || [])];
  const plain = [...((faces.H || {}).instant || []), ...((faces.T || {}).instant || []), ...((faces.H || {}).payout || []), ...((faces.T || {}).payout || [])];
  return { instant, payout, custom: !same([...instant, ...payout], plain) };
}
// 엔진 faceLists(battle.js)와 같은 순서: 즉시(H·T·추가) → 정산(H·T·추가).
const jackpotLists = (coin) => {
  const j = jackpotFaceOf(coin);
  return [...j.instant, ...j.payout];
};
/** 잭팟 분기가 있는 코인인가. coin 은 {faces:{H,T}} 모양이면 된다(데이터·coinView 둘 다). */
export function hasJackpotBranch(coin) {
  return jackpotLists(coin).some(isJackpotIf);
}
/** 잭팟 효과가 "앞면 + 뒷면 그대로"가 아닌 코인인가(= 잭팟 줄을 가지는 코인): 잭팟 분기(FX44) 또는 잭팟 편집(FX76). */
export function hasJackpotLine(coin) {
  return hasJackpotBranch(coin) || jackpotFaceOf(coin).custom;
}
// 잭팟 줄 표시용: 바로 이웃한 같은 효과(뽑기·식히기·열기 +·같은 상태 부여, 비례 없음)는 합쳐 쓴다 — 실행 결과가 같다(엔진은 따로 실행).
// 피해·방어는 타수·내림이 달라 합치지 않는다.
const MERGE_OPS = new Set(['draw', 'cool', 'heat', 'apply']);
const mergeKey = (e) => (e && MERGE_OPS.has(e.op) && !e.scale && Number.isFinite(e.n) && e.n > 0 ? `${e.op}|${e.status ?? ''}|${e.target ?? ''}` : null);
function mergeAdjacent(list) {
  const out = [];
  for (const e of list) {
    const last = out[out.length - 1];
    const k = mergeKey(e);
    if (k && last && mergeKey(last) === k) out[out.length - 1] = { ...last, n: last.n + e.n };
    else out.push(e);
  }
  return out;
}
/** 잭팟 줄 세그먼트: 엔진이 잭팟 때 실제로 하는 일(분기는 then 채택, 편집 반영, 열기 0). 줄이 없는 코인은 []. */
export function jackpotSegs(coin, { names = {} } = {}) {
  if (!hasJackpotLine(coin)) return [];
  const all = resolveJackpot(jackpotLists(coin), true);
  const dh = displayHeatFor({ instant: all }); // FX82: 잭팟 줄도 열기는 접두 🔥n 한 토막(면 열기는 0)
  const list = mergeAdjacent(all.filter((e) => !isPrefixHeatOp(e)));
  if (list.length === 0 && dh === 0) return [seg('text', '효과 없음')]; // FX76: 대가만 있던 저주의 잭팟
  if (dh > 0 && list.length === 0) return [seg('heat', `🔥${dh}`)];
  return [...(dh > 0 ? [seg('heat', `🔥${dh} `)] : []), ...listSegs(list, names)]; // 화면이 줄바꿈하므로 24자 줄임("전체")은 쓰지 않는다
}
/** 잭팟 줄 문구(없으면 ''). */
export function jackpotLine(coin, opts) {
  return joinSegs(jackpotSegs(coin, opts));
}

/** faceText 의 문자열 형태(데이터 text 정본·v1 호환·테스트). */
export function faceTextPlain(face, opts) {
  return joinSegs(faceText(face, opts));
}

// ---------------------------------------------------------------- 효과·조건 변환(§14.1)
function mkState(kind, id) {
  return { kind, id, flags: new Set(), warns: [], numFix: [] };
}
function applyConv(e) {
  const n = e.n;
  const keep = (extra) => ({ ...e, ...extra });
  switch (e.status) {
    case 'chill': return { op: 'cool', n };
    case 'hype': return { op: 'heat', n };
    case 'regen': return { op: 'heal', n };
    case 'dexterity': return { op: 'block', n: 3 * n };
    case 'blessed': case 'jinx': return keep({ n: Math.ceil(n / 2) });
    case 'hex': return keep({ status: 'jinx' });
    case 'glitch': return keep({ status: 'jinx', n: 1 });
    case 'tilt': return keep({ status: 'ember' });
    case 'dazed': return keep({ status: 'ember', n: 1 });
    case 'frail': return keep({ status: 'weak' });
    case 'marked': return keep({ status: 'vulnerable', n: 1 });
    case 'stun': return keep({ status: 'weak', n: 2 });
    default: return { ...e };
  }
}
function convScale(e, st) {
  if (!e.scale) return e;
  const by = e.scale.by;
  if (BAD_SCALE.has(by)) {
    st.flags.add('badScale');
    const { scale, ...rest } = e;
    return rest;
  }
  const out = { ...e, scale: { ...e.scale } };
  if (by === 'trip') out.scale.by = 'heat';
  else if (by === 'edgesOnTable') out.scale.by = 'jackpotsOnTable';
  return out;
}
// ai: true 면 적 reactive 문맥(playerLuck → playerBlessed 로 근사 대체), 아니면 대응 없는 변수는 절대 참이 아닌 조건으로 바꾼다.
function convCond(c, st, ai) {
  if (!c || typeof c !== 'object') return c;
  if (c.all) return { ...c, all: c.all.map((x) => convCond(x, st, ai)) };
  if (c.any) return { ...c, any: c.any.map((x) => convCond(x, st, ai)) };
  if (c.not) return { ...c, not: convCond(c.not, st, ai) };
  if (c.pattern !== undefined) return { ...c, pattern: String(c.pattern).replace(/E/g, 'J') };
  if (typeof c.var === 'string') {
    if (COND_RENAME[c.var]) return { ...c, var: COND_RENAME[c.var] };
    if (REMOVED_COND_VARS.has(c.var)) {
      st.flags.add('badVar');
      if (ai && c.var === 'playerLuck') return { ...c, var: 'playerBlessed', value: Math.max(1, Math.ceil((c.value || 0) / 10)) };
      return { var: 'heat', op: '<', value: 0 };
    }
  }
  return c;
}
// 한 효과 → 효과 배열. run=true 는 이벤트(런) 문맥.
function convEffect(e, st, run, ai) {
  if (!e || typeof e !== 'object') return [e];
  switch (e.op) {
    case 'trip': return e.n > 0 ? [{ op: 'heat', n: e.n }] : e.n < 0 ? [{ op: 'cool', n: -e.n }] : [];
    case 'luck': {
      const k = Math.max(1, Math.round(Math.abs(e.n) / 10));
      const a = Math.abs(e.n);
      for (const sign of e.n >= 0 ? ['+', ''] : ['−', '-']) st.numFix.push([`행운 ${sign}${a}`, `${e.n >= 0 ? '축복' : '징크스'} ${k}`]);
      return [{ op: 'apply', status: e.n >= 0 ? 'blessed' : 'jinx', n: k }];
    }
    case 'mojo': return [{ op: 'draw', n: e.n }];
    case 'calls': st.flags.add('calls'); return [{ op: 'draw', n: e.n }];
    case 'retoss': return [{ op: 'flip', target: e.target }];
    case 'foresee':
      st.flags.add('foresee');
      return run ? [{ op: 'nextCombat', status: 'blessed', n: 1 }] : [{ op: 'draw', n: 1 }];
    case 'vision': st.flags.add('vision'); return [];
    case 'doubleStatus': case 'discard': return [];
    case 'apply': {
      const c = applyConv(e);
      if ((e.status === 'blessed' || e.status === 'jinx') && c.n !== e.n) st.numFix.push([`${STATUS_NAME[e.status]} ${e.n}`, `${STATUS_NAME[e.status]} ${c.n}`]);
      return [c];
    }
    case 'if': {
      const out = { ...e, cond: convCond(e.cond, st, ai), then: convList(e.then, st, run, ai) };
      if (e.else) out.else = convList(e.else, st, run, ai);
      return [out];
    }
    case 'repeat': return [{ ...e, effects: convList(e.effects, st, run, ai) }];
    case 'damage': case 'block': return [convScale({ ...e }, st)];
    case 'combat': {
      const out = clone(e);
      if (e.playerStatus) {
        out.playerStatus = {};
        for (const [k, v] of Object.entries(e.playerStatus)) {
          const c = applyConv({ op: 'apply', status: k, n: v });
          if (c.op === 'apply') out.playerStatus[c.status] = Math.max(out.playerStatus[c.status] || 0, c.n);
        }
      }
      return [out];
    }
    case 'nextCombat': {
      const c = applyConv({ op: 'apply', status: e.status, n: e.n });
      return c.op === 'apply' ? [{ ...e, status: c.status, n: c.n }] : [];
    }
    case 'modifier': {
      const m = MODIFIER_MAP[e.key];
      if (e.key === 'startForesight') { st.flags.add('startForesight'); return [{ ...e, key: 'headsBonus', n: 5 * e.n }]; }
      if (MODIFIER_DROPPED.has(e.key)) { st.flags.add('droppedModifier'); return []; }
      return [m ? { ...e, key: m[0], n: e.n * m[1] } : { ...e }];
    }
    default: return [clone(e)];
  }
}
function convList(list, st, run, ai) {
  return (list || []).flatMap((e) => convEffect(e, st, run, ai));
}

// ---------------------------------------------------------------- 단계 규칙(코인 면 instant/payout 재배치)
const I_OPS = new Set(['loseHp', 'apply', 'cleanse', 'draw', 'heat', 'cool', 'flip', 'clone', 'vanishCoin', 'addCoin']);
const P_OPS = new Set(['damage', 'block', 'heal', 'loseHp', 'maxHp', 'apply', 'cleanse']);
function allowedIn(e, set) {
  if (!e || typeof e !== 'object') return true;
  if (e.op === 'if') return [...(e.then || []), ...(e.else || [])].every((x) => allowedIn(x, set));
  if (e.op === 'repeat') return (e.effects || []).every((x) => allowedIn(x, set));
  return set.has(e.op);
}
function relocate(instant, payout) {
  const I = [];
  const toPayout = [];
  for (const e of instant) (allowedIn(e, I_OPS) || !allowedIn(e, P_OPS) ? I : toPayout).push(e);
  const P = [];
  const toInstant = [];
  for (const e of payout) (allowedIn(e, P_OPS) || !allowedIn(e, I_OPS) ? P : toInstant).push(e);
  return { instant: [...I, ...toInstant], payout: [...toPayout, ...P] };
}

// v1 면(+강화 부분 병합) → { heat, instant, payout }
function convFace(v1face, st, coinTrip) {
  const f = v1face || {};
  const heat = faceHeatFor(f, { coinTrip });
  const rawInstant = [];
  for (const e of f.instant || []) {
    if (e && e.op === 'trip' && e.n > 0) continue;
    if (e && e.op === 'vision') {
      st.flags.add('vision');
      for (const t of e.triggers || []) {
        if (t.on === 'call') { st.flags.add('callTrigger'); st.warns.push(['DROPPED_TRIGGER', `비전 call 트리거 삭제`]); continue; }
        rawInstant.push(...convList(t.effects, st, false, false));
      }
      continue;
    }
    rawInstant.push(...convEffect(e, st, false, false));
  }
  const rawPayout = convList(f.payout, st, false, false);
  const { instant, payout } = relocate(rawInstant, rawPayout);
  return { heat, instant, payout };
}

function convCoin(c, st, names, warnings) {
  const out = clone(c);
  for (const k of ['cost', 'trip', 'edge', 'retain', 'faces', 'up', 'tags']) delete out[k];
  const coinTrip = c.trip ?? 1;
  const base = {};
  const faces = {};
  for (const F of ['H', 'T']) {
    base[F] = convFace(c.faces && c.faces[F], st, coinTrip);
    faces[F] = { heat: base[F].heat, instant: base[F].instant, payout: base[F].payout, text: '' };
  }
  for (const F of ['H', 'T']) faces[F].text = faceTextPlain(faces[F], { names });
  let up;
  if (c.up) {
    up = {};
    for (const F of ['H', 'T']) {
      const u = c.up[F];
      if (!u) continue;
      const b1 = (c.faces && c.faces[F]) || {};
      const merged = { instant: 'instant' in u ? u.instant : b1.instant, payout: 'payout' in u ? u.payout : b1.payout };
      const M = convFace(merged, st, coinTrip);
      const f = { heat: M.heat };
      if ('instant' in u || !same(M.instant, base[F].instant)) f.instant = M.instant;
      if ('payout' in u || !same(M.payout, base[F].payout)) f.payout = M.payout;
      f.text = faceTextPlain(M, { names });
      up[F] = f;
    }
    if (c.up.heads !== undefined) up.heads = c.up.heads;
  }
  // E 면 안의 비전·콜 등은 버려지지만 수동 판정에는 센다
  for (const F of ['E']) {
    for (const src of [c.faces && c.faces[F], c.up && c.up[F]]) {
      if (src && hasOp(src.instant, 'vision')) st.flags.add('vision');
      if (src && (hasOp(src.instant, 'calls') || hasOp(src.instant, 'foresee'))) st.flags.add('calls');
    }
  }
  const tags = [];
  for (const t of c.tags || []) if (TAGS_V2.includes(t) && !tags.includes(t)) tags.push(t);
  if (out.rarity === 'curse') tags.splice(0, tags.length, 'curse'); // CURSE_V2: 저주는 curse 태그·기본 시점(첫 토스 뒤, 토스형)
  const res = { id: out.id, name: out.name, rarity: out.rarity, species: out.species, heads: out.heads, jackpot: c.edge ?? 2, tags: tags.length ? tags : ['trick'] };
  if (out.rarity === 'curse') res.curse = { timing: 'firstToss', mode: 'toss' };
  if (out.vanish !== undefined) res.vanish = out.vanish;
  res.faces = faces;
  res.type = coinType({ faces });
  if (up) res.up = up;
  for (const k of Object.keys(out)) if (!(k in res)) res[k] = out[k];
  for (const [F, f] of [['H', faces.H], ['T', faces.T], ['upH', up && up.H], ['upT', up && up.T]]) {
    if (f && [...f.text].length > 24) warnings.push({ code: 'TEXT_LONG', kind: 'coins', id: c.id, msg: `면 ${F} 텍스트 ${[...f.text].length}자: ${f.text}` });
  }
  return res;
}

// ---------------------------------------------------------------- 수정자·트리거
function convModifiers(m, st) {
  if (!m) return undefined;
  const out = {};
  const mapped = new Set();
  for (const [k, v] of Object.entries(m)) {
    if (MODIFIER_DROPPED.has(k)) { st.flags.add('droppedModifier'); st.warns.push(['DROPPED_MODIFIER', `수정자 ${k} 삭제(대체 없음)`]); continue; }
    const map = MODIFIER_MAP[k];
    if (!map) { out[k] = clone(v); continue; }
    const [nk, mul] = map;
    mapped.add(nk);
    if (typeof v === 'boolean') out[nk] = out[nk] || v;
    else out[nk] = (out[nk] || 0) + v * mul;
  }
  for (const k of mapped) if (out[k] === 0) delete out[k];
  return out;
}
function convTriggers(list, st, run) {
  if (!list) return undefined;
  const out = [];
  for (const t of list) {
    if (t.on === 'call') { st.flags.add('callTrigger'); st.warns.push(['DROPPED_TRIGGER', 'call 트리거 삭제']); continue; }
    const nt = { ...t };
    if (t.on === 'edge') nt.on = 'jackpot';
    else if (t.on === 'playerEdge') nt.on = 'playerJackpot';
    if (t.filter) {
      const f = {};
      for (const [k, v] of Object.entries(t.filter)) {
        if (k === 'pushed' || k === 'called' || k === 'hit') { st.flags.add('badFilter'); continue; }
        f[k] = k === 'face' && v === 'E' ? 'J' : v;
      }
      if (Object.keys(f).length) nt.filter = f;
      else delete nt.filter;
    }
    nt.effects = convList(t.effects, st, run, false);
    if (!nt.effects.length) { st.warns.push(['DROPPED_TRIGGER', `${t.on} 트리거의 효과가 모두 사라져 삭제`]); continue; }
    out.push(nt);
  }
  return out;
}

// BUST1: v1 유물의 터짐 무효·판 보존·되감기는 v2 에 없다 — 터진 뒤 보상으로 바꾼다(정본: data/v2/relics.json)
const BUST1_AFTER_BUST = Object.freeze({
  REL_insurance: { text: '전투마다 첫 터짐 뒤 방어 10을 얻어요.', triggers: [{ on: 'afterBust', once: true, effects: [{ op: 'block', n: 10, target: 'player' }] }] },
  REL_time_loop: { text: '전투마다 첫 터짐 뒤 뽑기 3.', triggers: [{ on: 'afterBust', once: true, effects: [{ op: 'draw', n: 3 }] }] },
  REL_curse_bond: {
    text: '손에 저주가 있을 때 터지면 방어 6을 얻어요.',
    triggers: [{ on: 'afterBust', effects: [{ op: 'if', cond: { var: 'cursesInHand', op: '>=', value: 1 }, then: [{ op: 'block', n: 6, target: 'player' }] }] }],
  },
});

function convRelicLike(r, kind, st) {
  if (kind === 'relics' && BUST1_AFTER_BUST[r.id]) {
    const { manual, ...rest } = clone(r);
    return { ...rest, ...clone(BUST1_AFTER_BUST[r.id]) };
  }
  const out = clone(r);
  if (r.modifiers) out.modifiers = convModifiers(r.modifiers, st);
  if (r.triggers) out.triggers = convTriggers(r.triggers, st, false);
  if (r.manual) out.manual = { ...r.manual, effects: convList(r.manual.effects, st, false, false) };
  if (r.effects) out.effects = convList(r.effects, st, false, false);
  if (out.modifiers && !Object.keys(out.modifiers).length) delete out.modifiers;
  if (out.triggers && !out.triggers.length) delete out.triggers;
  return out;
}

function convAi(ai, st) {
  if (!ai) return ai;
  const out = { ...ai };
  if (ai.rules) out.rules = ai.rules.map((r) => ({ ...r, when: convCond(r.when, st, true) }));
  if (ai.fallback) out.fallback = convAi(ai.fallback, st);
  if (ai.phases) {
    out.phases = ai.phases.map((p) => {
      const np = { ...p };
      if (p.until) np.until = convCond(p.until, st, true);
      if (p.onEnter) np.onEnter = convList(p.onEnter, st, false, true);
      if (p.ai) np.ai = convAi(p.ai, st);
      return np;
    });
  }
  return out;
}
const VIBE_TYPE = { luck: 'jinx', hex: 'jinx', glitch: 'jinx', tilt: 'ember', mixed: 'mixed', jinx: 'jinx' };
function convVibe(v) {
  if (!v) return v;
  let text = String(v.text || '');
  text = text.replace(/행운\s*[−-]\s*(\d+)/g, (_, n) => `징크스 ${Math.max(1, Math.round(Number(n) / 10))}`);
  text = text.replace(/(저주|글리치)\s*(\d+)/g, (_, w, n) => (w === '글리치' ? '징크스 1' : `징크스 ${n}`)).replace(/틸트/g, '불씨');
  return { ...v, type: VIBE_TYPE[v.type] || v.type, text };
}
const STATUS_IMMUNE_MAP = { frail: 'weak', marked: 'vulnerable', hex: 'jinx', glitch: 'jinx', tilt: 'ember', dazed: 'ember' };
function convEnemy(e, st) {
  const out = clone(e);
  out.moves = {};
  for (const [mid, m] of Object.entries(e.moves || {})) out.moves[mid] = { ...m, effects: convList(m.effects, st, false, false) };
  if (e.ai) out.ai = convAi(e.ai, st);
  if (e.triggers) out.triggers = convTriggers(e.triggers, st, false);
  if (e.vibe !== undefined) out.vibe = convVibe(e.vibe);
  if (e.immune) out.immune = [...new Set(e.immune.map((s) => STATUS_IMMUNE_MAP[s] || s).filter((s) => STATUS_V2.includes(s)))];
  if (e.modifiers) out.modifiers = convModifiers(e.modifiers, st);
  return out;
}
function convEvent(ev, st) {
  const out = clone(ev);
  out.choices = (ev.choices || []).map((ch) => {
    const nc = { ...ch };
    if (typeof ch.label === 'string') nc.label = ch.label.replace(/행운 기본 ([+−-]?\d+)/g, '앞면 확률 $1%p');
    if (ch.require) nc.require = convCond(ch.require, st, false);
    if (ch.effects) nc.effects = convList(ch.effects, st, true, false);
    if (ch.chance) {
      nc.chance = { ...ch.chance };
      if (ch.chance.effects) nc.chance.effects = convList(ch.chance.effects, st, true, false);
      if (ch.chance.else) nc.chance.else = convList(ch.chance.else, st, true, false);
    }
    return nc;
  });
  return out;
}

// ---------------------------------------------------------------- constants·acts
const V2_STATUS_RANGE = { strength: [-99, 99], weak: [0, 99], vulnerable: [0, 99], melt: [0, 99], spikes: [0, 99], blessed: [0, 6], jinx: [0, 6], ember: [0, 5] };
const CARRY_V1 = ['START_GOLD', 'REST_HEAL_PCT', 'ACT_HEAL_PCT', 'REMOVE_BASE', 'REMOVE_STEP', 'SKIP_GOLD', 'GOLD', 'ITEM_DROP_PCT', 'RARITY_WEIGHTS', 'REWARD_CHOICES', 'POUCH_DUPLICATE_LIMIT',
  'RUN_ROWS', 'MAP_COLS', 'ACTS', 'TOTAL_NODES', 'EVENT_ROW2_PCT', 'DOSE_SCORE_DIV', 'DAILY_SEED_PREFIX', 'RELIC_FALLBACK_GOLD'];
function convDose(d, st) {
  const out = clone(d);
  if (d.modifiers) {
    out.modifiers = convModifiers(d.modifiers, st);
    if (!Object.keys(out.modifiers).length) delete out.modifiers;
  }
  if (d.edgeBase !== undefined) { delete out.edgeBase; out.jackpotBase = d.edgeBase; }
  if (d.modifiers && d.modifiers.tripSafe !== undefined) out.text = '터짐 확률이 열기 한 칸만큼 높아져요.';
  else if (d.edgeBase !== undefined) out.text = `잭팟 기본 확률 ${d.edgeBase}%.`;
  else if (d.modifiers && d.modifiers.calls !== undefined) out.text = termSub(String(d.text).replace(/턴당 콜 0\(종족 보정만\), /, ''));
  else out.text = termSub(d.text);
  return out;
}
function buildConstants(v1) {
  const c = {
    HAND_SIZE: 5, HAND_MAX: 10, TABLE_MAX: 10, HEAT_MAX: 10, HEAT_CARRY_MODE: 'flat', HEAT_DECAY_FLAT: 3, HEAT_CARRY_PCT: 50,
    BUST_PCT: [0, 2, 5, 10, 15, 25, 35, 45, 60, 75, 90], MULT_PCT: [100, 110, 120, 140, 160, 180, 200, 220, 240, 270, 300],
    BUST_HP_CAP: 10, JACKPOT_BASE: 2, JACKPOT_MAX: 50, P_MIN: 5, P_MAX: 95, BLESS_PCT: 10, MERGED_HEADS: 5, MERGED_JACKPOT: 3,
    ENEMY_MAX: 3, ITEM_SLOTS: 3, MAX_TRIGGER_DEPTH: 16, ENEMY_HP_PCT: 80, BOSS_HP_PCT: 85, ENEMY_DMG_PCT: 100, STATUS_RANGE: V2_STATUS_RANGE,
  };
  for (const k of CARRY_V1) if (v1[k] !== undefined) c[k] = clone(v1[k]);
  if (v1.SHOP) c.SHOP = { ...clone(v1.SHOP), service: { upgrade: (v1.SHOP.service && v1.SHOP.service.upgrade) ?? 75 } };
  if (v1.SCORE) {
    const { edge, streak, ...rest } = v1.SCORE;
    c.SCORE = { ...rest, jackpot: edge ?? 25, heat: 10 };
  }
  if (v1.DOSES) c.DOSES = v1.DOSES.map((d) => convDose(d, mkState('constants', 'DOSES')));
  return c;
}

// ---------------------------------------------------------------- 업적·동형 코인
function unreachableAch(a) {
  const c = a && a.cond;
  if (!c) return false;
  if (c.stat === 'callHits') return true;
  if (c.stat === 'maxTrip' && c.value > 10) return true;
  return typeof c.custom === 'string' && /^(call_|luck_reach)/.test(c.custom);
}
function shapeKey(c) {
  const sig = (f) => JSON.stringify([...(f.instant || []), ...(f.payout || [])].map((e) => [e.op, e.status || '', e.target || '', e.times || 1]));
  return `${c.faces.H.heat}${c.faces.T.heat}|${sig(c.faces.H)}|${sig(c.faces.T)}`;
}

// ---------------------------------------------------------------- 수동 대체안 덮어쓰기(data/v2/manual_resolved.json)
function setPath(obj, path, value) {
  const keys = path.split('.');
  let cur = obj;
  for (let i = 0; i < keys.length - 1; i++) cur = cur[keys[i]];
  cur[keys[keys.length - 1]] = clone(value);
}
// resolved = { coins:{id:{replace?,set?,needsReview?,note?}}, relics, items, enemies, bosses, events, species }
// 코인은 faces/up 를 바꾸면 text·type 을 다시 만든다. 반환 { content, applied:[{kind,id,needsReview,note}] }.
export function applyResolved(content, resolved) {
  const out = clone(content);
  const applied = [];
  const names = Object.fromEntries(out.coins.coins.map((c) => [c.id, c.name]));
  for (const kind of Object.keys(resolved || {})) {
    if (kind.startsWith('_')) continue;
    const list = out[kind] && out[kind][kind];
    if (!list) continue;
    for (const [id, patch] of Object.entries(resolved[kind])) {
      const entry = list.find((x) => x.id === id);
      if (!entry) continue;
      for (const [k, v] of Object.entries(patch.replace || {})) entry[k] = clone(v);
      for (const k of patch.remove || []) delete entry[k];
      for (const s of patch.set || []) setPath(entry, s.path, s.value);
      if (kind === 'coins' && patch.replace && (patch.replace.faces || patch.replace.up)) {
        for (const F of ['H', 'T']) entry.faces[F].text = faceTextPlain(entry.faces[F], { names });
        for (const F of ['H', 'T']) {
          const u = entry.up && entry.up[F];
          if (u) u.text = faceTextPlain({ heat: u.heat, instant: 'instant' in u ? u.instant : entry.faces[F].instant, payout: 'payout' in u ? u.payout : entry.faces[F].payout }, { names });
        }
        if (!patch.replace.type) entry.type = coinType({ faces: entry.faces });
      }
      applied.push({ kind, id, needsReview: !!patch.needsReview, note: patch.note || '' });
    }
  }
  return { content: out, applied };
}

// ---------------------------------------------------------------- migrateContentV2
export function migrateContentV2(rawV1) {
  if (!rawV1 || typeof rawV1 !== 'object' || Array.isArray(rawV1)) throw err('BAD_ARG', 'migrateContentV2: 입력이 객체가 아니다');
  const raw = clone(rawV1);
  const warnings = [];
  const manual = [];
  const W = (code, kind, id, msg) => warnings.push({ code, kind, id, msg });
  const flush = (st) => { for (const [code, msg] of st.warns) W(code, st.kind, st.id, msg); };
  const listOf = (file) => {
    const x = raw[file];
    if (x === undefined) return [];
    if (!x || !Array.isArray(x[file])) { W('BAD_INPUT', file, '-', `${file}.${file} 배열이 없다`); return []; }
    return x[file];
  };
  const content = {};
  for (const k of Object.keys(raw)) content[k] = raw[k];

  const coins1 = listOf('coins');
  const names = {};
  for (const c of coins1) names[c.id] = RETIRED_TERMS.some((w) => String(c.name).includes(w)) ? '코인' : c.name;

  // ---- 코인
  const coins = coins1.map((c) => {
    const st = mkState('coins', c.id);
    const v2 = convCoin(c, st, names, warnings);
    flush(st);
    let reason = null;
    if (st.flags.has('vision')) reason = 'vision';
    else if (c.retain) reason = 'retain';
    else if (CALL_IDENTITY.has(c.id)) reason = 'callIdentity';
    if (reason) manual.push({ kind: 'coins', id: c.id, reason });
    else if (st.flags.has('calls') || st.flags.has('foresee')) W('IDENTITY_REVIEW', 'coins', c.id, '콜·예지를 뽑기로 자동 변환 — 정체성 검토');
    return v2;
  });
  const shapes = new Map();
  for (const c of coins) {
    const k = shapeKey(c);
    shapes.set(k, [...(shapes.get(k) || []), c.id]);
  }
  for (const ids of shapes.values()) if (ids.length >= 3) for (const id of ids) W('SAME_SHAPE', 'coins', id, `구조가 같은 코인 ${ids.length}장(${ids.join(', ')}) — 열기 프로필로 분화 권장`);
  if (raw.coins) content.coins = { ...raw.coins, coins };

  // ---- 유물·소모품·종족
  const textWarn = (kind, orig, out, st) => {
    let t1 = out.text;
    if (typeof t1 === 'string') for (const [a, b] of st.numFix) t1 = t1.split(a).join(b);
    const t2 = termSub(t1);
    const changed = t2 !== orig.text || !same({ ...orig, text: 0 }, { ...out, text: 0 });
    out.text = t2;
    if (changed) W('TEXT_REVIEW', kind, orig.id, '용어 치환·수치 변환 후 문구 재검토 필요');
  };
  if (raw.relics) {
    content.relics = {
      ...raw.relics,
      relics: listOf('relics').map((r) => {
        const st = mkState('relics', r.id);
        const out = convRelicLike(r, 'relics', st);
        flush(st);
        textWarn('relics', r, out, st);
        const hard = ['foresee', 'callTrigger', 'badFilter', 'badVar', 'droppedModifier'].some((f) => st.flags.has(f));
        if (hard || RELIC_DESIGNATED.has(r.id)) manual.push({ kind: 'relics', id: r.id, reason: 'relicRedesign' });
        else if (st.flags.has('calls')) W('IDENTITY_REVIEW', 'relics', r.id, '콜을 뽑기로 자동 변환 — 정체성 검토');
        return out;
      }),
    };
  }
  if (raw.items) {
    content.items = {
      ...raw.items,
      items: listOf('items').map((it) => {
        const st = mkState('items', it.id);
        const out = convRelicLike(it, 'items', st);
        flush(st);
        textWarn('items', it, out, st);
        if (st.flags.has('foresee')) manual.push({ kind: 'items', id: it.id, reason: 'oracleItem' });
        else if (st.flags.has('calls')) W('IDENTITY_REVIEW', 'items', it.id, '콜을 뽑기로 자동 변환 — 정체성 검토');
        return out;
      }),
    };
  }
  if (raw.species) {
    content.species = {
      ...raw.species,
      species: listOf('species').map((s) => {
        const st = mkState('species', s.id);
        const out = convRelicLike(s, 'species', st);
        flush(st);
        if (out.desc !== undefined) out.desc = termSub(out.desc);
        if (out.pitch !== undefined) out.pitch = termSub(out.pitch);
        manual.push({ kind: 'species', id: s.id, reason: 'species' });
        return out;
      }),
    };
  }

  // ---- 적·보스
  for (const file of ['enemies', 'bosses']) {
    if (!raw[file]) continue;
    content[file] = {
      ...raw[file],
      [file]: listOf(file).map((e) => {
        const st = mkState(file, e.id);
        const out = convEnemy(e, st);
        flush(st);
        if (st.flags.has('badVar')) manual.push({ kind: file, id: e.id, reason: 'reactiveLuck' });
        return out;
      }),
    };
  }

  // ---- 이벤트
  if (raw.events) {
    content.events = {
      ...raw.events,
      events: listOf('events').map((ev) => {
        const st = mkState('events', ev.id);
        const out = convEvent(ev, st);
        flush(st);
        if (st.flags.has('foresee') || st.flags.has('startForesight') || EVENT_DESIGNATED.has(ev.id)) manual.push({ kind: 'events', id: ev.id, reason: 'eventTerm' });
        return out;
      }),
    };
  }

  // ---- 막·도즈·상수·업적
  if (raw.acts) {
    const st = mkState('acts', 'doses');
    content.acts = { ...raw.acts };
    if (raw.acts.doses) content.acts.doses = raw.acts.doses.map((d) => convDose(d, st));
    flush(st);
  }
  if (raw.constants) content.constants = buildConstants(raw.constants);
  if (raw.achievements && Array.isArray(raw.achievements.achievements)) {
    for (const a of raw.achievements.achievements) if (unreachableAch(a)) W('UNREACHABLE_ACH', 'achievements', a.id, 'v2 에서 도달할 수 없는 업적 조건');
  }
  content.keywords = buildKeywordsJson();
  content.help = buildHelpJson();

  const counts = {
    coins: coins1.length, relics: listOf('relics').length, items: listOf('items').length, enemies: listOf('enemies').length,
    bosses: listOf('bosses').length, events: listOf('events').length, species: listOf('species').length,
  };
  const result = { content, manual, warnings, counts };
  Object.defineProperty(result, 'raw', { value: content, enumerable: false });
  return result;
}
