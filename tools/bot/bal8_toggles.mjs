// BAL8: 기능별 토글 실험 — 환경변수 BAL8_TOGGLE=a,b,c 로 buildContent 의 raw 데이터를 메모리에서만 바꾼다(데이터 파일은 건드리지 않음).
//   enemycurse  적의 저주 걸기 공격(addCoin randomCurse/CUR_) 제거
//   oldpouch    종족 시작 주머니를 BAL3 시점(eee217e)으로
//   nobias      태그 보정(jobBias) 끔
//   oldrelics   BAL5 하향 7종을 BAL3 시점 정의로 (heatCap 은 엔진에 남음 — 수도승 방석은 noHeat 로 복원)
//   noexpose    노출 유물 4종(명함·검은 봉투·홀린 나침반·전당표) 제거
//   nocurserel  저주 유물(rarity curse) 제거 + 이를 주는 이벤트·효과는 그대로 둠(유물 없으면 대체 불가라 이벤트도 같이 제거)
//   nocurseev   저주 이벤트 7종 제거
//   newrel      BAL3 이후 추가된 유물 전부 제거(저주·노출 포함)
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const old = (n) => JSON.parse(readFileSync(join(ROOT, 'out', 'bal8', 'old', `${n}.json`), 'utf8'));
const BAL5 = ['REL_insurance', 'REL_chill_stone', 'REL_pair_pin', 'REL_void_dial', 'REL_greed_engine', 'REL_monks_calm', 'REL_edge_lord'];
const EXPOSE = ['REL_dealer_card', 'REL_black_envelope', 'REL_hexed_compass', 'REL_pawn_ticket'];
const CURSE_EV = ['EV_backalley_dealer', 'EV_overdue_notice', 'EV_curse_shrine', 'EV_ominous_gift', 'EV_curse_market', 'EV_debt_octopus', 'EV_hex_tattoo'];

const readCurrentCoins = () => JSON.parse(readFileSync(join(ROOT, 'data', 'v2', 'coins.json'), 'utf8')).coins;
const isCurseEff = (e) => e && e.op === 'addCoin' && (e.coin === 'randomCurse' || String(e.coin).startsWith('CUR_'));
function stripEnemyCurse(o) {
  if (Array.isArray(o)) { for (let i = o.length - 1; i >= 0; i--) { if (isCurseEff(o[i])) o.splice(i, 1); else stripEnemyCurse(o[i]); } }
  else if (o && typeof o === 'object') Object.values(o).forEach(stripEnemyCurse);
}

export function applyToggles(raw, list = process.env.BAL8_TOGGLE) {
  if (!list) return raw;
  const t = new Set(list.split(',').map((s) => s.trim()).filter(Boolean));
  // bal3data: 수치 데이터 전부를 12c8357(BAL3 최종 코인 153종 시점)로 되돌린다 — 엔진만 현재. 데이터 대 엔진 분리용
  // old_<파일>: 그 파일 하나만 12c8357 로 (coins 는 strat·저주 코인 보정 포함)
  const oneOld = ['coins', 'relics', 'enemies', 'events', 'bosses', 'items', 'constants', 'tuning'].filter((n) => t.has(`old_${n}`));
  if (oneOld.length && !t.has('bal3data')) {
    for (const n of oneOld) {
      if (n === 'coins') {
        const cur = readCurrentCoins();
        const byId = new Map(cur.map((c) => [c.id, c]));
        raw.coins.coins = old('coins').coins.filter((c) => c.rarity !== 'curse').map((c) => (byId.get(c.id)?.strat ? { ...c, strat: byId.get(c.id).strat } : c)).concat(cur.filter((c) => c.rarity === 'curse'));
      } else raw[n] = old(n);
    }
  }
  if (t.has('bal3data')) {
    const cur = raw.coins.coins.filter((c) => c.rarity === 'curse'); // 옛 저주 코인은 새 검증을 못 넘는다 → 현재 저주 코인 18종은 유지
    for (const n of ['coins', 'relics', 'enemies', 'events', 'bosses', 'items', 'constants', 'tuning']) raw[n] = old(n);
    t.add('oldpouch'); // species 는 직업 정보(jobClasses) 때문에 통째로 못 바꾼다 → 시작 주머니만
    const now = new Map(JSON.parse(JSON.stringify(cur)).map((c) => [c.id, c]));
    for (const c of readCurrentCoins()) now.set(c.id, c);
    raw.coins.coins = raw.coins.coins.filter((c) => c.rarity !== 'curse').map((c) => (now.get(c.id)?.strat ? { ...c, strat: now.get(c.id).strat } : c)).concat(cur);
  }
  const relics = raw.relics.relics;
  if (t.has('enemycurse')) stripEnemyCurse(raw.enemies.enemies);
  if (t.has('oldpouch')) {
    const o = old('species');
    const arr = (j) => (Array.isArray(j) ? j : j.species);
    for (const s of arr(raw.species)) { const p = arr(o).find((x) => x.id === s.id); if (p) s.pouch = p.pouch; }
  }
  if (t.has('nobias')) raw.tuning.jobBias = { ...raw.tuning.jobBias, enabled: false };
  // unnerf_<유물ID 접미>: BAL5 하향 유물 하나만 12c8357 값(modifiers·triggers)으로, 등급·문구는 현재 유지(깨끗한 단일 대조)
  for (const id of BAL5) {
    if (!t.has(`unnerf_${id.slice(4)}`) && !t.has('unnerf_all')) continue;
    const o = old('relics').relics.find((r) => r.id === id);
    const i = relics.findIndex((r) => r.id === id);
    if (i >= 0 && o) { const { modifiers, triggers } = o; relics[i] = { ...relics[i], modifiers, triggers }; if (!modifiers) delete relics[i].modifiers; if (!triggers) delete relics[i].triggers; }
  }
  if (t.has('oldrelics')) {
    const o = old('relics').relics;
    for (const id of BAL5) { const i = relics.findIndex((r) => r.id === id); const p = o.find((r) => r.id === id); if (i >= 0 && p) relics[i] = p; }
  }
  const drop = (pred) => { for (let i = relics.length - 1; i >= 0; i--) if (pred(relics[i])) relics.splice(i, 1); };
  if (t.has('flatrar')) for (const r of relics) if (r.rarity !== 'curse') delete r.rarity; // 등급 가중 없이 균등(BAL3 시점 방식)
  // cheaprel: 상점 유물 가격을 등급 무관 120 으로(flatrar 가 우연히 만드는 효과 — 등급이 없으면 relicPriceByRarity.common 이 전부에 적용)
  if (t.has('cheaprel')) { const S = raw.constants.constants?.SHOP ?? raw.constants.SHOP; if (S?.relicPriceByRarity) S.relicPriceByRarity = { common: 120, uncommon: 120, rare: 120 }; else console.error('cheaprel: SHOP 위치 못 찾음'); }
  if (t.has('noexpose')) drop((r) => EXPOSE.includes(r.id));
  if (t.has('nocurserel')) drop((r) => r.rarity === 'curse');
  if (t.has('newrel')) { const ids = new Set(old('relics').relics.map((r) => r.id)); drop((r) => !ids.has(r.id)); }
  if (t.has('nocurseev')) { const ev = raw.events.events; for (let i = ev.length - 1; i >= 0; i--) if (CURSE_EV.includes(ev[i].id)) ev.splice(i, 1); }
  return raw;
}
