// FX56: data/v2/events.json 선택지에 `refs`(라벨 구절 → 코인·유물·소모품 id 또는 범주)를 넣는다. 멱등. 사용: node tools/fx56_apply_refs.mjs
// 표의 구절은 라벨에 실제로 들어 있어야 하고(테스트가 대조), 효과에서 뽑은 참조(deriveRefs)가 전부 여기 있어야 한다.
import fs from 'node:fs';
const P = new URL('../data/v2/events.json', import.meta.url);
const coin = (id, text) => ({ text, coin: id });
const relic = (id, text) => ({ text, relic: id });
const item = (id, text) => ({ text, item: id });
const cat = (c, text, nth) => (nth ? { text, cat: c, nth } : { text, cat: c });
// [이벤트 id, 선택지 번호(1부터), refs[]]
const TABLE = [
  ['EV_coin_well', 2, [cat('relic_common', '유물')]],
  ['EV_street_flipper', 2, [cat('coin_rare', '희귀 코인 1택')]],
  ['EV_lost_tourist', 1, [cat('relic_common', '일반 유물')]],
  ['EV_vending_alien', 1, [cat('item_random', '무작위 소모품')]],
  ['EV_vending_alien', 2, [cat('item_random', '무작위 소모품')]],
  ['EV_tarot_slug', 3, [relic('REL_moth_wings', '나방 날개')]],
  ['EV_bad_trip_memory', 1, [cat('coin_rare', '희귀 코인 2택1')]],
  ['EV_bad_trip_memory', 2, [relic('REL_lucky_sevens', '럭키 세븐')]],
  ['EV_coin_collector', 1, [cat('relic_boss', '보스 유물')]],
  ['EV_gacha_machine', 1, [cat('coin_rare', '희귀 코인 1택'), cat('coin_any', '코인 1택', 1)]],
  ['EV_gacha_machine', 2, [cat('item_random', '소모품')]],
  ['EV_melting_clock', 1, [item('ITM_trip_candy', '식힘 캔디')]],
  ['EV_melting_clock', 2, [coin('UNC_time_warp', '접힌 시계 코인')]],
  ['EV_spore_cloud', 1, [coin('COM_glow_worm', '발광 벌레 코인')]],
  ['EV_spore_cloud', 2, [coin('COM_glow_worm', '발광 벌레 코인')]],
  ['EV_sand_oracle', 2, [cat('coin_rare', '희귀 코인 1택'), cat('coin_curse', '저주 코인 1')]],
  ['EV_glass_desert', 2, [cat('coin_uncommon', '고급 코인 3택1')]],
  ['EV_cactus_duel', 1, [cat('relic_boss', '보스 유물')]],
  ['EV_cactus_duel', 2, [cat('relic_common', '일반 유물')]],
  ['EV_confession_booth', 2, [cat('coin_curse', '저주 코인 1')]],
  ['EV_confession_booth', 3, [cat('relic_common', '유물'), cat('coin_curse', '저주 코인 1')]],
  ['EV_broken_stained_glass', 1, [relic('REL_cracked_mirror', '깨진 거울')]],
  ['EV_glitch_altar', 1, [cat('xform_rare', '희귀 코인')]],
  ['EV_glitch_altar', 2, [cat('coin_curse', '저주 코인 1')]],
  ['EV_pit_boss_office', 2, [relic('REL_dealers_eye', '딜러의 눈')]],
  ['EV_backalley_dealer', 1, [coin('CUR_lead_slug', '저주 코인 1장')]],
  ['EV_backalley_dealer', 2, [cat('relic_uncommon', '고급 유물'), coin('CUR_bad_vibe', '저주 코인 2장'), coin('CUR_late_fee', '저주 코인 2장')]],
  ['EV_overdue_notice', 3, [cat('relic_curse', '저주 유물 1')]],
  ['EV_curse_shrine', 2, [cat('xform_uncommon', '고급 코인')]],
  ['EV_curse_shrine', 3, [coin('CUR_gnaw_interest', '저주 코인 1장'), cat('coin_rare', '희귀 코인 1택')]],
  ['EV_ominous_gift', 1, [cat('coin_rare', '희귀 코인 1택'), coin('CUR_mimic_mold', '저주 코인 1'), cat('relic_curse', '저주 유물 1')]],
  ['EV_ominous_gift', 2, [coin('CUR_rust_lock', '저주 코인 1'), cat('item_random', '무작위 소모품')]],
  ['EV_curse_market', 1, [coin('CUR_tab_ledger', '저주 코인 1')]],
  ['EV_curse_market', 2, [coin('CUR_mold_spread', '저주 코인 2'), coin('CUR_ominous_clap', '저주 코인 2'), cat('coin_rare', '희귀 코인 1택'), cat('relic_common', '일반 유물')]],
  ['EV_debt_octopus', 2, [cat('relic_curse', '저주 유물 1'), cat('relic_boss', '보스 유물 1')]],
  ['EV_debt_octopus', 3, [coin('CUR_double_bill', '저주 코인 2'), coin('CUR_staring_eye', '저주 코인 2'), cat('coin_rare', '희귀 코인 2택1')]],
  ['EV_hex_tattoo', 1, [cat('relic_curse', '저주 유물 1')]],
  ['EV_hex_tattoo', 2, [coin('CUR_salt_wound', '저주 코인 1')]],
];
const data = JSON.parse(fs.readFileSync(P, 'utf8'));
const byId = new Map(data.events.map((e) => [e.id, e]));
for (const ev of data.events) ev.choices = ev.choices.map(({ refs, ...rest }) => rest); // 멱등: 옛 refs 를 지우고 다시 쓴다
for (const [id, n, refs] of TABLE) {
  const ev = byId.get(id);
  if (!ev || !ev.choices[n - 1]) throw new Error(`없는 선택지 ${id}#${n}`);
  const { label, ...rest } = ev.choices[n - 1];
  ev.choices[n - 1] = { label, refs, ...rest };
}
fs.writeFileSync(P, JSON.stringify(data, null, 2) + '\n');
console.log('refs 가 붙은 선택지', TABLE.length);
