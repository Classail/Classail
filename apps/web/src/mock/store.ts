import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AvatarConfig } from '../ui/Character';
import { avatarFor } from '../ui/Character';
import { createSeed, rng, type Db } from './seed';
import { autoState, uniqueName, validName } from './live';
import { getSupabase } from '@/lib/supabase';
import type {
  Account,
  Assignment,
  Attempt,
  Classroom,
  Id,
  LiveSession,
  Mode,
  OrgRole,
  Participant,
  Question,
  Quiz,
} from './types';

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const uid = (p: string) =>
  `${p}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`;

export type JoinResult =
  | { ok: true; sessionId: Id; participantId: Id }
  | {
      ok: false;
      reason:
        'not_found' | 'started' | 'ended' | 'name' | 'not_member' | 'kicked';
    };

export type ClassJoinResult =
  | { ok: true; classId: Id; already: boolean }
  | { ok: false; reason: 'invalid' | 'archived' };

type Actions = {
  // phiên đăng nhập
  login: (email: string, password: string) => 'ok' | 'invalid';
  loginFromAuth: (id: string, email: string, name: string) => void;
  logout: () => void;
  register: (name: string, email: string, password: string) => Account;
  switchAccount: (id: Id) => void;
  setMode: (m: Mode) => void;
  setActiveOrg: (orgId: Id) => void;
  updateName: (name: string) => void;
  verifyEmail: () => void;
  resetDemo: () => void;

  // quiz
  createQuiz: () => Id;
  saveQuiz: (q: Quiz) => void;
  duplicateQuiz: (id: Id) => Id;
  publishQuiz: (id: Id) => void;
  createRevision: (id: Id) => Id;
  publishRevision: (id: Id) => void;
  deleteQuiz: (id: Id) => void;
  /** Chỉ chủ sở hữu đổi được; quiz công khai hiện ở trang chủ. */
  setQuizVisibility: (id: Id, visibility: Quiz['visibility']) => void;
  /** Tăng lượt tự chơi của quiz công khai (kết quả tự chơi không lưu). */
  recordPractice: (id: Id) => void;

  // lớp
  createClass: (name: string) => Id;
  rotateCode: (id: Id) => string;
  archiveClass: (id: Id) => void;
  removeClassMember: (classId: Id, accountId: Id) => void;
  joinClassByCode: (code: string) => ClassJoinResult;

  // bài giao
  createAssignment: (quizId: Id, classId: Id | null) => Id;
  closeAssignment: (id: Id) => void;
  startAttempt: (aid: Id, accountId: Id) => void;
  saveAnswer: (
    aid: Id,
    accountId: Id,
    qi: number,
    choice: number | null,
  ) => 'ok' | 'closed' | 'conflict';
  setAttemptIndex: (aid: Id, accountId: Id, index: number) => void;
  submitAttempt: (aid: Id, accountId: Id) => 'ok' | 'closed';
  /** Mô phỏng một thiết bị khác ghi đè câu trả lời (S-08). */
  simulateOtherDevice: (aid: Id, accountId: Id) => void;

  // tổ chức
  /** null khi tài khoản đã dùng để dạy hoặc học (RB-44). */
  createOrg: (name: string, domain: string) => Id | null;
  invite: (
    emails: string[],
    role: OrgRole,
  ) => { sent: number; skipped: number };
  resendInvite: (memberId: Id) => void;
  changeMemberRole: (memberId: Id, role: OrgRole) => void;
  removeMember: (memberId: Id) => void;
  acceptInvite: (memberId: Id) => void;
  declineInvite: (memberId: Id) => void;
  activateAccount: (
    token: string,
    name: string,
    password: string,
  ) => 'ok' | 'expired';

  // thông báo
  markRead: (id: Id) => void;
  markAllRead: () => void;

  // live
  createLive: (opts: {
    quizId: Id;
    kind: 'open' | 'class';
    classId?: Id;
    mode: 'teacher' | 'auto';
    duration: number;
  }) => Id;
  joinLive: (
    pin: string,
    name: string,
    avatar: AvatarConfig,
    accountId?: Id,
  ) => JoinResult;
  updateAvatar: (sid: Id, pid: Id, avatar: AvatarConfig) => boolean;
  kickParticipant: (sid: Id, pid: Id) => void;
  setHideAvatars: (sid: Id, v: boolean) => void;
  startLive: (sid: Id) => void;
  nextQuestion: (sid: Id) => void;
  endLive: (sid: Id, early?: boolean) => void;
  answerLive: (
    sid: Id,
    pid: Id,
    choice: number,
  ) => 'ok' | 'locked' | 'duplicate' | 'not_running';
  addBots: (sid: Id, n: number) => void;
  tickLive: (sid: Id) => void;
};

export type State = Db & {
  currentId: Id | null;
  mode: Mode;
  rev: number;
} & Actions;

