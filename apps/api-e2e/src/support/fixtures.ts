// Dữ liệu bổ sung cho e2e, nạp sau seed (apps/api/prisma/seed.ts) mỗi lần chạy. Ghi thẳng bằng SQL để có
// bài giao, lượt làm, phiên live ở đúng trạng thái cần thử mà không phụ thuộc endpoint tạo (có thể còn TODO).
// Chạy lại nhiều lần được: mỗi lần đặt lại đúng trạng thái ban đầu và xoá dữ liệu test tạo ra lần trước.
import type { Client } from 'pg';
import { LEGAL_TERMS_VERSION } from '@classail/contracts';
import {
  ACCOUNTS,
  ASSIGNMENTS,
  ATTEMPTS,
  CLASSES,
  EMAILS,
  EXPIRED_ACTIVATION_TOKEN,
  LIVE,
  MEMBERS,
  ORGS,
  PARTICIPANTS,
  QUIZZES,
} from './data';
import { sha256 } from './db';

const CPP_QUESTIONS = [
  {
    text: 'Từ khoá nào khai báo hằng số trong C++?',
    options: ['const', 'final', 'static', 'let'],
    correctIndex: 0,
  },
  {
    text: 'Toán tử nào truy cập thành viên qua con trỏ đối tượng?',
    options: ['.', '->', '::', '&&'],
    correctIndex: 1,
  },
  {
    text: 'Kết quả của 7 / 2 với hai số nguyên trong C++ là…',
    options: ['3,5', '4', '2', '3'],
    correctIndex: 3,
  },
  {
    text: 'Cấu trúc nào lưu cặp khoá-giá trị đã sắp xếp theo khoá?',
    options: ['std::map', 'std::vector', 'std::stack', 'std::array'],
    correctIndex: 0,
  },
];

const AVATAR = { skin: 'cat', color: 'mint', accessory: 'none' };

export async function loadFixtures(db: Client): Promise<void> {
  await db.query('begin');
  try {
    await cleanUp(db);
    await accountsAndMembers(db);
    await quizzesAndClasses(db);
    await assignmentsAndAttempts(db);
    await liveSessions(db);
    await db.query('commit');
  } catch (e) {
    await db.query('rollback');
    throw e;
  }
}

/** Xoá dữ liệu test tạo ra ở lần chạy trước (chỉ trên database e2e). */
async function cleanUp(db: Client) {
  const fixtureLive = Object.values(LIVE).map((l) => l.id);
  // LMS do test khai báo, kèm ghép người dùng, liên kết hoạt động, phiên tạm (lti/self-declared-lms.spec.ts).
  await db.query(`delete from lti_platforms`);
  await db.query(`delete from lti_tool_keys`);
  // Phiên live, bài giao do test tạo qua API.
  await db.query(
    `delete from live_sessions where owner_id = any($1::uuid[]) and id <> all($2::uuid[])`,
    [[ACCOUNTS.ha, ACCOUNTS.huy], fixtureLive],
  );
  await db.query(
    `delete from assignments where owner_id = any($1::uuid[]) and id <> all($2::uuid[])`,
    [[ACCOUNTS.ha, ACCOUNTS.huy, ACCOUNTS.yen], Object.values(ASSIGNMENTS)],
  );
  // Quiz nhân bản hay tạo mới trong test (giữ quiz của seed và fixtures).
  await db.query(
    `delete from quizzes where owner_id = any($1::uuid[]) and id::text not like '0c000000-%' and id <> all($2::uuid[])`,
    [[ACCOUNTS.ha, ACCOUNTS.huy, ACCOUNTS.yen], Object.values(QUIZZES)],
  );
  // Lời mời test gửi cho tài khoản chưa thuộc tổ chức nào.
  await db.query(`delete from org_members where email = $1`, [EMAILS.khoa]);
  // Dữ liệu dạy học của tài khoản ngoài tổ chức (classes/personal-class.spec.ts): xoá phiên live, bài, quiz, lớp rồi không gian cá nhân.
  for (const table of [
    'live_sessions',
    'assignments',
    'quizzes',
    'classes',
    'organizations',
  ])
    await db.query(`delete from ${table} where owner_id = $1`, [ACCOUNTS.khoa]);
  // Lớp do test tạo.
  await db.query(
    `delete from classes where owner_id = any($1::uuid[]) and id <> all($2::uuid[])`,
    [
      [ACCOUNTS.ha, ACCOUNTS.huy],
      [CLASSES.haClass, CLASSES.huyClass],
    ],
  );
  // Seed đặt lại lớp A; test đổi tên hay lưu trữ lớp A thì trả về trạng thái gốc.
  await db.query(
    `update classes set name = 'CSC10004 · Nhóm 2', code = $2, archived_at = null where id = $1`,
    [CLASSES.haClass, CLASSES.haCode],
  );
}

