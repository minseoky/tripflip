#!/usr/bin/env python3
"""FX4: data/bosses.json 의 보스 대사 필드를 정리한다(lines.scene = 등장 서술, lines.intro = 등장 대사, phase2/phase3/ally/edge, death = 격파, win = 플레이어를 쓰러뜨렸을 때).
원본 서식(한 줄 lines)은 보존하려고 텍스트 치환으로 고친다. 멱등."""
import json
import os
import re

P = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'bosses.json')
src = open(P, encoding='utf8').read()

LINES = {
    'BOSS_slime_croupier': {
        'scene': '슬라임 크루피에가 칩을 한 줌 삼키고 의자를 밀어 준다. 자리는 몸 안에 있다.',
        'intro': '자, 자, 판 깔립니다. 하우스가 한 번 봐 드리죠.',
        'phase2': '쪼개졌네. 딜러가 둘이면 판이 두 배로 빨라져.',
        'death': '…퇴근해도 되죠? 칩은 두고 갈게요.',
        'win': '칩은 놓고 가세요. 영수증은 안 드립니다.',
    },
    'BOSS_moon_moth': {
        'scene': '달나방 여왕이 날개를 편다. 인분이 눈처럼 내린다. 앞면이 멀어진다.',
        'intro': '불빛으로 와. 운이 조금 무거워지겠지만.',
        'phase2': '탈피. 예쁘지? 이제 진짜야.',
        'death': '…이거 달이 아니었네. 전구였네.',
        'win': '예쁘게 탔네. 다음 불빛은 더 큰 걸로 준비해 둘게.',
    },
    'BOSS_mirage_twins': {
        'scene': '모래 위에 똑같은 얼굴이 둘 서 있다. 한쪽 그림자만 길다.',
        'intro': '"어느 쪽이 진짜게?" "둘 다 진짜야." "아니거든."',
        'ally': '……형이 사라졌다. 이제 봐주지 않아.',
        'death': '신기루는 또 떠. 그땐 누가 진짜인지 맞혀 봐.',
        'win': '"누가 이겼게?" "나." "나." 이번엔 둘 다 맞다.',
    },
    'BOSS_sand_dealer': {
        'scene': '모래시계 딜러가 패를 돌린다. 위에서 아래로. 모래는 네 쪽으로 떨어진다.',
        'intro': '시간은 내 편이야. 모래는 언제든 뒤집을 수 있거든.',
        'phase2': '마지막 모래다. 올인.',
        'death': '다 떨어졌네. 시계를 뒤집어 줄 사람이 없어.',
        'win': '시간 끝. 모래는 한 알도 안 남았어. 네 몫까지.',
    },
    'BOSS_bishop_404': {
        'scene': '찾으시는 주교는 존재하지 않는다. 존재하지 않는 주교가 설교를 시작한다.',
        'intro': '운은 이단이다. 회개하고 50% 를 받아들여라.',
        'phase2': '패치 적용 중… 완료. 이제 오류는 네 쪽이다.',
        'death': '회개 페이지를 찾을 수 없습니다. 지금까지의 설교는 저장되지 않았습니다.',
        'win': '간증 불러오기에 실패했습니다. 잠시 후 다시 시도하세요.',
    },
    'BOSS_choir_static': {
        'scene': '소프라노, 알토, 베이스. 셋이 숨을 들이쉰다. 정전기가 머리카락을 세운다.',
        'intro': '(세 성부가 동시에 지지직거린다)',
        'ally': '(남은 성부가 음량을 올린다)',
        'death': '(정적. 한 박자 뒤에 박수 소리가 지직거린다)',
        'win': '(마지막 화음이 네 이름 자리에서 끊긴다)',
    },
    'BOSS_the_house': {
        'scene': '하우스가 의자를 내밀며 말한다. “항상 이기지. 앉아.” 너는 앉는다. 이번엔 네 코인으로.',
        'intro': '어서 와. 네 운, 처음부터 내 거였어.',
        'phase2': '새 판. 규칙은 내가 정해.',
        'phase3': '올인. 하우스는 지지 않아. 규칙이 그러니까.',
        'edge': '가장자리? 하우스는 그걸 싫어해.',
        'death': '…규칙이… 바뀌었군. 가져가. 네 확률.',
        'win': '말했잖아, 하우스는 안 져. 다음 판 칩은 빌려줄게. 이자는 네 확률.',
    },
}

ORDER = ['scene', 'intro', 'phase2', 'phase3', 'ally', 'edge', 'death', 'win']


def fmt(lines):
    return '{ ' + ', '.join(f'"{k}": {json.dumps(lines[k], ensure_ascii=False)}' for k in ORDER if k in lines) + ' }'


for bid, lines in LINES.items():
    # 해당 보스 블록 안의 "lines": {...} (한 줄 또는 여러 줄)를 찾는다.
    i = src.index(f'"id": "{bid}"')
    m = re.compile(r'"lines": \{.*?\}', re.S).search(src, i)
    assert m, bid
    src = src[:m.start()] + '"lines": ' + fmt(lines) + src[m.end():]

json.loads(src)  # 문법 확인
open(P, 'w', encoding='utf8').write(src)
print('ok')
