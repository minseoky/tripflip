// Rules v2 키워드 39개(REDESIGN §5.2)와 폐기어(API_CONTRACT_V2 §16). 설명문은 3단계 data/v2/keywords.json 몫 — 여기는 용어 목록만.
const F = Object.freeze;
const k = (id, term, group) => F({ id, term, group });

export const KEYWORDS_V2 = F([
  // 핵심 13
  k('coin', '코인', 'core'), k('face', '면', 'core'), k('jackpot', '잭팟', 'core'), k('toss', '던지기', 'core'), k('table', '판', 'core'),
  k('heat', '열기', 'core'), k('mult', '배수', 'core'), k('bust', '터짐', 'core'), k('cashout', '정산', 'core'), k('draw', '뽑기', 'core'),
  k('hp', '체력', 'core'), k('block', '방어', 'core'), k('damage', '피해', 'core'),
  // 상태 8
  k('strength', '힘', 'status'), k('weak', '약화', 'status'), k('vulnerable', '취약', 'status'), k('melt', '용해', 'status'),
  k('spikes', '가시', 'status'), k('blessed', '축복', 'status'), k('jinx', '징크스', 'status'), k('ember', '불씨', 'status'),
  // 코인 6
  k('flip', '뒤집기', 'coin'), k('clone', '복제', 'coin'), k('streak', '연속', 'coin'), k('vanish', '일회용', 'coin'), k('consume', '소진', 'coin'), k('cool', '식히기', 'coin'),
  // 의도 6
  k('intent_attack', '공격', 'intent'), k('intent_defend', '방어', 'intent'), k('intent_buff', '강화 예고', 'intent'),
  k('intent_hinder', '방해', 'intent'), k('intent_summon', '소환', 'intent'), k('warmup', '달아오름', 'intent'),
  // 런 5
  k('shard', '하우스 칩', 'run'), k('relic', '유물', 'run'), k('item', '소모품', 'run'), k('elite', '정예', 'run'), k('boss', '보스', 'run'), k('bad_vibe', '배드 바이브', 'run'),
]);

// v2 플레이어 문자열 금지어(이름·flavor·이벤트 서사·적 대사는 제외 — P5)
export const RETIRED_TERMS = F([
  '트립', '배드 트립', '안전선', '모조', '푸시', '콜', '행운', '예지', '비전', '가장자리', '에지', '공명', '리토스', '착지', '테이블',
  '민첩', '허약', '재생', '기절', '표적', '글리치', '혼미', '틸트', '냉정', '과열',
]);

