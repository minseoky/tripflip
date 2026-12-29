// FX51: 방어도 열기 배수로 값이 바뀐 기존 테스트 기대값 갱신(일회성)
import fs from 'node:fs';
function sub(p, a, b) {
  const t = fs.readFileSync(p, 'utf8');
  if (!t.includes(a)) throw new Error(`${p}: ${a}`);
  fs.writeFileSync(p, t.replace(a, b));
}
sub('test/shared/v2/odds.test.js', 'V12: 정산 · 방어 6, 열기 7 → 6(배수 없음)', 'V12: 정산 · 방어 6, 열기 7 → floor(6×220/100) = 13(FX51: 방어도 배수)');
sub('test/shared/v2/odds.test.js', "coins[0].block, 6);\n    });\n\n    test('V13", "coins[0].block, 13);\n    });\n\n    test('V13");
const p = 'test/shared/v2/cashout.test.js';
sub(p, "V12: blockGain 은 배수 없음, 약화 ×3/4', () => {\n      assert.equal(V.blockGain(6), 6);", "V12: blockGain 은 mult 없으면 그대로, mult 는 버림(FX51), 약화 ×3/4(배수 뒤)', () => {\n      assert.equal(V.blockGain(6), 6);\n      assert.equal(V.blockGain(6, { mult: 220 }), 13);\n      assert.equal(V.blockGain(6, { mult: 140, weak: 1 }), 6);");
sub(p, 'V12: 방어 6, 열기 7 → 방어 6(배수 없음)', 'V12: 방어 6, 열기 7 → 방어 13(FX51: 정산 방어도 열기 배수)');
sub(p, 'assert.equal(b.delta, 6);', 'assert.equal(b.delta, 13);');
sub(p, '피해 13+6+19=38, 방어 6, ×2.2', '피해 13+6+19=38, 방어 floor(6×2.2)=13, ×2.2');
sub(p, '{ damage: 38, block: 6, heal: 0 }', '{ damage: 38, block: 13, heal: 0 }');
sub('test/client/tutorial_v2.test.js', "hp, 38, '적 공격 8 중 방어 6 이 막아 2 만 맞는다'", "hp, 39, '적 공격 8 중 방어 6×1.2=7 이 막아 1 만 맞는다(FX51)'");
