import fs from 'node:fs';
let s;
const rep = (a, b) => { if (!s.includes(a)) throw new Error('missing: ' + a.slice(0, 50)); s = s.replace(a, () => b); };
let f = 'src/client/scenes/rest.js';
s = fs.readFileSync(f, 'utf8');
rep("const CARD = { y: 250, w: 188, h: 82, xs: [28, 226, 424] };", "const CARD = { y: 250, w: 232, h: 82, xs: [72, 336] }; // S1: 선택지 2장(회복·강화) — 합성 옵션은 비노출(엔진 op 는 그대로)");
rep("    const pairs = mergeCandidates(ctx.content, r.pouch);\n", "");
rep("line: heal > 0 ? `체력 +${heal}  (${r.hp} → ${r.hp + heal})` : '체력이 이미 가득해요'", "line: heal > 0 ? `체력 +${heal}` : '체력이 이미 가득해요'");
rep("line: ups.length ? `코인 한 면을 강화해요 · 후보 ${ups.length}면` : '강화할 수 있는 면이 없어요'", "line: ups.length ? '코인 한 면을 강화해요' : '강화할 수 있는 면이 없어요'");
rep("      { id: 'merge', title: '합성', icon: 'icon_res_pouch', line: pairs.length ? `같은 코인 두 장을 한 장으로 · 후보 ${pairs.length}종` : '같은 코인 두 장이 없어요', ok: pairs.length > 0, color: C.cyan_3 },\n", "");
rep("rl('options', { heal: opts[0].ok, upgrade: opts[1].ok, merge: opts[2].ok });", "rl('options', { heal: opts[0].ok, upgrade: opts[1].ok });");
rep("w: CARD.xs[2] + CARD.w - CARD.xs[0], h: CARD.h }", "w: CARD.xs[1] + CARD.w - CARD.xs[0], h: CARD.h }");
fs.writeFileSync(f, s);

f = 'src/client/scenes/shop.js';
s = fs.readFileSync(f, 'utf8');
rep(`  { id: 'merge', label: '합성', text: ['같은 코인 두 장을 한 장으로 합쳐요.', '양면이 강화되고 앞면·가장자리 확률 보너스를 받아요.'] },
  { id: 'reforge', label: '리포지', text: ['코인 한 면을 무작위 다른 코인의 같은 면으로 갈아요.', '어느 코인이 될지는 문어도 몰라요.'] },
];`, `]; // S1: 서비스는 제거·강화 2종만(합성·리포지 UI 는 숨김 — 엔진 op buyMerge·buyReforge 는 그대로)`);
rep("'양면을 강화하려면 두 번, 또는 합성하세요.'", "'양면을 강화하려면 두 번 받으세요.'");
rep("x: 172 + i * 116, y: 218, w: 112, h: 34,", "x: 188 + i * 208, y: 218, w: 196, h: 34,");
fs.writeFileSync(f, s);