async function upsertAccount(
  db: Client,
  id: string,
  email: string,
  name: string,
  activeOrgId: string | null,
) {
  await db.query(
    `insert into accounts (id, email, name, active_org_id, terms_version, terms_accepted_at)
     values ($1, $2, $3, $4, $5, now())
     on conflict (id) do update set email = excluded.email, name = excluded.name,
       active_org_id = excluded.active_org_id, terms_version = excluded.terms_version,
       terms_accepted_at = coalesce(accounts.terms_accepted_at, excluded.terms_accepted_at)`,
    [id, email, name, activeOrgId, LEGAL_TERMS_VERSION],
  );
}

type MemberRow = {
  id: string;
  orgId: string;
  accountId: string | null;
  email: string;
  name: string;
  role: 'ADMIN' | 'TEACHER' | 'LEARNER';
  status: 'JOINED' | 'PENDING' | 'INACTIVE' | 'DECLINED';
  invitedById: string | null;
  /** Hạn lời mời so với bây giờ, tính bằng ngày (âm: đã hết hạn). */
  expiresInDays: number;
  activationTokenHash?: string | null;
};

async function upsertMember(db: Client, m: MemberRow) {
  // Một email chỉ có một dòng trong một tổ chức: xoá dòng khác id (do test tạo) trước khi ghi.
  await db.query(
    `delete from org_members where org_id = $1 and email = $2 and id <> $3`,
    [m.orgId, m.email, m.id],
  );
  await db.query(
    `insert into org_members (id, org_id, account_id, email, name, role, status, invited_by_id, invited_at, expires_at, responded_at, activation_token_hash)
     values ($1, $2, $3, $4, $5, $6::"OrgRole", $7::"MemberStatus", $8, now() - interval '1 day', now() + make_interval(days => $9::int),
             case when $7::"MemberStatus" = 'JOINED' then now() - interval '1 day' else null end, $10)
     on conflict (id) do update set org_id = excluded.org_id, account_id = excluded.account_id, email = excluded.email,
       name = excluded.name, role = excluded.role, status = excluded.status, invited_by_id = excluded.invited_by_id,
       invited_at = excluded.invited_at, expires_at = excluded.expires_at, responded_at = excluded.responded_at,
       activation_token_hash = excluded.activation_token_hash, removed_at = null`,
    [
      m.id,
      m.orgId,
      m.accountId,
      m.email,
      m.name,
      m.role,
      m.status,
      m.invitedById,
      m.expiresInDays,
      m.activationTokenHash ?? null,
    ],
  );
}

