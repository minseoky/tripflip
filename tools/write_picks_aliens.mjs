import fs from 'node:fs';
const p = {
  alien_404_acolyte: 5, alien_bell_golem: 2, alien_bishop_shadow: 1, alien_cap_dancer: 5, alien_choir_master: 1,
  alien_chroma_wisp: 1, alien_corrupted_jelly: 3, alien_drip_bat: 1, alien_dune_colossus: 3, alien_dune_worm: 2,
  alien_error_gargoyle: 2, alien_fractal_lizard: 5, alien_glass_beetle: 1, alien_glitch_cherub: 3, alien_glitch_seraph: 3,
  alien_gloop_mother: 2, alien_gloop_twins: 2, alien_kaleido_moth: 3, alien_kaleido_queen: 3, alien_lantern_jelly: 1,
  alien_mirage_fox: 2, alien_mirror_cactus: 1, alien_mirror_knight: 3, alien_moon_rabbit: 4, alien_moon_snail: 2,
  alien_mush_knight: 3, alien_mush_shaman: 3, alien_neon_tadpole: 1, alien_oasis_frog: 3, alien_pit_boss: 3,
  alien_pixel_monk: 2, alien_prism_hawk: 4, alien_puddle_mime: 1, alien_sand_dealer_jr: 6, alien_sand_scorp: 3,
  alien_sand_sphinx: 3, alien_scanline_snake: 2, alien_slime_slot: 3, alien_slot_golem: 1, alien_spore_puff: 4,
  alien_stained_ghost: 3, alien_static_choir_boy: 3,
};
const notes = {};
for (const k of Object.keys(p)) notes[k] = '시트 육안 비교 선택';
fs.writeFileSync('data/rd/picks_aliens.json', JSON.stringify({ round: 0, picks: p, notes }, null, 1));
console.log(Object.keys(p).length);
