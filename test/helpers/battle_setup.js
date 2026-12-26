// 전투·런 입력 팩토리 (계약서 §8.2, §11.1, §19). 픽스처 콘텐츠 기준. src 를 import 하지 않는다.

// ids → CoinInst[] (k1..). up = { 인덱스: {H,T} }, merged = 인덱스 배열.
export function makePouch(ids, { up = {}, merged = [] } = {}) {
  return ids.map((id, i) => {
    const isMerged = merged.includes(i);
    const u = isMerged ? { H: 1, T: 1 } : { H: 0, T: 0, ...(up[i] || {}) };
    return { inst: `k${i + 1}`, id, up: { H: u.H ? 1 : 0, T: u.T ? 1 : 0 }, merged: isMerged };
  });
}

// 기본: seed 12345, kind normal, 종족 없음(RULES §15 기본 전제: 행운 0·safe 4·콜 1),
// player 70/70, 주머니 BAS_jab×5(손 5장 = 주머니 전부), 적 EN_slime_slot, 유물·소모품 없음. 얕은 병합.
export function makeSetup(overrides = {}) {
  return {
    seed: 12345,
    kind: 'normal',
    speciesId: null,
    player: { hp: 70, maxHp: 70 },
    pouch: makePouch(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']),
    enemies: ['EN_slime_slot'],
    relics: [],
    items: [null, null, null],
    modifiers: null,
    extraModifiers: [],
    enemyScale: { hpPct: 100, bossHpPct: 100, bossDmgPct: 100, strength: 0, houseHp: null, sealRelic: false },
    playerStatus: {},
    flags: [],
    ...overrides,
  };
}

// createRun 옵션 기본값(픽스처 종족 SP_glim).
export function makeRunOptions(overrides = {}) {
  return {
    seed: 12345,
    speciesId: 'SP_glim',
    dose: 0,
    daily: null,
    unlocks: { coins: [], relics: [] },
    ...overrides,
  };
}
