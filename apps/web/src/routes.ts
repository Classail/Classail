import type { Mode } from '@classail/contracts';

/**
 * Các mục của hộp Cài đặt. Thêm `?settings=<mục>` vào bất kỳ đường dẫn nào để mở hộp ở mục đó;
 * `/account` cũ chuyển hướng sang `/?settings=account` (next.config.js).
 */
export const SETTINGS_PARAM = 'settings';
export const SETTINGS_SECTIONS = [
  'account',
  'plan',
  'lms',
  'appearance',
  'language',
  'privacy',
] as const;
export type SettingsSection = (typeof SETTINGS_SECTIONS)[number];
export const isSettingsSection = (v: string): v is SettingsSection =>
  (SETTINGS_SECTIONS as readonly string[]).includes(v);

/**
 * Đường dẫn dùng chung. Mọi liên kết trong app đi qua đây để không lệch giữa các màn hình.
 * URL viết bằng tiếng Anh; mã màn hình (C-01, T-05, …) theo docs/design/02 §4.
 */
export const P = {
  // Chung
  enter: '/', // C-01 Trang vào
  login: (returnTo?: string) =>
    returnTo ? `/login?returnTo=${encodeURIComponent(returnTo)}` : '/login', // C-04
  register: '/register', // C-02
  ltiLaunch: '/lti/launch',
  /** Đăng ký rồi xác minh email xong thì về `returnTo` (Chơi quiz công khai, RB-129). */
  registerFor: (returnTo: string) =>
    `/register?returnTo=${encodeURIComponent(returnTo)}`,
  verifyEmail: (email?: string, returnTo?: string) => {
    const query = new URLSearchParams();
    if (email) query.set('email', email);
    if (returnTo) query.set('returnTo', returnTo);
    const search = query.toString();
    return search ? `/verify-email?${search}` : '/verify-email';
  }, // C-03
  forgot: '/forgot-password', // C-05 (yêu cầu)
  reset: '/reset-password', // C-05 (đặt mật khẩu mới)
  forbidden: '/forbidden', // C-06
  forbiddenRole: '/forbidden?type=role', // C-06: trang thuộc giao diện khác
  forbiddenOrg: '/forbidden?type=org', // C-06: trang chỉ có trong tổ chức (giải đấu)
  // C-06: trang cần vai trò `need` trong tổ chức. Người đã ở trong tổ chức thấy "cần vai trò …";
  // người chưa thuộc tổ chức nào thấy như forbiddenOrg.
  forbiddenNeed: (need: Mode) => `/forbidden?type=org&need=${need}`,
  forbiddenClass: '/forbidden?type=class', // C-06: Giảng viên mở lớp của giảng viên khác
  forbiddenGeneric: '/forbidden?type=generic', // C-06: nội dung thuộc người khác
  // C-07 Cài đặt là hộp thoại, không phải trang: liên kết này mở trang vào kèm hộp Cài đặt ở mục cho trước.
  settings: (section: SettingsSection = 'account') =>
    `/?${SETTINGS_PARAM}=${section}`,
  notifications: '/notifications', // N-01
  help: (group?: 'teacher' | 'learner' | 'account') =>
    group ? `/help?for=${group}` : '/help', // Trợ giúp (F24)
  email: (id: 'invitation' | 'activation' | 'verify' | 'reset') =>
    `/emails/${id}`, // E-01..E-04

  // Quiz công khai (ai cũng xem và tự chơi)
  explore: '/explore',
  /** Cộng đồng lọc sẵn theo từ khoá (ô tìm ở trang vào); từ khoá trống thì như `explore`. */
  exploreSearch: (q: string) =>
    q ? `/explore?${new URLSearchParams({ q })}` : '/explore',
  /** Trang tự chơi theo slug của quiz (RB-152); id vẫn mở được, trang tự đổi địa chỉ sang slug. */
  practice: (slugOrId: string) => `/practice/${slugOrId}`,
  /** Mở phòng live từ quiz công khai rồi vào sảnh chờ (BR-42, RB-129); cần đăng nhập, là returnTo sau Đăng nhập, Đăng ký. */
  playQuiz: (quizId: string) => `/play/${quizId}`,

  // Quiz và Hoạt động: mọi tài khoản thường (Giảng viên, Người học, tài khoản cá nhân) đều soạn quiz và mở live,
  // nên không nằm dưới /teacher. Đường dẫn /teacher/quizzes, /teacher/activities cũ chuyển hướng ở next.config.js.
  quizzes: '/quizzes', // NH-16: Quiz, tab Của tôi
  quizLibrary: '/quizzes?tab=library', // NH-15: Quiz, tab Thư viện (quiz công khai)
  quizEdit: (id: string) => `/quizzes/${id}`, // T-02
  quizPublish: (id: string) => `/quizzes/${id}/publish`, // T-03
  quizHost: (id: string) => `/quizzes/${id}/host`, // T-04
  /** T-04 mở sẵn cho một nhóm: giao bài hay live. */
  quizHostFor: (id: string, mode: 'assign' | 'live', classId: string) =>
    `/quizzes/${id}/host?mode=${mode}&class=${classId}`,
  quizImportFormat: '/quizzes/import-format', // Mẫu định dạng tệp nhập câu hỏi (F9), mở từ hộp nhập
  activities: '/activities', // T-10
  report: (id: string) => `/activities/${id}/report`, // T-09 (live_* hoặc asg_*)

  // Nhóm (BRD mục 7.12): một trang nhóm cho mọi vai trò (RB-149). Địa chỉ cũ dưới /teacher/classes và /learn/classes
  // chuyển hướng về đây (next.config.js).
  groups: '/groups', // NH-07
  groupNew: '/groups/new', // NH-08
  /** Trang một nhóm, tab hiện theo vai trò (NH-10 đến NH-13); `tab` không hợp với vai trò thì mở tab đầu. */
  group: (id: string, tab?: 'members' | 'grades' | 'settings') =>
    tab ? `/groups/${id}?tab=${tab}` : `/groups/${id}`,
  classLearner: (classId: string, accountId: string) =>
    `/groups/${classId}/learners/${accountId}`, // T-13
  paperExams: (classId: string) => `/groups/${classId}/paper-exams`, // F21: bài kiểm tra giấy của lớp
  essayExams: (classId: string) => `/groups/${classId}/essay-exams`, // F28: bài tự luận của lớp
  classTools: (classId: string) => `/groups/${classId}/tools`, // F49: chọn người, chia nhóm

  // Giáo viên trong tổ chức
  assignment: (id: string) => `/teacher/assignments/${id}`, // T-08
  subjects: '/teacher/subjects', // F10
  subjectDetail: (id: string) => `/teacher/subjects/${id}`,
  paperExam: (id: string) => `/teacher/paper-exams/${id}`, // F21: tạo bài, mã đề, in đề và phiếu
  paperScan: (id: string) => `/teacher/paper-exams/${id}/scan`, // F27: quét phiếu bằng camera, tải ảnh và PDF
  paperSheet: (id: string) => `/teacher/paper-sheets/${id}`, // F22: xem lại một phiếu
  essayExam: (id: string) => `/teacher/essay-exams/${id}`, // F28: soạn câu và rubric
  essayReview: (id: string) => `/teacher/essay-exams/${id}/review`, // F30: bài làm, trang chờ, công bố
  essayScript: (id: string) => `/teacher/essay-scripts/${id}`, // F30: duyệt một bài làm
  games: '/teacher/games', // F42, F43: trò chơi lớp học
  gameEdit: (id: string) => `/teacher/games/${id}`, // F42, F43: soạn trò chơi
  gamePlay: (id: string) => `/teacher/games/${id}/play`, // F42, F43: trình chiếu
  examRooms: '/teacher/exam-rooms', // F45: phòng thi (sơ đồ phòng, buổi thi)
  examRoom: (id: string) => `/teacher/exam-rooms/${id}`, // F45: vẽ sơ đồ phòng
  examSeating: (id: string) => `/teacher/exam-seatings/${id}`, // F45 đến F47: buổi thi
  examClock: '/teacher/exam-clock', // F48: đồng hồ phòng thi trình chiếu

  // Giải đấu trong tổ chức, lớp (F61, BR-31): mọi thành viên tổ chức, ẩn sau cờ FEATURES.tournaments.
  // `scope` lọc danh sách theo phạm vi: `org` hoặc id lớp.
  tournaments: (scope?: string) =>
    scope ? `/tournaments?scope=${encodeURIComponent(scope)}` : '/tournaments',
  tournamentNew: (scope?: string) =>
    scope
      ? `/tournaments/new?scope=${encodeURIComponent(scope)}`
      : '/tournaments/new',
  tournamentJoin: (code?: string) =>
    code ? `/tournaments/join?code=${code}` : '/tournaments/join',
  tournament: (id: string) => `/tournaments/${id}`,

  // Host live (T-05 → T-07 theo trạng thái phiên)
  host: (sid: string, tournamentId?: string) =>
    tournamentId
      ? `/host/${sid}?tournamentId=${encodeURIComponent(tournamentId)}`
      : `/host/${sid}`,

  // Khách live (G-01 → G-07) và live lớp (S-10)
  joinRoom: (pin?: string, name?: string, tournamentId?: string) => {
    if (!pin) return '/join';
    const q = new URLSearchParams({ pin });
    if (name) q.set('name', name);
    if (tournamentId) q.set('tournamentId', tournamentId);
    return `/join?${q.toString()}`;
  }, // G-01; name: tên điền sẵn khi chủ phòng tham gia trên thiết bị này (RB-130)
  room: (sid: string, tournamentId?: string) =>
    tournamentId
      ? `/room/${sid}?tournamentId=${encodeURIComponent(tournamentId)}`
      : `/room/${sid}`, // G-02 → G-06
  roomClosed: (reason?: 'not_found' | 'started' | 'ended') =>
    `/room-unavailable${reason ? `?reason=${reason}` : ''}`, // G-07
  classLive: '/learn/live', // S-10

  // Người học
  myAssignments: '/learn', // Bài được giao của mọi nhóm (S-01 cũ)
  joinClass: (code?: string) =>
    code ? `/learn/join-class?code=${code}` : '/learn/join-class', // S-02
  attempt: (aid: string, tournamentId?: string) =>
    tournamentId
      ? `/learn/assignments/${aid}?tournamentId=${encodeURIComponent(tournamentId)}`
      : `/learn/assignments/${aid}`, // S-03
  attemptDo: (aid: string, tournamentId?: string) =>
    tournamentId
      ? `/learn/assignments/${aid}/attempt?tournamentId=${encodeURIComponent(tournamentId)}`
      : `/learn/assignments/${aid}/attempt`, // S-04, S-05, S-08
  attemptResult: (aid: string, tournamentId?: string) =>
    tournamentId
      ? `/learn/assignments/${aid}/result?tournamentId=${encodeURIComponent(tournamentId)}`
      : `/learn/assignments/${aid}/result`, // S-06, S-07
  myGrades: '/learn/grades', // S-12 Điểm của tôi
  history: '/learn/history', // S-09
  myEssayResult: (examId: string) => `/learn/essay-exams/${examId}`, // F30: điểm, nhận xét bài tự luận

  // Quản trị tổ chức
  orgCreate: '/org/new', // A-01
  orgMembers: '/org/members', // A-02
  orgInvite: '/org/invite', // A-03
  invitation: (memberId: string) => `/invitations/${memberId}`, // I-01
  activate: (token: string) => `/activate/${token}`, // I-02
} as const;

/**
 * Trang đầu của từng giao diện, dùng ở mục đổi giao diện của thanh bên cũ và nút Vào làm việc của tài khoản quản trị tổ
 * chức. Trang mặc định sau đăng nhập và các nút "Về Trang chủ" là P.enter.
 */
export const homeFor = (mode: Mode) =>
  mode === 'admin'
    ? P.orgMembers
    : mode === 'learner'
      ? P.myAssignments
      : P.quizzes;

export const BASE_URL =
  typeof window !== 'undefined'
    ? window.location.origin
    : 'https://classail.live';
