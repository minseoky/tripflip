import fs from 'fs';
const ed = (f, pairs) => { let s = fs.readFileSync(f, 'utf8'); for (const [a, b, all] of pairs) { if (!s.includes(a)) throw new Error(f + ' 없음: ' + a.slice(0, 50)); s = all ? s.split(a).join(b) : s.replace(a, () => b); } fs.writeFileSync(f, s); };
ed('src/client/battle/v2/model.js', [['이 코인의 피해 ${pv.wouldDamage}는 쓰이지 않아요.', '이 코인의 피해(${pv.wouldDamage})는 쓰이지 않아요.']]);
ed('test/shared/v2/fx18.test.js', [['/^초과: 앞 코인들로 이미 적을 쓰러뜨려서 .* \\(원래 20\\)\\.$/', '/^초과: 앞 코인들이 이미 적을 쓰러뜨렸어요\\. 이 코인의 피해\\(20\\)는 쓰이지 않아요\\.$/']]);
ed('test/client/merge_preview.test.js', [['가장자리 \\d+%$/', '잭팟 \\d+%$/']]);
ed('test/shared/v2/job_weights.test.js', [['assert.ok(jc.name && jc.line && jc.feel);', "assert.ok(jc.name && jc.line, sp.id); // TXT1c: feel(느낌 한 줄)은 선택 필드 — 정보가 없는 느낌 문구는 삭제"]]);
ed('test/shared/v2/coin_pool.test.js', [["assert.ok(typeof c.flavor === 'string' && c.flavor.length > 8, `${c.id} 플레이버`);", "assert.ok(c.flavor === undefined || (typeof c.flavor === 'string' && c.flavor.length > 8), `${c.id} 플레이버`); // TXT1c: flavor 는 선택 필드(없는 코인은 플레이버 줄을 그리지 않는다)"]]);
console.log('ok');
