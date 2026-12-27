// "방금 일어난 일" 해설 카드 데이터(개념 44개). 문구만 고치면 되도록 로직과 분리했다.
// 카드 본문 = "방금 발생한 건 <what>이야." + " 이건 <rule>" + (tip 있으면 " <tip>")  — 전부 "~야." 체, 총 2~3문장(test/client/explain.test.js 가 강제).
//  - id: settings.tutorialSeen 키(영문 시작 영숫자 ≤ 24자). 화면 해설 5개는 옛 코치마크 키(map·reward·shop·rest·event)를 그대로 쓴다.
//  - target: 전투 UI 대상 이름(targets.js) 또는 런 화면이 넘기는 사각형 이름(rects). prefer: 카드 위치 선호. prio: 작을수록 먼저(한 전투 최대 3장).
//  - 상태이상 18종은 아래 STATUS_TEXT 에서 만든다(RULES 상태표 전부).
export const MAX_PER_BATTLE = 1; // S1: 한 전투 1장 — 자동으로 뜨는 건 AUTO_IDS 4장(안전선·배드 트립·정산·적 의도)뿐, 나머지 개념은 도움말 사전에서만
export const AUTO_IDS = Object.freeze(['bust', 'overSafe', 'cashout', 'intent']);

const MOJO_WHY = {
  turn: () => '턴이 시작될 때 모조가 기본치까지 자동으로 차오른 일이야.',
  resonance: (i) => `같은 면이 이어진 ${i.label} 보너스로 모조가 +${i.delta} 찬 일이야.`,
  coin: (i) => `${i.label}의 효과로 모조가 +${i.delta} 찬 일이야.`,
  relic: (i) => `${i.label}의 효과로 모조가 +${i.delta} 찬 일이야.`,
  species: (i) => `${i.label}의 효과로 모조가 +${i.delta} 찬 일이야.`,
  item: (i) => `${i.label}의 효과로 모조가 +${i.delta} 찬 일이야.`,
  payout: (i) => `${i.label}의 정산 효과로 모조가 +${i.delta} 찬 일이야.`,
};

