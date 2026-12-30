// INTRO3A 캔디 b·c 집기 자세(생성: tools/intro3d/pinch_candy_solve.mjs --write — 손편집 금지, 풀이를 다시 돌린다).
// 각 항목: 손 포즈(timeline handPoses 'pinch_b'·'pinch_c' 와 같아야 함 — 테스트 고정), attach 프레임의 손목 목표·어깨·pole·회내·굴곡·편위.
// C3 담당(INTRO3B)은 attachFrame 키에 이 값을 넣고 candies[].align 구간을 잡는다(정렬 오프셋 ≈ 0 — residual_align_mm).
export const CANDY_PINCH = {
 "candy_b": {
  "id": "candy_b",
  "candy": [
   -1.165,
   0.7484999999999999,
   -1.1
  ],
  "pose": {
   "index": [
    65.5,
    29.3,
    10.6,
    -3
   ],
   "middle": [
    77.8,
    87.6,
    45.3,
    2
   ],
   "ring": [
    84.9,
    99.1,
    51,
    6
   ],
   "pinky": [
    88,
    104.7,
    56.6,
    10
   ],
   "thumb": [
    36,
    5.5,
    11.9,
    0
   ]
  },
  "wrist": [
   -1.1017,
   0.806,
   -1.1808
  ],
  "shoulder": [
   -0.74,
   1.04,
   -1.16
  ],
  "pole": [
   0.3,
   -0.7999999999999999,
   -0.5
  ],
  "pron": 46.1,
  "flex": 1.3,
  "dev": -2.9,
  "metrics": {
   "thumb_contact_mm": 0.162,
   "index_contact_mm": 0.09,
   "other_candy_max_mm": -5.94,
   "gap_mm": 18.51,
   "obstacle_pen_mm": -0.35,
   "obstacle_worst": "index2~desk",
   "aim": 0.396,
   "wrist_ellipse": 0.145,
   "limit_violations": 0,
   "residual_align_mm": 0,
   "score": 2.819
  }
 },
 "candy_c": {
  "id": "candy_c",
  "candy": [
   -1.186,
   0.7484999999999999,
   -1.338
  ],
  "pose": {
   "index": [
    71.2,
    19.9,
    9.9,
    -3
   ],
   "middle": [
    83.2,
    93.8,
    48.4,
    2
   ],
   "ring": [
    88,
    106,
    54.5,
    6
   ],
   "pinky": [
    88,
    108,
    60.5,
    10
   ],
   "thumb": [
    36,
    12,
    0,
    6.9
   ]
  },
  "wrist": [
   -1.0916,
   0.8146,
   -1.3641
  ],
  "shoulder": [
   -0.74,
   1.04,
   -1.16
  ],
  "pole": [
   0.3,
   -0.7999999999999999,
   -0.5
  ],
  "pron": 46.3,
  "flex": -4.4,
  "dev": 2.5,
  "metrics": {
   "thumb_contact_mm": 0.154,
   "index_contact_mm": 0.17,
   "other_candy_max_mm": -5.01,
   "gap_mm": 18.34,
   "obstacle_pen_mm": -0.38,
   "obstacle_worst": "index2~desk",
   "aim": 0.375,
   "wrist_ellipse": 0.103,
   "limit_violations": 0,
   "residual_align_mm": 0,
   "score": 3.035
  }
 }
};
