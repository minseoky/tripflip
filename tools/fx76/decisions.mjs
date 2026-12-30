// FX76: 잭팟 조정 결정 표(정본) — tools/fx76/apply_edits.mjs 가 data/v2/coins.json(+ coin_pool_spec.json·curse_spec.json 의 같은 코인)에
// jackpotEdit 로 쓴다. 원칙(docs/JACKPOT_AUDIT.md §3):
//   R1 뒤집기: 잭팟의 직전/고른 코인 뒤집기는 뒷면 코인만(flip:'tails') — 잭팟·앞면 코인을 되돌리지 않는다. '앞면 전부 뒤집기'는 뺀다.
//   R2 식히기: 앞면의 열기 올림·열기 비례 피해와 부딪히는 뒷면의 식히기를 뺀다(잭팟은 원래 열기를 올리지 않는다).
//   R3 대가: 잭팟은 대가를 치르지 않는다 — 징크스·체력 −·자기 약화/취약·불씨(저주)·저주 추가·손 코인 소멸을 뺀다.
//   R4 셈 보정: 자기 면을 세는 수치(뒷면 수)가 잭팟에서 빠져 모자라면 잭팟 전용 피해를 더한다.
// why = 감사 표의 한 줄 이유(최악 상황).
const JINX = { op: 'apply', status: 'jinx' };
const R1 = (why, extra = {}) => ({ edit: { flip: 'tails', ...extra, rule: extra.rule ?? 'R1' }, why });
const R2 = (why) => ({ edit: { omit: [{ face: 'T', op: 'cool' }], rule: 'R2' }, why });
const R3 = (omit, why) => ({ edit: { omit, rule: 'R3' }, why });