const BATTLE = [
  { id: 'bust', name: '배드 트립', what: '배드 트립', rule: '트립이 안전선을 넘은 상태에서 던지다가, 판 위에 쌓인 걸 전부 잃어버린 일이야.', tip: '숫자가 커지면 멈추고 정산하는 것도 실력이야.', target: ['table', 'gauge'], prefer: 'top', prio: 1 },
  { id: 'overSafe', name: '트립 안전선', what: '트립 안전선 돌파', rule: '던질 때마다 오르는 트립이 안전선을 넘었다는 뜻이야.', tip: '지금부터는 던질 때마다 배드 트립 위험이 붙으니까 더 던질지 정산할지 고르는 게 승부처야.', target: ['gauge'], prefer: 'top', prio: 2 },
  { id: 'cashout', name: '정산', what: '정산', rule: '판 위에 쌓인 피해와 방어를 한꺼번에 적용하는 일이야.', tip: '트립이 높을수록 세게 들어가지만, 정산하기 전에 배드 트립이 나면 전부 사라지는 게 규칙이야.', target: ['table', 'cashout'], prefer: 'top', prio: 3 },
  { id: 'intent', name: '적의 의도', what: '적의 의도', rule: '적 머리 위에 떠 있는, 다음 차례에 적이 할 행동이야.', tip: '공격 숫자만큼 아프니까 방어로 막아 둘지 정하는 기준이야.', target: ['enemyIntent'], prefer: 'bottom', prio: 4 },
  { id: 'pushReady', name: '모조 바닥', what: '모조 바닥', rule: '모조가 바닥났어. 손에 코인이 남았다면 모조 없이 한 번 더(푸시) 던질 수 있는 때야.', tip: '푸시는 트립이 +2 올라서 배드 트립 위험이 커져. 더 쌓을지 지금 정산할지가 이 게임의 승부처야.', target: ['mojo', 'gauge'], prefer: 'right', prio: 2 },
  { id: 'push', name: '푸시', what: '푸시', rule: '모조가 없어도 코인을 한 번 더 던질 수 있는 방법이야.', tip: '대신 트립이 +2 올라가서 배드 트립 위험이 커지는 게 대가야.', target: ['mojo', 'gauge'], prefer: 'right', prio: 3 },
  { id: 'edge', name: '가장자리', what: '가장자리', rule: '코인이 옆으로 서서 앞면과 뒷면 효과가 둘 다 발동하는 드문 결과(약 2%)야.', tip: '콜은 항상 적중이고, 공명에서는 어느 면과도 이어지는 만능 면이야.', target: ['tableLast'], prefer: 'top', prio: 4 },
  { id: 'callHit', name: '콜 적중', what: '콜 적중', rule: '던지기 전에 예측한 면이 맞아서 그 코인의 효과가 ×1.5가 된 일이야.', tip: '가장자리는 어느 쪽을 콜해도 적중이야.', target: ['call', 'tableLast'], prefer: 'top', prio: 5 },
  { id: 'callMiss', name: '콜 빗나감', what: '콜 빗나감', rule: '예측한 면이 틀려서 그 코인의 효과가 사라진 일이야.', tip: '앞면 확률이 대략 67% 이상일 때만 콜하는 게 이득이야.', target: ['call', 'tableLast'], prefer: 'top', prio: 5 },
  { id: 'streak', name: '공명', what: '공명', rule: '같은 면이 연속으로 나올 때 붙는 보너스야.', tip: '2연속부터 판돈이 늘고, 3연속이면 코인 1장 뽑기, 4연속이면 모조 +1이 보상이야.', target: ['table'], prefer: 'top', prio: 6,
    dyn: (i) => ({ rule: `같은 면이 ${i.n}번 이어져서 공명 보너스를 받은 일이야.`, tip: i.text ? `이번 보상은 「${i.text}」야.` : '더 이어 붙일수록 보상이 커지는 구조야.' }) },
  { id: 'mojoRefill', name: '모조 충전', what: '모조 충전', rule: '턴이 시작될 때 자동으로 채워지고, 공명·코인·유물이 더 채워 주기도 하는 일이야.', tip: '남은 모조는 다음 턴에 가져가지 못하니까 쓸 수 있을 때 쓰는 게 이득이야.', target: ['mojo'], prefer: 'right', prio: 5,
    dyn: (i) => ({ rule: MOJO_WHY[i.kind] ? MOJO_WHY[i.kind](i) : '모조가 채워진 일이야.', tip: i.kind === 'turn' ? '공명 4연속이나 일부 코인·유물은 자동 충전 말고도 모조를 채워 주는 추가 수단이야.' : '턴 시작 자동 충전과 별개로 얹어 주는 보너스야.' }) },
  { id: 'luck', name: '행운 변화', what: '행운 변화', rule: '앞면이 나올 확률에 더해지는 보정치가 바뀐 일이야.', tip: '행운은 새 턴이 되면 기본값으로 돌아오니까, 먼저 쌓고 던지는 게 조작의 기본이야.', target: ['luck'], prefer: 'right', prio: 7,
    dyn: (i) => ({ rule: i.label ? `${i.label} 때문에 앞면 확률 보정치(행운)가 ${i.delta > 0 ? '+' : '−'}${Math.abs(i.delta)} 바뀐 일이야.` : '앞면이 나올 확률에 더해지는 보정치가 바뀐 일이야.' }) },
  { id: 'flip', name: '뒤집기', what: '뒤집기', rule: '테이블에 놓인 코인의 면을 앞뒤로 바꾸는 효과야.', tip: '이미 나온 결과도 정산 전에는 바꿀 수 있다는 게 핵심이야.', target: ['table'], prefer: 'top', prio: 8 },
  { id: 'retoss', name: '다시 던지기', what: '다시 던지기', rule: '이미 던진 코인을 한 번 더 굴려서 새 면을 정하는 효과야.', tip: '나쁜 결과를 만회할 기회지만 새 결과가 더 나쁠 수도 있는 도박이야.', target: ['table'], prefer: 'top', prio: 8 },
  { id: 'clone', name: '복제', what: '복제', rule: '테이블 위의 코인을 똑같이 한 장 더 만들어 올리는 효과야.', tip: '복제된 코인도 정산 때 똑같이 터지는 진짜 코인이야.', target: ['table'], prefer: 'top', prio: 8 },
  { id: 'vibe', name: '확률 간섭', what: '확률 간섭', rule: '적이 내가 던지는 확률에 끼어드는 공격(보라색 표시)이야.', tip: '징크스·저주·글리치·틸트 같은 상태이상이 따라오는 게 특징이야.', target: ['enemyIntent'], prefer: 'bottom', prio: 7 },
  { id: 'block', name: '방어도', what: '내 방어도', rule: '내가 쌓은, 상대의 공격을 먼저 막아 주는 파란 방패 수치야.', tip: '내 턴이 시작되면 사라지니까 상대의 공격 직전에 쌓는 게 정석이야.', target: ['myBlock'], prefer: 'bottom', prio: 9 },
  { id: 'blockHit', name: '방어 차단', what: '내 방어 차단', rule: '내 방어도가 상대의 공격 피해를 대신 맞아 준 일이야.', tip: '막고 남은 피해만 내 체력이 깎이니까 의도 숫자를 보고 방어를 쌓는 게 핵심이야.', target: ['hp'], prefer: 'bottom', prio: 9 },
  { id: 'enemyBlock', name: '상대 방어도', what: '상대의 방어도 획득', rule: '상대가 자기 몸 앞에 파란 방패 수치를 쌓은 일이야.', tip: '내 정산 피해가 이 수치만큼 먼저 깎이고, 상대 방어도는 상대 차례가 시작되면 사라지는 게 규칙이야.', target: ['enemyBlock'], prefer: 'bottom', prio: 9 },
  // 회복은 주체별로 본문·대상이 갈린다(info.side): 개념 수 한도(tutorialSeen 64키) 때문에 한 개념으로 둔다.
  { id: 'heal', name: '회복', what: '내 회복', rule: '내가 잃은 체력을 채우는 효과야.', tip: '최대 체력보다 많이 채울 수는 없는 게 규칙이야.', target: ['healed'], prefer: 'bottom', prio: 9,
    dyn: (i) => (i.side === 'enemy' ? { what: '상대의 회복', rule: '상대가 잃은 체력을 채운 일이야.', tip: '회복은 최대 체력까지만 차니까 상대 체력바가 꽉 찼다면 헛수고야.' } : {}) },
  { id: 'bigMult', name: '정산 배수', what: '정산 배수', rule: '트립이 높을수록 정산 피해에 붙는 배수가 ×1.5 이상으로 커진 일이야.', tip: '방어에는 배수가 안 붙고, 트립은 피해를 키우는 대신 위험도 키우는 거래야.', target: ['gauge', 'cashout'], prefer: 'left', prio: 6 },
  { id: 'item', name: '소모품 사용', what: '소모품 사용', rule: '한 번 쓰면 사라지는 일회용 아이템의 효과야.', tip: '전투 중 언제든 쓸 수 있으니까 위기 때를 위해 아껴 두는 것도 작전이야.', target: ['items'], prefer: 'bottom', prio: 8 },
  { id: 'relic', name: '유물 발동', what: '유물 발동', rule: '가지고 있는 유물이 조건이 맞아서 스스로 작동한 일이야.', tip: '유물은 항상 켜져 있는 효과라서 따로 누를 필요가 없는 게 특징이야.', target: ['relics'], prefer: 'bottom', prio: 8 },
  { id: 'phase', name: '보스 단계 전환', what: '보스 단계 전환', rule: '보스가 체력이 줄어서 새로운 모습과 행동으로 바뀌는 일이야.', tip: '단계가 바뀌면 의도 패턴도 달라지는 게 보스의 특징이야.', target: ['enemyIntent'], prefer: 'bottom', prio: 3 },
  { id: 'reshuffle', name: '더미 리셔플', what: '더미 리셔플', rule: '뽑을 더미가 비어서 버린 더미를 섞어 다시 채운 일이야.', tip: '소멸한 코인은 돌아오지 않는 게 규칙이야.', target: ['piles'], prefer: 'top', prio: 8 },
  { id: 'draw', name: '드로우', what: '드로우', rule: '효과로 코인을 뽑을 더미에서 손패로 더 가져온 일이야.', tip: '손패에는 한도가 있어서 가득 차면 더 뽑지 못하는 게 규칙이야.', target: ['hand'], prefer: 'top', prio: 8 },
];