async function accountsAndMembers(db: Client) {
  await upsertAccount(
    db,
    ACCOUNTS.dat,
    EMAILS.dat,
    'Khúc Thành Đạt',
    ORGS.hcmus,
  );
  await upsertAccount(
    db,
    ACCOUNTS.tuan,
    EMAILS.tuan,
    'Phan Hữu Tuấn',
    ORGS.hcmus,
  );
  await upsertAccount(db, ACCOUNTS.khoa, EMAILS.khoa, 'Nguyễn Đăng Khoa', null);
  await upsertAccount(
    db,
    ACCOUNTS.terms,
    EMAILS.terms,
    'Tài khoản kiểm thử điều khoản',
    null,
  );
  // Seed đặt tổ chức đang làm việc; test PUT /me/active-organization có thể đổi.
  await db.query(
    `update accounts set active_org_id = $2 where id = any($1::uuid[])`,
    [
      [
        ACCOUNTS.ha,
        ACCOUNTS.vinh,
        ACCOUNTS.minh,
        ACCOUNTS.huy,
        ACCOUNTS.trang,
        ACCOUNTS.linh,
        ACCOUNTS.manh,
        ACCOUNTS.chi,
      ],
      ORGS.hcmus,
    ],
  );
  await db.query(`update accounts set active_org_id = $2 where id = $1`, [
    ACCOUNTS.yen,
    ORGS.csc,
  ]);
  // Test đổi vai trò hay loại thành viên seed thì đặt lại (seed chỉ upsert khi chạy seed).
  await db.query(
    `update org_members set status = 'JOINED', role = case email when $2 then 'ADMIN'::"OrgRole" when $3 then 'TEACHER'::"OrgRole" when $4 then 'TEACHER'::"OrgRole" else 'LEARNER'::"OrgRole" end
     where org_id = $1 and email = any($5::text[])`,
    [
      ORGS.hcmus,
      EMAILS.vinh,
      EMAILS.ha,
      EMAILS.huy,
      [
        EMAILS.vinh,
        EMAILS.ha,
        EMAILS.huy,
        EMAILS.minh,
        EMAILS.trang,
        EMAILS.linh,
        EMAILS.manh,
        EMAILS.chi,
      ],
    ],
  );

  const rows: MemberRow[] = [
    {
      id: MEMBERS.dat,
      orgId: ORGS.hcmus,
      accountId: ACCOUNTS.dat,
      email: EMAILS.dat,
      name: 'Khúc Thành Đạt',
      role: 'LEARNER',
      status: 'JOINED',
      invitedById: ACCOUNTS.vinh,
      expiresInDays: 6,
    },
    {
      id: MEMBERS.tuan,
      orgId: ORGS.hcmus,
      accountId: ACCOUNTS.tuan,
      email: EMAILS.tuan,
      name: 'Phan Hữu Tuấn',
      role: 'TEACHER',
      status: 'JOINED',
      invitedById: ACCOUNTS.vinh,
      expiresInDays: 6,
    },
    {
      id: MEMBERS.yenExpiredInvite,
      orgId: ORGS.hcmus,
      accountId: ACCOUNTS.yen,
      email: EMAILS.yen,
      name: 'Lương Hải Yến',
      role: 'TEACHER',
      status: 'PENDING',
      invitedById: ACCOUNTS.vinh,
      expiresInDays: -1,
    },
    {
      id: MEMBERS.linhPendingInvite,
      orgId: ORGS.csc,
      accountId: ACCOUNTS.linh,
      email: EMAILS.linh,
      name: 'Vũ Mai Linh',
      role: 'LEARNER',
      status: 'PENDING',
      invitedById: ACCOUNTS.yen,
      expiresInDays: 6,
    },
    {
      id: MEMBERS.inactiveExpired,
      orgId: ORGS.hcmus,
      accountId: null,
      email: 'quynh.e2e@hcmus.edu.vn',
      name: 'Trịnh Như Quỳnh',
      role: 'LEARNER',
      status: 'INACTIVE',
      invitedById: ACCOUNTS.vinh,
      expiresInDays: -2,
      activationTokenHash: sha256(EXPIRED_ACTIVATION_TOKEN),
    },
  ];
  for (const m of rows) await upsertMember(db, m);
}

async function quizzesAndClasses(db: Client) {
  // Quiz riêng tư của Tuấn: dữ liệu phải còn sau khi Tuấn bị loại khỏi tổ chức (RB-34).
  await db.query(
    `insert into quizzes (id, owner_id, title, description, status, visibility, published_at)
     values ($1, $2, 'Kiến trúc máy tính: bộ nhớ đệm', 'Ôn CSC10007.', 'PUBLISHED', 'PRIVATE', now() - interval '2 days')
     on conflict (id) do update set owner_id = excluded.owner_id, status = excluded.status, visibility = excluded.visibility`,
    [QUIZZES.tuanPrivate, ACCOUNTS.tuan],
  );
  await db.query(`delete from questions where quiz_id = $1`, [
    QUIZZES.tuanPrivate,
  ]);
  await db.query(
    `insert into questions (id, quiz_id, position, text, options, correct_index) values
     (gen_random_uuid(), $1, 0, 'Bộ nhớ đệm L1 nằm ở đâu?', array['Trong lõi CPU', 'Trên ổ cứng', 'Trên card mạng', 'Trong RAM'], 0),
     (gen_random_uuid(), $1, 1, 'Tỷ lệ trúng cache cao nghĩa là…', array['Truy cập RAM nhiều hơn', 'Ít phải đọc từ bộ nhớ chậm', 'CPU chạy chậm hơn', 'Tốn điện hơn'], 1)`,
    [QUIZZES.tuanPrivate],
  );

  // Lớp của Huy (giảng viên B), có Linh là thành viên.
  await db.query(
    `insert into classes (id, org_id, owner_id, name, code) values ($1, $2, $3, 'CSC10001 · Nhóm 5', $4)
     on conflict (id) do update set owner_id = excluded.owner_id, name = excluded.name, code = excluded.code, archived_at = null`,
    [CLASSES.huyClass, ORGS.hcmus, ACCOUNTS.huy, CLASSES.huyCode],
  );
  await db.query(
    `insert into class_members (class_id, account_id) values ($1, $2)
     on conflict (class_id, account_id) do update set removed_at = null`,
    [CLASSES.huyClass, ACCOUNTS.linh],
  );
  // Lớp A: đặt lại danh sách như seed (test có thể loại người học).
  await db.query(
    `update class_members set removed_at = null where class_id = $1`,
    [CLASSES.haClass],
  );
  await db.query(
    `delete from class_members where class_id = $1 and account_id <> all($2::uuid[])`,
    [
      CLASSES.haClass,
      [
        ACCOUNTS.minh,
        ACCOUNTS.trang,
        ACCOUNTS.linh,
        ACCOUNTS.manh,
        ACCOUNTS.chi,
      ],
    ],
  );
}

