import type { LiveSession, Participant } from './types';

/** Thời gian còn lại (ms) của câu hiện tại ở chế độ giáo viên chuyển câu. */
export function teacherRemainingMs(s: LiveSession, now: number) {
  if (s.status !== 'running' || s.questionStartedAt === null)
    return s.duration * 1000;
  return Math.max(0, s.duration * 1000 - (now - s.questionStartedAt));
}

/** Câu bị khoá khi hết giờ (RB-26). Hết giờ không tự chuyển câu ở chế độ giáo viên. */
export function isTeacherLocked(s: LiveSession, now: number) {
  return s.status === 'running' && teacherRemainingMs(s, now) <= 0;
}

export type AutoState = {
  index: number;
  remainingMs: number;
  finished: boolean;
};

/** Tiến độ riêng từng người ở chế độ tự động (RB-38). */
export function autoState(s: LiveSession, pid: string, now: number): AutoState {
  const n = s.questions.length;
  const a = s.auto[pid];
  if (!a)
    return {
      index: 0,
      remainingMs: s.duration * 1000,
      finished: s.status === 'ended',
    };
  if (a.index >= n) return { index: n, remainingMs: 0, finished: true };
  return {
    index: a.index,
    remainingMs: Math.max(0, s.duration * 1000 - (now - a.startedAt)),
    finished: false,
  };
}

/** Số người đã trả lời câu hiện tại (chế độ giáo viên). */
export function answeredCount(s: LiveSession, qi = s.index) {
  return s.participants.filter(
    (p) => !p.kicked && s.answers[p.id]?.[qi] !== undefined,
  ).length;
}

export function activeParticipants(s: LiveSession): Participant[] {
  return s.participants.filter((p) => !p.kicked);
}

/** Số câu đã qua của từng người ở chế độ tự động (cho T-06). */
export function autoProgress(s: LiveSession, now: number) {
  return activeParticipants(s).map((p) => {
    const st = autoState(s, p.id, now);
    return {
      participant: p,
      done: Math.min(st.index, s.questions.length),
      finished: st.finished,
    };
  });
}

export const fmtPin = (pin: string) => `${pin.slice(0, 3)} ${pin.slice(3)}`;

export function fmtClock(ms: number) {
  const t = Math.ceil(ms / 1000);
  const m = Math.floor(t / 60);
  const s = t % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** Tên hiển thị hợp lệ: 1–16 ký tự, không chỉ toàn khoảng trắng (RB-40). */
export function validName(name: string) {
  const t = name.trim();
  return t.length >= 1 && t.length <= 16;
}

/** Tên trùng được đánh số "Minh Anh", "Minh Anh (2)" nhưng vẫn là hai người riêng. */
export function uniqueName(existing: string[], name: string) {
  const t = name.trim();
  if (!existing.includes(t)) return t;
  let n = 2;
  while (existing.includes(`${t} (${n})`)) n++;
  return `${t} (${n})`;
}
