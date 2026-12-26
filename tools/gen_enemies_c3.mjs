// TRIPFLIP C3 — 적·보스·인카운터 데이터 생성기(저작 보조 도구).
// 실행: node tools/gen_enemies_c3.mjs  → data/enemies.json, data/bosses.json 을 다시 쓴다.
// 정본은 생성된 JSON 이다. 수치를 고칠 때는 이 파일을 고치고 다시 생성한 뒤 tools/validate_enemies.mjs 로 검증한다.
// 근거: docs/GDD.md §7.8~7.11(패턴·HP), docs/RULES.md §10(AI)·§7(DSL), docs/DATA_SCHEMA.md §7(Enemy/EncounterTable).
import { writeFileSync } from 'node:fs';

// ---------- DSL 헬퍼(DATA_SCHEMA §3.1, 단계 B) ----------
const A = (n, times = 1) => (times > 1 ? { op: 'damage', n, times, target: 'player' } : { op: 'damage', n, target: 'player' });
const D = (n) => ({ op: 'block', n, target: 'self' });
const ST = (status, n, target = 'player') => ({ op: 'apply', status, n, target });
const BUFF = (status, n) => ST(status, n, 'self');
const LUCK = (n) => ({ op: 'luck', n });
const HEAL = (n) => ({ op: 'heal', n, target: 'self' });
const SUMMON = (enemy, n = 1) => ({ op: 'summon', enemy, n });
const mv = (name, effects, extra = {}) => ({ name, effects, ...extra });
const seq = (moves, extra = {}) => ({ type: 'sequence', moves, loop: true, ...extra });
const weighted = (moves) => ({ type: 'weighted', moves });
const slug = (id) => id.replace(/^(EN|EL|BOSS)_/, '').toLowerCase();

// vibe 요약: 적의 "확률 간섭" 한 줄(없으면 null). type ∈ luck|jinx|hex|glitch|tilt|mixed
const vibe = (type, text) => ({ type, text });

function enemy(o) {
  const base = {
    id: o.id, name: o.name, kind: o.kind, act: o.act, hp: o.hp, size: o.size ?? o.kind,
  };
  if (o.party) base.party = o.party;
  if (o.immune) base.immune = o.immune;
  if (o.modifiers) base.modifiers = o.modifiers;
  if (o.variantOf) base.variantOf = o.variantOf;
  base.vibe = o.vibe ?? null;
  base.mechanic = o.mechanic;
  base.moves = o.moves;
  base.ai = o.ai;
  if (o.triggers) base.triggers = o.triggers;
  base.art = o.art ?? (o.kind === 'boss' ? `boss_${slug(o.id)}` : `alien_${slug(o.id)}`);
  if (o.portrait) base.portrait = o.portrait;
  if (o.satellites) base.satellites = o.satellites;
  base.quote = o.quote;
  if (o.lines) base.lines = o.lines;
  base.flavor = o.flavor;
  return base;
}