const BOT_NAMES = [
  'Hoàng Lan Chi',
  'Bùi Tuấn Kiệt',
  'Ngô Bảo Ngọc',
  'Tạ Quốc Việt',
  'Phan Gia Hân',
  'Đặng Nhật Nam',
  'Lý Khánh Vy',
  'Trịnh Hải Đăng',
  'Dương Thảo Nguyên',
  'Cao Minh Khôi',
  'Hồ Ngọc Diệp',
  'Mai Anh Tuấn',
];

function hash(s: string) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0) / 4294967296;
}

function newPin(lives: LiveSession[]) {
  const used = new Set(
    lives.filter((l) => l.status !== 'ended').map((l) => l.pin),
  );
  for (;;) {
    const p = String(Math.floor(100000 + Math.random() * 900000));
    if (!used.has(p)) return p;
  }
}
function newClassCode(classes: Classroom[]) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (;;) {
    let c = '';
    for (let i = 0; i < 6; i++)
      c += alphabet[Math.floor(Math.random() * alphabet.length)];
    if (!classes.some((k) => k.code === c)) return c;
  }
}

const seed = createSeed();

const patchLive = (
  s: State,
  sid: Id,
  fn: (l: LiveSession) => LiveSession,
): Partial<State> => ({
  lives: s.lives.map((l) => (l.id === sid ? fn(l) : l)),
});

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      ...seed,
      currentId: 'acc_ha',
      mode: 'teacher',
      rev: 1,

      login: (email, password) => {
        const acc = get().accounts.find(
          (a) => a.email.toLowerCase() === email.trim().toLowerCase(),
        );
        if (!acc || password.length < 8) return 'invalid';
        set({ currentId: acc.id, mode: defaultMode(acc) });
        return 'ok';
      },
      loginFromAuth: (id, email, name) => {
        const existing = get().accounts.find(
          (a) => a.email.toLowerCase() === email.toLowerCase(),
        );
        if (existing) {
          set({ currentId: existing.id, mode: defaultMode(existing) });
          return;
        }
        const displayName = name.trim() || email.split('@')[0];
        const account: Account = {
          id,
          name: displayName,
          email,
          initials: displayName
            .split(/\s+/)
            .map((word) => word[0])
            .slice(-2)
            .join('')
            .toUpperCase(),
          memberships: [],
          activeOrgId: null,
          emailVerified: true,
        };
        set((state) => ({
          accounts: [...state.accounts, account],
          currentId: id,
          mode: 'teacher',
        }));
      },
      logout: () => {
        void getSupabase()?.auth.signOut();
        set({ currentId: null });
      },
      register: (name, email) => {
        const acc: Account = {
          id: uid('acc'),
          name: name.trim(),
          email: email.trim().toLowerCase(),
          initials: name
            .trim()
            .split(/\s+/)
            .map((w) => w[0])
            .slice(-2)
            .join('')
            .toUpperCase(),
          memberships: [],
          activeOrgId: null,
          emailVerified: false,
        };
        set((s) => ({
          accounts: [...s.accounts, acc],
          currentId: acc.id,
          mode: 'teacher',
        }));
        return acc;
      },
      switchAccount: (id) => {
        const acc = get().accounts.find((a) => a.id === id);
        if (!acc) return;
        set({ currentId: id, mode: defaultMode(acc) });
      },
      setMode: (mode) => set({ mode }),
      setActiveOrg: (orgId) =>
        set((s) => ({
          accounts: s.accounts.map((a) =>
            a.id === s.currentId ? { ...a, activeOrgId: orgId } : a,
          ),
        })),
      updateName: (name) =>
        set((s) => ({
          accounts: s.accounts.map((a) =>
            a.id === s.currentId
              ? {
                  ...a,
                  name: name.trim(),
                  initials: name
                    .trim()
                    .split(/\s+/)
                    .map((w) => w[0])
                    .slice(-2)
                    .join('')
                    .toUpperCase(),
                }
              : a,
          ),
        })),
      verifyEmail: () =>
        set((s) => ({
          accounts: s.accounts.map((a) =>
            a.id === s.currentId ? { ...a, emailVerified: true } : a,
          ),
        })),
      resetDemo: () =>
        set({
          ...createSeed(),
          currentId: 'acc_ha',
          mode: 'teacher',
          rev: get().rev + 1,
        }),

      createQuiz: () => {
        const id = uid('quiz');
        const quiz: Quiz = {
          id,
          title: 'Quiz chưa đặt tên',
          description: '',
          status: 'draft',
          updatedAt: Date.now(),
          runs: 0,
          ownerId: get().currentId ?? 'acc_ha',
          visibility: 'private',
          plays: 0,
          questions: [
            {
              id: uid('q'),
              text: '',
              options: ['', '', '', ''],
              correct: null,
            },
          ],
        };
        set((s) => ({ quizzes: [quiz, ...s.quizzes] }));
        return id;
      },
      saveQuiz: (q) =>
        set((s) => ({
          quizzes: s.quizzes.map((x) =>
            x.id === q.id ? { ...q, updatedAt: Date.now() } : x,
          ),
        })),
      duplicateQuiz: (id) => {
        const src = get().quizzes.find((x) => x.id === id);
        const me = get().currentId;
        // Nhân bản quiz của mình, hoặc quiz công khai của người khác về thư viện của mình.
        if (!src || !me || (src.ownerId !== me && src.visibility !== 'public'))
          return id;
        const nid = uid('quiz');
        const copy: Quiz = {
          ...src,
          id: nid,
          ownerId: me,
          visibility: 'private',
          plays: 0,
          title: `${src.title} (bản sao)`,
          status: 'draft',
          runs: 0,
          revisionOf: undefined,
          updatedAt: Date.now(),
          questions: src.questions.map((qn) => ({
            ...qn,
            id: uid('q'),
            options: [...qn.options] as Question['options'],
          })),
        };
        set((s) => ({ quizzes: [copy, ...s.quizzes] }));
        return nid;
      },
      publishQuiz: (id) =>
        set((s) => ({
          quizzes: s.quizzes.map((x) =>
            x.id === id
              ? { ...x, status: 'published', updatedAt: Date.now() }
              : x,
          ),
        })),
      createRevision: (id) => {
        const src = get().quizzes.find((x) => x.id === id);
        if (!src) return id;
        const existing = get().quizzes.find((x) => x.revisionOf === id);
        if (existing) return existing.id;
        const nid = uid('quiz');
        const rev: Quiz = {
          ...src,
          id: nid,
          status: 'draft',
          revisionOf: id,
          runs: 0,
          updatedAt: Date.now(),
          questions: src.questions.map((qn) => ({
            ...qn,
            id: uid('q'),
            options: [...qn.options] as Question['options'],
          })),
        };
        set((s) => ({ quizzes: [rev, ...s.quizzes] }));
        return nid;
      },
      publishRevision: (id) => {
        const rev = get().quizzes.find((x) => x.id === id);
        if (!rev?.revisionOf) return;
        const target = rev.revisionOf;
        // Quiz gốc nhận nội dung mới; các hoạt động đã mở giữ snapshot cũ (RB-04).
        set((s) => ({
          quizzes: s.quizzes
            .filter((x) => x.id !== id)
            .map((x) =>
              x.id === target
                ? {
                    ...x,
                    title: rev.title,
                    description: rev.description,
                    questions: rev.questions,
                    updatedAt: Date.now(),
                    status: 'published' as const,
                  }
                : x,
            ),
        }));
      },
      deleteQuiz: (id) =>
        set((s) => ({ quizzes: s.quizzes.filter((x) => x.id !== id) })),
      setQuizVisibility: (id, visibility) =>
        set((s) => ({
          quizzes: s.quizzes.map((x) =>
            x.id === id && x.ownerId === s.currentId ? { ...x, visibility } : x,
          ),
        })),
      recordPractice: (id) =>
        set((s) => ({
          quizzes: s.quizzes.map((x) =>
            x.id === id && x.visibility === 'public'
              ? { ...x, plays: x.plays + 1 }
              : x,
          ),
        })),

      createClass: (name) => {
        const id = uid('cls');
        const c: Classroom = {
          id,
          name: name.trim(),
          code: newClassCode(get().classes),
          archived: false,
          ownerId: get().currentId ?? 'acc_ha',
          createdAt: Date.now(),
          members: [],
        };
        set((s) => ({ classes: [c, ...s.classes] }));
        return id;
      },
      rotateCode: (id) => {
        const code = newClassCode(get().classes);
        set((s) => ({
          classes: s.classes.map((c) => (c.id === id ? { ...c, code } : c)),
        }));
        return code;
      },
      archiveClass: (id) =>
        set((s) => ({
          classes: s.classes.map((c) =>
            c.id === id ? { ...c, archived: true } : c,
          ),
        })),
      removeClassMember: (classId, accountId) =>
        set((s) => ({
          classes: s.classes.map((c) =>
            c.id === classId
              ? {
                  ...c,
                  members: c.members.filter((m) => m.accountId !== accountId),
                }
              : c,
          ),
        })),
      joinClassByCode: (code) => {
        const s = get();
        const cls = s.classes.find(
          (c) => c.code.toLowerCase() === code.trim().toLowerCase(),
        );
        const me = s.accounts.find((a) => a.id === s.currentId);
        if (!cls || !me) return { ok: false, reason: 'invalid' };
        if (cls.archived) return { ok: false, reason: 'archived' };
        if (cls.members.some((m) => m.accountId === me.id))
          return { ok: true, classId: cls.id, already: true };
        set({
          classes: s.classes.map((c) =>
            c.id === cls.id
              ? {
                  ...c,
                  members: [
                    ...c.members,
                    {
                      accountId: me.id,
                      name: me.name,
                      email: me.email,
                      joinedAt: Date.now(),
                    },
                  ],
                }
              : c,
          ),
        });
        return { ok: true, classId: cls.id, already: false };
      },

      createAssignment: (quizId, classId) => {
        const s = get();
        const quiz = s.quizzes.find((x) => x.id === quizId);
        if (!quiz) return '';
        const cls = classId
          ? s.classes.find((c) => c.id === classId)
          : undefined;
        const roster = (cls?.members ?? []).map((m) => ({
          accountId: m.accountId,
          name: m.name,
        }));
        const id = uid('asg');
        const asg: Assignment = {
          id,
          quizId,
          title: quiz.title,
          classId,
          className: cls?.name,
          status: 'open',
          createdAt: Date.now(),
          ownerId: s.currentId ?? 'acc_ha',
          roster,
          attempts: Object.fromEntries(
            roster.map((r) => [
              r.accountId,
              {
                accountId: r.accountId,
                status: 'not_started',
                answers: quiz.questions.map(() => null),
                index: 0,
                version: 0,
              } as Attempt,
            ]),
          ),
          questions: quiz.questions.map((qn) => ({ ...qn })),
        };
        set((st) => ({
          assignments: [asg, ...st.assignments],
          quizzes: st.quizzes.map((x) =>
            x.id === quizId ? { ...x, runs: x.runs + 1 } : x,
          ),
        }));
        return id;
      },
      closeAssignment: (id) =>
        set((s) => ({
          assignments: s.assignments.map((a) =>
            a.id !== id
              ? a
              : {
                  ...a,
                  status: 'closed',
                  closedAt: Date.now(),
                  attempts: Object.fromEntries(
                    Object.entries(a.attempts).map(([k, v]) => [
                      k,
                      v.status === 'in_progress'
                        ? {
                            ...v,
                            status: 'auto_closed' as const,
                            submittedAt: Date.now(),
                            version: v.version + 1,
                          }
                        : v,
                    ]),
                  ),
                },
          ),
        })),
      startAttempt: (aid, accountId) =>
        set((s) => ({
          assignments: s.assignments.map((a) => {
            if (a.id !== aid || a.status !== 'open') return a;
            const cur = a.attempts[accountId];
            if (cur && cur.status !== 'not_started') return a;
            const att: Attempt = {
              accountId,
              status: 'in_progress',
              answers: a.questions.map(() => null),
              index: 0,
              savedAt: Date.now(),
              version: 1,
            };
            return { ...a, attempts: { ...a.attempts, [accountId]: att } };
          }),
        })),
      saveAnswer: (aid, accountId, qi, choice) => {
        const a = get().assignments.find((x) => x.id === aid);
        const att = a?.attempts[accountId];
        if (!a || !att) return 'closed';
        if (a.status === 'closed' || att.status !== 'in_progress')
          return 'closed';
        const answers = [...att.answers];
        answers[qi] = choice;
        set((s) => ({
          assignments: s.assignments.map((x) =>
            x.id === aid
              ? {
                  ...x,
                  attempts: {
                    ...x.attempts,
                    [accountId]: {
                      ...att,
                      answers,
                      savedAt: Date.now(),
                      version: att.version + 1,
                    },
                  },
                }
              : x,
          ),
        }));
        return 'ok';
      },
      setAttemptIndex: (aid, accountId, index) =>
        set((s) => ({
          assignments: s.assignments.map((x) =>
            x.id === aid && x.attempts[accountId]
              ? {
                  ...x,
                  attempts: {
                    ...x.attempts,
                    [accountId]: { ...x.attempts[accountId], index },
                  },
                }
              : x,
          ),
        })),
      submitAttempt: (aid, accountId) => {
        const a = get().assignments.find((x) => x.id === aid);
        const att = a?.attempts[accountId];
        if (!a || !att) return 'closed';
        if (att.status === 'submitted') return 'ok';
        if (a.status === 'closed' || att.status !== 'in_progress')
          return 'closed';
        set((s) => ({
          assignments: s.assignments.map((x) =>
            x.id === aid
              ? {
                  ...x,
                  attempts: {
                    ...x.attempts,
                    [accountId]: {
                      ...att,
                      status: 'submitted',
                      submittedAt: Date.now(),
                      version: att.version + 1,
                    },
                  },
                }
              : x,
          ),
        }));
        return 'ok';
      },
      simulateOtherDevice: (aid, accountId) =>
        set((s) => ({
          assignments: s.assignments.map((x) => {
            const att = x.attempts[accountId];
            if (x.id !== aid || !att || att.status !== 'in_progress') return x;
            const answers = [...att.answers];
            const i = Math.max(
              0,
              answers.findIndex((v) => v === null),
            );
            answers[i] = x.questions[i]?.correct ?? 0;
            return {
              ...x,
              attempts: {
                ...x.attempts,
                [accountId]: {
                  ...att,
                  answers,
                  version: att.version + 1,
                  savedAt: Date.now(),
                },
              },
            };
          }),
        })),

      createOrg: (name, domain) => {
        const id = uid('org');
        const me = get().currentId;
        const meAcc = get().accounts.find((a) => a.id === me);
        if (!meAcc || usedAsRegular(get(), meAcc)) return null;
        set((s) => ({
          orgs: [
            ...s.orgs,
            {
              id,
              name: name.trim(),
              domain: domain.trim() || undefined,
              plan: 'enterprise',
              maxMembers: 200,
            },
          ],
          accounts: s.accounts.map((a) =>
            a.id === me
              ? {
                  ...a,
                  memberships: [...a.memberships, { orgId: id, role: 'admin' }],
                  activeOrgId: id,
                }
              : a,
          ),
          mode: 'admin',
          members: [
            ...s.members,
            {
              id: uid('mem'),
              orgId: id,
              name: s.accounts.find((a) => a.id === me)?.name ?? '',
              email: s.accounts.find((a) => a.id === me)?.email ?? '',
              role: 'admin',
              status: 'joined',
              invitedBy: 'Hệ thống',
              invitedAt: Date.now(),
              expiresAt: Date.now(),
              accountId: me ?? undefined,
            },
          ],
        }));
        return id;
      },
      invite: (emails, role) => {
        const s = get();
        const me = s.accounts.find((a) => a.id === s.currentId);
        const orgId = me?.activeOrgId;
        if (!me || !orgId) return { sent: 0, skipped: emails.length };
        let sent = 0;
        let skipped = 0;
        const add: Db['members'] = [];
        const notes: Db['notifications'] = [];
        const now = Date.now();
        for (const raw of emails) {
          const email = raw.trim().toLowerCase();
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            skipped++;
            continue;
          }
          if (
            s.members.some(
              (m) =>
                m.orgId === orgId &&
                m.email === email &&
                (m.status === 'pending' ||
                  m.status === 'joined' ||
                  (m.status === 'inactive' && m.expiresAt > now)),
            )
          ) {
            skipped++;
            continue;
          }
          const existing = s.accounts.find((a) => a.email === email);
          if (inviteConflict(s, existing, role)) {
            skipped++;
            continue;
          }
          const mid = uid('mem');
          add.push({
            id: mid,
            orgId,
            name: existing?.name ?? email.split('@')[0],
            email,
            role,
            status: existing ? 'pending' : 'inactive',
            invitedBy: me.name,
            invitedAt: now,
            expiresAt: now + 7 * DAY,
            accountId: existing?.id,
            token: existing ? undefined : uid('tk'),
          });
          if (existing) {
            const org = s.orgs.find((o) => o.id === orgId);
            notes.push({
              id: uid('n'),
              accountId: existing.id,
              kind: 'invite',
              title: `Lời mời vào ${org?.name ?? 'tổ chức'}`,
              text: `${me.name} mời bạn tham gia với vai trò ${role === 'admin' ? 'Quản trị' : role === 'teacher' ? 'Giảng viên' : 'Người học'}. Lời mời hết hạn sau 7 ngày.`,
              createdAt: now,
              read: false,
              memberId: mid,
            });
          }
          sent++;
        }
        set((st) => ({
          members: [...st.members, ...add],
          notifications: [...notes, ...st.notifications],
        }));
        return { sent, skipped };
      },
      resendInvite: (memberId) =>
        set((s) => ({
          members: s.members.map((m) =>
            m.id === memberId
              ? {
                  ...m,
                  invitedAt: Date.now(),
                  expiresAt: Date.now() + 7 * DAY,
                  status: m.accountId ? 'pending' : 'inactive',
                }
              : m,
          ),
        })),
      changeMemberRole: (memberId, role) =>
        set((s) => ({
          // RB-44: không đổi qua lại giữa Quản trị và Giảng viên/Người học.
          members: s.members.map((m) =>
            m.id === memberId && (m.role === 'admin') === (role === 'admin')
              ? { ...m, role }
              : m,
          ),
        })),
      removeMember: (memberId) =>
        set((s) => {
          const m = s.members.find((x) => x.id === memberId);
          return {
            members: s.members.filter((x) => x.id !== memberId),
            accounts: s.accounts.map((a) =>
              a.id === m?.accountId
                ? {
                    ...a,
                    memberships: a.memberships.filter(
                      (ms) => ms.orgId !== m.orgId,
                    ),
                    activeOrgId:
                      a.activeOrgId === m.orgId ? null : a.activeOrgId,
                  }
                : a,
            ),
          };
        }),
      acceptInvite: (memberId) =>
        set((s) => {
          const m = s.members.find((x) => x.id === memberId);
          if (!m || m.expiresAt < Date.now()) return {};
          const acc = s.accounts.find((a) => a.id === m.accountId);
          if (inviteConflict(s, acc, m.role)) return {};
          return {
            members: s.members.map((x) =>
              x.id === memberId ? { ...x, status: 'joined' as const } : x,
            ),
            accounts: s.accounts.map((a) =>
              a.id === m.accountId &&
              !a.memberships.some((ms) => ms.orgId === m.orgId)
                ? {
                    ...a,
                    memberships: [
                      ...a.memberships,
                      { orgId: m.orgId, role: m.role },
                    ],
                    activeOrgId: a.activeOrgId ?? m.orgId,
                  }
                : a,
            ),
            notifications: s.notifications.map((n) =>
              n.memberId === memberId ? { ...n, read: true } : n,
            ),
          };
        }),
      declineInvite: (memberId) =>
        set((s) => ({
          members: s.members.map((x) =>
            x.id === memberId ? { ...x, status: 'declined' as const } : x,
          ),
          notifications: s.notifications.map((n) =>
            n.memberId === memberId ? { ...n, read: true } : n,
          ),
        })),
      activateAccount: (token, name, password) => {
        const s = get();
        const m = s.members.find((x) => x.token === token);
        if (!m || m.expiresAt < Date.now() || password.length < 8)
          return 'expired';
        const acc: Account = {
          id: uid('acc'),
          name: name.trim(),
          email: m.email,
          initials: name
            .trim()
            .split(/\s+/)
            .map((w) => w[0])
            .slice(-2)
            .join('')
            .toUpperCase(),
          memberships: [],
          activeOrgId: null,
          emailVerified: true,
        };
        set({
          accounts: [...s.accounts, acc],
          members: s.members.map((x) =>
            x.token === token
              ? {
                  ...x,
                  accountId: acc.id,
                  status: 'pending' as const,
                  token: undefined,
                  name: acc.name,
                }
              : x,
          ),
          currentId: acc.id,
          mode: 'teacher',
        });
        return 'ok';
      },

      markRead: (id) =>
        set((s) => ({
          notifications: s.notifications.map((n) =>
            n.id === id ? { ...n, read: true } : n,
          ),
        })),
      markAllRead: () =>
        set((s) => ({
          notifications: s.notifications.map((n) =>
            n.accountId === s.currentId ? { ...n, read: true } : n,
          ),
        })),

      createLive: ({ quizId, kind, classId, mode, duration }) => {
        const s = get();
        const quiz = s.quizzes.find((x) => x.id === quizId);
        const cls = classId
          ? s.classes.find((c) => c.id === classId)
          : undefined;
        const id = uid('live');
        const live: LiveSession = {
          id,
          pin: newPin(s.lives),
          quizId,
          title: quiz?.title ?? 'Quiz',
          kind,
          classId,
          className: cls?.name,
          mode,
          duration: Math.max(10, Math.min(300, Math.round(duration) || 30)),
          status: 'waiting',
          hideAvatars: false,
          index: 0,
          questionStartedAt: null,
          participants: [],
          answers: {},
          auto: {},
          questions: (quiz?.questions ?? []).map((qn) => ({ ...qn })),
          createdAt: Date.now(),
          ownerId: s.currentId ?? 'acc_ha',
        };
        set((st) => ({
          lives: [live, ...st.lives],
          quizzes: st.quizzes.map((x) =>
            x.id === quizId ? { ...x, runs: x.runs + 1 } : x,
          ),
        }));
        return id;
      },
      joinLive: (pin, name, avatar, accountId) => {
        const s = get();
        const clean = pin.replace(/\s/g, '');
        const live =
          s.lives.find((l) => l.pin === clean && l.status !== 'ended') ??
          s.lives.find((l) => l.pin === clean);
        if (!live) return { ok: false, reason: 'not_found' };
        if (live.status === 'ended') return { ok: false, reason: 'ended' };
        if (live.status === 'running') return { ok: false, reason: 'started' };
        if (live.kind === 'class') {
          const cls = s.classes.find((c) => c.id === live.classId);
          if (
            !accountId ||
            !cls?.members.some((m) => m.accountId === accountId)
          )
            return { ok: false, reason: 'not_member' };
          const prev = live.participants.find((p) => p.accountId === accountId);
          if (prev)
            return { ok: true, sessionId: live.id, participantId: prev.id };
        }
        if (!accountId && !validName(name))
          return { ok: false, reason: 'name' };
        const finalName = uniqueName(
          live.participants.filter((p) => !p.kicked).map((p) => p.name),
          name,
        );
        const p: Participant = {
          id: uid('p'),
          name: finalName,
          avatar,
          accountId,
          joinedAt: Date.now(),
        };
        set((st) =>
          patchLive(st, live.id, (l) => ({
            ...l,
            participants: [...l.participants, p],
          })),
        );
        return { ok: true, sessionId: live.id, participantId: p.id };
      },
      updateAvatar: (sid, pid, avatar) => {
        const l = get().lives.find((x) => x.id === sid);
        if (!l || l.status !== 'waiting') return false;
        set((st) =>
          patchLive(st, sid, (x) => ({
            ...x,
            participants: x.participants.map((p) =>
              p.id === pid ? { ...p, avatar } : p,
            ),
          })),
        );
        return true;
      },
      kickParticipant: (sid, pid) => {
        const l = get().lives.find((x) => x.id === sid);
        if (!l || l.status !== 'waiting') return;
        set((st) =>
          patchLive(st, sid, (x) => ({
            ...x,
            participants: x.participants.map((p) =>
              p.id === pid ? { ...p, kicked: true } : p,
            ),
          })),
        );
      },
      setHideAvatars: (sid, v) =>
        set((st) => patchLive(st, sid, (x) => ({ ...x, hideAvatars: v }))),
      startLive: (sid) =>
        set((st) =>
          patchLive(st, sid, (l) => {
            if (
              l.status !== 'waiting' ||
              l.participants.filter((p) => !p.kicked).length < 1
            )
              return l;
            const now = Date.now();
            return {
              ...l,
              status: 'running',
              index: 0,
              questionStartedAt: now,
              auto:
                l.mode === 'auto'
                  ? Object.fromEntries(
                      l.participants
                        .filter((p) => !p.kicked)
                        .map((p) => [p.id, { index: 0, startedAt: now }]),
                    )
                  : {},
            };
          }),
        ),
      nextQuestion: (sid) => {
        const l = get().lives.find((x) => x.id === sid);
        if (!l || l.status !== 'running' || l.mode !== 'teacher') return;
        if (l.index + 1 >= l.questions.length) {
          get().endLive(sid);
          return;
        }
        set((st) =>
          patchLive(st, sid, (x) => ({
            ...x,
            index: x.index + 1,
            questionStartedAt: Date.now(),
          })),
        );
      },
      endLive: (sid, early) =>
        set((st) =>
          patchLive(st, sid, (l) =>
            l.status === 'ended'
              ? l
              : {
                  ...l,
                  status: 'ended',
                  endedAt: Date.now(),
                  endedEarly: early ?? l.index + 1 < l.questions.length,
                },
          ),
        ),
      answerLive: (sid, pid, choice) => {
        const l = get().lives.find((x) => x.id === sid);
        if (!l || l.status !== 'running') return 'not_running';
        const p = l.participants.find((x) => x.id === pid);
        if (!p || p.kicked) return 'not_running';
        const now = Date.now();
        if (l.mode === 'teacher') {
          if (
            l.questionStartedAt !== null &&
            now - l.questionStartedAt >= l.duration * 1000
          )
            return 'locked';
          if (l.answers[pid]?.[l.index] !== undefined) return 'duplicate';
          set((st) =>
            patchLive(st, sid, (x) => ({
              ...x,
              answers: {
                ...x.answers,
                [pid]: { ...x.answers[pid], [x.index]: choice },
              },
            })),
          );
          return 'ok';
        }
        const st0 = autoState(l, pid, now);
        if (st0.finished) return 'not_running';
        if (st0.remainingMs <= 0) return 'locked';
        if (l.answers[pid]?.[st0.index] !== undefined) return 'duplicate';
        set((st) =>
          patchLive(st, sid, (x) => ({
            ...x,
            answers: {
              ...x.answers,
              [pid]: { ...x.answers[pid], [st0.index]: choice },
            },
            auto: {
              ...x.auto,
              [pid]: { index: st0.index + 1, startedAt: now },
            },
          })),
        );
        return 'ok';
      },
      addBots: (sid, n) =>
        set((st) =>
          patchLive(st, sid, (l) => {
            if (l.status !== 'waiting') return l;
            const names = l.participants.map((p) => p.name);
            const add: Participant[] = [];
            for (let i = 0; i < n; i++) {
              const base =
                BOT_NAMES[(l.participants.length + i) % BOT_NAMES.length];
              const name = uniqueName(
                [...names, ...add.map((a) => a.name)],
                base,
              );
              add.push({
                id: uid('p'),
                name,
                avatar: avatarFor(name),
                joinedAt: Date.now(),
                bot: true,
              });
            }
            return { ...l, participants: [...l.participants, ...add] };
          }),
        ),
      /**
       * Nhịp mô phỏng: chạy ở bất kỳ tab live nào (host hoặc người tham gia). Idempotent.
       * - Người mẫu (bot) trả lời sau một độ trễ cố định theo tên và câu.
       * - Chế độ tự động: hết giờ thì tự sang câu; cả phòng xong thì kết thúc phiên (RB-39).
       */
      tickLive: (sid) => {
        const l = get().lives.find((x) => x.id === sid);
        if (!l || l.status !== 'running') return;
        const now = Date.now();
        let next: LiveSession = l;
        let changed = false;
        const bots = l.participants.filter((p) => p.bot && !p.kicked);
        if (l.mode === 'teacher' && l.questionStartedAt !== null) {
          const elapsed = now - l.questionStartedAt;
          for (const b of bots) {
            if (l.answers[b.id]?.[l.index] !== undefined) continue;
            const delay =
              2500 +
              hash(`${b.id}${l.index}d`) *
                Math.max(1000, l.duration * 1000 * 0.75);
            if (elapsed >= delay && elapsed < l.duration * 1000) {
              const right = hash(`${b.id}${l.index}r`) < 0.62;
              const c = l.questions[l.index].correct ?? 0;
              const pick = right
                ? c
                : (c + 1 + Math.floor(hash(`${b.id}${l.index}w`) * 3)) % 4;
              next = {
                ...next,
                answers: {
                  ...next.answers,
                  [b.id]: { ...next.answers[b.id], [l.index]: pick },
                },
              };
              changed = true;
            }
          }
        }
        if (l.mode === 'auto') {
          const rand = rng(Math.floor(now / 1000));
          const auto = { ...next.auto };
          const answers = { ...next.answers };
          for (const p of l.participants.filter((x) => !x.kicked)) {
            const a = auto[p.id];
            if (!a || a.index >= l.questions.length) continue;
            const elapsed = now - a.startedAt;
            if (p.bot) {
              const delay =
                2500 +
                hash(`${p.id}${a.index}d`) *
                  Math.max(1000, l.duration * 1000 * 0.7);
              if (elapsed >= delay) {
                const c = l.questions[a.index].correct ?? 0;
                const right = hash(`${p.id}${a.index}r`) < 0.62;
                answers[p.id] = {
                  ...answers[p.id],
                  [a.index]: right ? c : (c + 1 + Math.floor(rand() * 3)) % 4,
                };
                auto[p.id] = { index: a.index + 1, startedAt: now };
                changed = true;
                continue;
              }
            }
            if (elapsed >= l.duration * 1000) {
              auto[p.id] = { index: a.index + 1, startedAt: now };
              changed = true;
            }
          }
          next = { ...next, auto, answers };
          const everyone = l.participants.filter((x) => !x.kicked);
          if (
            everyone.length > 0 &&
            everyone.every(
              (p) => (next.auto[p.id]?.index ?? 0) >= l.questions.length,
            )
          ) {
            next = {
              ...next,
              status: 'ended',
              endedAt: now,
              endedEarly: false,
            };
            changed = true;
          }
        }
        if (changed)
          set((st) => ({
            lives: st.lives.map((x) => (x.id === sid ? next : x)),
          }));
      },
    }),
    {
      name: 'aquora-demo-v4',
      version: 1,
      partialize: (s) => {
        // Chỉ lưu dữ liệu, bỏ hàm.
        const out: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(s))
          if (typeof v !== 'function') out[k] = v;
        return out;
      },
    },
  ),
);

