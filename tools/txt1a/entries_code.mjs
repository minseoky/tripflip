// 코드 하드코딩 문구. 키 = <파일>#L<줄> <식별자>. 6번째 원소 = 원문(before). 줄 번호는 2026-12-28 기준.
export const CODE = [
  // ── 런 화면 해설 카드(explain/concepts.js RUN 5장 — run_coach.js 가 v2 런 화면에서도 띄운다) ──
  ['src/client/explain/concepts.js#L91 RUN.map', 'delete', null, ['tutorial', 'overhelp'], '지도는 "다음 길을 고르세요"+범례로 충분. 카드 삭제(RUN_KEYS 에서 map 제거)', '방금 발생한 건 지도 화면이야. 이건 반짝이는 길을 눌러 위로 올라가는 화면이야. 아이콘 뜻은 왼쪽 길 표시에 있고, 맨 위가 보스야.'],
  ['src/client/explain/concepts.js#L92 RUN.reward', 'delete', null, ['tutorial', 'justify'], '리뷰 §1 예시("괜찮은 선택이야"). 제목 "코인을 하나 고르세요"·"건너뛰기 +5" 가 이미 말함', '방금 발생한 건 보상 화면이야. 이건 이긴 보상으로 코인 3장 중 1장을 고르는 화면이야. 마음에 안 들면 건너뛰고 별빛 조각을 받아도 괜찮은 선택이야.'],
  ['src/client/explain/concepts.js#L93 RUN.shop', 'delete', null, ['tutorial', 'voice-mix'], '리뷰 §1 예시(반말 카드 + "고르세요" 혼재). shop.js L275 안내가 담당', '방금 발생한 건 상점이야. 이건 별빛 조각으로 코인·유물·소모품을 사는 곳이야. 아래 서비스로 코인을 빼거나 면을 강화할 수도 있는 곳이야.'],
  ['src/client/explain/concepts.js#L94 RUN.rest', 'delete', null, ['tutorial', 'justify'], '"회복이 보통 정답이야" 선택 유도. rest.js L248 "둘 중 하나만" 이 담당', '방금 발생한 건 휴식이야. 이건 회복과 강화 중 하나만 고르는 쉼터야. 체력이 위험하면 회복이 보통 정답이야.'],
  ['src/client/explain/concepts.js#L95 RUN.event', 'delete', null, ['tutorial'], '리뷰 §1 예시("짧은 이야기야"). 회색 선택지는 event.js L79 툴팁이 담당', '방금 발생한 건 이벤트야. 이건 선택지를 골라 결과를 맞이하는 짧은 이야기야. 회색 선택지는 조건이 안 맞아서 못 고르는 거야.'],
  // ── 전투 해설 카드 v2(4장): 반말 템플릿 → 해요체, "방금 발생한 건" 접두 삭제 ──
  ['src/client/explain/concepts.js#L113 titleOf', 'rewrite', '${c.name}', ['tutorial'], 'v2 카드 제목은 개념 이름만("터짐"). v1 은 동결 — v2 분기(titleOfV2)로', '방금 일어난 일 — ${c.name}'],
  ['src/client/explain/concepts.js#L115 sentencesOf', 'rewrite', '[c.rule, ...(c.tip ? [c.tip] : [])]', ['tutorial', 'voice-mix'], '"방금 발생한 건 X이야. 이건 …" 접두 2문장 삭제(v2 분기). 테스트 계약(~야. 종결)은 v2 에서 해요체로 바꿔야 함 — 결정 필요', '방금 발생한 건 ${c.what}${iya(c.what)}. 이건 ${c.rule}'],
  ['src/client/explain/concepts_v2.js#L7 bust', 'rewrite', '열기가 남은 채 던지면 터질 수 있어요. 터지면 판 위의 코인이 전부 사라져요. 던지기 전에 손 위 막대의 터질 확률을 봐요.', ['voice-mix'], '같은 화면의 안내(해요체)와 맞춤. 정보(판 사라짐·확률 위치) 유지', '열기가 있는 채로 던지다가 터질 확률에 걸려서, 판 위의 코인이 전부 사라진 일이야. 던지기 전에 막대의 「터질 확률」을 보고, 크면 멈추고 정산하는 게 실력이야.'],
  ['src/client/explain/concepts_v2.js#L8 bust.dyn', 'rewrite', '${i.pct}% 확률에 걸렸어요. 판 위의 코인이 전부 사라졌어요.', ['voice-mix'], '해요체', '열기가 높아서 ${i.pct}% 확률에 걸려, 판 위의 코인이 전부 사라진 일이야.'],
  ['src/client/explain/concepts_v2.js#L9 heat', 'rewrite', '던질 때마다 면의 🔥 숫자만큼 올라요. 높을수록 정산이 세지고 터질 확률도 커져요. 왼쪽 게이지 옆 숫자가 터질 확률이에요.', ['voice-mix'], '해요체', '코인을 던질 때마다 그 면에 적힌 불꽃만큼 오르는 수치야. 높을수록 정산이 세지고 터질 확률도 커져. 왼쪽 게이지 옆 숫자가 터질 확률이야.'],
  ['src/client/explain/concepts_v2.js#L10 cashout', 'rewrite', '판 위의 코인 효과를 한꺼번에 내고 턴을 끝내요. 열기 배수는 피해에만 곱해요. 열기는 턴이 바뀌면 3 줄어서 8 이 5 가 돼요.', ['voice-mix'], '해요체', '판 위의 코인 효과를 한꺼번에 내고 턴을 끝내는 일이야. 열기 배수는 피해에만 곱해지고, 열기는 턴이 바뀌어도 반만 식는 게 규칙이야.'],
  ['src/client/explain/concepts_v2.js#L11 intent', 'rewrite', '적 머리 위 숫자는 다음 차례에 받을 피해예요. 그만큼 방어를 쌓으면 막아요.', ['voice-mix', 'overhelp'], '해요체·압축(튜토리얼 "적의 숫자"와 같은 정보 — 첫 1회만)', '적 머리 위에 떠 있는, 다음 차례에 적이 할 행동이야. 공격 숫자만큼 아프니까, 그만큼 방어를 쌓아 둘지 정하는 기준이야.'],
  ['src/client/explain/index.js#L62 glossary unseen', 'rewrite', '아직 만나지 못한 개념이에요. 게임을 하다 보면 알려 줘요.', ['voice-mix'], '도움말 화면은 해요체', '아직 만나지 못한 개념이야. 게임을 하다 보면 알려 줄게.'],
  // ── 튜토리얼 v2 ──
  ['src/client/tutorial/v2/copy.js#L20 cashout.title', 'rewrite', '정산', ['praise'], '느낌표 삭제(안내 제목)', '정산!'],
  ['src/client/tutorial/v2/copy.js#L22 end.body', 'trim', '연습 전투는 여기서 끝나요.', ['overhelp'], '"나머지는 하면서 알려 줘요" 과잉 친절', '연습 전투는 여기서 끝나요. 나머지는 하면서 알려 줘요.'],
  ['src/client/tutorial/hub_tour.js#L23 body', 'trim', '런은 맵에서 길을 고르며 올라가요. 전투에서 코인을 얻고, 상점·휴식·이벤트로 주머니를 다듬어 보스를 넘어요.', ['overhelp'], '"방금 일어난 일 카드로 알려 드려요" 약속 삭제(런 카드 자체를 삭제)', '런은 맵에서 길을 고르며 올라가요. 전투에서 코인을 얻고, 상점·휴식·이벤트로 주머니를 다듬어 보스를 넘어요. 새로운 일이 처음 생길 때마다 「방금 일어난 일」 카드로 알려 드려요.'],
  ['src/client/tutorial/hub_tour.js#L27 newrun', 'trim', '「새 런」에서 종족을 고르고 출발해요.', ['justify'], '"글림처럼 확률을 만지는 종족이 다루기 쉬워요" 선택 유도 삭제', '「새 런」에서 종족을 고르고 출발해요. 처음에는 방금 연습한 글림처럼 확률을 만지는 종족이 다루기 쉬워요.'],
  ['src/client/tutorial/hub_tour.js#L29 again', 'trim', '튜토리얼은 「튜토리얼」 버튼에서, 규칙 요약은 「도움말」에서 다시 볼 수 있어요.', ['overhelp'], '해설 카드 설정 안내 삭제', '튜토리얼은 「튜토리얼」 버튼에서 언제든 다시 할 수 있고, 규칙 요약은 「도움말」 카드로 볼 수 있어요. 상황 해설 카드는 설정에서 끌 수 있어요.'],
  ['src/client/tutorial/hub_tour.js#L22 title', 'rewrite', '튜토리얼 끝. 이제 진짜 런이에요', ['praise'], '느낌표 삭제', '튜토리얼 끝! 이제 진짜 런이에요'],
  // ── 보상·대기 화면 ──
  ['src/client/runscreens/pending.js#L7 coin.sub', 'rewrite', '건너뛰면 별빛 조각 +5', ['justify'], '"건너뛰어도 괜찮아요" 선택 정당화 → 정보(SKIP_GOLD 5 + skipGoldBonus 를 수식으로)', '건너뛰어도 괜찮아요'],
  ['src/client/runscreens/pending.js#L8 relic.sub', 'delete', null, ['justify'], '"건너뛰어도 괜찮아요" 삭제(버튼 자체가 건너뛰기)', '건너뛰어도 괜찮아요'],
  ['src/client/scenes/reward.js#L118 relic banner', 'rewrite', '유물 획득', ['praise'], '★·느낌표 장식 삭제', '★ 유물 획득!'],
  ['src/client/scenes/result.js#L327 no unlock', 'trim', '새로 열린 것은 없어요.', ['overhelp'], '"다음 판엔 뭐가 열릴까요?" 삭제', '새로 열린 것은 없어요. 다음 판엔 뭐가 열릴까요?'],
  ['src/client/scenes/rest.js#L219 merge sub', 'rewrite', '양면 강화 · 앞면 +5% · 잭팟 +3%', ['stale-term'], '폐기어 가장자리 → 수치', '양면 강화 · 앞면/가장자리 확률 보너스'],
  ['src/client/scenes/rest.js#L138 upgrade done', 'rewrite', '「${rs.view.name}」 ${rs.face === \'H\' ? \'앞면\' : \'뒷면\'} 강화', ['praise'], '느낌표 삭제(합성! 도 같이)', '「${rs.view.name}」 ${rs.face === \'H\' ? \'앞면\' : \'뒷면\'} 강화!'],
  ['src/client/runscreens/model.js#L12 node.event', 'trim', '선택에 따라 이득도 손해도 있어요.', ['overhelp'], '"무슨 일이 생길지 몰라요" 삭제', '무슨 일이 생길지 몰라요. 선택에 따라 이득도 손해도.'],
  ['src/client/runscreens/model.js#L14 node.rest', 'info-only', '체력 회복 또는 면 강화 중 하나.', [], '"쉬어 가요" 삭제, 규칙(하나만) 명시', '쉬어 가요. 체력 회복이나 코인 강화.'],
  // ── 이벤트 화면 ──
  ['src/client/scenes/event.js#L227 success hint', 'rewrite', '앞면이면 성공', ['praise'], '느낌표 삭제', '앞면이 나오면 성공!'],
  ['src/client/scenes/event.js#L236 toss title', 'rewrite', '코인 토스', ['praise'], '느낌표 삭제', '코인 토스!'],
  ['src/client/scenes/event.js#L252 result', 'rewrite', "앞면 — 성공 / 뒷면 — 실패", ['praise'], '느낌표·말줄임 삭제(둘 다)', '앞면 — 성공! / 뒷면 — 실패…'],
  // ── 전투 배너·피드백(v2) — 조건 변경(문구는 유지) ──
  ['src/client/battle/v2/director.js#L273 안전!', 'rewrite', '안전 (pBust ≥ 15 일 때만 작게, ≥ 25 크게; < 15 는 문구 없음·sfx_safe 만)', ['praise'], '리뷰 §1 "낮은 위험의 정상 토스에 과장". 현재는 열기 1(2%)부터 매 토스 표시. 임계: 15% 미만 무표시', '안전!'],
  ['src/client/battle/v2/fx.js#L56 대박!', 'rewrite', '대박! (조건: mult ≥ 2.2(열기 7↑) 또는 정예·보스 처치 또는 한 정산에 2마리↑ 처치 또는 잭팟 면 정산)', ['praise'], '현재 BIG_MULT 200(열기 6)·일반 적 1마리 처치도 대박. 일반 처치는 "처치" 소문구(cyan)로 낮춤', '대박!'],
  ['src/client/battle/v2/director.js#L143 연속 ×n', 'rewrite', '연속 ×${t.streakAt} (×3 부터 문구, ×2 는 불꽃·효과음만)', ['praise'], '×2 는 흔한 일 — 문구 생략', '연속 ×${t.streakAt}'],
  ['src/client/battle/v2/director.js#L221 전투 시작!', 'rewrite', '전투 시작', ['praise'], '느낌표 삭제(매 전투 배너)', '전투 시작!'],
  ['src/client/tosscinema.js#L125 safe cue', 'delete', null, ['praise'], 'v2 에서 base Director.cue 가 이 큐로 "안전!"(fx.text)을 한 번 더 그린다(doBustCheck 의 bigText 와 중복 의심). v2 FlightV2 타임라인에서 safe 큐 제거 — 구현 시 화면에서 확인', '안전!'],
  // ── 전투 안내(v2) ──
  ['src/client/battle/v2/tips.js#L25 safeHeat', 'rewrite', '열기 ${safeHeat} 까지는 터지지 않아요.', ['stale-term'], '폐기어 안전선', '안전선 +${safeHeat}: 열기가 ${safeHeat} 이하면 터지지 않아요.'],
  ['src/client/battle/v2/session.js#L197 cashout over', 'keep', null, [], '정보', '초과 ${S.cashoutOver} — 적이 먼저 쓰러져서 남은 코인은 쓰이지 않았어요'],
  // ── 부팅 문구(boot.js) ──
  ['src/client/scenes/boot.js#L15 edge line', 'rewrite', '옆으로 선 코인은 하우스 계산기를 멈춘다.', ['stale-term'], '폐기어 가장자리', '가장자리에 서는 코인은 하우스 계산기를 멈춘다.'],
  ['src/client/scenes/boot.js#L16 pocket line', 'delete', null, ['philo'], '리뷰 §1 "아직 아무 면도 아니다" 계열', '주머니 속 코인은 아직 아무 면도 아니다.'],
  // ── 로그인·결과 느낌표 ──
  ['src/client/scenes/login.js#L128 signup done', 'rewrite', '가입 완료', ['praise'], '느낌표 삭제', '가입 완료!'],
  // ── 보존(모범·정보) ──
  ['src/client/scenes/reward.js#L56 dup rule', 'keep', null, [], '규칙 정보(3장 중복 제한) — 해요체. FX24 가 실제 동작을 맞춘다', '주머니에 같은 코인이 3장 있으면 그 코인은 보상에 더 나오지 않아요.'],
  ['src/client/scenes/shop.js#L275 browse hint', 'keep', null, [], '상점 첫 안내 1줄 — 해요체·정보', '진열대의 물건을 눌러 보세요. 한 번 더 누르면 사요.'],
  ['src/client/scenes/rest.js#L248 one only', 'keep', null, [], '휴식 규칙 1줄', '둘 중 하나만 고를 수 있어요'],
  ['src/client/scenes/runmap.js#L228 pick path', 'keep', null, [], '지도 안내 1줄', '다음 길을 고르세요'],
  ['src/client/scenes/event.js#L230 chance panel', 'keep', null, [], '확률 선택지 설명 — 정보', '확률이 걸린 선택지는\\n코인을 던져 정해요'],
];
