// FX64 조사용: 적에게 피해를 주는 코인·유물·소모품을 전수 열거한다(읽기 전용). if/then/else 를 재귀한다.
import fs from 'node:fs';
const rd = (f) => JSON.parse(fs.readFileSync(new URL(`../data/v2/${f}.json`, import.meta.url), 'utf8'));
const coins = rd('coins').coins;
const relics = rd('relics').relics;
const items = rd('items').items;

// 적 대상 피해만(플레이어 자해 loseHp·target player 는 제외)
const collect = (effs, out) => {
  for (const e of effs || []) {
    if (e.op === 'damage' && (e.target ?? 'enemy') !== 'player') out.push(e);
    if (e.op === 'if') { collect(e.then, out); collect(e.else, out); }
    if (e.op === 'repeat') collect(e.effects, out);
  }
};
const desc = (e) => `${e.target ?? 'enemy'}:${e.n}${e.times ? 'x' + e.times : ''}${e.scale ? '+' + e.scale.by + (e.scale.consume ? '(소진)' : '') : ''}`;
const rows = [];
for (const c of coins) {
  const faces = {};
  for (const f of ['H', 'T']) {
    const out = [];
    collect(c.faces[f].instant, out); collect(c.faces[f].payout, out);
    if (out.length) faces[f] = out;
  }
  if (!Object.keys(faces).length) continue;
  rows.push({ c, faces });
}
const tgt = { enemy: 0, allEnemies: 0, randomEnemy: 0 };
let faceCount = 0; let multi = 0; let scaled = 0;
for (const r of rows) for (const f of Object.keys(r.faces)) { faceCount++; for (const e of r.faces[f]) { tgt[e.target ?? 'enemy']++; if (e.times > 1) multi++; if (e.scale) scaled++; } }
console.log(`코인 ${coins.length} / 적 피해 코인 ${rows.length} / 피해 면 ${faceCount} (H ${rows.filter((r) => r.faces.H).length}, T ${rows.filter((r) => r.faces.T).length}, 양면 ${rows.filter((r) => r.faces.H && r.faces.T).length})`);
console.log('대상 분포(효과 수)', tgt, '다단', multi, '변수 피해', scaled);
const by = (k) => { const m = {}; for (const r of rows) { const v = r.c[k] || '-'; m[v] = (m[v] || 0) + 1; } return m; };
console.log('rarity', by('rarity'), 'species', by('species'), 'curse', rows.filter((r) => r.c.curse).length, 'job', by('job'));
for (const r of rows) {
  const c = r.c;
  console.log([c.id, c.name, `${c.rarity}/${c.type}/${c.species || '-'}${c.curse ? '/CURSE' : ''}${c.job ? '/job:' + c.job : ''}`, Object.entries(r.faces).map(([f, l]) => `${f}=${l.map(desc).join('&')}`).join(' '), `H「${c.faces.H.text}」T「${c.faces.T.text}」`, c.flavor || ''].join('\t'));
}
console.log('=== 유물');
for (const r of relics) {
  const out = [];
  for (const t of r.triggers || []) collect(t.effects, out);
  if (r.manual) collect(r.manual.effects, out);
  if (out.length) console.log([r.id, r.name, `${r.kind}/${r.rarity}`, out.map(desc).join('&'), (r.triggers || []).map((t) => t.on).join('/'), r.text].join('\t'));
}
console.log('=== 소모품');
for (const it of items) { const out = []; collect(it.effects, out); if (out.length) console.log([it.id, it.name, out.map(desc).join('&'), it.text].join('\t')); }
console.log('=== 적 피해 없는 코인(참고)', coins.length - rows.length);