// Đồng bộ giữa các tab: host ở một tab, khách ở tab khác.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === 'aquora-demo-v4') void useStore.persist.rehydrate();
  });
}

export const currentAccount = (s: State) =>
  s.accounts.find((a) => a.id === s.currentId) ?? null;
/** Tài khoản quản trị tổ chức (RB-43): chỉ có vai trò Quản trị. */
export const isAdminAccount = (acc: Account) =>
  acc.memberships.length > 0 &&
  acc.memberships.every((m) => m.role === 'admin');

/**
 * RB-44: tài khoản thường đã dùng để dạy hoặc học (vai trò Giảng viên/Người học, lớp, bài giao, live)
 * thì không đăng ký tổ chức và không nhận vai trò Quản trị.
 */
type UsageDb = Pick<Db, 'classes' | 'assignments' | 'lives'>;

export function usedAsRegular(db: UsageDb, acc: Account) {
  return (
    acc.memberships.some((m) => m.role !== 'admin') ||
    db.classes.some(
      (c) =>
        c.ownerId === acc.id || c.members.some((m) => m.accountId === acc.id),
    ) ||
    db.assignments.some(
      (a) =>
        a.ownerId === acc.id || a.roster.some((r) => r.accountId === acc.id),
    ) ||
    db.lives.some((l) => l.ownerId === acc.id)
  );
}

