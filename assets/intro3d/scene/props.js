// INTRO2 컵라면 세트(컵·말린 테·반쯤 벗긴 뚜껑·나무젓가락 한 쌍)의 단일 정의.
// room.js 는 이 정의로 메시를 만들고, collide.js·collision_check.mjs 는 같은 정의로 충돌 형상을 만든다 — 보이는 것과 검사하는 것이 같다.
// 좌표: 컵 바닥 중심 원점, +Y 위. 월드 = (RAMEN.cx, DESK.top, RAMEN.cz) 평행이동(회전 없음).
// 앉은 사람은 컵의 +x 쪽(창 반대편)에서 −x 를 보고 앉는다: +x = 사람 쪽, −z = 사람의 오른쪽.

export const RAMEN = {
  cx: -1.36, cz: -0.62,
  // 바깥 벽 프로파일 [r, y](아래→위) + 말린 테(lip)
  outer: [[0.042, 0.0], [0.047, 0.035], [0.050, 0.070], [0.0535, 0.1010]],
  lip: [[0.0535, 0.1010], [0.0563, 0.1032], [0.0563, 0.1060], [0.0548, 0.1070], [0.0528, 0.1070], [0.0515, 0.1048]],
  // 안쪽 벽(어두운 면) → 바닥. 바깥 벽보다 높이마다 1–1.5 mm 안쪽(r4 결함: 직선 한 줄이라 중간 높이에서 바깥 벽 밖으로 나와 갈색 얼룩)
  inner: [[0.0515, 0.1048], [0.0490, 0.0700], [0.0458, 0.0350], [0.0408, 0.0080]],
  rimTop: 0.1070,                                // 테 윗면 높이(r 0.0528–0.0548 평평)
  // 뚜껑(알루미늄 종이): 반지름 0.058(손잡이 탭 포함 원), 두께 0.6 mm. 뚜껑 평면 좌표 (u = +x 사람 쪽, v = z).
  lid: {
    R: 0.058, t: 0.0006,
    crease: -0.004,          // u 가 이보다 작은 쪽(먼 쪽 절반)은 테에 붙어 있고, 큰 쪽(가까운 쪽)은 벗겨져 접힌 선 위로 젖혀짐
    lift: 0.0016,            // 접힌 선 쪽에서 붙은 부분 가장자리가 들뜨는 높이(벗길 때 장력)
    liftSpan: 0.018,
    flap: [                  // 벗긴 날개 = 접힌 선에서 시작하는 2단 판(살짝 말림). angle = 접힌 선 축 회전(°, 0 = 평평, 180 = 붙은 쪽 위로 완전히 겹침)
      { len: 0.024, angle: 104 },
      { len: 1.0, angle: 128 },
    ],
  },
  // 나무젓가락: 열린 쪽(가까운 절반) 위 테에 가로로 걸쳐 둔다. 손잡이 끝 = −z(오른손잡이가 오른손으로 내려놓은 방향)
  chop: {
    len: 0.21, rGrip: 0.0036, rTip: 0.0023, sides: 6,
    sticks: [{ u: 0.0215, zc: -0.022 }, { u: 0.0300, zc: -0.018 }],   // u = 컵 중심에서 사람 쪽 거리, zc = 젓가락 가운데의 z
  },
};

// 2D(뚜껑 평면 u,v) 점 → 컵 로컬 3D. 붙은 부분은 테 위(들뜸 포함), 날개는 접힌 선에서 접힌다.
export function lidPoint(u, v, side = 0) {
  const L = RAMEN.lid, base = RAMEN.rimTop + L.t / 2;
  const w = side * L.t / 2;   // 판 두께 방향 오프셋(±t/2)
  if (u <= L.crease) {
    const d = L.crease - u;
    const lift = L.lift * Math.max(0, 1 - d / L.liftSpan) ** 2;
    return [u, base + lift + w, v];
  }
  // 날개: 접힌 선(u = crease, y = base + lift)에서 시작. 단마다 회전축을 이어 붙인다.
  let ox = L.crease, oy = base + L.lift, rem = u - L.crease, ang = 0;
  for (const seg of L.flap) {
    ang = seg.angle * Math.PI / 180;
    const step = Math.min(rem, seg.len);
    const dx = Math.cos(ang), dy = Math.sin(ang);
    if (rem <= seg.len) {
      // 판의 법선(바깥 = 접히기 전 윗면 방향)을 따라 두께 오프셋
      return [ox + dx * step - dy * w, oy + dy * step + dx * w, v];
    }
    ox += dx * step; oy += dy * step; rem -= step;
  }
  return [ox, oy, v];
}

// 젓가락 축(컵 로컬): 손잡이 끝(−z) → 끝(+z). 테 위에 얹힘 — 두 접점(테 윗면과 만나는 곳)에서 아랫면이 테에 닿도록 축 높이 = rimTop + r(z)
export function chopAxis(stick) {
  const C = RAMEN.chop;
  const z0 = stick.zc - C.len / 2, z1 = stick.zc + C.len / 2;
  // 테 윗면과 축 투영이 만나는 z(테 평평 구간 가운데 반지름 0.0538)
  const r0 = 0.0538, zc = Math.sqrt(Math.max(r0 * r0 - stick.u * stick.u, 0));
  const rad = (z) => C.rGrip + (C.rTip - C.rGrip) * (z - z0) / (z1 - z0);
  const yAt = (z) => RAMEN.rimTop + rad(-zc) + (rad(zc) - rad(-zc)) * (z + zc) / (2 * zc);  // 두 접점을 잇는 직선(테퍼 보정)
  return { a: [stick.u, yAt(z0), z0], b: [stick.u, yAt(z1), z1], rA: C.rGrip, rB: C.rTip, contacts: [-zc, zc] };
}