/** 상태이상 18종(RULES 상태표 전부). what 은 "<이름> 상태이상". */
const STATUS_TEXT = {
  strength: ['힘', '공격 피해 1타마다 수치만큼 더 세지는 버프야.', '쌓일수록 여러 번 때리는 공격이 강해지는 게 장점이야.'],
  dexterity: ['민첩', '방어도를 얻을 때마다 수치만큼 더 얻는 버프야.', '방어 코인이 많을수록 효과가 커지는 게 장점이야.'],
  weak: ['약화', '공격 피해가 3/4로 줄어드는 디버프야.', '턴이 끝날 때마다 수치가 1씩 줄어드는 게 특징이야.'],
  vulnerable: ['취약', '받는 공격 피해가 1.5배가 되는 디버프야.', '턴이 끝날 때마다 1씩 줄어서 오래 못 버티는 상태야.'],
  frail: ['허약', '얻는 방어도가 3/4로 줄어드는 디버프야.', '이쪽도 턴이 끝날 때마다 1씩 줄어드는 상태야.'],
  melt: ['용해', '턴이 시작할 때마다 방어도로도 막을 수 없는 체력 손실을 주는 디버프야.', '잃는 양이 턴마다 1씩 줄어서 결국 멈추는 상태야.'],
  spikes: ['가시', '공격 피해를 받을 때 공격한 쪽에게 수치만큼 피해를 돌려주는 버프야.', '가시가 있는 적은 많이 때릴수록 내가 아픈 상대야.'],
  regen: ['재생', '턴이 끝날 때 체력을 회복하는 버프야.', '회복량은 턴마다 1씩 줄어드는 구조야.'],
  stun: ['기절', '다음 행동을 건너뛰게 만드는 디버프야.', '기절한 적은 한 번 쉬어 가는 거야.'],
  marked: ['표적', '받는 공격 1타마다 피해가 수치만큼 늘어나는 디버프야.', '수치는 턴이 끝날 때마다 1씩 줄어드는 값이야.'],
  blessed: ['축복', '수치 1당 앞면이 나올 확률이 5%p씩 올라가는 버프야.', '턴이 끝날 때마다 1 줄어서 쌓은 턴에 써야 이득이야.'],
  jinx: ['징크스', '수치 1당 앞면이 나올 확률이 5%p씩 내려가는 디버프야.', '이것도 턴이 끝날 때마다 1 줄어드는 거야.'],
  glitch: ['글리치', '행운·축복·징크스를 무시하고 코인의 기본 확률로만 던지게 되는 디버프야.', '확률 조작이 안 먹히니까 기본 확률이 좋은 코인이 유리한 상황이야.'],
  hex: ['저주', '다음 몇 번의 토스를 굴리지 않고 무조건 뒷면으로 만드는 디버프야.', '수치만큼 던지는 동안만 걸려 있는 거야.'],
  dazed: ['혼미', '다음 턴에 뽑는 코인이 줄어드는 디버프야.', '손패가 줄어드니까 던질 코인을 골라서 던져야 하는 상황이야.'],
  tilt: ['틸트', '트립 안전선이 낮아지는 디버프야.', '평소보다 일찍 배드 트립 위험이 시작되는 게 무서운 점이야.'],
  chill: ['냉정', '토스마다 트립이 덜 오르는 버프야.', '턴이 끝나면 1 줄어드는 값이야.'],
  hype: ['과열', '정산 배수가 더 커지는 버프야.', '턴이 끝날 때마다 1 줄어서 오래 두면 식는 값이야.'],
};
const BUFF_KEYS = new Set(['strength', 'dexterity', 'spikes', 'regen', 'blessed', 'chill', 'hype']);
export const STATUS_KEYS =Object.freeze(Object.keys(STATUS_TEXT));
export const statusConceptId = (key) => `st${key[0].toUpperCase()}${key.slice(1)}`;
const STATUS = STATUS_KEYS.map((key) => {
  const [name, rule, tip] = STATUS_TEXT[key];
  // 주체(FX5): info.side = 상태가 걸린 쪽. 버프는 "얻은", 디버프는 걸린 쪽 기준으로 "건" 사람을 밝힌다.
  const dyn = (i) => {
    if (i.dead) return { what: `${name} 상태이상이 걸린 적의 처치`, rule: '그 적이 쓰러지면서 걸려 있던 상태이상도 함께 사라진 일이야.', tip: `참고로 이 상태이상은 ${rule}` }; // FX8: 대상이 죽은 뒤 늦게 뜬 카드
    const mine = i.side === 'player';
    const who = BUFF_KEYS.has(key) ? (mine ? '내가 얻은' : '상대가 얻은') : (mine ? '상대가 내게 건' : '내가 상대에게 건');
    return { what: `${who} ${name} 상태이상` };
  };
  return { id: statusConceptId(key), name, what: `${name} 상태이상`, rule, tip, target: ['status'], prefer: 'bottom', prio: 7, status: key, dyn };
});