// data/v2/keywords.json · help.json 의 내용(D1 원본 빌더의 출력). E1 이 복원 — D1 이 원본으로 교체해도 된다.
const KEYWORDS_JSON = {
  "_doc": "키워드 사전 v2(39항목, REDESIGN_V2 §5.2). group = core(13)|status(8)|coin(6)|intent(6)|run(6). short ≤ 24자, long = 1~3문장(변수 n 금지; 상태·지속 키워드는 효과(겹당) · 지속/감소 · 상한 3요소, FX31). 폐기어는 aliases 에만 둔다. 방어는 core·intent 에 각각 있다(id 다름).",
  "keywords": [
    {
      "id": "coin",
      "name": "코인",
      "aliases": [],
      "category": "term",
      "group": "core",
      "short": "던져서 효과를 내는 것",
      "long": "손에서 골라 던지는 동전이에요. 앞면과 뒷면에 서로 다른 효과가 있어요. 강화한 코인은 이름 뒤에 +, 양면이면 ++. 합성한 코인은 이름 앞에 ◆.",
      "scan": false
    },
    {
      "id": "face",
      "name": "면",
      "aliases": [
        "앞면",
        "뒷면",
        "착지"
      ],
      "category": "term",
      "group": "core",
      "icon": "icon_face_h",
      "short": "앞면·뒷면 한 쪽",
      "long": "코인의 한 쪽이에요. 앞면은 주황, 뒷면은 파랑. 면마다 열기와 효과가 적혀 있어요.",
      "scan": false
    },
    {
      "id": "jackpot",
      "name": "잭팟",
      "aliases": [
        "가장자리",
        "에지",
        "예지"
      ],
      "category": "term",
      "group": "core",
      "icon": "icon_face_e",
      "short": "양면 효과가 둘 다 나와요",
      "long": "아주 가끔 코인이 옆으로 서요(기본 2%). 양면 효과가 둘 다 나오고, 열기는 오르지 않아요. 코인에 잭팟 줄이 있으면 그 줄이 전부예요. 잭팟 없음이라고 적힌 코인은 유물이 있어도 잭팟이 나지 않아요."
    },
    {
      "id": "toss",
      "name": "던지기",
      "aliases": [
        "토스",
        "푸시",
        "모조"
      ],
      "category": "term",
      "group": "core",
      "short": "코인을 위로 끌어 던짐",
      "long": "코인 하나를 던지면 면이 정해지고, 열기가 오르고, 판 위에 놓여요.",
      "scan": false
    },
    {
      "id": "table",
      "name": "판",
      "aliases": [
        "테이블"
      ],
      "category": "term",
      "group": "core",
      "short": "던진 코인이 쌓이는 곳",
      "long": "던진 코인이 정산 때까지 놓이는 곳이에요. 최대 10장이에요. 정산하면 효과를 내고 비워지고, 터지면 모두 사라져요."
    },
    {
      "id": "heat",
      "name": "열기",
      "aliases": [
        "트립",
        "안전선",
        "과열"
      ],
      "category": "term",
      "group": "core",
      "icon": "icon_res_trip",
      "short": "높을수록 세고, 더 잘 터짐",
      "long": "던질 때마다 면에 적힌 만큼 올라요. 방어 4 이상 면은 열기가 1 더 붙어요. 열기가 높을수록 정산이 세지고 터질 확률도 커져요. 턴이 바뀌어도 그대로 남고, 식히기나 터짐으로만 내려가요. 최대 10."
    },
    {
      "id": "mult",
      "name": "배수",
      "aliases": [
        "트립 배수",
        "공명 보너스"
      ],
      "category": "term",
      "group": "core",
      "short": "정산 때 피해와 방어에 곱해지는 수",
      "long": "열기에 따라 정해지는 정산 배수예요(열기 10에서 ×3.3이 최대). 정산 때 피해와 방어에 곱해지고 회복은 그대로예요. 던지자마자 생기는 방어는 그대로예요."
    },
    {
      "id": "bust",
      "name": "터짐",
      "aliases": [
        "배드 트립"
      ],
      "category": "term",
      "group": "core",
      "icon": "icon_face_shock",
      "short": "판이 전부 사라지고 체력을 잃음",
      "long": "열기가 있을 때 던지면 터질 수 있어요. 터지면 판 위의 코인이 모두 사라지고 쌓인 효과도 없어져요. 체력을 잃고 열기는 0이 돼요. 예외는 없어요."
    },
    {
      "id": "cashout",
      "name": "정산",
      "aliases": [
        "턴 종료"
      ],
      "category": "term",
      "group": "core",
      "short": "판 위의 효과를 한꺼번에 냄",
      "long": "멈추고 싶을 때 눌러요. 판 위의 코인이 차례로 효과를 내고 턴이 끝나요."
    },
    {
      "id": "draw",
      "name": "뽑기",
      "aliases": [
        "드로우",
        "콜"
      ],
      "category": "term",
      "group": "core",
      "short": "손에 코인이 늘어남",
      "long": "코인을 손으로 더 가져와요. 손에 있으면 그만큼 더 던질 수 있어요.",
      "scan": false
    },
    {
      "id": "hp",
      "name": "체력",
      "aliases": [],
      "category": "term",
      "group": "core",
      "short": "0이 되면 쓰러짐",
      "long": "내가 버틸 수 있는 양이에요. 방어로 막지 못한 피해가 여기서 깎여요.",
      "scan": false
    },
    {
      "id": "block",
      "name": "방어",
      "aliases": [
        "방어도"
      ],
      "category": "term",
      "group": "core",
      "short": "피해를 먼저 막아 줌",
      "long": "받는 피해를 먼저 막아 줘요. 정산 때 얻는 방어는 배수가 곱해져요. 턴이 바뀌면 사라져요. 방어 유지 효과가 있으면 그 비율만큼만 남아요.",
      "scan": false
    },
    {
      "id": "damage",
      "name": "피해",
      "aliases": [
        "공격력"
      ],
      "category": "term",
      "group": "core",
      "short": "적의 체력을 깎음",
      "long": "정산할 때 적에게 들어가는 양이에요. 배수가 곱해져요.",
      "scan": false
    },
    {
      "id": "strength",
      "name": "힘",
      "aliases": [
        "민첩"
      ],
      "category": "status",
      "group": "status",
      "icon": "icon_status_strength",
      "statusKey": "strength",
      "short": "피해 +1/겹 · 안 줄어듦",
      "long": "공격 1타마다 피해가 겹 수만큼 더해져요(힘 2면 +2). 전투 동안 줄지 않아요. 전투가 끝나면 사라져요."
    },
    {
      "id": "weak",
      "name": "약화",
      "aliases": [
        "허약",
        "기절"
      ],
      "category": "status",
      "group": "status",
      "icon": "icon_status_weak",
      "statusKey": "weak",
      "short": "주는 피해·방어 ×0.75 · 턴마다 −1",
      "long": "약화된 쪽의 피해·방어가 겹과 상관없이 ×0.75가 돼요. 내 턴이 끝날 때(적은 행동한 뒤) 1겹 줄어요. 전투가 끝나면 사라져요."
    },
    {
      "id": "vulnerable",
      "name": "취약",
      "aliases": [
        "표적"
      ],
      "category": "status",
      "group": "status",
      "icon": "icon_status_vulnerable",
      "statusKey": "vulnerable",
      "short": "받는 피해 ×1.5 · 턴마다 −1",
      "long": "취약한 쪽이 받는 공격 피해가 ×1.5가 돼요(겹이 많아도 같아요). 내 턴이 끝날 때(적은 행동한 뒤) 1겹 줄어요. 전투가 끝나면 사라져요."
    },
    {
      "id": "melt",
      "name": "용해",
      "aliases": [],
      "category": "status",
      "group": "status",
      "icon": "icon_status_melt",
      "statusKey": "melt",
      "short": "턴 시작 체력 −겹수 · 매번 −1",
      "long": "턴 시작마다 겹 수만큼 체력을 잃고 1겹 줄어요(−3, −2, −1). 방어로 막을 수 없어요. 전투가 끝나면 사라져요."
    },
    {
      "id": "spikes",
      "name": "가시",
      "aliases": [],
      "category": "status",
      "group": "status",
      "icon": "icon_status_spikes",
      "statusKey": "spikes",
      "short": "맞으면 겹수만큼 되갚음 · 안 줄어듦",
      "long": "맞을 때마다 겹 수만큼 피해를 돌려줘요(2겹에 3번 맞으면 6). 전투 동안 줄지 않아요. 전투가 끝나면 사라져요."
    },
    {
      "id": "blessed",
      "name": "축복",
      "aliases": [
        "행운"
      ],
      "category": "status",
      "group": "status",
      "icon": "icon_status_blessed",
      "statusKey": "blessed",
      "short": "앞면 +10%p/겹 · 턴마다 −1",
      "long": "겹마다 앞면 확률이 +10%p 올라요(60% 코인에 3겹이면 90%). 내 턴이 끝날 때마다 1겹 줄고, 전투가 끝나면 사라져요. 확률은 5~95%, 최대 6겹."
    },
    {
      "id": "jinx",
      "name": "징크스",
      "aliases": [
        "글리치"
      ],
      "category": "status",
      "group": "status",
      "icon": "icon_status_jinx",
      "statusKey": "jinx",
      "short": "앞면 −10%p/겹 · 턴마다 −1",
      "long": "겹마다 앞면 확률이 −10%p 내려가요(60% 코인에 2겹이면 40%). 내 턴이 끝날 때마다 1겹 줄고, 전투가 끝나면 사라져요. 확률은 5~95%, 최대 6겹."
    },
    {
      "id": "ember",
      "name": "불씨",
      "aliases": [
        "혼미",
        "틸트"
      ],
      "category": "status",
      "group": "status",
      "icon": "icon_status_ember",
      "statusKey": "ember",
      "short": "턴 시작 열기 +1/겹 · 턴마다 −1",
      "long": "겹 수만큼 턴 시작 열기가 더 올라 있어요(불씨 2면 +2). 내 턴이 끝날 때마다 1겹 줄고, 전투가 끝나면 사라져요. 최대 5겹."
    },
    {
      "id": "flip",
      "name": "뒤집기",
      "aliases": [
        "리토스"
      ],
      "category": "term",
      "group": "coin",
      "short": "앞면↔뒷면 바꿈",
      "long": "판 위 코인의 면을 바꿔요. 새 면의 즉시 효과가 나오고, 열기는 다시 오르지 않아요. 잭팟 코인은 뒤집히지 않아요.",
      "scan": false
    },
    {
      "id": "clone",
      "name": "복제",
      "aliases": [],
      "category": "term",
      "group": "coin",
      "short": "이번 전투 · 판 위에 한 장 더",
      "long": "이번 전투 동안 같은 면의 복제 코인이 판 위에 한 장 더 놓여요. 열기는 오르지 않고, 정산하면 사라져요(주머니엔 남지 않아요). 던질 때 나오는 효과(복제 등)는 다시 내지 않아요."
    },
    {
      "id": "streak",
      "name": "연속",
      "aliases": [
        "공명"
      ],
      "category": "term",
      "group": "coin",
      "short": "같은 면이 이어짐",
      "long": "판 위에서 같은 면이 이어진 수예요. 잭팟은 어느 면과도 이어져요. 정산하거나 터져 판이 비면 처음부터예요. 연속이 필요한 코인과 유물에만 쓰여요."
    },
    {
      "id": "oneshot",
      "name": "일회용",
      "aliases": [],
      "category": "term",
      "group": "coin",
      "icon": "icon_res_exhaust",
      "short": "정산하면 사라짐",
      "long": "한 번 쓰면 이번 전투에서 사라져요. 다음 전투에는 다시 돌아와요. 수치를 0으로 만드는 소진과는 달라요."
    },
    {
      "id": "consume",
      "name": "소진",
      "aliases": [],
      "category": "term",
      "group": "coin",
      "short": "쓴 만큼 0이 돼요",
      "long": "열기·방어·적 상태 수치를 피해 계산에 쓰고 나면 그 수치가 0이 돼요. 예: 피해 4+열기×3(소진)에 열기 7 → 피해 25, 열기 0. 정산 중에는 뒤에 오는 코인도 0으로 읽어요. 코인이 사라지는 일회용과는 달라요."
    },
    {
      "id": "cool",
      "name": "식히기",
      "aliases": [
        "냉정"
      ],
      "category": "term",
      "group": "coin",
      "short": "열기를 내림",
      "long": "열기를 수치만큼 내려요. 0 밑으로는 내려가지 않아요."
    },
    {
      "id": "intent_attack",
      "name": "공격",
      "aliases": [],
      "category": "intent",
      "group": "intent",
      "icon": "icon_intent_attack",
      "short": "이 턴에 때림",
      "long": "적이 이번 턴에 때릴 양이에요. 5×2는 5씩 두 번.",
      "scan": false
    },
    {
      "id": "intent_defend",
      "name": "방어",
      "scan": false,
      "aliases": [],
      "category": "intent",
      "group": "intent",
      "icon": "icon_intent_defend",
      "short": "이 턴에 막음",
      "long": "적이 이번 턴에 방어를 쌓아요."
    },
    {
      "id": "intent_buff",
      "name": "강화 예고",
      "aliases": [],
      "category": "intent",
      "group": "intent",
      "icon": "icon_intent_buff",
      "short": "스스로 강해짐",
      "long": "적이 자신을 강하게 하거나 회복해요."
    },
    {
      "id": "intent_hinder",
      "name": "방해",
      "aliases": [],
      "category": "intent",
      "group": "intent",
      "icon": "icon_intent_debuff",
      "short": "내게 나쁜 상태를 검",
      "long": "적이 나에게 약화·취약·징크스 같은 나쁜 상태를 걸어요."
    },
    {
      "id": "intent_summon",
      "name": "소환",
      "aliases": [],
      "category": "intent",
      "group": "intent",
      "icon": "icon_intent_summon",
      "short": "부하를 불러냄",
      "long": "적이 부하를 불러내요."
    },
    {
      "id": "warmup",
      "name": "달아오름",
      "aliases": [],
      "category": "intent",
      "group": "intent",
      "icon": "icon_intent_heat",
      "short": "적이 내 열기를 올림",
      "long": "적의 행동이 내 열기를 올려요. 의도에 불꽃과 +수치로 미리 보이고, 적이 움직이면 그만큼 올라요. 열기는 최대 10.",
      "scan": true
    },
    {
      "id": "shard",
      "name": "하우스 칩",
      "aliases": [],
      "category": "term",
      "group": "run",
      "icon": "icon_res_chip",
      "short": "상점·보상에 쓰는 재화",
      "long": "전투와 이벤트에서 모아 상점에서 써요. 화면에는 줄여서 칩이라고 나와요. 코인과는 달라요."
    },
    {
      "id": "relic",
      "name": "유물",
      "aliases": [],
      "category": "term",
      "group": "run",
      "short": "계속 효과가 있는 물건",
      "long": "런이 끝날 때까지 효과가 이어지는 물건이에요."
    },
    {
      "id": "item",
      "name": "소모품",
      "aliases": [],
      "category": "term",
      "group": "run",
      "short": "한 번 쓰면 없어짐",
      "long": "전투 중에 눌러 쓰고, 쓰면 없어져요. 세 칸까지 가질 수 있어요."
    },
    {
      "id": "elite",
      "name": "정예",
      "aliases": [],
      "category": "term",
      "group": "run",
      "icon": "icon_node_elite",
      "short": "강한 적, 좋은 보상",
      "long": "일반 적보다 세지만 보상이 좋아요."
    },
    {
      "id": "boss",
      "name": "보스",
      "aliases": [],
      "category": "term",
      "group": "run",
      "short": "막의 마지막 적",
      "long": "각 막의 끝에서 기다려요. 이기면 다음 막으로 가요.",
      "scan": false
    },
    {
      "id": "bad_vibe",
      "name": "배드 바이브",
      "aliases": [],
      "category": "term",
      "group": "run",
      "short": "하우스가 고용한 직원",
      "long": "이 게임의 적을 부르는 이름이에요. 쓰러뜨리면 보상이 나와요."
    }
  ]
};
const HELP_JSON = {
  "title": "이것만 알면 돼요",
  "lines": [
    {
      "icon": "icon_face_h",
      "text": "코인을 위로 끌어 던져요. 앞면(주황)과 뒷면(파랑)은 효과가 달라요. 가끔 옆으로 서면 잭팟, 둘 다 나와요."
    },
    {
      "icon": "icon_res_trip",
      "text": "던질 때마다 열기가 올라요. 불꽃이 많은 면일수록 많이 올라요. 열기 옆에 적힌 숫자가 터질 확률이에요."
    },
    {
      "icon": "icon_face_shock",
      "text": "터지면 판 위의 코인이 다 사라지고 조금 아파요. 그러니까 숫자가 크면 멈춰요."
    },
    {
      "icon": "icon_status_hype",
      "text": "멈추려면 정산을 눌러요. 판 위의 코인이 한꺼번에 들어가고, 열기가 높을수록 세게 들어가요."
    },
    {
      "icon": "icon_intent_attack",
      "text": "적 머리 위 숫자만큼 맞아요. 그만큼은 막아 두고, 남는 건 때려요. 이기면 코인을 하나 골라요."
    }
  ]
};

export const buildKeywordsJson = () => structuredClone(KEYWORDS_JSON);
export const buildHelpJson = () => structuredClone(HELP_JSON);
