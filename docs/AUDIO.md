# TRIPFLIP 사운드 (K4)

모든 소리는 **절차 합성**(에셋 파일 0). DSP 는 `src/client/dsp.js` 한 곳에 있고 브라우저(`audio.js`)와 Node(`tools/audio_render.mjs`)가 같은 코드를 쓴다.

## 모듈
| 파일 | 역할 |
|---|---|
| `dsp.js` | 보이스 렌더러(톱니·펄스·삼각·사인·노이즈, FM, 유니즌, 필터 스윕, 비트크러시, 드라이브), 핑퐁 딜레이, Freeverb 계열 리버브(컨볼버 없음), 테이프 워블·테이프 정지, 소프트 리미터 |
| `sfx_defs.js` | SFX 55종 보이스 데이터(= `constants.SFX_NAMES` 와 1:1) |
| `sfx_render.js` | SFX 정의 → 스테레오 샘플(피크 정규화 0.25~0.8) |
| `bgm.js` | 이론(스케일·코드·음도)·스텝 시퀀서·이벤트 생성·트랙 렌더·검증 |
| `bgm_tracks/*.js` | 10곡 데이터(bpm·박자·섹션별 코드 진행·레이어), `instruments.js`(악기 프리셋), `motifs.js`(막 테마) |
| `bgm_worker.js` | 곡 렌더용 모듈 웹 워커(메인 스레드 비차단) |
| `audio.js` | Web Audio 재생: SFX 버퍼 캐시·동시 발음 제한·마스터 컴프레서, BGM 크로스페이드·적응형 스템·가시성 일시정지 |

## audio API (씬에서 `ctx.audio`)
- `unlock()` — 첫 입력에서 호출(자동재생 정책). 그 전에는 무음이지만 `playBgm` 요청은 기억하고 렌더는 미리 시작한다.
- `playSfx(name, { at, semitones, vol, noJitter })` → `{ stop(at) } | null`. `at` = `audio.now()` 기준 AudioContext 시각(던지기 큐의 틱 → 초). 기본은 ±0.35 반음 랜덤 피치(루프는 제외). 같은 소리 동시 4개·전체 24개 제한.
  - `sfx_coin_spin` 은 루프: 반환 핸들의 `stop()` 으로 끈다. 착지는 앞면이면 `semitones: 2`. 공명은 단계별로 `semitones: 2·(단계-1)` 처럼 올린다.
- `playBgm(id, { fade = 1.2, stage })` — 크로스페이드 전환. 같은 곡 재요청은 무시. `bgm_victory/defeat` 는 원샷.
- `setBgmStage(n)` — `bgm_house` 전투 진행 단계 0~3(n 이하 스템만 켬, 시정수 0.4초). 단계 의미: 0 기본 / 1 +브라스·라이드 / 2 +크러시 리드·룰렛·4온더플로어 / 3 +붕괴(글리치·디튠·어택).
- `preloadBgm(ids)` — 미리 렌더. 생성 시 `bgm_title`·`bgm_hub` 는 자동 프리로드(워커가 있을 때). **런 시작 시 `preloadBgm(['bgm_act1','bgm_boss'])` 처럼 다음 곡을 미리 요청하면 전환이 즉시다**(곡당 워커 렌더 2~5초, 메모리 약 9~25MB, 최근 3곡 캐시).
- `stopBgm({fade})`, `setVolume({bgm,sfx})`, `mute(b)`, `getVolume()`, `isMuted()`, `isUnlocked()`, `currentBgm()`, `getState()`.
- 음량은 localStorage `tripflip.audio` 에 저장. 탭이 숨겨지면 컨텍스트를 `suspend`.

## 트랙 데이터 형식(`bgm_tracks/<id>.js`)
```
{ id, bpm, stepsPerBar(16=4/4, 14=7/8), swing, swingUnit, key:{root,scale}, oneShot, tail, tapeStop,
  form:[{ name, bars, prog:['Dm7','G7@8', …] }],            // 섹션별 코드 진행(@n = n 스텝 길이)
  fx:{ delay:{beats,fb,damp,mix}, reverb:{size,damp,mix} }, wobble:{hz,depth,flutter},
  adaptive, stages, stageWobble,                              // 적응형(스테이지별 스템)
  layers:[{ name, kind:'drums|bass|pad|comp|arp|lead|hits', inst, pat, motifs, phrase(s), in:[섹션], stage, gain, sd, rv, … }] }
```
패턴 문자열은 스텝당 1자(`x` 보통·`X` 강·`o` 약·`.` 쉼·`-` 이어짐). 베이스 토큰 `r t f s o l n p`(근음·3·5·7·옥타브↑·옥타브↓·경과음·2도). 리드는 모티프(`음도/길이 …`) + `phrase: ['A.0','A.1+2', …]`(+n = 음도 이동), `snap:true` 면 박 머리의 긴 음을 코드 구성음으로 보정.

## 검증
- `node tools/audio_render.mjs [--sfx|--bgm] [--only a,b]` → `out/k4/*.wav` + 통계(클리핑·무음·RMS·대역 에너지·루프 이음매), 실패 시 종료 코드 1.
- `python3 tools/audio_spec.py out/k4/bgm_hub.wav` → `_spec.png`(스펙트로그램 + RMS 엔벨로프).
- `node tools/audio_harmony.mjs` — 리드 음과 코드의 협화/충돌 비율.
- `node tools/profile_bgm.mjs <id>` — 렌더 단계별 시간.
- `tools/smoke_k4.py` — 실제 Chromium 에서 렌더·재생·워커·CSP 확인.

> [메모] 루프 곡은 버퍼를 두 번 돌려(FX 꼬리) 처음으로 감겨 이음매가 없다. 워커 렌더 결과가 곡 길이에 비례해 메모리를 쓰므로(하우스 4스템 ≈ 66MB) 캐시는 3곡으로 제한했다.
> [메모] `credits.js` 가 `bgm_ending` 을 요청하지만 GDD §10.1 의 10곡에는 없다 → `bgm_victory`/`bgm_result` 로 바꾸거나 곡을 추가해야 한다(현재는 경고 1회 후 무시).
