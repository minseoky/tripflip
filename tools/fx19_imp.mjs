const files = ['battle/hud.js', 'battle/tips.js', 'runscreens/cards.js', 'runscreens/hud.js', 'runscreens/picker.js', 'gfx/relictray.js', 'scenes/shop.js', 'scenes/reward.js', 'scenes/relicview.js', 'scenes/codex.js', 'scenes/battle_v2.js', 'main.js'];
for (const f of files) {
  try { await import(`../src/client/${f}`); console.log('ok', f); } catch (e) { console.log('ERR', f, String(e.message).slice(0, 160)); }
}
