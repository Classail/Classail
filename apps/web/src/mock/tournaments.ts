/**
 * DỮ LIỆU MẪU CHO KHUNG GIAO DIỆN GIẢI ĐẤU (F61, BRD v1.0 BR-31, RB-111 đến RB-113).
 *
 * API giải đấu chưa có phạm vi tổ chức, lớp (khung API cũ trả 501), nên các màn `screens/tournaments/*` tạm đọc dữ
 * liệu ở đây. Màn chỉ hiện khi bật `NEXT_PUBLIC_TOURNAMENTS=on` (lib/features.ts), không chạy ở bản phát hành. Khi API
 * xong thì xoá tệp này và đọc qua `@aquora/web-core/api`; kiểu dữ liệu thật ở `libs/shared/contracts`.
 *
 * Dữ liệu chỉ dùng HCMUS (mã môn CSC…), tên người là tên giả.
 */
import type {
  TournamentRoundKind,
  TournamentRoundStatus,
  TournamentStatus,
} from '@aquora/contracts';

/** Phạm vi của giải (RB-111): cả tổ chức, hoặc một lớp trong tổ chức. Không có giải công khai. */
export type SampleScope =
  | { kind: 'org'; id: 'org'; name: string }
  | { kind: 'class'; id: string; name: string; code: string; section: string };

export interface SampleRound {
  kind: TournamentRoundKind;
  status: TournamentRoundStatus;
  quizTitle: string;
  /** Mã môn của quiz, hiện ở dòng phụ (DESIGN.md §9). */
  courseCode: string;
  /** Số người giữ lại sau vòng (RB-113); null: không loại. */
  keepTopN: number | null;
}

export interface SampleStanding {
  name: string;
  /** Điểm từng vòng đã kết thúc, theo thứ tự vòng. */
  rounds: number[];
  eliminatedAfterRound: number | null;
  /** Dòng của người đang xem (giao diện Người học). */
  isMe?: boolean;
}

export interface SampleTournament {
  id: string;
  name: string;
  description: string;
  status: TournamentStatus;
  scope: SampleScope;
  /** Người tạo: quản trị tổ chức (giải cấp tổ chức) hoặc giảng viên phụ trách lớp (giải cấp lớp). */
  createdBy: string;
  /** Người dẫn giải: thêm vòng, mở và chốt vòng (RB-112). Giải cấp lớp: chính giảng viên lớp. */
  hosts: string[];
  /** Mã giải 6 ký tự (RB-111). */
  code: string;
  playerCount: number;
  rounds: SampleRound[];
  standings: SampleStanding[];
  /** Người học đang xem đã vào giải chưa. */
  joined: boolean;
  createdAt: string;
}

/**
 * Người đang xem theo giao diện: giảng viên phụ trách hai lớp mẫu và dẫn giải Olympic; người học là sinh viên của
 * tổ chức. Quản trị tổ chức không có tên trong giải (không chơi, RB-43).
 */
export const SAMPLE_VIEWER = {
  teacher: 'Trần Minh Khoa',
  learner: 'Nguyễn Thảo Vy',
};

export const SAMPLE_ORG: SampleScope = {
  kind: 'org',
  id: 'org',
  name: 'Trường ĐH Khoa học Tự nhiên, ĐHQG-HCM',
};

export const SAMPLE_CLASSES: Extract<SampleScope, { kind: 'class' }>[] = [
  {
    kind: 'class',
    id: 'cls-csc10001',
    name: 'Nhập môn lập trình',
    code: 'CSC10001',
    section: '23CLC01',
  },
  {
    kind: 'class',
    id: 'cls-csc10003',
    name: 'Kỹ thuật lập trình',
    code: 'CSC10003',
    section: '23CLC02',
  },
];

/** Giảng viên trong tổ chức, để quản trị tổ chức chọn người dẫn giải cấp tổ chức. */
export const SAMPLE_TEACHERS = [
  'Trần Minh Khoa',
  'Lê Thu Hà',
  'Võ Đức Anh',
  'Phan Ngọc Trâm',
];

/** Quiz đã xuất bản của giảng viên đang xem, để thêm vòng (RB-112). */
export const SAMPLE_QUIZZES = [
  { id: 'q-pointer', title: 'Con trỏ và mảng động', courseCode: 'CSC10001' },
  { id: 'q-recursion', title: 'Đệ quy', courseCode: 'CSC10001' },
  { id: 'q-struct', title: 'Cấu trúc và tệp', courseCode: 'CSC10003' },
  { id: 'q-sort', title: 'Sắp xếp và tìm kiếm', courseCode: 'CSC10003' },
];

const [csc10001, csc10003] = SAMPLE_CLASSES;

