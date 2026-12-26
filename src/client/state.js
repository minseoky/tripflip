// 클라이언트 상태(ctx.state): 세이브 보관·동기화·설정 적용·런 저장. DOM 의존 없음(주입) → 단위 테스트 가능.
import { setSettings, withRun, clearRun, addCodex } from '../shared/save.js';

export function createState({ saveSync, now = () => Date.now(), onSettings = () => {} } = {}) {
  const state = {
    save: null,
    run: null,
    user: null,
    guest: true,
    get settings() { return state.save ? state.save.settings : null; },

    /** 세이브 전체 교체(저장 동기화 포함). 반환 = 정규화된 새 세이브. */
    setSave(save) {
      saveSync.set(save);
      state.save = saveSync.load();
      onSettings(state.save.settings);
      return state.save;
    },
    /** 설정 일부 변경(알 수 없는 키 → throw). 즉시 적용·저장. */
    patchSettings(patch) {
      return state.setSave(setSettings(state.save, patch, now()));
    },
    /** 진행 중인 런 저장 — pending 이 null 일 때만(계약 §18.1). 저장했으면 true. */
    commitRun(run) {
      state.run = run;
      if (run && run.pending) return false;
      state.setSave(run ? withRun(state.save, run, now()) : clearRun(state.save, now()));
      return true;
    },
    /** 런 종료(결과 화면 이후): run 비우고 세이브의 run 도 null. */
    endRun() {
      state.run = null;
      state.setSave(clearRun(state.save, now()));
    },
    /** 도감 추가. */
    codex(add) {
      state.setSave(addCodex(state.save, add));
    },
    /** 저장된 런(없으면 null). */
    savedRun() { return state.save && state.save.run ? state.save.run : null; },
    /** 부팅 때 세이브 로드(설정 적용 포함). */
    loadSave() {
      state.save = saveSync.load();
      onSettings(state.save.settings);
      return state.save;
    },
  };
  return state;
}