/** RB-44: lời mời vai trò `role` có hợp với tài khoản đã có của email này không. */
export function inviteConflict(
  db: UsageDb,
  acc: Account | undefined,
  role: OrgRole,
): 'busy' | 'admin' | null {
  if (!acc) return null;
  if (role === 'admin') return usedAsRegular(db, acc) ? 'busy' : null;
  return isAdminAccount(acc) ? 'admin' : null;
}

/**
 * Giao diện tài khoản được dùng. Vai trò chỉ có nghĩa trong tổ chức: mọi tài khoản thường có không gian
 * soạn quiz; vai trò Người học trong tổ chức mở giao diện Người học; tài khoản quản trị chỉ có Quản trị.
 */
export function modesFor(acc: Account): Mode[] {
  const roles = acc.memberships.map((m) => m.role);
  if (isAdminAccount(acc)) return ['admin'];
  // Mọi tài khoản thường có không gian soạn quiz (giao diện Giáo viên, không có lớp nếu ngoài tổ chức).
  const modes: Mode[] = ['teacher'];
  if (roles.includes('learner')) modes.push('learner');
  if (roles.includes('admin')) modes.push('admin');
  return modes;
}

/** Lớp học và giao bài chỉ có trong tổ chức: cần vai trò Giảng viên ở một tổ chức. */
export const canTeachClasses = (acc: Account | null | undefined) =>
  !!acc && acc.memberships.some((m) => m.role === 'teacher');

/** Giao diện mở ra sau khi đăng nhập hoặc đổi tài khoản. */
export function defaultMode(acc: Account): Mode {
  const roles = acc.memberships.map((m) => m.role);
  if (roles.includes('teacher')) return 'teacher';
  if (roles.includes('admin')) return 'admin';
  if (roles.length > 0) return 'learner';
  return 'teacher';
}

export const useMe = () =>
  useStore((s) => s.accounts.find((a) => a.id === s.currentId) ?? null);
