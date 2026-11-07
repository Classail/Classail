import { avatarFor } from '../ui/Character';
import type {
  Account,
  AppNotification,
  Assignment,
  Attempt,
  Classroom,
  Id,
  LiveSession,
  Org,
  OrgMember,
  Participant,
  Question,
  Quiz,
} from './types';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

export type Db = {
  accounts: Account[];
  orgs: Org[];
  members: OrgMember[];
  quizzes: Quiz[];
  classes: Classroom[];
  assignments: Assignment[];
  lives: LiveSession[];
  notifications: AppNotification[];
};

/** Bộ sinh số giả ngẫu nhiên có hạt giống để dữ liệu mẫu luôn giống nhau. */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function q(
  n: string,
  text: string,
  right: string,
  wrong: [string, string, string],
  pos: number,
): Question {
  const options = [...wrong] as string[];
  options.splice(pos, 0, right);
  return {
    id: `q_${n}`,
    text,
    options: options as Question['options'],
    correct: pos,
  };
}

const AVL: Question[] = [
  q(
    'avl1',
    'Trong cây AVL, hệ số cân bằng của một nút được tính bằng…',
    'Chiều cao cây con trái trừ chiều cao cây con phải',
    [
      'Số nút cây con trái cộng số nút cây con phải',
      'Chiều cao cây con phải cộng 1',
      'Số lá của cây con trái',
    ],
    0,
  ),
  q(
    'avl2',
    'Cây AVL cho phép hệ số cân bằng của mọi nút nhận các giá trị nào?',
    '-1, 0 và 1',
    ['0, 1 và 2', 'Từ -2 đến 2', 'Chỉ 0'],
    2,
  ),
  q(
    'avl3',
    'Phép quay nào dùng khi mất cân bằng kiểu Left-Left?',
    'Quay phải tại nút mất cân bằng',
    [
      'Quay trái tại nút mất cân bằng',
      'Quay trái rồi quay phải',
      'Quay phải rồi quay trái',
    ],
    1,
  ),
  q(
    'avl4',
    'Chèn một khoá vào cây AVL có n nút tốn thời gian trong trường hợp xấu nhất là…',
    'O(log n)',
    ['O(n)', 'O(1)', 'O(n log n)'],
    3,
  ),
  q(
    'avl5',
    'Phép quay kép Left-Right gồm các bước nào?',
    'Quay trái nút con trái, rồi quay phải nút mất cân bằng',
    [
      'Quay phải hai lần liên tiếp',
      'Quay trái hai lần liên tiếp',
      'Chỉ đổi vị trí hai nút con',
    ],
    0,
  ),
  q(
    'avl6',
    'Chiều cao tối đa của cây AVL có n nút xấp xỉ…',
    '1,44 · log₂ n',
    ['n', 'n / 2', 'log₂ log₂ n'],
    2,
  ),
  q(
    'avl7',
    'Cây đỏ-đen khác cây AVL ở điểm nào?',
    'Cân bằng lỏng hơn nên ít phép quay hơn khi chèn và xoá',
    [
      'Không bao giờ dùng phép quay',
      'Chỉ lưu khoá ở các nút lá',
      'Luôn là cây nhị phân hoàn chỉnh',
    ],
    1,
  ),
  q(
    'avl8',
    'Sau khi xoá một nút trong cây AVL, ta cần…',
    'Kiểm tra và cân bằng lại các nút trên đường đi lên gốc',
    ['Không cần làm gì thêm', 'Chỉ kiểm tra nút gốc', 'Xây lại toàn bộ cây'],
    3,
  ),
  q(
    'avl9',
    'Duyệt cây tìm kiếm nhị phân theo thứ tự giữa (in-order) cho dãy khoá…',
    'Tăng dần',
    ['Giảm dần', 'Theo từng mức', 'Ngẫu nhiên'],
    0,
  ),
  q(
    'avl10',
    'Cây AVL rỗng có chiều cao quy ước là bao nhiêu?',
    '0 hoặc -1, tuỳ quy ước được dùng nhất quán',
    ['Luôn bằng 1', 'Bằng số nút', 'Không có quy ước'],
    2,
  ),
];