/** 런 화면 해설(화면당 1장). rects = 씬이 startCoach 로 넘기는 이름. */
const RUN = [
  { id: 'map', name: '지도', what: '지도 화면', rule: '반짝이는 노드를 눌러 갈 길을 골라 올라가는 화면이야.', tip: '전투·정예·이벤트·상점·휴식·보스가 섞여 있고, 정예를 이기면 유물을 받는 게 특징이야.', rects: ['legend'], prefer: 'right' },
  { id: 'reward', name: '보상', what: '보상 화면', rule: '이긴 대가로 코인 3장 중 1장을 주머니에 넣는 화면이야.', tip: '마음에 드는 게 없으면 건너뛰고 별빛 조각을 받는 쪽도 괜찮은 선택이야.', rects: ['coins', 'skip'], prefer: 'top' },
  { id: 'shop', name: '상점', what: '상점', rule: '별빛 조각으로 코인·유물·소모품을 사고 서비스 2종(코인 제거·면 강화)을 받는 곳이야.', tip: '코인 수가 줄면 좋은 코인이 나올 확률이 올라가는 거래야.', rects: ['services'], prefer: 'top' },
  { id: 'rest', name: '휴식', what: '휴식', rule: '회복·강화 중 딱 하나만 고르는 쉼터야.', tip: '체력이 위험하면 회복이 정답인 게 보통이야.', rects: ['cards'], prefer: 'top' },
  { id: 'event', name: '이벤트', what: '이벤트', rule: '선택지를 골라 결과를 맞이하는 짧은 이야기이고, 어떤 선택지는 코인 토스로 결과가 정해지는 거야.', tip: '회색 선택지는 조건이 안 맞는 거야.', rects: ['choices'], prefer: 'top' },
];

