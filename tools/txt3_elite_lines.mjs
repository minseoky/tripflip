// TXT3: 정예 적 13종에 입장 대사 lines.intro 를 넣는다(전투 시작 타이틀 카드의 부제, battle/v2/session.js).
// 멱등: 같은 값이면 바꾸지 않는다. 출력은 JSON.stringify(_, null, 2) 왕복(바이트 동일 확인 후 기록).
//   node tools/txt3_elite_lines.mjs [--dry-run]
import fs from 'node:fs';

const FILE = 'data/v2/enemies.json';
const DRY = process.argv.includes('--dry-run');
// 규칙(briefs/TXT3): 그 적의 외형·행동·기술 이름에서만 성립, 40자 이내, 캐릭터 말투(해요체 아님), 추상·철학 금지, quote 와 중복 금지.
const INTRO = {
  EL_mush_shaman: '북채를 든다. 네 박자 안에 네 코인은 뒷면을 배운다.', // 징크스 춤(4박자)·북채 난타
  EL_slot_golem: '투입구 열림. 코인은 받고 잭팟은 안 돌려줘.', // 코인 투입구 닫기·잭팟
  EL_moon_rabbit: '절구 들었다. 네 앞면부터 찧는다.', // 절구질·운 떡 훔치기(징크스)
  EL_gloop_mother: '출렁. 하나 더 낳을까, 둘 더 낳을까.', // 분열 출산·출렁임
  EL_mirror_knight: '갑옷에 네가 비친다. 금 간 쪽은 너다.', // 거울 갑옷·flavor 의 금 간 얼굴
  EL_sand_sphinx: '답은 발톱이다. 질문은 나중에 한다.', // 수수께끼·사자 발톱
  EL_kaleido_queen: '베일 내림. 터질 확률은 무늬 뒤로.', // 만화경 베일·현기증 무늬(확률 숨김)
  EL_dune_colossus: '(발자국 하나. 모래가 네 발목까지 찬다)', // 짓밟기·모래 흡수, quote 의 괄호 지문과 같은 꼴
  EL_bishop_shadow: '판결문 낭독. 피고는 앞면을 신뢰하였다.', // 교리 낭독·심판
  EL_choir_master: '지휘봉 끝이 네 쪽을 가리킨다. 박자는 반 박 늦게.', // 지휘봉 찌르기·불협화음
  EL_choir_master_b: '지휘봉 둘이 서로 반대로 흔들린다.', // 2성부(지휘자 둘)
  EL_glitch_seraph: '날개 셋 로딩 실패. 후광은 깨진 채로 내리노라.', // 여섯 날개·깨진 후광, quote 의 "내리노라" 말투
  EL_pit_boss: '손님, 한 번 더 던지시죠. 장부는 제가 두 권 씁니다.', // 부추기기·이중 장부, quote 의 합쇼체
};

const raw = fs.readFileSync(FILE, 'utf8');
const j = JSON.parse(raw);
if (`${JSON.stringify(j, null, 2)}\n` !== raw) { console.error('enemies.json 이 indent 2 왕복과 다르다 — 중단'); process.exit(2); }
let changed = 0;
for (const e of j.enemies) {
  const line = INTRO[e.id];
  if (!line) { if (e.kind === 'elite') console.error(`정예 대사 없음: ${e.id}`); continue; }
  if ([...line].length > 40) { console.error(`40자 초과: ${e.id} ${[...line].length}`); process.exit(2); }
  if (e.quote === line) { console.error(`quote 와 중복: ${e.id}`); process.exit(2); }
  if (!e.lines) e.lines = {};
  if (e.lines.intro !== line) { e.lines.intro = line; changed++; }
}
console.log(`정예 입장 대사 ${changed}건 ${DRY ? '(dry-run)' : '기록'}`);
if (!DRY && changed) fs.writeFileSync(FILE, `${JSON.stringify(j, null, 2)}\n`);
