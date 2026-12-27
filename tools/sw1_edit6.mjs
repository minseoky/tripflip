// SW1: 도감·결과 카드가 런이 없을 때도 "새 런이 따를 규칙"의 콘텐츠(v2 기본)를 보이게 ctx.viewContent 로 바꾼다.
import fs from 'node:fs';
for (const p of ['src/client/scenes/codex.js', 'src/client/meta/draw.js', 'src/client/meta/unlockcards.js']) {
  const s = fs.readFileSync(p, 'utf8');
  const t = s.replace(/ctx\.content\b/g, '(ctx.viewContent || ctx.content)');
  fs.writeFileSync(p, t);
  console.log(p, (s.match(/ctx\.content\b/g) || []).length);
}
const m = 'src/client/main.js';
let s = fs.readFileSync(m, 'utf8');
const a = "    // 2) 우선 에셋(UI·로고·아이콘·타이틀 배경·이펙트·코인 몸체)";
if (!s.includes(a)) throw new Error('MISS main anchor');
s = s.replace(a, () => "    // 도감·결과 카드처럼 \"보기\" 전용 화면의 콘텐츠: 진행 중인 런이 있으면 그 런의 규칙, 없으면 새 런이 따를 규칙(v2 기본).\n    Object.defineProperty(ctx, 'viewContent', { configurable: true, enumerable: true, get() { const run = ctx.state && ctx.state.run; return run || !contentV2 || pickRulesVersion(ctx) !== 2 ? ctx.content : contentV2; } });\n\n" + a);
fs.writeFileSync(m, s);
console.log('main ok');