const HASH: Question[] = [
  q(
    'h1',
    'Hàm băm h(k) = k mod 7. Khoá 15 được băm vào ô nào?',
    'Ô 1',
    ['Ô 0', 'Ô 2', 'Ô 8'],
    0,
  ),
  q(
    'h2',
    'Va chạm trong bảng băm là khi…',
    'Hai khoá khác nhau cho cùng một chỉ số',
    [
      'Bảng đã đầy hoàn toàn',
      'Hàm băm trả về số âm',
      'Một khoá bị xoá hai lần',
    ],
    1,
  ),
  q(
    'h3',
    'Phương pháp nào xử lý va chạm bằng danh sách liên kết ở mỗi ô?',
    'Nối chuỗi (chaining)',
    ['Dò tuyến tính', 'Băm kép', 'Dò bậc hai'],
    2,
  ),
  q(
    'h4',
    'Hệ số tải (load factor) của bảng băm bằng…',
    'Số phần tử chia số ô của bảng',
    ['Số ô chia số phần tử', 'Số va chạm chia số ô', 'Số ô trống cộng 1'],
    0,
  ),
  q(
    'h5',
    'Dò tuyến tính có nhược điểm chính là…',
    'Dễ tạo chuỗi dài các ô liên tiếp bị chiếm (clustering)',
    [
      'Tốn thêm bộ nhớ cho con trỏ',
      'Không xoá được phần tử',
      'Không dùng được với số nguyên',
    ],
    3,
  ),
  q(
    'h6',
    'Độ phức tạp trung bình của tra cứu trong bảng băm tốt là…',
    'O(1)',
    ['O(log n)', 'O(n)', 'O(n²)'],
    1,
  ),
  q(
    'h7',
    'Khi hệ số tải vượt ngưỡng, bảng băm thường…',
    'Tăng kích thước và băm lại toàn bộ phần tử (rehash)',
    [
      'Xoá các phần tử cũ nhất',
      'Chuyển sang cây nhị phân',
      'Khoá không cho thêm',
    ],
    0,
  ),
  q(
    'h8',
    'Chọn kích thước bảng là số nguyên tố thường nhằm…',
    'Phân bố khoá đều hơn, giảm va chạm',
    ['Tăng tốc phép cộng', 'Tiết kiệm bộ nhớ', 'Để bảng luôn đầy'],
    2,
  ),
];

const CPP: Question[] = [
  q(
    'c1',
    'Từ khoá nào khai báo hằng số trong C++?',
    'const',
    ['final', 'static', 'let'],
    0,
  ),
  q(
    'c2',
    'Toán tử nào truy cập thành viên qua con trỏ đối tượng?',
    '->',
    ['.', '::', '&&'],
    1,
  ),
  q(
    'c3',
    'Kết quả của 7 / 2 với hai số nguyên trong C++ là…',
    '3',
    ['3,5', '4', '2'],
    3,
  ),
  q(
    'c4',
    'Cấu trúc nào lưu cặp khoá-giá trị đã sắp xếp theo khoá?',
    'std::map',
    ['std::vector', 'std::stack', 'std::array'],
    0,
  ),
  q(
    'c5',
    'Con trỏ null trong C++ hiện đại viết là…',
    'nullptr',
    ['NULL_PTR', 'nil', 'void'],
    2,
  ),
  q(
    'c6',
    'Hàm huỷ (destructor) được gọi khi…',
    'Đối tượng hết vòng đời',
    ['Đối tượng được tạo', 'Chương trình biên dịch', 'Hàm main bắt đầu'],
    1,
  ),
];

// Quiz công khai của các giảng viên khác (trang chủ, tự chơi).
const INTRO: Question[] = [
  q(
    'i1',
    'Vòng lặp nào luôn chạy thân ít nhất một lần?',
    'do…while',
    ['for', 'while', 'for-each'],
    2,
  ),
  q(
    'i2',
    'Biến khai báo trong một hàm có phạm vi là…',
    'Cục bộ trong hàm đó',
    ['Toàn chương trình', 'Toàn tệp', 'Chỉ trong vòng lặp gần nhất'],
    0,
  ),
  q('i3', 'Kết quả của 10 % 3 là…', '1', ['3', '0', '3,33'], 1),
  q(
    'i4',
    'Câu lệnh nào thoát ngay khỏi vòng lặp hiện tại?',
    'break',
    ['continue', 'return 0', 'exit loop'],
    3,
  ),
  q(
    'i5',
    'Kiểu dữ liệu phù hợp để lưu điểm trung bình 8,25 là…',
    'double',
    ['int', 'char', 'bool'],
    0,
  ),
];

