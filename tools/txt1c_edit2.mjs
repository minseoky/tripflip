// TXT1c 추가 결정(17:20) 반영: ① 모래 점쟁이 축복 2(데이터) ④ 이벤트 결과 칩 명사형·MOD_TEXT 보강. 멱등.
import fs from 'fs';
const ed = (f, pairs) => { let s = fs.readFileSync(f, 'utf8'); for (const [a, b] of pairs) { if (s.includes(b) && !s.includes(a)) continue; if (!s.includes(a)) throw new Error(f + ' 없음: ' + a.slice(0, 60)); s = s.replace(a, () => b); } fs.writeFileSync(f, s); };

// ① 데이터를 2 로(라벨은 이미 2 로 돌려놓을 대상 — shard 가 1 로 고쳐 둔 문구를 되돌린다)
const f = 'data/v2/events.json';
const j = JSON.parse(fs.readFileSync(f, 'utf8'));
const ev = j.events.find((e) => e.id === 'EV_sand_oracle');
const c0 = ev.choices[0];
c0.label = '운을 미리 당겨 쓴다 (다음 전투를 축복 2 로 시작)';
c0.effects[0].n = 2;
c0.resultText = '모래에 네 이름이 적히고 옆에 앞면이 두 개 그려진다.';
fs.writeFileSync(f, JSON.stringify(j, null, 2) + '\n');

// ④ 결과 칩: 명사형 한 종류, MOD_TEXT 보강
ed('src/client/runscreens/model.js', [
  ["const FLAG_TEXT = { boss_revealed: '보스의 정체를 알았어요', skip_final_elite: '마지막 정예를 건너뛰어요' };", "const FLAG_TEXT = { boss_revealed: '보스 정체 확인', skip_final_elite: '마지막 정예 생략' };"],
  ["{ text: '전투가 시작돼요', tone: 'bad' }", "{ text: '전투 시작', tone: 'bad' }"],
  ["FLAG_TEXT[e.flag] || '무언가를 기억해 뒀어요'", "FLAG_TEXT[e.flag] || '기록됨'"],
  ["{ text: '코인의 앞뒷면을 맞바꿨어요', tone: 'info' }", "{ text: '앞면↔뒷면 교환', tone: 'info' }"],
  ["{ text: '시장이 열렸어요', tone: 'info' }", "{ text: '시장 열림', tone: 'info' }"],
  ["{ text: '하나만 살 수 있어요', tone: 'info' }", "{ text: '하나만 구입', tone: 'info' }"],
  ["{ text: '능력이 바뀌었어요', tone: 'info' }", "{ text: '능력 변화', tone: 'info' }"],
  ["headsBonus: ['앞면 확률', '%'], safeHeat: ['안전 열기', ''],", "headsBonus: ['앞면 확률', '%'],"],
  ["  if (e.key === 'multBonus' && Number.isFinite(e.n))", "  // safeHeat: +n = 터질 확률이 열기 n칸 낮아짐(안전 열기 증가), −n = 높아짐\n  if (e.key === 'safeHeat' && Number.isFinite(e.n)) return { text: `터질 확률 열기 ${Math.abs(e.n)}칸 ${e.n >= 0 ? '낮아짐' : '높아짐'}`, tone: e.n >= 0 ? 'good' : 'bad' };\n  if (e.key === 'multBonus' && Number.isFinite(e.n))"],
]);
ed('src/client/scenes/event.js', [
  ["[{ text: result.text ? '변화 없음' : '아무 일도 없었어요', tone: 'info' }]", "[{ text: '변화 없음', tone: 'info' }]"],
  ["r.shop.single ? '하나만 살 수 있어요' : ''", "r.shop.single ? '하나만 구입' : ''"],
]);
ed('test/client/event_summary.test.js', [["['시장이 열렸어요', '모든 상품 50% 할인', '하나만 살 수 있어요']", "['시장 열림', '모든 상품 50% 할인', '하나만 구입']"]]);
console.log('ok');