async function assignmentsAndAttempts(db: Client) {
  await db.query(
    `insert into assignments (id, owner_id, quiz_id, class_id, title, questions, status, opened_at, closed_at)
     values ($1, $2, $3, $4, 'Ôn tập C++ cơ bản', $5::jsonb, 'OPEN', now() - interval '1 day', null)
     on conflict (id) do update set questions = excluded.questions, status = 'OPEN', closed_at = null`,
    [
      ASSIGNMENTS.haOpen,
      ACCOUNTS.ha,
      QUIZZES.cppPrivate,
      CLASSES.haClass,
      JSON.stringify(CPP_QUESTIONS),
    ],
  );
  await db.query(`delete from assignment_recipients where assignment_id = $1`, [
    ASSIGNMENTS.haOpen,
  ]);
  await db.query(
    `insert into assignment_recipients (assignment_id, account_id, name) values ($1, $2, 'Trần Minh'), ($1, $3, 'Lê Thu Trang')`,
    [ASSIGNMENTS.haOpen, ACCOUNTS.minh, ACCOUNTS.trang],
  );
  await db.query(
    `delete from attempts where assignment_id = $1 and id <> all($2::uuid[])`,
    [ASSIGNMENTS.haOpen, Object.values(ATTEMPTS)],
  );
  await db.query(
    `insert into attempts (id, assignment_id, account_id, status, current_index, version, started_at, submitted_at)
     values ($1, $3, $4, 'IN_PROGRESS', 1, 2, now() - interval '2 hours', null),
            ($2, $3, $5, 'SUBMITTED', 3, 5, now() - interval '3 hours', now() - interval '2 hours')
     on conflict (id) do update set status = excluded.status, current_index = excluded.current_index,
       version = excluded.version, submitted_at = excluded.submitted_at, closed_at = null`,
    [
      ATTEMPTS.minh,
      ATTEMPTS.trang,
      ASSIGNMENTS.haOpen,
      ACCOUNTS.minh,
      ACCOUNTS.trang,
    ],
  );
  await db.query(
    `delete from attempt_answers where attempt_id = any($1::uuid[])`,
    [Object.values(ATTEMPTS)],
  );
  await db.query(
    `insert into attempt_answers (attempt_id, question_index, choice) values
     ($1, 0, 0),
     ($2, 0, 0), ($2, 1, 1), ($2, 2, 3), ($2, 3, 2)`,
    [ATTEMPTS.minh, ATTEMPTS.trang],
  );
}

