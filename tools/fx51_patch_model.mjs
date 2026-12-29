// FX51: 방어 정산 산식 표시(일회성 패치)
import fs from 'node:fs';
const p = 'src/client/battle/v2/model.js';
let t = fs.readFileSync(p, 'utf8');
const a = "    if (pv.block) lines.push(`방어 ${pv.block}${pv.heal ? ` · 회복 ${pv.heal}` : ''} (배수 없음)`);\n  } else {\n    const bits = [];";
if (!t.includes(a)) throw new Error('a');
t = t.replace(a, "    if (pv.block) lines.push(blockFormulaLine(pv));\n  } else {\n    const bits = [];");
const b = "    lines.push(head, bits.length ? `지금 정산하면 ${bits.join(' · ')}` : '정산 때 피해·방어·회복은 없어요');\n";
if (!t.includes(b)) throw new Error('b');
t = t.replace(b, b + "    if (pv.blockCalc && pv.block) lines.push(blockFormulaLine(pv));\n");
const c = "/**\n * 판 코인 호버 산식 줄들";
t = t.replace(c, "/** FX51: 방어 산식 \"면 방어 6 × 배수 1.4 = 8\"(피해와 같은 형식). blockCalc 없으면 결과만. */\nexport function blockFormulaLine(pv) {\n  const k = pv.blockCalc;\n  const tail = pv.heal ? ` · 회복 ${pv.heal}` : '';\n  if (!k) return `방어 ${pv.block}${tail}`;\n  let f = `면 방어 ${k.base} × 배수 ${multExact(k.mult)}`;\n  if (k.weak > 0) f += ' × 약화 0.75';\n  return `${f} = 방어 ${pv.block}${tail}`;\n}\n\n" + c);
fs.writeFileSync(p, t);
