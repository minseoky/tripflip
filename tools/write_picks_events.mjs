import { writeFileSync } from 'node:fs';
const picks = {
  event_bad_trip_memory: 1, event_broken_stained_glass: 1, event_cactus_duel: 3, event_coin_collector: 1, event_coin_well: 1,
  event_confession_booth: 1, event_forge_of_faces: 0, event_gacha_machine: 5, event_glass_desert: 3, event_glitch_altar: 2,
  event_jelly_wedding: 7, event_lost_tourist: 2, event_melting_clock: 3, event_mirage_market: 4, event_mirror_booth: 4,
  event_moon_pool: 4, event_mushroom_tea_house: 1, event_pawn_shop: 2, event_pit_boss_office: 1, event_sand_oracle: 3,
  event_spore_cloud: 1, event_street_flipper: 0, event_tarot_slug: 0, event_vending_alien: 4, event_zen_garden: 1,
};
const notes = {};
for (const id of Object.keys(picks)) notes[id] = '시트 비교 후 선택(실루엣·프레임 채움·핵심 소품 가독성)';
writeFileSync('data/rd/picks_events.json', JSON.stringify({ round: 0, picks, notes }, null, 1));