const NET: Question[] = [
  q('n1', 'Mô hình OSI có bao nhiêu tầng?', '7', ['4', '5', '6'], 3),
  q(
    'n2',
    'Giao thức nào thuộc tầng giao vận?',
    'TCP',
    ['IP', 'HTTP', 'Ethernet'],
    0,
  ),
  q('n3', 'Địa chỉ IPv4 dài bao nhiêu bit?', '32', ['16', '48', '128'], 1),
  q(
    'n4',
    'DNS dùng để làm gì?',
    'Phân giải tên miền thành địa chỉ IP',
    ['Cấp địa chỉ IP động', 'Mã hoá dữ liệu', 'Định tuyến gói tin'],
    0,
  ),
  q('n5', 'Cổng mặc định của HTTPS là…', '443', ['80', '21', '8080'], 2),
];

const DISCRETE: Question[] = [
  q(
    'd1',
    'Mệnh đề p → q sai khi nào?',
    'p đúng và q sai',
    ['p sai và q đúng', 'Cả hai đều sai', 'Cả hai đều đúng'],
    1,
  ),
  q(
    'd2',
    'Phủ định của "mọi x đều thoả P(x)" là…',
    'Tồn tại x không thoả P(x)',
    [
      'Mọi x không thoả P(x)',
      'Không tồn tại x thoả P(x)',
      'Tồn tại x thoả P(x)',
    ],
    0,
  ),
  q('d3', 'Số tập con của một tập có 4 phần tử là…', '16', ['8', '4', '24'], 2),
  q('d4', 'Có bao nhiêu cách xếp 3 người vào 3 ghế?', '6', ['3', '9', '27'], 0),
];

const GRAPH: Question[] = [
  q(
    'g1',
    'BFS dùng cấu trúc dữ liệu nào để duyệt?',
    'Hàng đợi (queue)',
    ['Ngăn xếp (stack)', 'Cây AVL', 'Bảng băm'],
    0,
  ),
  {
    id: 'q_g2',
    text: 'DFS có thể cài đặt đệ quy hoặc bằng…',
    options: ['Ngăn xếp', 'Hàng đợi', '', 'Heap'],
    correct: 0,
  },
  {
    id: 'q_g3',
    text: '',
    options: ['Đồ thị có hướng', 'Đồ thị vô hướng', 'Cây', 'Rừng'],
    correct: null,
  },
  {
    id: 'q_g4',
    text: 'Độ phức tạp của BFS trên đồ thị G(V, E) là…',
    options: ['O(V + E)', 'O(V · E)', 'O(V²)', 'O(E log V)'],
    correct: null,
  },
];

const STUDENT_NAMES = [
  'Trần Minh',
  'Lê Thu Trang',
  'Phạm Quang Huy',
  'Nguyễn Hoàng Anh',
  'Vũ Mai Linh',
  'Đỗ Đức Mạnh',
  'Hoàng Lan Chi',
  'Bùi Tuấn Kiệt',
  'Minh Anh',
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
  'Lương Bích Phương',
  'Đinh Công Thành',
  'Võ Thuỳ Dương',
  'Kiều Đức Anh',
  'Châu Thanh Hà',
  'Quách Gia Bảo',
  'Tô Hồng Nhung',
  'La Minh Triết',
  'Âu Khánh Linh',
];

function slug(name: string) {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z\s]/g, '')
    .trim()
    .split(/\s+/);
}
function emailOf(name: string) {
  const p = slug(name);
  const last = p[p.length - 1];
  const init = p
    .slice(0, -1)
    .map((x) => x[0])
    .join('');
  return `${last}.${init || 'x'}@hcmus.edu.vn`;
}
function initialsOf(name: string) {
  const p = name.trim().split(/\s+/);
  return (
    p.length > 1 ? p[0][0] + p[p.length - 1][0] : p[0].slice(0, 2)
  ).toUpperCase();
}