export const DECISIONS = Object.freeze({
  // ── R1 뒤집기 ──
  UNC_two_faced: R1('직전 코인이 잭팟이면 복제 뒤 뒷면 효과가 직전 코인을 앞면으로 되돌림(주인님 보고)'),
  GLM_oracle_eye: R1('직전 잭팟 코인을 앞면으로 뒤집어 뒷면 단독보다 나쁨'),
  ZIZ_current: R1('직전 잭팟·앞면 코인을 뒤집음(복제 뒤 뒤집기)'),
  ZIZ_overload: R1('직전 잭팟·앞면 코인을 뒤집음'),
  ECH_echo_bell: R1('복제 뒤 직전 코인을 뒤집어 앞면 단독보다 나쁨'),
  ECH_round: R1('뒤집기 → 복제 순이라 직전 잭팟 코인이 앞면이 되고 그 앞면이 복제됨'),
  COM_wobble: R1('직전 잭팟 코인을 앞면으로 뒤집어 뒷면 단독보다 나쁨'),
  COM_paper_crane: R1('직전 잭팟 코인을 앞면으로 뒤집어 뒷면 단독보다 나쁨'),
  NUL_shadow_mirror: R1('직전 잭팟 코인을 앞면으로 뒤집어 앞면 단독보다 나쁨'),
  NUL_umbra: { edit: { omit: [{ face: 'H', op: 'flip', target: 'allHeads' }], rule: 'R1' }, why: '앞면 전부 뒤집기가 직전 앞면 코인을 깎아 뒷면 단독보다 나쁨' },
  NUL_puppet: R1('직전 잭팟 코인 뒤집기 + 징크스 — 뒷면 단독보다 13 나쁨(강화)', { omit: [{ face: 'H', ...JINX }], rule: 'R1+R3' }),
  CUR_mimic_mold: R1('저주: 복제 뒤 직전 코인 뒤집기 + 징크스', { omit: [{ face: 'T', ...JINX }], rule: 'R1+R3' }),
  // ── R2 식히기 ──
  MOG_ember_cap: R2('뒷면 식히기가 먼저 돌아 앞면의 열기 비례 피해가 줄어듦(강화, 열기 6)'),
  MOG_spore_cloud: R2('뒷면 식히기 2가 앞면 모든 적 피해(+열기×2)를 깎음'),
  RAR_supernova: R2('뒷면 식히기 10이 앞면 모든 적 피해(+열기×3)를 거의 지움 — 앞면 단독보다 42 나쁨'),
  MOG_slow_burn: R2('열기 +1 ↔ 식히기 1 상쇄'),
  MOG_puffball: R2('열기 +1 ↔ 식히기 2 상쇄'),
  MOG_compost: R2('열기 +1 ↔ 식히기 1 상쇄'),
  // ── R3 대가 ──
  NUL_inverse_coin: R3([JINX], '징크스가 두 번 붙어 뒷면 단독보다 나쁨'),
  NUL_black_cat: R3([JINX], '징크스 2+1 이 붙어 뒷면 단독보다 나쁨'),
  NUL_hush: R3([JINX], '앞면 징크스가 붙어 뒷면 단독보다 나쁨'),
  NUL_midnight: R3([JINX], '앞면 징크스 3 이 붙어 뒷면 단독보다 나쁨'),
  NUL_shadow_tab: R3([{ face: 'H', ...JINX }, { face: 'H', op: 'addCoin' }], '앞면의 징크스 2·저주 추가가 붙어 뒷면 단독보다 8 나쁨'),
  MOG_coal_bed: R3([{ face: 'H', op: 'addCoin' }], '앞면의 저주 추가(뜨거운 숯)가 붙어 뒷면 단독보다 나쁨'),
  MOG_coal_glove: R3([{ face: 'H', op: 'addCoin' }], '앞면의 저주 추가(뜨거운 숯)가 붙어 뒷면 단독보다 나쁨'),
  ECH_mold_twin: R3([{ face: 'H', op: 'addCoin' }], '앞면의 저주 추가(따라쟁이 곰팡이)가 붙어 뒷면 단독보다 나쁨'),
  UNC_hex_doll: R3([{ face: 'H', op: 'addCoin' }], '앞면의 저주 추가(나쁜 기운)가 붙어 뒷면 단독보다 나쁨'),
  COM_tinderbox: R3([{ face: 'H', op: 'addCoin' }], '앞면의 저주 추가(납 조각)가 붙어 뒷면 단독보다 나쁨(뒷면 강화)'),
  // ── R3 저주(토스형 14종 중 13종 + 따라쟁이 곰팡이는 위 R1+R3): 잭팟 = 대가 없음 ──
  CUR_lead_slug: R3([{ face: 'T' }], '저주: 잭팟이 뒷면(징크스 2)과 같아 앞면(없음)보다 나쁨'),
  CUR_bad_vibe: R3([{ face: 'H' }, { face: 'T' }], '저주: 약화 + 징크스·취약이 다 붙음'),
  CUR_hot_coal: R3([{ face: 'T' }], '저주: 잭팟이 뒷면(불씨 2)과 같아 앞면(없음)보다 나쁨'),
  CUR_moth_hole: R3([{ face: 'H' }, { face: 'T' }], '저주: 체력 −1 + 손 코인 소멸이 다 붙음'),
  CUR_tab_ledger: R3([{ face: 'T' }], '저주: 잭팟이 뒷면(불씨 2)과 같아 앞면(없음)보다 나쁨'),
  CUR_mold_spread: R3([{ face: 'T' }], '저주: 잭팟이 뒷면(곰팡이 추가)과 같아 앞면(없음)보다 나쁨'),
  CUR_ominous_clap: R3([{ face: 'T' }], '저주: 잭팟이 뒷면(체력 −3)과 같아 앞면(없음)보다 나쁨'),
  CUR_ash_pile: R3([{ face: 'T' }], '저주: 잭팟이 뒷면(불씨 2)과 같아 앞면(없음)보다 나쁨'),
  CUR_salt_wound: R3([{ face: 'H' }, { face: 'T' }], '저주: 체력 −2 + 체력 −4·약화 2 가 다 붙음'),
  CUR_rust_lock: R3([{ face: 'T' }], '저주: 잭팟이 뒷면(징크스 2)과 같아 앞면(없음)보다 나쁨'),
  CUR_wet_fuse: R3([{ face: 'T' }], '저주: 잭팟이 뒷면(체력 −2)과 같아 앞면(없음)보다 나쁨'),
  CUR_staring_eye: R3([{ face: 'H' }, { face: 'T' }], '저주: 취약 1 + 취약 2 가 다 붙음'),
  CUR_shadow_debt: R3([{ face: 'H' }, { face: 'T' }], '저주: 징크스 1 + 징크스 2·체력 −2 가 다 붙음'),
  // ── R4 셈 보정 ──
  NUL_moth: { edit: { add: { payout: [{ op: 'damage', n: 3 }] }, rule: 'R4' }, why: "뒷면 '피해+뒷면 수'가 잭팟인 자기 자신을 못 세 뒷면 단독보다 나쁨(뒷면만 강화)" },
});