// ============================================================
// 일반 30 — GDD §7.9
// ============================================================
const normals = [
  // ---------- 1막 용해하는 버섯 달 ----------
  enemy({ id: 'EN_slime_slot', name: '점액 슬롯', kind: 'normal', act: 1, hp: 24,
    mechanic: '공격/방어 교대 리듬 — 공격(7) 예고 턴엔 방어 코인, 방어(5) 턴엔 그 방어를 뚫을 피해를 몰아넣는다.',
    moves: { pull: mv('레버 당기기', [A(7)]), set: mv('젤리 굳히기', [D(5)]) },
    ai: seq(['pull', 'set']),
    quote: '레버를 당기면… 또 나야.',
    flavor: '슬롯머신에 점액이 스며들어 태어났다. 릴은 세 개, 당첨 그림은 전부 자기 얼굴.' }),
  enemy({ id: 'EN_spore_puff', name: '포자 퍼프', kind: 'normal', act: 1, hp: 18,
    vibe: vibe('luck', '행운 −5'),
    mechanic: '행운 깎기 — 포자를 맞은 다음 턴 앞면 확률 −5. 행운 코인으로 메우거나 뒷면 코인으로 무시한다.',
    moves: { puff: mv('포자 뿜기', [A(4), LUCK(-5)]), bump: mv('들이받기', [A(5)]) },
    ai: seq(['puff', 'bump']),
    quote: '에취! …미안, 네 운에 알레르기가 있어.',
    flavor: '재채기 한 번에 누군가의 앞면 확률이 5 떨어진다. 본인은 꽃가루 탓이라 믿는다.' }),
  enemy({ id: 'EN_moon_snail', name: '달 달팽이', kind: 'normal', act: 1, hp: 30,
    mechanic: '두꺼운 방어 8 — 방어 턴 다음엔 8 을 뚫어야 한다. 용해(발광 벌레)·방어 무시가 빛나고, 방어 턴엔 행운을 쌓아 공격 턴에 터뜨린다.',
    moves: { shell: mv('껍질 속으로', [D(8)]), lick: mv('소금 핥기', [A(6)]) },
    ai: seq(['shell', 'lick']),
    quote: '느린 게 아냐. 운이 올 때까지 기다리는 거야.',
    flavor: '달의 뒷면에서 왔다고 주장하지만 아무도 확인해 주지 않았다. 껍질 안은 의외로 넓다.' }),
  enemy({ id: 'EN_gloop_twins', name: '글룹 쌍둥이', kind: 'normal', act: 1, hp: 14,
    mechanic: '둘 중 하나가 죽으면 남은 쪽 힘 +2 — 모든 적 피해(글리터 폭탄)로 함께 보내거나 둘 다 반쯤 깎아 한 턴에 마무리한다.',
    moves: { slap: mv('찰싹', [A(4)]), hug: mv('서로 껴안기', [D(3)]) },
    ai: seq(['slap', 'hug']),
    triggers: [{ on: 'allyKilled', effects: [BUFF('strength', 2)] }],
    quote: '"쟤가 형이야." — 둘 다 그렇게 말한다.',
    flavor: '한 덩어리가 둘로 갈라진 뒤 서로를 형이라 부른다. 한쪽이 사라지면 남은 쪽이 갑자기 어른이 된다.' }),
  enemy({ id: 'EN_cap_dancer', name: '갓 댄서', kind: 'normal', act: 1, hp: 22,
    mechanic: '약화(피해 ×3/4) — 약화가 걸린 턴엔 방어·조작 코인을 쓰고, 큰 피해는 약화가 풀린 다음 턴에.',
    moves: { tap: mv('탭댄스', [A(6)]), step: mv('현란한 스텝', [ST('weak', 1)]) },
    ai: weighted([{ id: 'tap', w: 3, maxRepeat: 2 }, { id: 'step', w: 2, maxRepeat: 1 }]),
    quote: '운은 리듬이야. 넌 박자를 놓쳤고.',
    flavor: '갓을 모자처럼 쓰고 탭댄스를 춘다. 스텝이 현란할수록 보는 쪽 팔에 힘이 빠진다.' }),
  enemy({ id: 'EN_drip_bat', name: '물방울 박쥐', kind: 'normal', act: 1, hp: 16,
    vibe: vibe('jinx', '징크스 1'),
    mechanic: '다단 공격(3×2) — 가시(가시 말기·고무 벽)가 두 배로 일한다. 징크스 1 은 다음 턴 앞면 −5.',
    moves: { bite: mv('두 번 물기', [A(3, 2)]), screech: mv('불운 초음파', [ST('jinx', 1)]) },
    ai: seq(['bite', 'screech']),
    quote: '끼익— 그거 앞면 아니었어?',
    flavor: '점액 방울이 거꾸로 매달리다 날개를 달았다. 초음파에 불운 주파수가 섞여 있다.' }),
  enemy({ id: 'EN_mush_knight', name: '버섯 기사', kind: 'normal', act: 1, hp: 34,
    mechanic: '큰 공격(9) 예고 — 1막 최대 단타. 돌격 턴엔 방어 6 이상을 세우고, 방패 턴(방어 6)엔 피해를 아낀다.',
    moves: { guard: mv('방패 들기', [D(6), A(5)]), charge: mv('돌격', [A(9)]) },
    ai: seq(['guard', 'charge']),
    quote: '기사도란 상대가 던지기 전에 방패를 드는 것.',
    flavor: '버섯 달 유일의 기사. 갑옷은 말린 갓, 창은 줄기. 돌격 전엔 꼭 헛기침을 한다.' }),
  enemy({ id: 'EN_neon_tadpole', name: '네온 올챙이', kind: 'normal', act: 1, hp: 12,
    mechanic: '3마리 조합 — 모든 적 피해 코인 한 장이 세 배 가치. 오래 두면 힘이 쌓이니 2턴 안에 정리.',
    moves: { nibble: mv('깨물기', [A(3)]), grow: mv('성장', [BUFF('strength', 1)]), nibble2: mv('깨물기', [A(3)]) },
    ai: seq(['nibble', 'grow', 'nibble2']),
    quote: '삐빅. 삐빅. 삐빅.',
    flavor: '셋이 모이면 뭐라도 된다고 믿는다. 아직 뭐가 되진 못했다. 꼬리가 네온사인처럼 깜빡인다.' }),
  enemy({ id: 'EN_puddle_mime', name: '웅덩이 마임', kind: 'normal', act: 1, hp: 26,
    vibe: vibe('hex', '저주 1'),
    mechanic: '저주 1: 다음 토스 1회는 굴리지 않고 뒷면 — 뒷면이 좋은 코인(껍질 방패 T·그림자 칼날)을 먼저 던져 저주를 소모한다.',
    moves: { wall: mv('보이지 않는 뒷면', [ST('hex', 1)]), slap: mv('소리 없는 따귀', [A(7)]) },
    ai: seq(['wall', 'slap']),
    quote: '……(앞면을 가리키더니 손바닥으로 덮는다)',
    flavor: '말이 없다. 대신 보이지 않는 손으로 코인을 뒤집어 놓는다. 웅덩이에 비친 얼굴은 항상 뒷면.' }),
  enemy({ id: 'EN_lantern_jelly', name: '등불 해파리', kind: 'normal', act: 1, hp: 20,
    mechanic: '취약 1(받는 피해 ×1.5) — 자기 다음 턴은 방어라 혼자선 무해하지만, 조합 상대(박쥐 등)의 공격이 1.5배가 된다. 취약 턴엔 방어 우선.',
    moves: { shine: mv('눈부신 빛', [ST('vulnerable', 1), A(4)]), dim: mv('불 끄기', [D(6)]) },
    ai: seq(['shine', 'dim']),
    quote: '불빛을 봐. 더 가까이. 더.',
    flavor: '등불처럼 빛나는 해파리. 빛을 본 이는 눈이 부셔 피해를 1.5배로 느낀다. 본인은 조명 담당이라 생각한다.' }),

  // ---------- 2막 만화경 사막 ----------
  enemy({ id: 'EN_mirror_cactus', name: '거울 선인장', kind: 'normal', act: 2, hp: 48,
    mechanic: '가시 2 — 다단 공격(더블 딥·삼연타)마다 2 씩 되돌아온다. 큰 단타로 치거나 약화(집게)를 건다.',
    moves: { harden: mv('유리 가시 세우기', [D(10)]), lash: mv('가시 채찍', [A(12)]) },
    ai: seq(['harden', 'lash']),
    triggers: [{ on: 'combatStart', effects: [BUFF('spikes', 2)] }],
    quote: '안아 보시든가.',
    flavor: '만화경 사막에서 거울 조각을 가시로 삼은 선인장. 때릴수록 네 손이 더 아프다.' }),
  enemy({ id: 'EN_sand_scorp', name: '모래 전갈', kind: 'normal', act: 2, hp: 40,
    mechanic: '용해 2 — 턴 시작에 2, 다음 턴 1 (방어 무시, 총 3). 방어로 못 막으니 빨리 죽이거나 회복(버섯차)·해독제.',
    moves: { sting: mv('모래시계 독침', [A(5, 2), ST('melt', 2)]), burrow: mv('모래 속으로', [D(8)]) },
    ai: seq(['sting', 'burrow']),
    quote: '독은 천천히 듣는 게 예의지.',
    flavor: '모래시계 유리로 만든 꼬리. 독침이 아니라 시간을 주입한다. 방어도는 시간을 못 막는다.' }),
  enemy({ id: 'EN_prism_hawk', name: '프리즘 매', kind: 'normal', act: 2, hp: 36,
    vibe: vibe('glitch', '글리치 1'),
    mechanic: '글리치 1: 다음 턴 행운·축복·징크스 무시(코인 기본 확률만) — 그 턴은 콜을 쉬고 기본 60·70 코인(앞면 망치·주머니 태양)을 던진다.',
    moves: { dive: mv('급강하', [A(9)]), flash: mv('프리즘 섬광', [ST('glitch', 1)]), dive2: mv('급강하', [A(11)]) },
    ai: seq(['dive', 'flash', 'dive2']),
    quote: '네 행운? 굴절시켜 버렸어.',
    flavor: '프리즘 깃털이 햇빛을 쪼개듯 확률 보정을 쪼개 버린다. 섬광 뒤엔 코인 본연의 확률만 남는다.' }),
  enemy({ id: 'EN_mirage_fox', name: '신기루 여우', kind: 'normal', act: 2, hp: 32,
    vibe: vibe('luck', '행운 −10'),
    mechanic: '숨김 의도(?) — 모를 땐 14 가 온다고 가정하고 방어. 행운 −10 은 콜 빌드에 치명적이니 그 턴 콜은 쉰다.',
    moves: { bite: mv('물기', [A(8)]), steal: mv('운 훔치기', [LUCK(-10)]), mirage: mv('신기루', [A(14)], { hidden: true }) },
    ai: weighted([{ id: 'bite', w: 3, maxRepeat: 2 }, { id: 'steal', w: 2, maxRepeat: 1 }, { id: 'mirage', w: 1, maxRepeat: 1 }]),
    quote: '방금 그거 진짜였을까?',
    flavor: '꼬리가 아홉… 처럼 보이지만 세어 보면 두 개다. 의도를 숨기는 게 취미, 운을 훔치는 게 직업.' }),
  enemy({ id: 'EN_dune_worm', name: '모래 언덕 벌레', kind: 'normal', act: 2, hp: 55,
    mechanic: '턴마다 강해지는 장기전 적 — 힘 +2 는 영구. 3턴 안에 끝내라. 방어 12 턴엔 용해·행운 쌓기.',
    moves: { coil: mv('똬리', [D(12)]), chomp: mv('삼키기', [A(13)]), swell: mv('비대', [BUFF('strength', 2)]) },
    ai: seq(['coil', 'chomp', 'swell']),
    quote: '……(모래가 솟아오른다)',
    flavor: '사막 밑에서 자란다. 턴마다 자라는 게 아니라 끝낼 생각이 없는 상대를 먹고 자란다.' }),
  enemy({ id: 'EN_glass_beetle', name: '유리 딱정벌레', kind: 'normal', act: 2, hp: 38,
    mechanic: '공격+방어 복합 — 두 턴에 한 번 방어 6 을 깎아야 하는 소모전. 표적(뒷면 압정·표시된 카드)으로 효율을 올린다.',
    moves: { brace: mv('등껍질 치기', [A(6), D(6)]), ram: mv('돌진', [A(10)]) },
    ai: seq(['brace', 'ram']),
    quote: '깨지기 쉬워 보이지? 그게 노림수야.',
    flavor: '투명한 등껍질 속으로 사막 하늘이 비친다. 공격과 방어를 한 턴에 해서 늘 바쁘다.' }),
  enemy({ id: 'EN_fractal_lizard', name: '프랙탈 도마뱀', kind: 'normal', act: 2, hp: 30,
    mechanic: '허약(방어 ×3/4) + 3단 공격 — 가시(가시 껍질)의 최고 먹잇감. 허약 턴엔 방어 대신 피해로 끝낸다.',
    moves: { tail: mv('삼중 꼬리', [A(4, 3)]), shed: mv('비늘 뿌리기', [ST('frail', 1)]) },
    ai: seq(['tail', 'shed']),
    quote: '꼬리는 자르면 셋이 된다.',
    flavor: '꼬리가 프랙탈 구조다. 한 번 휘두르면 세 번 맞고, 떨어진 비늘을 밟으면 방패가 무뎌진다.' }),
  enemy({ id: 'EN_kaleido_moth', name: '만화경 나방', kind: 'normal', act: 2, hp: 34,
    vibe: vibe('mixed', '징크스 2 / 틸트 1'),
    mechanic: '틸트 1: 다음 턴 안전선 4→3 — 모조 토스 3회로 이미 트립 3, 네 번째부터 배드 트립 20%. 그 턴은 푸시 금지, 냉정(진정 포자)이 답.',
    moves: { dust: mv('인분 뿌리기', [ST('jinx', 2)]), wing: mv('날개 치기', [A(9)]), pattern: mv('어지럼 무늬', [ST('tilt', 1)]) },
    ai: seq(['dust', 'wing', 'pattern']),
    quote: '조금만 더 던져 봐. 예쁘잖아.',
    flavor: '날개 무늬를 오래 보면 안전선이 어디였는지 헷갈린다. 사막 최고의 탐욕 조장범.' }),
  enemy({ id: 'EN_oasis_frog', name: '오아시스 개구리', kind: 'normal', act: 2, hp: 44,
    mechanic: '회복 8 — 찔끔 깎으면 되돌린다. 한 턴에 몰아치거나 용해(산성비)로 턴 시작마다 깎아 회복을 상쇄한다.',
    moves: { drink: mv('오아시스 한 모금', [HEAL(8)]), croak: mv('울음 폭발', [A(10)]), croak2: mv('울음 폭발', [A(10)]) },
    ai: seq(['drink', 'croak', 'croak2']),
    quote: '꿀꺽. 처음부터 다시 할까?',
    flavor: '오아시스를 통째로 마시는 개구리. 상처를 물로 씻어내는데, 그 물이 오아시스 전부다.' }),
  enemy({ id: 'EN_sand_dealer_jr', name: '모래 딜러 수습', kind: 'normal', act: 2, hp: 42,
    vibe: vibe('hex', '저주 2'),
    mechanic: '저주 2 + 혼미 1 — 다음 턴 두 토스는 뒷면 확정, 그 다음 턴 드로우 −1. 뒷면 payout 이 좋은 코인 두 장을 먼저 던져 저주를 소비한다.',
    moves: { deal: mv('패 조작', [ST('hex', 2)]), cut: mv('카드 던지기', [A(8)]), sand: mv('모래 뿌리기', [ST('dazed', 1)]) },
    ai: seq(['deal', 'cut', 'sand']),
    quote: '수습이라고 봐주면 안 돼. 패는 이미 섞었거든.',
    flavor: '모래시계 딜러의 견습생. 아직 시간은 못 뒤집지만 코인 두 장쯤은 뒷면으로 눕힐 수 있다.' }),

  // ---------- 3막 글리치 성당 ----------
  enemy({ id: 'EN_pixel_monk', name: '픽셀 수도승', kind: 'normal', act: 3, hp: 60,
    mechanic: '약화 2(두 턴, 피해 ×3/4) + 방어 14 — 약화 턴엔 용해·가시·비공격 피해(폭죽)로 때우고, 공격 13 턴엔 방어.',
    moves: { sit: mv('좌선', [D(14)]), strike: mv('죽비', [A(13)]), sermon: mv('무소유 설교', [ST('weak', 2)]) },
    ai: seq(['sit', 'strike', 'sermon']),
    quote: '집착을 버리면 피해도 줄어든다. 네 쪽만.',
    flavor: '깨진 픽셀로 짠 가사를 입은 수도승. 설교를 들으면 팔 힘이 빠진다(두 턴).' }),
  enemy({ id: 'EN_static_choir_boy', name: '정전기 성가대원', kind: 'normal', act: 3, hp: 45,
    vibe: vibe('glitch', '글리치 2'),
    mechanic: '2마리 조합 — 같은 턴에 글리치 2 씩 겹쳐(4턴) 전투 내내 행운이 꺼진다. 코인 기본 확률로 이기는 주머니인지 점검. 6×2 는 가시 먹이.',
    moves: { shriek: mv('비명 화음', [A(6, 2)]), hum: mv('잡음', [ST('glitch', 2)]) },
    ai: seq(['shriek', 'hum']),
    quote: '라———(지지직)———',
    flavor: '정전기 성가대의 어린 단원. 음정 대신 잡음을 내고, 그 잡음이 확률 보정을 전부 지운다.' }),
  enemy({ id: 'EN_stained_ghost', name: '스테인드 유령', kind: 'normal', act: 3, hp: 52,
    vibe: vibe('hex', '저주 2'),
    mechanic: '저주 2 와 공격 8 동시 → 다음 턴 두 토스 뒷면 확정, 그 다음 턴 14. 뒷면 빌드(눌)엔 선물, 앞면 빌드엔 뒷면 코인 두 장을 먼저 던지는 턴.',
    moves: { curse: mv('유리 저주', [ST('hex', 2), A(8)]), wail: mv('통곡', [A(14)]) },
    ai: seq(['curse', 'wail']),
    quote: '유리에 비친 네 코인, 전부 뒷면이던데.',
    flavor: '깨진 스테인드글라스 사이에 끼어 사는 유령. 지나가는 코인을 두 장씩 뒤집어 눕힌다.' }),
  enemy({ id: 'EN_error_gargoyle', name: '에러 가고일', kind: 'normal', act: 3, hp: 75,
    mechanic: '3막 일반 최대 HP·단타 17 — 힘 +2 가 쌓이기 전(3턴 주기) 끝내거나 취약·표적으로 효율을 올린다.',
    moves: { stone: mv('석화', [D(15)]), crush: mv('내려찍기', [A(17)]), overflow: mv('오버플로', [BUFF('strength', 2)]) },
    ai: seq(['stone', 'crush', 'overflow']),
    quote: 'ERROR: 자비를 찾을 수 없습니다.',
    flavor: '성당 처마의 가고일이 오버플로를 일으켰다. 턴마다 수치가 넘쳐서 힘이 된다.' }),
  enemy({ id: 'EN_scanline_snake', name: '스캔라인 뱀', kind: 'normal', act: 3, hp: 50,
    mechanic: '용해 4 = 4+3+2+1 = 10 피해(방어 무시) — 해독제·불사조로 지우거나 빨리 죽인다. 5×3 은 가시 먹이.',
    moves: { scan: mv('주사선 삼연격', [A(5, 3)]), burn: mv('잔상 화상', [ST('melt', 4)]) },
    ai: seq(['scan', 'burn']),
    quote: '줄 하나, 줄 둘, 줄 셋… 타는 냄새 나지?',
    flavor: '브라운관 주사선이 뱀이 됐다. 세 번 물고, 물린 자리는 턴마다 타들어 간다(방어 무시).' }),
  enemy({ id: 'EN_glitch_cherub', name: '글리치 아기천사', kind: 'normal', act: 3, hp: 40,
    vibe: vibe('mixed', '틸트 1 / 징크스 2'),
    mechanic: '무작위 간섭 — 의도를 매 턴 읽는다. 틸트 턴엔 푸시 금지, 징크스 턴엔 뒷면 코인, 화살 10 턴엔 방어.',
    moves: { arrow: mv('깨진 화살', [A(10)]), tilt: mv('날개 글리치', [ST('tilt', 1)]), jinx: mv('역축복', [ST('jinx', 2)]) },
    ai: weighted([{ id: 'arrow', w: 3, maxRepeat: 2 }, { id: 'tilt', w: 2, maxRepeat: 1 }, { id: 'jinx', w: 2, maxRepeat: 1 }]),
    quote: '축복… 아니 저주… 아니 뭐더라?',
    flavor: '날개 한쪽이 렌더링되지 않은 아기 천사. 틸트인지 징크스인지 본인도 던져 봐야 안다.' }),
  enemy({ id: 'EN_404_acolyte', name: '404 복사', kind: 'normal', act: 3, hp: 58,
    mechanic: '취약 2(두 턴, 받는 피해 ×1.5) — 혼자면 다음 턴이 방어라 무해하지만 조합 상대(유령 14→21)가 위험. 취약 턴엔 방어를 두껍게.',
    moves: { notfound: mv('찾을 수 없음', [A(12), ST('vulnerable', 2)]), cache: mv('캐시 방벽', [D(10)]) },
    ai: seq(['notfound', 'cache']),
    quote: '찾을 수 없음. 네 방어도 말이야.',
    flavor: '성당 복사. 향로에서 "찾을 수 없음" 페이지가 피어오른다. 맞으면 두 턴 동안 모든 피해가 1.5배.' }),
  enemy({ id: 'EN_chroma_wisp', name: '색수차 도깨비불', kind: 'normal', act: 3, hp: 36,
    vibe: vibe('luck', '행운 −20'),
    mechanic: '행운 −20 — 글림(+10)도 음수로. 그 턴은 뒷면 코인·방어로 넘기고 두 턴의 11 을 막는다. HP 36 은 2막 수준: 가장 먼저 죽인다.',
    moves: { shift: mv('색수차', [LUCK(-20)]), flare: mv('도깨비불', [A(11)]), flare2: mv('도깨비불', [A(11)]) },
    ai: seq(['shift', 'flare', 'flare2']),
    quote: '빨강은 조금 왼쪽, 파랑은 조금 오른쪽, 네 운은 저—기.',
    flavor: '색수차가 뭉쳐 불이 됐다. 행운 20 을 한 번에 빼앗고 두 턴 불을 던진다. 몸은 약하다.' }),
  enemy({ id: 'EN_bell_golem', name: '종 골렘', kind: 'normal', act: 3, hp: 70,
    mechanic: '숨김 의도(?) 다음은 22 — 3막 일반 최대 단타. ? 가 보이면 그 턴에 죽이거나 다음 턴 방어 12 이상.',
    moves: { brace: mv('종탑 버티기', [D(20)]), ring: mv('타종', [A(15)]), wind: mv('태엽 감기', [D(6)], { hidden: true }), toll: mv('대종', [A(22)]) },
    ai: seq(['brace', 'ring', 'wind', 'toll']),
    quote: '뎅——(태엽 감는 소리)',
    flavor: '성당 종탑이 걸어 나왔다. 태엽을 감는 턴(?)이 보이면 다음은 22. 종은 반드시 울린다.' }),
  enemy({ id: 'EN_corrupted_jelly', name: '손상된 젤리', kind: 'normal', act: 3, hp: 48,
    mechanic: '소환 — 올챙이(12)가 힘을 키우기 전에 모든 적 피해로 정리. 올챙이가 살아 있는 동안은 9 공격만 하고, 죽으면 다시 소환한다. 젤리를 먼저 죽이면 소환은 멈춘다.',
    moves: {
      slam: mv('젤리 철퍽', [A(9)]),
      spawn: mv('분열 복구', [SUMMON('EN_neon_tadpole', 1)]),
      slam2: mv('젤리 철퍽', [A(9)]),
    },
    // 소환 "1회": 다른 적(올챙이)이 살아 있으면 규칙이 항상 공격을 고른다(fallback 인덱스는 멈춤, API_CONTRACT §7 E62)
    ai: { type: 'reactive', rules: [{ when: { var: 'enemyCount', op: '>=', value: 2 }, move: 'slam' }], fallback: seq(['slam', 'spawn', 'slam2']) },
    quote: '파일 손상… 복구… 복구… 복구…',
    flavor: '젤리 한 덩이가 손상된 데이터로 변했다. 자기 조각을 올챙이로 복제해 내보낸다.' }),
];