export const CONCEPTS = Object.freeze([...BATTLE.map((c) => ({ group: 'battle', ...c })), ...STATUS.map((c) => ({ group: 'status', ...c })), ...RUN.map((c) => ({ group: 'run', prio: 0, ...c }))].map((c) => Object.freeze(c)));
export const CONCEPT_BY_ID = Object.freeze(Object.fromEntries(CONCEPTS.map((c) => [c.id, c])));
export const RUN_KEYS = Object.freeze(RUN.map((c) => c.id));

/** 받침 유무로 "이야"/"야". */
export function iya(noun) {
  const ch = String(noun).trim().slice(-1);
  const code = ch.charCodeAt(0) - 0xac00;
  return code >= 0 && code <= 11171 && code % 28 !== 0 ? '이야' : '야';
}

/** 원인 정보(info)가 있으면 그 이번 사건에 맞는 문구로 바꾼 개념 사본(없으면 그대로). 정적 문구는 사전·테스트용으로 남는다. */
export const conceptWithInfo = (c, info) => (info && c.dyn ? { ...c, ...c.dyn(info) } : c);

/** 카드 제목: 「방금 일어난 일 — 이름」 */
export const titleOf = (c) => `방금 일어난 일 — ${c.name}`;
/** 카드 본문 문장 목록(정확히 2~3문장). */
export const sentencesOf = (c) => [`방금 발생한 건 ${c.what}${iya(c.what)}.`, `이건 ${c.rule}`, ...(c.tip ? [c.tip] : [])];
export const bodyOf = (c) => sentencesOf(c).join(' ');