export function createSeed(now = Date.now()): Db {
  const rand = rng(20261104);

  const orgs: Org[] = [
    {
      id: 'org_hcmus',
      name: 'Trường Đại học Khoa học Tự nhiên, ĐHQG TP.HCM',
      domain: 'hcmus.edu.vn',
      plan: 'enterprise',
      maxMembers: 200,
    },
    {
      id: 'org_csc',
      name: 'Trung tâm Tin học, Trường ĐH Khoa học Tự nhiên',
      domain: 'csc.hcmus.edu.vn',
      plan: 'enterprise',
      maxMembers: 200,
    },
  ];

  const accounts: Account[] = [
    {
      id: 'acc_ha',
      name: 'Nguyễn Thu Hà',
      email: 'ha.nt@hcmus.edu.vn',
      initials: 'TH',
      memberships: [{ orgId: 'org_hcmus', role: 'teacher' }],
      activeOrgId: 'org_hcmus',
      emailVerified: true,
    },
    // Quản trị tổ chức là tài khoản riêng, không soạn quiz hay dạy lớp.
    {
      id: 'acc_admin',
      name: 'Lê Quang Vinh',
      email: 'vinh.lq@hcmus.edu.vn',
      initials: 'QV',
      memberships: [{ orgId: 'org_hcmus', role: 'admin' }],
      activeOrgId: 'org_hcmus',
      emailVerified: true,
    },
  ];
  // Giảng viên Trung tâm Tin học: tác giả quiz công khai, không thuộc trường chính.
  accounts.push({
    id: 'acc_yen',
    name: 'Lương Hải Yến',
    email: 'yen.lh@csc.hcmus.edu.vn',
    initials: 'HY',
    memberships: [{ orgId: 'org_csc', role: 'teacher' }],
    activeOrgId: 'org_csc',
    emailVerified: true,
  });
  STUDENT_NAMES.forEach((name, i) => {
    accounts.push({
      id: i === 0 ? 'acc_minh' : `acc_s${i}`,
      name,
      email: i === 0 ? 'minh.tran@hcmus.edu.vn' : emailOf(name),
      initials: initialsOf(name),
      memberships: [{ orgId: 'org_hcmus', role: 'learner' }],
      activeOrgId: 'org_hcmus',
      emailVerified: true,
    });
  });

  const members: OrgMember[] = [
    {
      id: 'mem_admin',
      orgId: 'org_hcmus',
      name: 'Lê Quang Vinh',
      email: 'vinh.lq@hcmus.edu.vn',
      role: 'admin',
      status: 'joined',
      invitedBy: 'Hệ thống',
      invitedAt: now - 60 * DAY,
      expiresAt: now - 53 * DAY,
      accountId: 'acc_admin',
    },
    {
      id: 'mem_ha',
      orgId: 'org_hcmus',
      name: 'Nguyễn Thu Hà',
      email: 'ha.nt@hcmus.edu.vn',
      role: 'teacher',
      status: 'joined',
      invitedBy: 'Lê Quang Vinh',
      invitedAt: now - 58 * DAY,
      expiresAt: now - 51 * DAY,
      accountId: 'acc_ha',
    },
    {
      id: 'mem_minh',
      orgId: 'org_hcmus',
      name: 'Trần Minh',
      email: 'minh.tran@hcmus.edu.vn',
      role: 'learner',
      status: 'joined',
      invitedBy: 'Lê Quang Vinh',
      invitedAt: now - 40 * DAY,
      expiresAt: now - 33 * DAY,
      accountId: 'acc_minh',
    },
    {
      id: 'mem_huy',
      orgId: 'org_hcmus',
      name: 'Phạm Quang Huy',
      email: 'huy.pq@hcmus.edu.vn',
      role: 'teacher',
      status: 'joined',
      invitedBy: 'Lê Quang Vinh',
      invitedAt: now - 38 * DAY,
      expiresAt: now - 31 * DAY,
      accountId: 'acc_s2',
    },
    {
      id: 'mem_trang',
      orgId: 'org_hcmus',
      name: 'Lê Thu Trang',
      email: 'trang.lt@hcmus.edu.vn',
      role: 'learner',
      status: 'pending',
      invitedBy: 'Lê Quang Vinh',
      invitedAt: now - 2 * DAY,
      expiresAt: now + 5 * DAY,
      accountId: 'acc_s1',
    },
    {
      id: 'mem_linh',
      orgId: 'org_hcmus',
      name: 'Vũ Mai Linh',
      email: 'linh.vm@hcmus.edu.vn',
      role: 'learner',
      status: 'inactive',
      invitedBy: 'Lê Quang Vinh',
      invitedAt: now - 3 * DAY,
      expiresAt: now + 4 * DAY,
      token: 'tk_linh',
    },
    {
      id: 'mem_kiet',
      orgId: 'org_hcmus',
      name: 'Bùi Tuấn Kiệt',
      email: 'kiet.bt@hcmus.edu.vn',
      role: 'teacher',
      status: 'declined',
      invitedBy: 'Lê Quang Vinh',
      invitedAt: now - 9 * DAY,
      expiresAt: now - 2 * DAY,
      accountId: 'acc_s7',
    },
    {
      id: 'mem_exp',
      orgId: 'org_hcmus',
      name: 'Đỗ Đức Mạnh',
      email: 'manh.dd@hcmus.edu.vn',
      role: 'learner',
      status: 'pending',
      invitedBy: 'Lê Quang Vinh',
      invitedAt: now - 12 * DAY,
      expiresAt: now - 5 * DAY,
      accountId: 'acc_s5',
    },
    // Lời mời từ tổ chức khác tới Trần Minh (TH1, hiện ở thông báo N-01).
    {
      id: 'mem_sm_minh',
      orgId: 'org_csc',
      name: 'Trần Minh',
      email: 'minh.tran@hcmus.edu.vn',
      role: 'teacher',
      status: 'pending',
      invitedBy: 'Lương Hải Yến',
      invitedAt: now - 3 * HOUR,
      expiresAt: now + 7 * DAY,
      accountId: 'acc_minh',
    },
    // Lời mời cho người chưa có tài khoản (TH2).
    {
      id: 'mem_sm_new',
      orgId: 'org_csc',
      name: 'Hoàng Gia Khánh',
      email: 'khanh.hg@csc.hcmus.edu.vn',
      role: 'teacher',
      status: 'inactive',
      invitedBy: 'Lương Hải Yến',
      invitedAt: now - 1 * DAY,
      expiresAt: now + 6 * DAY,
      token: 'tk_khanh',
    },
    {
      id: 'mem_sm_old',
      orgId: 'org_csc',
      name: 'Hoàng Gia Khánh',
      email: 'khanh.hg@csc.hcmus.edu.vn',
      role: 'teacher',
      status: 'inactive',
      invitedBy: 'Lương Hải Yến',
      invitedAt: now - 20 * DAY,
      expiresAt: now - 13 * DAY,
      token: 'tk_het_han',
    },
  ];

  const quizzes: Quiz[] = [
    {
      id: 'quiz_avl',
      ownerId: 'acc_ha',
      visibility: 'public',
      plays: 128,
      title: 'Cây AVL và cây đỏ-đen',
      description: 'Ôn tập cây tìm kiếm nhị phân cân bằng cho CSC10004.',
      status: 'published',
      updatedAt: now - 2 * HOUR,
      questions: AVL,
      runs: 4,
    },
    {
      id: 'quiz_hash',
      ownerId: 'acc_ha',
      visibility: 'public',
      plays: 64,
      title: 'Bảng băm và xử lý va chạm',
      description: 'Hàm băm, nối chuỗi, dò tuyến tính, hệ số tải.',
      status: 'published',
      updatedAt: now - 1 * DAY,
      questions: HASH,
      runs: 2,
    },
    {
      id: 'quiz_cpp',
      ownerId: 'acc_ha',
      visibility: 'private',
      plays: 0,
      title: 'Ôn tập C++ cơ bản',
      description: 'Kiểm tra nhanh đầu buổi.',
      status: 'published',
      updatedAt: now - 6 * DAY,
      questions: CPP,
      runs: 3,
    },
    {
      id: 'quiz_graph',
      ownerId: 'acc_ha',
      visibility: 'private',
      plays: 0,
      title: 'Đồ thị: BFS và DFS',
      description: 'Đang soạn dở, còn thiếu nội dung câu hỏi.',
      status: 'draft',
      updatedAt: now - 20 * MIN,
      questions: GRAPH,
      runs: 0,
    },
    {
      id: 'quiz_intro',
      ownerId: 'acc_s2',
      visibility: 'public',
      plays: 342,
      title: 'Nhập môn lập trình: biến và vòng lặp',
      description: 'Ôn nhanh CSC10001 trước giờ thực hành.',
      status: 'published',
      updatedAt: now - 3 * DAY,
      questions: INTRO,
      runs: 6,
    },
    {
      id: 'quiz_net',
      ownerId: 'acc_s2',
      visibility: 'public',
      plays: 97,
      title: 'Mạng máy tính: mô hình OSI và TCP/IP',
      description: 'Các tầng, giao thức và cổng thường gặp.',
      status: 'published',
      updatedAt: now - 9 * DAY,
      questions: NET,
      runs: 2,
    },
    {
      id: 'quiz_discrete',
      ownerId: 'acc_yen',
      visibility: 'public',
      plays: 211,
      title: 'Toán rời rạc: mệnh đề và đếm',
      description: 'Logic mệnh đề, lượng từ, tổ hợp cơ bản.',
      status: 'published',
      updatedAt: now - 5 * DAY,
      questions: DISCRETE,
      runs: 4,
    },
  ];

  const rosterAccounts = accounts.filter(
    (a) => a.id.startsWith('acc_s') || a.id === 'acc_minh',
  );
  const classes: Classroom[] = [
    {
      id: 'cls_n2',
      name: 'CSC10004 · Nhóm 2',
      code: 'K7M2QX',
      archived: false,
      ownerId: 'acc_ha',
      createdAt: now - 45 * DAY,
      members: rosterAccounts.slice(0, 28).map((a, i) => ({
        accountId: a.id,
        name: a.name,
        email: a.email,
        joinedAt: now - ((44 - i) * DAY) / 2,
      })),
    },
    {
      id: 'cls_n1',
      name: 'CSC10004 · Nhóm 1 (học kỳ trước)',
      code: 'P4TD9R',
      archived: true,
      ownerId: 'acc_ha',
      createdAt: now - 200 * DAY,
      members: rosterAccounts.slice(4, 16).map((a, i) => ({
        accountId: a.id,
        name: a.name,
        email: a.email,
        joinedAt: now - (190 - i) * DAY,
      })),
    },
    {
      id: 'cls_new',
      name: 'CSC10002 · Nhóm 1',
      code: 'W8N5HC',
      archived: false,
      ownerId: 'acc_ha',
      createdAt: now - 2 * DAY,
      members: [],
    },
  ];
  // Minh còn ở lớp học kỳ trước (đã lưu trữ) để màn "Lớp của tôi" có cả hai nhóm.
  classes[1].members.unshift({
    accountId: 'acc_minh',
    name: 'Trần Minh',
    email: 'minh.tran@hcmus.edu.vn',
    joinedAt: now - 190 * DAY,
  });

  const mkAttempt = (
    accountId: Id,
    status: Attempt['status'],
    total: number,
    index = 0,
  ): Attempt => {
    const answers: (number | null)[] = Array.from(
      { length: total },
      () => null,
    );
    if (status !== 'not_started') {
      const upto = status === 'in_progress' ? Math.min(index, total) : total;
      for (let i = 0; i < upto; i++) {
        answers[i] =
          rand() < 0.07 && status !== 'in_progress'
            ? null
            : Math.floor(rand() * 4);
      }
    }
    return {
      accountId,
      status,
      answers,
      index,
      savedAt: now - 10 * MIN,
      submittedAt:
        status === 'submitted' || status === 'auto_closed'
          ? now - 30 * MIN
          : undefined,
      version: 1,
    };
  };

  /** Làm bài với tỷ lệ đúng xấp xỉ rate dựa trên đáp án đúng của quiz. */
  const attemptFor = (
    accountId: Id,
    status: Attempt['status'],
    qs: Question[],
    rate: number,
    index = 0,
  ): Attempt => {
    const a = mkAttempt(accountId, status, qs.length, index);
    a.answers = a.answers.map((v, i) => {
      if (v === null) return null;
      const c = qs[i].correct ?? 0;
      return rand() < rate ? c : (c + 1 + Math.floor(rand() * 3)) % 4;
    });
    return a;
  };

  const roster = classes[0].members.map((m) => ({
    accountId: m.accountId,
    name: m.name,
  }));
  const mkAssignment = (
    id: Id,
    quiz: Quiz,
    status: 'open' | 'closed',
    createdAgo: number,
    dist: { submitted: number; progress: number },
    minh: Attempt['status'],
    minhIndex = 0,
  ): Assignment => {
    const attempts: Record<Id, Attempt> = {};
    roster.forEach((r, i) => {
      let st: Attempt['status'] = 'not_started';
      if (r.accountId === 'acc_minh') st = minh;
      else if (i < dist.submitted)
        st = status === 'closed' ? 'submitted' : 'submitted';
      else if (i < dist.submitted + dist.progress)
        st = status === 'closed' ? 'auto_closed' : 'in_progress';
      attempts[r.accountId] = attemptFor(
        r.accountId,
        st,
        quiz.questions,
        0.55 + rand() * 0.35,
        r.accountId === 'acc_minh'
          ? minhIndex
          : Math.floor(quiz.questions.length / 2),
      );
    });
    return {
      id,
      quizId: quiz.id,
      title: quiz.title,
      classId: 'cls_n2',
      className: 'CSC10004 · Nhóm 2',
      status,
      createdAt: now - createdAgo,
      closedAt: status === 'closed' ? now - createdAgo + 3 * DAY : undefined,
      ownerId: 'acc_ha',
      roster,
      attempts,
      questions: quiz.questions,
    };
  };
  const assignments: Assignment[] = [
    mkAssignment(
      'asg_avl',
      quizzes[0],
      'open',
      5 * HOUR,
      { submitted: 16, progress: 4 },
      'not_started',
    ),
    mkAssignment(
      'asg_hash',
      quizzes[1],
      'open',
      1 * DAY,
      { submitted: 20, progress: 3 },
      'in_progress',
      3,
    ),
    mkAssignment(
      'asg_cpp',
      quizzes[2],
      'open',
      2 * DAY,
      { submitted: 14, progress: 6 },
      'submitted',
    ),
    mkAssignment(
      'asg_done',
      quizzes[2],
      'closed',
      12 * DAY,
      { submitted: 22, progress: 3 },
      'submitted',
    ),
  ];

  const mkPeople = (names: string[], bot = true): Participant[] =>
    names.map((name, i) => ({
      id: `p_${slug(name).join('')}_${i}`,
      name,
      avatar: avatarFor(name),
      joinedAt: now - (names.length - i) * 20_000,
      bot,
    }));
  const lobbyNames = [
    'Lê Thu Trang',
    'Phạm Quang Huy',
    'Nguyễn Hoàng Anh',
    'Vũ Mai Linh',
    'Minh Anh',
    'Minh Anh (2)',
  ];

  const lives: LiveSession[] = [
    {
      id: 'live_demo',
      pin: '482913',
      quizId: 'quiz_avl',
      title: 'Cây AVL và cây đỏ-đen',
      kind: 'open',
      mode: 'teacher',
      duration: 30,
      status: 'waiting',
      hideAvatars: false,
      index: 0,
      questionStartedAt: null,
      participants: mkPeople(lobbyNames),
      answers: {},
      auto: {},
      questions: AVL,
      createdAt: now - 4 * MIN,
      ownerId: 'acc_ha',
    },
    {
      id: 'live_class',
      pin: '705281',
      quizId: 'quiz_hash',
      title: 'Bảng băm và xử lý va chạm',
      kind: 'class',
      classId: 'cls_n2',
      className: 'CSC10004 · Nhóm 2',
      mode: 'teacher',
      duration: 30,
      status: 'waiting',
      hideAvatars: false,
      index: 0,
      questionStartedAt: null,
      participants: mkPeople([
        'Lê Thu Trang',
        'Phạm Quang Huy',
        'Nguyễn Hoàng Anh',
      ]).map((p, i) => ({ ...p, accountId: `acc_s${i + 1}` })),
      answers: {},
      auto: {},
      questions: HASH,
      createdAt: now - 6 * MIN,
      ownerId: 'acc_ha',
    },
  ];

  const endedPeople = mkPeople([
    'Trần Minh',
    'Lê Thu Trang',
    'Phạm Quang Huy',
    'Nguyễn Hoàng Anh',
    'Vũ Mai Linh',
    'Đỗ Đức Mạnh',
    'Hoàng Lan Chi',
    'Bùi Tuấn Kiệt',
    'Minh Anh',
    'Minh Anh (2)',
    'Ngô Bảo Ngọc',
    'Tạ Quốc Việt',
  ]);
  endedPeople[0].accountId = 'acc_minh';
  const mkEnded = (
    id: Id,
    pin: string,
    mode: 'teacher' | 'auto',
    ago: number,
    rates: number[],
  ): LiveSession => {
    const answers: LiveSession['answers'] = {};
    endedPeople.forEach((p, i) => {
      answers[p.id] = {};
      AVL.forEach((qn, qi) => {
        if (rand() < 0.08) return;
        answers[p.id][qi] =
          rand() < rates[i % rates.length]
            ? (qn.correct as number)
            : ((qn.correct as number) + 1 + Math.floor(rand() * 3)) % 4;
      });
    });
    return {
      id,
      pin,
      quizId: 'quiz_avl',
      title: 'Cây AVL và cây đỏ-đen',
      kind: 'open',
      mode,
      duration: 30,
      status: 'ended',
      hideAvatars: false,
      index: AVL.length - 1,
      questionStartedAt: null,
      participants: endedPeople.map((p) => ({ ...p, joinedAt: now - ago })),
      answers,
      auto: {},
      questions: AVL,
      createdAt: now - ago - 20 * MIN,
      endedAt: now - ago,
      ownerId: 'acc_ha',
    };
  };
  lives.push(
    mkEnded(
      'live_end',
      '130472',
      'teacher',
      3 * DAY,
      [0.9, 0.8, 0.7, 0.6, 0.85, 0.5],
    ),
  );
  lives.push(
    mkEnded(
      'live_end_auto',
      '846150',
      'auto',
      9 * DAY,
      [0.75, 0.65, 0.95, 0.4, 0.55],
    ),
  );

  const notifications: AppNotification[] = [
    {
      id: 'n_invite',
      accountId: 'acc_minh',
      kind: 'invite',
      title: 'Lời mời vào Trung tâm Tin học, Trường ĐH Khoa học Tự nhiên',
      text: 'Lương Hải Yến mời bạn tham gia với vai trò Giảng viên. Lời mời hết hạn sau 7 ngày.',
      createdAt: now - 3 * HOUR,
      read: false,
      memberId: 'mem_sm_minh',
    },
    {
      id: 'n_sys1',
      accountId: 'acc_minh',
      kind: 'system',
      title: 'Bài mới: Cây AVL và cây đỏ-đen',
      text: 'Giáo viên vừa giao bài cho lớp CSC10004 · Nhóm 2.',
      createdAt: now - 5 * HOUR,
      read: false,
    },
    {
      id: 'n_sys2',
      accountId: 'acc_minh',
      kind: 'system',
      title: 'Bài đã đóng: Ôn tập C++ cơ bản',
      text: 'Kết quả của bạn đã được công bố.',
      createdAt: now - 9 * DAY,
      read: true,
    },
    {
      id: 'n_admin1',
      accountId: 'acc_admin',
      kind: 'system',
      title: 'Lê Thu Trang chưa chấp nhận lời mời',
      text: 'Lời mời gửi 2 ngày trước vẫn đang chờ. Bạn có thể gửi lại.',
      createdAt: now - 6 * HOUR,
      read: false,
    },
    {
      id: 'n_ha2',
      accountId: 'acc_ha',
      kind: 'system',
      title: 'Bài giao sắp có nhiều lượt nộp',
      text: '16 trên 28 người đã nộp bài Cây AVL và cây đỏ-đen.',
      createdAt: now - 1 * HOUR,
      read: false,
    },
  ];

  return {
    accounts,
    orgs,
    members,
    quizzes,
    classes,
    assignments,
    lives,
    notifications,
  };
}