// ============================================================
// 정예 12(+지휘자 2성부 변형 1) — GDD §7.10
// ============================================================
const elites = [
  enemy({ id: 'EL_mush_shaman', name: '버섯 주술사', kind: 'elite', act: 1, hp: 65,
    vibe: vibe('jinx', '징크스 2'),
    mechanic: '첫 턴 징크스 2(앞면 −10, 턴마다 −1 감소) — 행운 코인을 먼저 쌓아 상쇄하거나 뒷면 코인으로 그 턴을 넘긴다. 4턴 주기.',
    moves: { dance: mv('징크스 춤', [ST('jinx', 2)]), bolt: mv('포자 번개', [A(10)]), ward: mv('버섯 결계', [D(10)]), sticks: mv('북채 난타', [A(6, 2)]) },
    ai: seq(['dance', 'bolt', 'ward', 'sticks']),
    quote: '네 코인에 주문을 걸었다. 앞면이 무거워질 거야.',
    flavor: '버섯 달의 주술사. 북을 치며 징크스를 뿌린다. 4박자 춤: 징크스, 번개, 결계, 북채.' }),
  enemy({ id: 'EL_slot_golem', name: '슬롯 골렘', kind: 'elite', act: 1, hp: 70,
    mechanic: '배드 트립을 본 다음 턴 잭팟 24 — 이 전투에서 푸시는 사치. 안전선 안에서만 정산(기본 16 / 12 방어 주기).',
    moves: { spin: mv('릴 회전', [D(4)], { hidden: true }), slam: mv('레버 내리치기', [A(16)]), guard: mv('코인 투입구 닫기', [D(12)]), jackpot: mv('잭팟', [A(24)]) },
    ai: { type: 'reactive', rules: [{ when: { var: 'lastTurnBusts', op: '>=', value: 1 }, move: 'jackpot' }], fallback: seq(['spin', 'slam', 'guard']) },
    quote: '잭팟은 하우스 것이지만, 배드 트립은 네 것이지.',
    flavor: '슬롯머신 세 대가 합체했다. 플레이어가 배드 트립을 하면 릴이 777 에 멈추고 24 가 떨어진다.' }),
  enemy({ id: 'EL_moon_rabbit', name: '달 토끼', kind: 'elite', act: 1, hp: 60,
    vibe: vibe('luck', '행운 −15'),
    mechanic: '행운 −15 턴 — 콜 금지, 뒷면 코인으로. 4턴마다 힘 +2 라 6턴을 넘기면 위험.',
    moves: { kick: mv('뒷발차기', [A(8)]), steal: mv('운 떡 훔치기', [LUCK(-15)]), kick2: mv('뒷발차기', [A(8)]), pound: mv('절구질', [BUFF('strength', 2)]) },
    ai: seq(['kick', 'steal', 'kick2', 'pound']),
    quote: '떡은 내가 찧고, 운은 네가 잃고.',
    flavor: '달에서 떡 대신 행운을 찧는다. 한 번에 15 를 가져가고, 절구질마다 팔이 굵어진다.' }),
  enemy({ id: 'EL_gloop_mother', name: '글룹 어미', kind: 'elite', act: 1, hp: 55,
    mechanic: '소환 — 자식(14)이 죽으면 남은 자식 힘 +2(쌍둥이 트리거). 어미만 치면 자식이 늘어난다(최대 3마리). 모든 적 피해로 자식들을 한 턴에.',
    moves: { birth: mv('분열 출산', [SUMMON('EN_gloop_twins', 1)]), smack: mv('젤리 손바닥', [A(9)]), wobble: mv('출렁임', [D(8)]) },
    ai: seq(['birth', 'smack', 'wobble']),
    quote: '아가들아, 저 사람 운을 나눠 먹으렴.',
    flavor: '글룹 쌍둥이의 어미. 자식을 계속 낳는다. 자식 하나가 사라지면 남은 자식이 갑자기 형이 된다.' }),
  enemy({ id: 'EL_mirror_knight', name: '거울 기사', kind: 'elite', act: 2, hp: 100,
    mechanic: '가시 3 + 허약 2 — 다단 공격은 금물(타마다 3 반사), 방어도 ×3/4. 큰 단타(포자 폭탄·콜 적중)로 적게 여러 번 말고 크게 한 번.',
    moves: { wall: mv('거울 방벽', [D(15)]), cleave: mv('반사 베기', [A(14)]), shards: mv('거울 파편', [ST('frail', 2)]) },
    ai: seq(['wall', 'cleave', 'shards']),
    triggers: [{ on: 'combatStart', effects: [BUFF('spikes', 3)] }],
    quote: '반사. 반사. 반사.',
    flavor: '거울 갑옷의 기사. 가시 3 — 자잘한 공격은 전부 되돌아온다. 거울 파편을 밟으면 방패가 금 간다.' }),
  enemy({ id: 'EL_sand_sphinx', name: '모래 스핑크스', kind: 'elite', act: 2, hp: 110,
    vibe: vibe('glitch', '행운 15↑ 로 턴 종료 시 글리치 2'),
    mechanic: '행운 15 이상으로 턴을 끝내면 글리치 2 — 행운은 턴 안에 콜로 다 써 버리거나 애초에 쌓지 않는다. 기준은 턴 종료 시 행운.',
    moves: { riddle: mv('수수께끼', [ST('glitch', 2)]), claw: mv('사자 발톱', [A(12)]), stone: mv('석상 자세', [D(12)]), twin: mv('쌍발톱', [A(8, 2)]) },
    ai: { type: 'reactive', rules: [{ when: { var: 'playerLuck', op: '>=', value: 15 }, move: 'riddle' }], fallback: seq(['claw', 'stone', 'twin']) },
    quote: '수수께끼: 운이 너무 좋은 자에게 무슨 일이 일어날까?',
    flavor: '행운을 15 넘게 쌓은 채 턴을 끝내면 수수께끼를 낸다. 답은 언제나 "글리치 2".' }),
  enemy({ id: 'EL_kaleido_queen', name: '만화경 여왕', kind: 'elite', act: 2, hp: 95,
    vibe: vibe('mixed', '저주 2 / 틸트 2'),
    mechanic: '틸트 2(안전선 4→2) — 그 턴은 세 번째 모조 토스부터 20%. 냉정·트립 감소 코인이 없으면 두 장만 던지고 정산. 저주 2 는 뒷면 코인으로 받는다.',
    moves: { veil: mv('만화경 베일', [ST('hex', 2)]), scepter: mv('홀 내려치기', [A(15)]), dizzy: mv('현기증 무늬', [ST('tilt', 2)]), wings: mv('날개 접기', [D(10)]) },
    ai: seq(['veil', 'scepter', 'dizzy', 'wings']),
    quote: '안전선? 그런 건 내 정원에 없어.',
    flavor: '만화경 나방들의 여왕. 틸트 2 로 안전선을 2 까지 끌어내린다. 세 번째 토스부터 도박.' }),
  enemy({ id: 'EL_dune_colossus', name: '모래 거상', kind: 'elite', act: 2, hp: 110,
    mechanic: '순수 체급 — 18 / 방어 20 / 힘 +3 의 3턴 주기. 힘이 두 번 쌓이기 전(6턴)에 끝낸다. 방어 20 턴엔 용해·행운·회복.',
    moves: { stomp: mv('짓밟기', [A(18)]), wall: mv('모래 장벽', [D(20)]), grow: mv('모래 흡수', [BUFF('strength', 3)]) },
    ai: seq(['stomp', 'wall', 'grow']),
    quote: '……(발자국 소리만 세 번)',
    flavor: '모래 거상. 말이 없고 패턴이 셋뿐이다. 18, 20, 힘 +3. 느린데 끝내지 못하면 진다.' }),
  enemy({ id: 'EL_bishop_shadow', name: '주교의 그림자', kind: 'elite', act: 3, hp: 140,
    vibe: vibe('glitch', '글리치 3'),
    mechanic: '글리치 3(세 턴) — 행운·축복·징크스 전부 무시, 코인 기본 확률만. 빌드 점검: 행운에만 기댄 주머니는 여기서 멈춘다. 기본 60+ 코인과 뒷면 코인의 가치.',
    moves: { doctrine: mv('교리 낭독', [ST('glitch', 3)]), rod: mv('그림자 지팡이', [A(16)]), judge: mv('심판', [ST('vulnerable', 2), D(15)]) },
    ai: seq(['doctrine', 'rod', 'judge']),
    quote: '운은 이단이다. 확률만이 진리.',
    flavor: '주교 404 의 그림자. 글리치 3 — 세 턴 동안 행운도 축복도 징크스도 없다. 코인 본연의 확률만 남는 심판.' }),
  enemy({ id: 'EL_choir_master', name: '성가대 지휘자', kind: 'elite', act: 3, hp: 60,
    vibe: vibe('jinx', '징크스 2(2성부 교대)'),
    mechanic: '2개체가 1턴 어긋나 징크스를 번갈아 넣는다(매 턴 앞면 −10 전후 유지) — 행운 +10 이 기본값이 되는 전투. 둘을 같은 턴에 죽이면 징크스는 끝.',
    moves: { baton: mv('지휘봉 찌르기', [A(10)]), chord: mv('불협화음', [ST('jinx', 2)]) },
    ai: seq(['baton', 'chord']),
    quote: '둘, 셋— 징크스!',
    flavor: '성가대 지휘자 두 명이 번갈아 지휘한다. 한쪽이 치면 다른 쪽이 징크스를 넣어, 앞면 −10 이 전투 내내 이어진다.' }),
  enemy({ id: 'EL_choir_master_b', name: '성가대 지휘자(2성부)', kind: 'elite', act: 3, hp: 60, variantOf: 'EL_choir_master',
    vibe: vibe('jinx', '징크스 2(2성부 교대)'),
    mechanic: '지휘자의 두 번째 성부 — 같은 패턴을 1턴 늦게 시작한다(startIndex 1). 전투엔 항상 EL_choir_master 와 함께 등장.',
    moves: { baton: mv('지휘봉 찌르기', [A(10)]), chord: mv('불협화음', [ST('jinx', 2)]) },
    ai: seq(['baton', 'chord'], { startIndex: 1 }),
    art: 'alien_choir_master',
    quote: '—셋, 둘, 징크스!',
    flavor: '지휘자가 둘인 이유를 아무도 모른다. 둘 다 자기가 진짜라고 한다.' }),
  enemy({ id: 'EL_glitch_seraph', name: '글리치 세라핌', kind: 'elite', act: 3, hp: 150,
    vibe: vibe('luck', '행운 −25'),
    mechanic: '행운 −25 + 혼미 1(다음 턴 손 4장) — 그 턴은 뒷면 코인과 방어로 넘기고, 이어지는 12×2 는 가시의 먹이.',
    moves: { wings: mv('여섯 날개', [A(12, 2)]), halo: mv('깨진 후광', [D(18)]), decree: mv('역축복 선고', [LUCK(-25), ST('dazed', 1)]) },
    ai: seq(['wings', 'halo', 'decree']),
    quote: '축복을 내리노라. 음수로.',
    flavor: '날개 여섯 중 셋이 깨진 세라핌. 행운 25 를 지우고 손패를 한 장 빼앗는다. 다음 턴 12×2.' }),
  enemy({ id: 'EL_pit_boss', name: '핏 보스', kind: 'elite', act: 4, hp: 160,
    vibe: vibe('tilt', '틸트 1'),
    mechanic: '배드 트립 다음 턴 회수 20 — 틸트 1 로 유혹하지만 안전선을 넘지 않는 것이 유일한 대응. 탐욕 점검(3막·최종 공용).',
    moves: { hammer: mv('의사봉', [A(11)]), nudge: mv('부추기기', [ST('tilt', 1)]), desk: mv('책상 뒤로', [D(14)]), combo: mv('이중 장부', [A(9, 2)]), collect: mv('판돈 회수', [A(20)]) },
    ai: { type: 'reactive', rules: [{ when: { var: 'lastTurnBusts', op: '>=', value: 1 }, move: 'collect' }], fallback: seq(['hammer', 'nudge', 'desk', 'combo']) },
    quote: '손님, 좀 전에 테이블 위에서 뭘 잃으셨죠?',
    flavor: '카지노 바닥의 관리자. 배드 트립을 보면 다음 턴 20 으로 회수한다. 틸트로 유혹하는 것도 업무.' }),
];

