// FX51: 남은 "피해에만" 문구 정리 + 합계 산식에 방어 줄(일회성 패치)
import fs from 'node:fs';
function sub(p, a, b) {
  const t = fs.readFileSync(p, 'utf8');
  if (!t.includes(a)) throw new Error(`${p}: ${a}`);
  fs.writeFileSync(p, t.replace(a, b));
}
sub('src/client/battle/v2/tips.js', '정산할 때 코인의 면 피해에만 곱해져요.', '정산할 때 코인의 면 피해와 방어에 곱해져요.');
sub('src/client/battle/v2/tips.js', '차례로 효과를 내요. 피해에만 배수가 곱해져요.', '차례로 효과를 내요. 피해와 방어에 배수가 곱해져요.');
sub('src/client/explain/concepts_v2.js', '배수는 피해에만 곱해요.', '배수는 피해와 방어에 곱해요.');
sub('src/shared/v2/keywords.js', '"short": "정산 때 피해에 곱해지는 수"', '"short": "정산 때 피해와 방어에 곱해지는 수"');
sub('src/shared/v2/keywords.js', '열기 10에서 ×3이 최대). 피해에만 곱해지고 방어와 회복은 그대로예요.', '열기 10에서 ×3.3이 최대). 정산 때 피해와 방어에 곱해지고 회복은 그대로예요. 던지자마자 생기는 방어는 그대로예요.');
sub('src/client/battle/v2/model.js', "  const over = coins.filter((x) => x.over);\n  if (over.length)", "  const bused = coins.filter((x) => x.blockCalc && x.block > 0);\n  if (bused.length && total.block > 0) {\n    const bsum = bused.reduce((a, x) => a + x.blockCalc.base, 0);\n    lines.push(`각 코인의 면 방어 합 ${bsum} × 배수 ${multExact(mult)} = ${bused.reduce((a, x) => a + x.block, 0)}${bused.some((x) => x.blockCalc.weak > 0) ? ' (약화 ×0.75 포함)' : ''}`);\n  }\n  const over = coins.filter((x) => x.over);\n  if (over.length)");