export const SAMPLE_TOURNAMENTS: SampleTournament[] = [
  {
    id: 't-olympic',
    name: 'Olympic Tin học cấp khoa 2026',
    description:
      'Ba vòng, mở cho mọi sinh viên và giảng viên của trường. Sau vòng 1 giữ 8 người cao điểm nhất.',
    status: 'RUNNING',
    scope: SAMPLE_ORG,
    createdBy: 'Quản trị tổ chức',
    hosts: ['Trần Minh Khoa', 'Lê Thu Hà'],
    code: 'K7QX4M',
    playerCount: 12,
    createdAt: '2026-12-08T02:00:00.000Z',
    joined: true,
    rounds: [
      {
        kind: 'LIVE',
        status: 'ENDED',
        quizTitle: 'Con trỏ và mảng động',
        courseCode: 'CSC10001',
        keepTopN: 8,
      },
      {
        kind: 'ASSIGNMENT',
        status: 'RUNNING',
        quizTitle: 'Cấu trúc và tệp',
        courseCode: 'CSC10003',
        keepTopN: null,
      },
      {
        kind: 'LIVE',
        status: 'PENDING',
        quizTitle: 'Sắp xếp và tìm kiếm',
        courseCode: 'CSC10003',
        keepTopN: null,
      },
    ],
    standings: [
      { name: 'Huỳnh Gia Bảo', rounds: [940], eliminatedAfterRound: null },
      { name: 'Đặng Minh Châu', rounds: [910], eliminatedAfterRound: null },
      { name: 'Ngô Thanh Tùng', rounds: [910], eliminatedAfterRound: null },
      { name: 'Lý Khánh Linh', rounds: [870], eliminatedAfterRound: null },
      {
        name: 'Nguyễn Thảo Vy',
        rounds: [820],
        eliminatedAfterRound: null,
        isMe: true,
      },
      { name: 'Bùi Quang Huy', rounds: [790], eliminatedAfterRound: null },
      { name: 'Tạ Ngọc Mai', rounds: [760], eliminatedAfterRound: null },
      { name: 'Châu Đức Thịnh', rounds: [700], eliminatedAfterRound: null },
      { name: 'Mai Phương Anh', rounds: [650], eliminatedAfterRound: 1 },
      { name: 'Hồ Tấn Phát', rounds: [600], eliminatedAfterRound: 1 },
      { name: 'Trịnh Bảo Ngọc', rounds: [480], eliminatedAfterRound: 1 },
      { name: 'Dương Hoàng Long', rounds: [0], eliminatedAfterRound: 1 },
    ],
  },
  {
    id: 't-pointer',
    name: 'Thử thách con trỏ',
    description:
      'Hai vòng ôn tập trước kiểm tra giữa kỳ. Kết quả không vào bảng điểm lớp.',
    status: 'REGISTRATION',
    scope: csc10001,
    createdBy: 'Trần Minh Khoa',
    hosts: ['Trần Minh Khoa'],
    code: 'P3HN8R',
    playerCount: 18,
    createdAt: '2026-12-12T09:30:00.000Z',
    joined: false,
    rounds: [
      {
        kind: 'LIVE',
        status: 'PENDING',
        quizTitle: 'Con trỏ và mảng động',
        courseCode: 'CSC10001',
        keepTopN: null,
      },
      {
        kind: 'ASSIGNMENT',
        status: 'PENDING',
        quizTitle: 'Đệ quy',
        courseCode: 'CSC10001',
        keepTopN: null,
      },
    ],
    standings: [],
  },
  {
    id: 't-golden-bell',
    name: 'Rung chuông vàng Tuần sinh hoạt công dân',
    description:
      'Một vòng live trong hội trường I, mọi sinh viên năm nhất của trường cùng tham gia.',
    status: 'REGISTRATION',
    scope: SAMPLE_ORG,
    createdBy: 'Quản trị tổ chức',
    hosts: ['Phan Ngọc Trâm'],
    code: 'GB5TW2',
    playerCount: 64,
    createdAt: '2026-12-11T01:00:00.000Z',
    joined: false,
    rounds: [],
    standings: [],
  },
  {
    id: 't-midterm',
    name: 'Ôn tập giữa kỳ',
    description: 'Ba vòng bài tự làm, giữ 6 người sau vòng 2.',
    status: 'ENDED',
    scope: csc10003,
    createdBy: 'Trần Minh Khoa',
    hosts: ['Trần Minh Khoa'],
    code: 'M2DK9S',
    playerCount: 9,
    createdAt: '2026-11-20T03:00:00.000Z',
    joined: true,
    rounds: [
      {
        kind: 'ASSIGNMENT',
        status: 'ENDED',
        quizTitle: 'Cấu trúc và tệp',
        courseCode: 'CSC10003',
        keepTopN: null,
      },
      {
        kind: 'ASSIGNMENT',
        status: 'ENDED',
        quizTitle: 'Sắp xếp và tìm kiếm',
        courseCode: 'CSC10003',
        keepTopN: 6,
      },
      {
        kind: 'LIVE',
        status: 'ENDED',
        quizTitle: 'Đệ quy',
        courseCode: 'CSC10001',
        keepTopN: null,
      },
    ],
    standings: [
      {
        name: 'Nguyễn Thảo Vy',
        rounds: [900, 800, 860],
        eliminatedAfterRound: null,
        isMe: true,
      },
      {
        name: 'Phạm Hải Đăng',
        rounds: [800, 900, 780],
        eliminatedAfterRound: null,
      },
      {
        name: 'Lâm Tú Uyên',
        rounds: [700, 800, 820],
        eliminatedAfterRound: null,
      },
      {
        name: 'Kiều Anh Khoa',
        rounds: [800, 700, 600],
        eliminatedAfterRound: null,
      },
      {
        name: 'Vũ Minh Nhật',
        rounds: [600, 700, 640],
        eliminatedAfterRound: null,
      },
      {
        name: 'Đoàn Bích Ngân',
        rounds: [700, 500, 520],
        eliminatedAfterRound: null,
      },
      { name: 'Tôn Thất Hưng', rounds: [500, 600, 0], eliminatedAfterRound: 2 },
      { name: 'La Gia Hân', rounds: [400, 500, 0], eliminatedAfterRound: 2 },
      {
        name: 'Quách Đình Phú',
        rounds: [300, 400, 0],
        eliminatedAfterRound: 2,
      },
    ],
  },
];

export const findSampleTournament = (id: string) =>
  SAMPLE_TOURNAMENTS.find((t) => t.id === id);

export const findSampleByCode = (code: string) =>
  SAMPLE_TOURNAMENTS.find(
    (t) => t.code === code.trim().toUpperCase() && t.status !== 'ENDED',
  );