// ============================================================
// 보스 7(+다개체 보스 개체 5) — GDD §7.11
// ============================================================
const STUN = ['stun'];
const sat = (id, a, b) => [{ art: `boss_${slug(id)}_sat1`, name: a }, { art: `boss_${slug(id)}_sat2`, name: b }];
const hpPct = (v) => ({ var: 'hpPct', op: '<=', value: v });

const bosses = [
  enemy({ id: 'BOSS_slime_croupier', name: '슬라임 크루피에', kind: 'boss', act: 1, hp: 110, immune: STUN,
    vibe: vibe('luck', '행운 −10'),
    mechanic: '판 깔기(방어 8 + 행운 −10) 다음 턴은 뒷면 코인 턴. HP 절반에 점액 슬롯을 소환하고 힘 +1 — 소환물은 모든 적 피해로 처리하고 본체에 집중.',
    moves: {
      chip: mv('칩 던지기', [A(9)]),
      board: mv('판 깔기', [D(8), LUCK(-10)]),
      double: mv('더블 다운', [A(5, 2)]),
    },
    ai: { type: 'phased', phases: [
      { id: 'p1', until: hpPct(50), ai: seq(['chip', 'board', 'double']) },
      { id: 'p2', onEnter: [SUMMON('EN_slime_slot', 1), BUFF('strength', 1)], ai: seq(['chip', 'double', 'board']) },
    ] },
    portrait: 'portrait_slime_croupier', satellites: sat('BOSS_slime_croupier', '칩 더미', '룰렛 공'),
    quote: '자, 자, 판 깔립니다. 하우스가 한 번 봐 드리죠.',
    lines: { intro: '자, 자, 판 깔립니다. 하우스가 한 번 봐 드리죠.', phase2: '쪼개진다고 약해지는 게 아니야. 딜러가 둘이 되는 거지.', death: '하우스에… 보고… 해야…' },
    flavor: '용해하는 버섯 달의 딜러. 몸이 반쯤 녹아 있고 그 안에서 칩이 떠다닌다. HP 절반에 분열.' }),

  enemy({ id: 'BOSS_moon_moth', name: '달나방 여왕', kind: 'boss', act: 1, hp: 100, immune: STUN,
    vibe: vibe('jinx', '징크스 2 → 탈피 후 3'),
    mechanic: '징크스(앞면 −10/−15) 턴 다음이 7×2 — 징크스 턴엔 행운을 쌓거나 뒷면 코인, 날개 턴엔 방어 또는 가시. 탈피(방어 15·힘 +2) 직후 턴은 피해를 아낀다.',
    moves: {
      dust: mv('인분 뿌리기', [ST('jinx', 2)]),
      wings: mv('날개 치기', [A(7, 2)]),
      lure: mv('빛 유혹', [ST('dazed', 1), A(6)]),
      dust3: mv('인분 뿌리기', [ST('jinx', 3)]),
    },
    ai: { type: 'phased', phases: [
      { id: 'p1', until: hpPct(50), ai: seq(['dust', 'wings', 'lure']) },
      { id: 'p2', onEnter: [D(15), BUFF('strength', 2)], ai: seq(['wings', 'dust3', 'lure']) },
    ] },
    portrait: 'portrait_moon_moth', satellites: sat('BOSS_moon_moth', '인분 구름', '애벌레 시종'),
    quote: '불빛으로 와. 운이 조금 무거워지겠지만.',
    lines: { intro: '불빛으로 와. 운이 조금 무거워지겠지만.', phase2: '탈피. 예쁘지? 이제 진짜야.', death: '빛이… 꺼지네…' },
    flavor: '달나방 여왕. 날개 인분은 징크스, 빛은 혼미. 탈피하면 방어 15 와 힘 +2.' }),

  // 다개체 보스 — 대표(메타) + party
  enemy({ id: 'BOSS_mirage_twins', name: '신기루 쌍둥이', kind: 'boss', act: 2, hp: 140, immune: STUN,
    party: ['BOSS_mirage_twins_l', 'BOSS_mirage_twins_r'],
    vibe: vibe('mixed', '저주 1(실체) / 글리치 1(허상)'),
    mechanic: '허상(우)은 받는 피해 절반, 실체(좌)가 죽으면 허상 힘 +3 — 실체를 먼저 치되, 죽이는 턴에 허상도 끝낼 피해를 남기거나 허상(실질 HP 140)을 먼저 천천히 깎는 선택.',
    moves: {},
    ai: seq([]),
    portrait: 'portrait_mirage_twins', satellites: sat('BOSS_mirage_twins', '신기루 거울(좌)', '신기루 거울(우)'),
    quote: '"어느 쪽이 진짜게?" "둘 다 진짜야." "아니거든."',
    lines: { intro: '"어느 쪽이 진짜게?" "둘 다 진짜야." "아니거든."', ally: '……형이 사라졌다. 이제 봐주지 않아.', death: '신기루는… 다시… 떠오를…' },
    flavor: '하나는 실체(좌), 하나는 허상(우, 받는 피해 절반). 실체가 죽으면 허상이 분노한다.' }),
  enemy({ id: 'BOSS_mirage_twins_l', name: '신기루 쌍둥이(실체)', kind: 'boss', act: 2, hp: 70, immune: STUN,
    vibe: vibe('hex', '저주 1'),
    mechanic: '실체 — 12 / 방어 12 / 저주 1 순환. 죽으면 허상 힘 +3.',
    moves: { strike: mv('진짜 주먹', [A(12)]), guard: mv('진짜 방패', [D(12)]), hex: mv('진짜 저주', [ST('hex', 1)]) },
    ai: seq(['strike', 'guard', 'hex']),
    triggers: [{ on: 'death', effects: [{ op: 'apply', status: 'strength', n: 3, target: 'allAllies' }] }],
    art: 'boss_mirage_twins_l',
    quote: '내가 진짜야. 아픈 쪽이 진짜지.',
    flavor: '쌍둥이 중 만질 수 있는 쪽. 그래서 더 아프다.' }),
  enemy({ id: 'BOSS_mirage_twins_r', name: '신기루 쌍둥이(허상)', kind: 'boss', act: 2, hp: 70, immune: STUN,
    modifiers: { damageTakenPct: 50 },
    vibe: vibe('glitch', '글리치 1'),
    mechanic: '허상 — 받는 피해 절반(floor). 글리치 1 / 8×2 / 방어 8 순환.',
    moves: { shimmer: mv('아른거림', [ST('glitch', 1)]), twin: mv('허상 연타', [A(8, 2)]), fade: mv('흐려지기', [D(8)]) },
    ai: seq(['shimmer', 'twin', 'fade']),
    art: 'boss_mirage_twins_r',
    quote: '내가 진짜야. 안 맞는 쪽이 진짜지.',
    flavor: '쌍둥이 중 반쯤 투명한 쪽. 맞아도 절반만 느낀다. 본인 주장으로는 전혀 안 느낀다.' }),

  enemy({ id: 'BOSS_sand_dealer', name: '모래시계 딜러', kind: 'boss', act: 2, hp: 160, immune: STUN,
    vibe: vibe('mixed', '저주 2 / 틸트 2'),
    mechanic: '시간 뒤집기(저주 2 + 방어 10) 턴엔 뒷면 코인 두 장 먼저. HP 절반에 힘 +2·틸트 2 — 그 턴 안전선 2 에서 푸시 금지. 올인(22)은 ? 충전 다음 턴, 방어 필수.',
    moves: {
      deal: mv('패 돌리기', [A(10), ST('dazed', 1)]),
      flip: mv('시간 뒤집기', [ST('hex', 2), D(10)]),
      storm: mv('모래 폭풍', [A(6, 3)]),
      charge: mv('올인(충전)', [D(8)], { hidden: true }),
      allin: mv('올인', [A(22)]),
    },
    ai: { type: 'phased', phases: [
      { id: 'p1', until: hpPct(50), ai: seq(['deal', 'flip', 'storm']) },
      { id: 'p2', onEnter: [BUFF('strength', 2), ST('tilt', 2)], ai: seq(['flip', 'charge', 'allin', 'storm']) },
    ] },
    portrait: 'portrait_sand_dealer', satellites: sat('BOSS_sand_dealer', '떠다니는 모래시계', '카드 더미'),
    quote: '시간은 내 편이야. 모래는 언제든 뒤집을 수 있거든.',
    lines: { intro: '시간은 내 편이야. 모래는 언제든 뒤집을 수 있거든.', phase2: '마지막 모래다. 올인.', death: '시간이… 멈추는 건… 처음이군…' },
    flavor: '모래시계 몸통의 딜러. 혼미·저주·틸트를 다루고, 절반이 깎이면 올인(22)을 충전한다.' }),

  enemy({ id: 'BOSS_bishop_404', name: '주교 404', kind: 'boss', act: 3, hp: 210, immune: STUN,
    vibe: vibe('glitch', '행운 20↑ 로 턴 종료 시 글리치 2'),
    mechanic: '행운 20 이상으로 턴을 끝내면 교리(글리치 2) — 행운은 턴 안에 다 쓴다. 설교(약화 2·취약 2) 다음 턴은 방어, HP 절반 패치(회복 25·힘 +2) 뒤 9×3 은 가시·방어로.',
    moves: {
      doctrine: mv('교리 낭독', [ST('glitch', 2)]),
      water: mv('성수 뿌리기', [A(14)]),
      sermon: mv('설교', [ST('weak', 2), ST('vulnerable', 2)]),
      bell: mv('종소리', [D(18)]),
      burst: mv('오류 폭발', [A(9, 3)]),
    },
    ai: { type: 'reactive',
      rules: [{ when: { var: 'playerLuck', op: '>=', value: 20 }, move: 'doctrine' }],
      fallback: { type: 'phased', phases: [
        { id: 'p1', until: hpPct(50), ai: seq(['water', 'sermon', 'bell']) },
        { id: 'p2', onEnter: [HEAL(25), BUFF('strength', 2)], ai: seq(['burst', 'doctrine', 'bell', 'water']) },
      ] } },
    portrait: 'portrait_bishop_404', satellites: sat('BOSS_bishop_404', '깨진 성배', '404 성경'),
    quote: '운은 이단이다. 회개하고 50% 를 받아들여라.',
    lines: { intro: '운은 이단이다. 회개하고 50% 를 받아들여라.', phase2: '패치 적용 중… 완료. 이제 오류는 네 쪽이다.', death: '404… 신을… 찾을 수… 없…' },
    flavor: '글리치 성당의 주교. 행운 20 이상이면 교리(글리치 2). 절반에 패치: 회복 25, 힘 +2, 그 뒤 오류 폭발 9×3.' }),

  enemy({ id: 'BOSS_choir_static', name: '정전기 성가대', kind: 'boss', act: 3, hp: 180, immune: STUN,
    party: ['BOSS_choir_static_sop', 'BOSS_choir_static_alto', 'BOSS_choir_static_bass'],
    vibe: vibe('mixed', '징크스 2(소프라노) / 틸트 1(베이스)'),
    mechanic: '3개체 — 하나가 쓰러지면 남은 둘이 힘 +2·방어 8. 모든 적 피해로 고르게 깎아 같은 턴에 둘 이상을 보내거나, 틸트를 거는 베이스를 먼저 끊는다.',
    moves: {},
    ai: seq([]),
    portrait: 'portrait_choir_static', satellites: sat('BOSS_choir_static', '지직거리는 음표', '깨진 마이크'),
    quote: '(세 성부가 동시에 지지직거린다)',
    lines: { intro: '(세 성부가 동시에 지지직거린다)', ally: '(남은 성부가 음량을 올린다)', death: '(정적)' },
    flavor: '소프라노·알토·베이스 셋. 하나가 쓰러지면 남은 둘이 힘 +2·방어 8. 동시에 쓰러뜨리는 게 답.' }),
  enemy({ id: 'BOSS_choir_static_sop', name: '정전기 소프라노', kind: 'boss', act: 3, hp: 60, immune: STUN,
    vibe: vibe('jinx', '징크스 2'),
    mechanic: '소프라노 — 8 / 징크스 2 순환. 앞면 빌드의 천적.',
    moves: { high: mv('고음', [A(8)]), jinx: mv('삑사리', [ST('jinx', 2)]) },
    ai: seq(['high', 'jinx']),
    triggers: [{ on: 'allyKilled', effects: [BUFF('strength', 2), D(8)] }],
    art: 'boss_choir_static_sop',
    quote: '라—————(삑)', flavor: '가장 높은 음, 가장 낮은 운.' }),
  enemy({ id: 'BOSS_choir_static_alto', name: '정전기 알토', kind: 'boss', act: 3, hp: 60, immune: STUN,
    mechanic: '알토 — 방어 10 / 10 순환. 간섭이 없는 대신 꾸준히 때린다.',
    moves: { hold: mv('화음 유지', [D(10)]), mid: mv('중음', [A(10)]) },
    ai: seq(['hold', 'mid']),
    triggers: [{ on: 'allyKilled', effects: [BUFF('strength', 2), D(8)] }],
    art: 'boss_choir_static_alto',
    quote: '(안정적으로 지직)', flavor: '셋 중 유일하게 음정이 맞는다. 아무도 칭찬하지 않는다.' }),
  enemy({ id: 'BOSS_choir_static_bass', name: '정전기 베이스', kind: 'boss', act: 3, hp: 60, immune: STUN,
    vibe: vibe('tilt', '틸트 1'),
    mechanic: '베이스 — 틸트 1 / 12 / 모두 힘 +1 순환. 틸트 턴엔 푸시 금지. 오래 두면 셋 다 강해지니 우선 처치 후보.',
    moves: { low: mv('저음 진동', [ST('tilt', 1)]), drop: mv('드롭', [A(12)]), amp: mv('증폭', [{ op: 'apply', status: 'strength', n: 1, target: 'allAllies' }]) },
    ai: seq(['low', 'drop', 'amp']),
    triggers: [{ on: 'allyKilled', effects: [BUFF('strength', 2), D(8)] }],
    art: 'boss_choir_static_bass',
    quote: '(바닥이 울린다)', flavor: '저음이 안전선을 흔든다. 본인은 그냥 노래하는 중.' }),

  enemy({ id: 'BOSS_the_house', name: '하우스', kind: 'boss', act: 4, hp: 320, immune: STUN,
    vibe: vibe('mixed', '저주 2·행운 −15 / 글리치 2 / 틸트 2'),
    mechanic: '3단계 확률 조작자 — 배드 트립을 하면 다음 턴 9×3, 행운 20 이상으로 턴을 끝내면 하우스 룰(글리치 2·방어 15), 가장자리가 나오면 5 피해. 안전선 안에서, 행운은 턴 안에 다 쓰고, 틸트 턴엔 두 장만.',
    moves: {
      rake: mv('판돈 회수', [A(14)]),
      rig: mv('조작된 동전', [ST('hex', 2), LUCK(-15)]),
      rules: mv('하우스 룰', [ST('glitch', 2), D(15)]),
      tilt: mv('틸트 유도', [ST('tilt', 2), A(8)]),
      punish: mv('탐욕의 대가', [A(9, 3)]),
      deal: mv('새 판', [HEAL(20), BUFF('strength', 2)], { hidden: true }),
      rake2: mv('판돈 회수', [A(18)]),
    },
    ai: { type: 'reactive',
      rules: [
        { when: { var: 'lastTurnBusts', op: '>=', value: 1 }, move: 'punish' },
        { when: { var: 'playerLuck', op: '>=', value: 20 }, move: 'rules' },
      ],
      fallback: { type: 'phased', phases: [
        { id: 'p1', until: hpPct(50), ai: seq(['rig', 'rake', 'tilt']) },
        { id: 'p2', until: hpPct(18), ai: seq(['deal', 'punish', 'rig', 'rake']) },
        { id: 'p3', onEnter: [BUFF('strength', 3), ST('tilt', 2)], ai: seq(['rake2', 'rules']) },
      ] } },
    triggers: [{ on: 'playerEdge', effects: [{ op: 'damage', n: 5, nonAttack: true, target: 'player' }] }],
    portrait: 'portrait_the_house', satellites: sat('BOSS_the_house', '룰렛 휠', '별빛 칩 탑'),
    quote: '어서 와. 네 운, 처음부터 내 거였어.',
    lines: { intro: '어서 와. 네 운, 처음부터 내 거였어.', phase2: '새 판. 규칙은 내가 정해.', phase3: '올인. 하우스는 지지 않아— 그게 규칙이니까.', edge: '가장자리? 하우스는 그걸 싫어해.', death: '…규칙이… 바뀌었군. 가져가. 네 확률.' },
    flavor: '공허 카지노의 주인. 3단계. 배드 트립을 보면 벌하고, 행운 20 이상이면 하우스 룰. 가장자리를 보면 5 피해로 화풀이.' }),
];

