// 자동 생성(tools/gen_bodies.py) — 에셋 id → 체형. 부유형(orb·jelly·cosmic)은 idle 때 전체가 ±2px 뜨고 그림자 폭이 반대로 변한다(ART §9.1).
export const BODY_OF = Object.freeze({
  alien_404_acolyte: 'cosmic',
  alien_bell_golem: 'crystal',
  alien_bishop_shadow: 'cosmic',
  alien_cap_dancer: 'cap',
  alien_choir_master: 'bug',
  alien_chroma_wisp: 'cosmic',
  alien_corrupted_jelly: 'jelly',
  alien_drip_bat: 'jelly',
  alien_dune_colossus: 'crystal',
  alien_dune_worm: 'blob',
  alien_error_gargoyle: 'crystal',
  alien_fractal_lizard: 'crystal',
  alien_glass_beetle: 'bug',
  alien_glitch_cherub: 'cosmic',
  alien_glitch_seraph: 'cosmic',
  alien_gloop_mother: 'blob',
  alien_gloop_twins: 'blob',
  alien_kaleido_moth: 'jelly',
  alien_kaleido_queen: 'orb',
  alien_lantern_jelly: 'jelly',
  alien_mirage_fox: 'cosmic',
  alien_mirror_cactus: 'crystal',
  alien_mirror_knight: 'crystal',
  alien_moon_rabbit: 'cosmic',
  alien_moon_snail: 'blob',
  alien_mush_knight: 'cap',
  alien_mush_shaman: 'cap',
  alien_neon_tadpole: 'blob',
  alien_oasis_frog: 'blob',
  alien_pit_boss: 'bug',
  alien_pixel_monk: 'crystal',
  alien_prism_hawk: 'cosmic',
  alien_puddle_mime: 'blob',
  alien_sand_dealer_jr: 'bug',
  alien_sand_scorp: 'bug',
  alien_sand_sphinx: 'bug',
  alien_scanline_snake: 'jelly',
  alien_slime_slot: 'blob',
  alien_slot_golem: 'crystal',
  alien_spore_puff: 'cap',
  alien_stained_ghost: 'jelly',
  alien_static_choir_boy: 'cosmic',
});

export const FLOATING_BODIES = new Set(['orb', 'jelly', 'cosmic']);
// 체형 표에 없는 에셋(종족·보스·위성) 중 둥둥 뜨는 것
export const FLOATING_EXTRA = new Set(['species_echo', 'species_null', 'boss_moon_moth', 'boss_the_house', 'boss_choir_static']);

/** id 가 부유형이면 true, 모르면 null(호출 쪽이 실루엣 휴리스틱으로 결정). */
export function isFloatingId(id) {
  if (id in BODY_OF) return FLOATING_BODIES.has(BODY_OF[id]);
  const base = id.replace(/_sat\d$|_[rl]$/, '');
  if (FLOATING_EXTRA.has(id) || FLOATING_EXTRA.has(base)) return true;
  return /^(species|boss)_/.test(id) ? false : null;
}