async function liveSessions(db: Client) {
  const sessions: {
    id: string;
    pin: string;
    kind: 'OPEN' | 'CLASS';
    status: 'WAITING' | 'RUNNING' | 'ENDED';
    duration: number;
    /** Câu 0 đã mở bao nhiêu giây trước (null: chưa bắt đầu). */
    startedSecondsAgo: number | null;
  }[] = [
    {
      ...LIVE.ended,
      kind: 'OPEN',
      status: 'ENDED',
      duration: 30,
      startedSecondsAgo: 600,
    },
    {
      ...LIVE.waiting,
      kind: 'OPEN',
      status: 'WAITING',
      duration: 30,
      startedSecondsAgo: null,
    },
    {
      ...LIVE.expired,
      kind: 'OPEN',
      status: 'RUNNING',
      duration: 30,
      startedSecondsAgo: 40,
    },
    {
      ...LIVE.running,
      kind: 'OPEN',
      status: 'RUNNING',
      duration: 300,
      startedSecondsAgo: 5,
    },
    {
      ...LIVE.classWaiting,
      kind: 'CLASS',
      status: 'WAITING',
      duration: 30,
      startedSecondsAgo: null,
    },
  ];
  for (const s of sessions) {
    await db.query(
      `insert into live_sessions (id, owner_id, quiz_id, class_id, title, kind, advance_mode, question_duration, pin, status,
         questions, current_index, question_started_at, started_at, ended_at)
       values ($1, $2, $3, $4, 'Ôn tập C++ cơ bản', $5::"LiveKind", 'TEACHER', $6, $7, $8::"LiveStatus", $9::jsonb,
         case when $10::int is null then null else 0 end,
         now() - make_interval(secs => $10::int),
         now() - make_interval(secs => $10::int),
         case when $8::"LiveStatus" = 'ENDED' then now() - interval '1 minute' else null end)
       on conflict (id) do update set status = excluded.status, current_index = excluded.current_index,
         question_started_at = excluded.question_started_at, started_at = excluded.started_at,
         ended_at = excluded.ended_at, question_duration = excluded.question_duration, hide_avatars = false`,
      [
        s.id,
        ACCOUNTS.ha,
        QUIZZES.cppPrivate,
        s.kind === 'CLASS' ? CLASSES.haClass : null,
        s.kind,
        s.duration,
        s.pin,
        s.status,
        JSON.stringify(CPP_QUESTIONS),
        s.startedSecondsAgo,
      ],
    );
  }

  const participants: {
    id: string;
    token: string;
    sessionId: string;
    accountId: string | null;
    name: string;
  }[] = [
    {
      ...PARTICIPANTS.endedGuest,
      sessionId: LIVE.ended.id,
      accountId: null,
      name: 'Khách số 1',
    },
    {
      ...PARTICIPANTS.endedMinh,
      sessionId: LIVE.ended.id,
      accountId: ACCOUNTS.minh,
      name: 'Trần Minh',
    },
    {
      ...PARTICIPANTS.expiredGuest,
      sessionId: LIVE.expired.id,
      accountId: null,
      name: 'Khách hết giờ',
    },
    {
      ...PARTICIPANTS.runningGuest,
      sessionId: LIVE.running.id,
      accountId: null,
      name: 'Khách trả lời',
    },
    {
      ...PARTICIPANTS.runningGuest2,
      sessionId: LIVE.running.id,
      accountId: null,
      name: 'Khách nối lại',
    },
    {
      ...PARTICIPANTS.waitingGuest,
      sessionId: LIVE.waiting.id,
      accountId: null,
      name: 'Khách trong sảnh',
    },
  ];
  const fixtureIds = participants.map((p) => p.id);
  // Người tham gia do test thêm qua API (vào phòng) bị xoá để mỗi lần chạy giống nhau.
  await db.query(
    `delete from live_participants where session_id = any($1::uuid[]) and id <> all($2::uuid[])`,
    [Object.values(LIVE).map((l) => l.id), fixtureIds],
  );
  for (const p of participants) {
    await db.query(
      `insert into live_participants (id, session_id, account_id, name, avatar, token_hash, current_index, question_started_at, kicked_at, finished_at)
       values ($1, $2, $3, $4, $5::jsonb, $6, 0, null, null, null)
       on conflict (id) do update set session_id = excluded.session_id, account_id = excluded.account_id, name = excluded.name,
         token_hash = excluded.token_hash, kicked_at = null, finished_at = null, current_index = 0`,
      [
        p.id,
        p.sessionId,
        p.accountId,
        p.name,
        JSON.stringify(AVATAR),
        sha256(p.token),
      ],
    );
  }
  await db.query(
    `delete from live_answers where participant_id = any($1::uuid[])`,
    [fixtureIds],
  );
  // Phiên đã kết thúc: khách đúng 3 câu, Minh đúng 2 câu.
  await db.query(
    `insert into live_answers (participant_id, question_index, choice, correct, points) values
     ($1, 0, 0, true, 100), ($1, 1, 1, true, 100), ($1, 2, 3, true, 100), ($1, 3, 1, false, 0),
     ($2, 0, 0, true, 100), ($2, 1, 0, false, 0), ($2, 2, 3, true, 100)`,
    [PARTICIPANTS.endedGuest.id, PARTICIPANTS.endedMinh.id],
  );
}