// ============================================================
// 인카운터 표(DATA_SCHEMA §7 EncounterTable) + 가중·조합 규칙(encounterRules)
// ============================================================
const E = (ids, w) => ({ ids, w });
const table = {
  1: {
    weak: [E(['EN_slime_slot'], 3), E(['EN_spore_puff'], 3), E(['EN_neon_tadpole', 'EN_neon_tadpole', 'EN_neon_tadpole'], 2),
      E(['EN_drip_bat', 'EN_lantern_jelly'], 2), E(['EN_spore_puff', 'EN_neon_tadpole'], 2), E(['EN_gloop_twins', 'EN_gloop_twins'], 2)],
    strong: [E(['EN_moon_snail'], 2), E(['EN_mush_knight'], 2), E(['EN_puddle_mime'], 2), E(['EN_cap_dancer', 'EN_spore_puff'], 2),
      E(['EN_gloop_twins', 'EN_gloop_twins', 'EN_neon_tadpole'], 1), E(['EN_puddle_mime', 'EN_lantern_jelly'], 1), E(['EN_lantern_jelly', 'EN_cap_dancer'], 1), E(['EN_mush_knight', 'EN_neon_tadpole'], 1)],
    elite: [E(['EL_mush_shaman'], 1), E(['EL_slot_golem'], 1), E(['EL_moon_rabbit'], 1), E(['EL_gloop_mother', 'EN_gloop_twins'], 1)],
    boss: ['BOSS_slime_croupier', 'BOSS_moon_moth'],
  },
  2: {
    weak: [E(['EN_glass_beetle'], 3), E(['EN_fractal_lizard'], 2), E(['EN_sand_scorp'], 2), E(['EN_mirage_fox'], 2), E(['EN_prism_hawk'], 2),
      E(['EN_fractal_lizard', 'EN_mirage_fox'], 1)],
    strong: [E(['EN_mirror_cactus'], 2), E(['EN_dune_worm'], 2), E(['EN_kaleido_moth', 'EN_sand_scorp'], 2), E(['EN_oasis_frog', 'EN_mirage_fox'], 1),
      E(['EN_sand_dealer_jr', 'EN_glass_beetle'], 2), E(['EN_prism_hawk', 'EN_prism_hawk'], 1), E(['EN_oasis_frog', 'EN_fractal_lizard'], 1), E(['EN_kaleido_moth', 'EN_glass_beetle'], 1)],
    elite: [E(['EL_mirror_knight'], 1), E(['EL_sand_sphinx'], 1), E(['EL_kaleido_queen'], 1), E(['EL_dune_colossus'], 1)],
    boss: ['BOSS_mirage_twins', 'BOSS_sand_dealer'],
  },
  3: {
    weak: [E(['EN_chroma_wisp'], 2), E(['EN_glitch_cherub'], 2), E(['EN_stained_ghost'], 2), E(['EN_scanline_snake'], 2), E(['EN_404_acolyte'], 2),
      E(['EN_corrupted_jelly'], 2)],
    strong: [E(['EN_static_choir_boy', 'EN_static_choir_boy'], 2), E(['EN_error_gargoyle'], 2), E(['EN_bell_golem'], 2), E(['EN_pixel_monk', 'EN_chroma_wisp'], 2),
      E(['EN_scanline_snake', 'EN_glitch_cherub'], 1), E(['EN_404_acolyte', 'EN_stained_ghost'], 1), E(['EN_pixel_monk', 'EN_static_choir_boy'], 1), E(['EN_corrupted_jelly', 'EN_chroma_wisp'], 1), E(['EN_404_acolyte', 'EN_chroma_wisp'], 1)],
    elite: [E(['EL_bishop_shadow'], 1), E(['EL_choir_master', 'EL_choir_master_b'], 1), E(['EL_glitch_seraph'], 1), E(['EL_pit_boss'], 1)],
    boss: ['BOSS_bishop_404', 'BOSS_choir_static'],
  },
  4: { weak: [], strong: [], elite: [E(['EL_pit_boss'], 1)], boss: ['BOSS_the_house'] },
};

const encounters = {};
const encounterRules = {
  _doc: 'encounters 는 DATA_SCHEMA §7 EncounterTable. 엔진은 풀에서 균등 선택(rng.pick, API_CONTRACT §13-3)하므로 가중치 w 는 같은 조합을 w 번 반복해 표현했다. pools 는 중복 없는 원본(조합·가중)이며 검증 스크립트가 encounters 와 일치하는지 확인한다. common 은 조합 설계 규칙(사람용).',
  common: [
    '1마리 = 기준 HP, 2마리 = 합 HP 가 기준의 1.3~1.6배, 3마리 = 약한 개체(HP 12~14)만. 최대 3(ENEMY_MAX).',
    '2마리 조합은 "간섭(vibe) 1 + 공격 1" 또는 "디버프 1 + 공격 1" — 간섭 적끼리 묶지 않는다(저주+글리치 금지).',
    '약한 풀(weak) 은 1~5층, 강한 풀(strong) 은 6~9층(GDD §6.1). 기대 처치 턴: weak 1~2, strong 2~3, elite 4~5, boss 6~8.',
    '정예는 막 내 중복 금지(seenElites). 같은 인카운터는 같은 막에서 연속 등장 금지(직전 노드와 다른 항목을 다시 뽑는다).',
    '소환 적(글룹 어미·손상된 젤리·슬라임 크루피에)은 소환 여지를 위해 2마리 이하 조합에만 넣는다.',
  ],
};
const expand = (list) => list.flatMap((e) => Array.from({ length: e.w }, () => [...e.ids]));
for (const [act, t] of Object.entries(table)) {
  encounters[act] = { weak: expand(t.weak), strong: expand(t.strong), elite: expand(t.elite), boss: t.boss };
  encounterRules[act] = { pools: { weak: t.weak, strong: t.strong, elite: t.elite } };
}
encounterRules['1'].hpBand = { weak: [18, 40], strong: [26, 56] };
encounterRules['2'].hpBand = { weak: [30, 62], strong: [44, 84] };
encounterRules['3'].hpBand = { weak: [36, 76], strong: [70, 126] };
encounterRules['3'].crossAct = ['EL_pit_boss'];
encounterRules['4'].note = '최종막: 1층 휴식 → 2층 정예(핏 보스) → 3층 하우스. 도즈 2 의 "5층 정예 보장" 은 막 1~3 에만 적용.';

// ---------- 출력(짧은 객체는 한 줄) ----------
// 문자열 내용은 건드리지 않도록 구조 문자 경계(`,"` `},{` `],[` `":`)만 띄운다.
const tidy = (s) => s.replace(/,"/g, ', "').replace(/\},\{/g, '}, {').replace(/\],\[/g, '], [').replace(/,(-?\d)/g, ', $1').replace(/":(?=[^ ])/g, '": ');
function fmt(v, indent = 0) {
  const pad = '  '.repeat(indent);
  const inner = '  '.repeat(indent + 1);
  if (Array.isArray(v)) {
    if (v.length === 0) return '[]';
    const flat = JSON.stringify(v);
    if (flat.length <= 100 && !v.some((x) => typeof x === 'object' && x !== null && JSON.stringify(x).length > 60)) return tidy(flat);
    return '[\n' + v.map((x) => inner + fmt(x, indent + 1)).join(',\n') + '\n' + pad + ']';
  }
  if (v && typeof v === 'object') {
    const flat = JSON.stringify(v);
    if (flat.length <= 110) return tidy(flat).replace(/^\{/, '{ ').replace(/\}$/, ' }');
    return '{\n' + Object.entries(v).map(([k, x]) => `${inner}${JSON.stringify(k)}: ${fmt(x, indent + 1)}`).join(',\n') + '\n' + pad + '}';
  }
  return JSON.stringify(v);
}

const enemiesOut = { enemies: [...normals, ...elites], encounters, encounterRules };
const bossesOut = { bosses };
for (const [file, obj] of [['../data/enemies.json', enemiesOut], ['../data/bosses.json', bossesOut]]) {
  const text = fmt(obj) + '\n';
  // 왕복 검사: 포매터가 내용을 바꾸지 않았는지(문자열 안의 구두점 포함) 확인
  if (JSON.stringify(JSON.parse(text)) !== JSON.stringify(obj)) throw new Error(`formatter changed content: ${file}`);
  writeFileSync(new URL(file, import.meta.url), text);
}
console.log(`enemies.json: normals ${normals.length}, elites ${elites.length}(variants ${elites.filter((e) => e.variantOf).length}); bosses.json: ${bosses.length} entries (${bosses.filter((b) => !/_(l|r|sop|alto|bass)$/.test(b.id)).length} bosses)`);
