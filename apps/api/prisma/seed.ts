// Dữ liệu mẫu HCMUS cho môi trường phát triển (giống bản demo ở apps/web/src/mock/seed.ts, rút gọn).
// Chạy: pnpm nx run api:db-seed. Chạy lại nhiều lần được (upsert theo id cố định).
// - Có SUPABASE_URL và SUPABASE_SECRET_KEY: tạo người dùng thật trong Supabase Auth (đăng nhập được bằng SEED_PASSWORD);
//   trigger on_auth_user_created tạo dòng accounts.
// - Không có: chèn thẳng accounts với id cố định (để thử trên Postgres thường; không đăng nhập được).
// Không dùng dữ liệu của trường khác (chỉ HCMUS và Trung tâm Tin học của trường).
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { createClient } from '@supabase/supabase-js';
import { PrismaClient } from '../src/generated/prisma/client';
import type { OrgRole } from '../src/generated/prisma/client';
import { LEGAL_TERMS_VERSION } from '@classail/contracts';

// Mật khẩu chung của tài khoản mẫu, đặt SEED_PASSWORD trong apps/api/.env (repo công khai nên không ghi trong code).
// Chỉ cần khi có Supabase Auth; Postgres thường (e2e, CI) không tạo người dùng đăng nhập nên không cần.
// Người dùng đã có không bị đổi mật khẩu khi seed lại.
const SEED_PASSWORD = process.env['SEED_PASSWORD'] ?? '';
const DAY = 24 * 60 * 60 * 1000;

const url = process.env['DIRECT_URL'] || process.env['DATABASE_URL'];
if (!url)
  throw new Error('Thiếu DIRECT_URL hoặc DATABASE_URL trong apps/api/.env');
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: url }),
});

const supabaseUrl = process.env['SUPABASE_URL'];
const secretKey = process.env['SUPABASE_SECRET_KEY'];
const admin =
  supabaseUrl && secretKey
    ? createClient(supabaseUrl, secretKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      }).auth.admin
    : null;
if (admin && !SEED_PASSWORD)
  throw new Error(
    'Thiếu SEED_PASSWORD trong apps/api/.env: có Supabase Auth thì cần mật khẩu cho tài khoản mẫu (docs/backend/supabase.md).',
  );

/** Gói Cá nhân Pro của migration 20261223200000. */
const PLAN_PERSONAL_PRO = 'a0000000-0000-4000-8000-000000000012';
const ORG_HCMUS = '0a000000-0000-4000-8000-000000000001';
const ORG_CSC = '0a000000-0000-4000-8000-000000000002';

type Person = { key: string; name: string; email: string };
const PEOPLE: Person[] = [
  { key: 'ha', name: 'Nguyễn Thu Hà', email: 'ha.nt@hcmus.edu.vn' },
  { key: 'vinh', name: 'Lê Quang Vinh', email: 'vinh.lq@hcmus.edu.vn' },
  { key: 'minh', name: 'Trần Minh', email: 'minh.tran@hcmus.edu.vn' },
  { key: 'huy', name: 'Phạm Quang Huy', email: 'huy.pq@hcmus.edu.vn' },
  { key: 'yen', name: 'Lương Hải Yến', email: 'yen.lh@csc.hcmus.edu.vn' },
  { key: 'trang', name: 'Lê Thu Trang', email: 'trang.lt@hcmus.edu.vn' },
  { key: 'linh', name: 'Vũ Mai Linh', email: 'linh.vm@hcmus.edu.vn' },
  { key: 'manh', name: 'Đỗ Đức Mạnh', email: 'manh.dd@hcmus.edu.vn' },
  { key: 'chi', name: 'Hoàng Lan Chi', email: 'chi.hl@hcmus.edu.vn' },
  {
    key: 'learner01',
    name: 'Nguyễn Minh Anh',
    email: 'learner01@hcmus.edu.vn',
  },
  {
    key: 'learner02',
    name: 'Nguyễn Minh Anh',
    email: 'learner02@hcmus.edu.vn',
  },
  { key: 'learner03', name: 'Lê Hoàng Nam', email: 'learner03@hcmus.edu.vn' },
  { key: 'learner04', name: 'Lê Hoàng Nam', email: 'learner04@hcmus.edu.vn' },
  { key: 'learner05', name: 'Phạm Gia Hân', email: 'learner05@hcmus.edu.vn' },
  { key: 'learner06', name: 'Võ Thành Đạt', email: 'learner06@hcmus.edu.vn' },
  { key: 'learner07', name: 'Trần Ngọc Mai', email: 'learner07@hcmus.edu.vn' },
  {
    key: 'learner08',
    name: 'Nguyễn Khánh Linh',
    email: 'learner08@hcmus.edu.vn',
  },
  { key: 'learner09', name: 'Bùi Quốc Bảo', email: 'learner09@hcmus.edu.vn' },
  {
    key: 'learner10',
    name: 'Đặng Thuỳ Dương',
    email: 'learner10@hcmus.edu.vn',
  },
  { key: 'learner11', name: 'Phan Nhật Minh', email: 'learner11@hcmus.edu.vn' },
  {
    key: 'learner12',
    name: 'Huỳnh Gia Khang',
    email: 'learner12@hcmus.edu.vn',
  },
  { key: 'learner13', name: 'Lý Minh Khoa', email: 'learner13@hcmus.edu.vn' },
  { key: 'learner14', name: 'Cao Mỹ Duyên', email: 'learner14@hcmus.edu.vn' },
  { key: 'learner15', name: 'Hồ Đức Anh', email: 'learner15@hcmus.edu.vn' },
  { key: 'learner16', name: 'Trương Hoài An', email: 'learner16@hcmus.edu.vn' },
  { key: 'learner17', name: 'Nguyễn Thảo Vy', email: 'learner17@hcmus.edu.vn' },
  { key: 'learner18', name: 'Lê Phương Nhi', email: 'learner18@hcmus.edu.vn' },
  { key: 'learner19', name: 'Đỗ Minh Quân', email: 'learner19@hcmus.edu.vn' },
  { key: 'learner20', name: 'Tạ Quốc Khánh', email: 'learner20@hcmus.edu.vn' },
  { key: 'learner21', name: 'Mai Thanh Tùng', email: 'learner21@hcmus.edu.vn' },
  { key: 'learner22', name: 'Đinh Bảo Ngọc', email: 'learner22@hcmus.edu.vn' },
  { key: 'learner23', name: 'Phạm Ngọc Anh', email: 'learner23@hcmus.edu.vn' },
  { key: 'learner24', name: 'Vũ Quang Huy', email: 'learner24@hcmus.edu.vn' },
  { key: 'learner25', name: 'Trần Gia Bảo', email: 'learner25@hcmus.edu.vn' },
  { key: 'outside', name: 'Nguyễn Minh Anh', email: 'outside@hcmus.edu.vn' },
  // Tài khoản test theo vai trò (thêm cuối danh sách để id cố định của người trước không đổi).
  { key: 'canhan', name: 'Trịnh Bảo Châu', email: 'canhan@hcmus.edu.vn' },
  {
    key: 'vanhanh',
    name: 'Đội vận hành Classail',
    email: 'vanhanh@hcmus.edu.vn',
  },
  { key: 'phong', name: 'Ngô Thanh Phong', email: 'phong.nt@hcmus.edu.vn' },
];

/** Quản trị nền tảng (RB-98): ngoài tổ chức, is_platform_admin = true. */
const PLATFORM_ADMIN_KEYS = ['vanhanh'] as const;

const HCMUS_LEARNER_KEYS = [
  'minh',
  'trang',
  'linh',
  'manh',
  'chi',
  ...Array.from(
    { length: 25 },
    (_, i) => `learner${String(i + 1).padStart(2, '0')}`,
  ),
] as const;
const OUTSIDE_CLASS_KEY = 'outside';

/** id cố định khi không có Supabase Auth. */
const fixedId = (i: number) =>
  `0b000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`;

async function ensureAccount(p: Person, i: number): Promise<string> {
  if (!admin) {
    const id = fixedId(i);
    await prisma.account.upsert({
      where: { id },
      update: { name: p.name, email: p.email },
      create: { id, name: p.name, email: p.email },
    });
    return id;
  }
  const created = await admin.createUser({
    email: p.email,
    password: SEED_PASSWORD,
    email_confirm: true,
    user_metadata: { name: p.name },
  });
  let id = created.data.user?.id;
  if (!id) {
    // Đã tạo ở lần seed trước: tìm theo email.
    const { data, error } = await admin.listUsers({ page: 1, perPage: 1000 });
    if (error) throw error;
    id = data.users.find((u) => u.email === p.email)?.id;
    if (!id)
      throw new Error(
        `Không tạo được người dùng ${p.email}: ${created.error?.message}`,
      );
  }
  // Trigger đã tạo accounts; upsert để chắc chắn tên đúng (và khi trigger chưa có).
  await prisma.account.upsert({
    where: { id },
    update: { name: p.name },
    create: { id, name: p.name, email: p.email },
  });
  return id;
}

type Q = [
  text: string,
  options: [string, string, string, string],
  correct: number,
];

const QUIZZES: {
  id: string;
  owner: string;
  title: string;
  description: string;
  status: 'DRAFT' | 'PUBLISHED';
  /** Địa chỉ trang tự chơi, chỉ quiz công khai có (RB-152). */
  slug?: string;
  visibility: 'PRIVATE' | 'PUBLIC' | 'PENDING_REVIEW';
  plays: number;
  questions: Q[];
}[] = [
  {
    id: '0c000000-0000-4000-8000-000000000001',
    owner: 'ha',
    title: 'Cây AVL và cây đỏ-đen',
    slug: 'cay-avl-va-cay-do-den',
    description: 'Ôn tập cây tìm kiếm nhị phân cân bằng cho CSC10004.',
    status: 'PUBLISHED',
    visibility: 'PUBLIC',
    plays: 128,
    questions: [
      [
        'Trong cây AVL, hệ số cân bằng của một nút được tính bằng…',
        [
          'Chiều cao cây con trái trừ chiều cao cây con phải',
          'Số nút cây con trái trừ số nút cây con phải',
          'Độ sâu của nút',
          'Số lá của cây',
        ],
        0,
      ],
      [
        'Cây AVL cho phép hệ số cân bằng của mọi nút nhận các giá trị nào?',
        ['0 và 1', '-1, 0 và 1', '-2 đến 2', 'Bất kỳ số nguyên nào'],
        1,
      ],
      [
        'Chiều cao tối đa của cây AVL có n nút xấp xỉ…',
        ['n', 'n/2', '1,44 log₂ n', 'log₁₀ n'],
        2,
      ],
      [
        'Cây đỏ-đen khác cây AVL ở điểm nào?',
        [
          'Cân bằng lỏng hơn, ít phép xoay khi chèn và xoá',
          'Không cần phép xoay',
          'Chỉ dùng cho chuỗi',
          'Không có khoá trùng',
        ],
        0,
      ],
    ],
  },
  {
    id: '0c000000-0000-4000-8000-000000000002',
    owner: 'ha',
    title: 'Bảng băm và xử lý va chạm',
    slug: 'bang-bam-va-xu-ly-va-cham',
    description: 'Hàm băm, nối chuỗi, dò tuyến tính, hệ số tải.',
    status: 'PUBLISHED',
    visibility: 'PUBLIC',
    plays: 64,
    questions: [
      [
        'Hệ số tải của bảng băm là…',
        [
          'Số phần tử chia số ô',
          'Số ô trống',
          'Số lần va chạm',
          'Độ dài khoá lớn nhất',
        ],
        0,
      ],
      [
        'Phương pháp nào xử lý va chạm bằng danh sách liên kết ở mỗi ô?',
        ['Dò tuyến tính', 'Nối chuỗi', 'Băm kép', 'Dò bậc hai'],
        1,
      ],
      [
        'Dò tuyến tính dễ gây hiện tượng nào?',
        ['Tràn số', 'Gom cụm sơ cấp', 'Rò rỉ bộ nhớ', 'Đệ quy vô hạn'],
        1,
      ],
      [
        'Tìm kiếm trung bình trong bảng băm tốt có độ phức tạp…',
        ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
        0,
      ],
    ],
  },
  {
    id: '0c000000-0000-4000-8000-000000000003',
    owner: 'ha',
    title: 'Ôn tập C++ cơ bản',
    description: 'Kiểm tra nhanh đầu buổi.',
    status: 'PUBLISHED',
    visibility: 'PRIVATE',
    plays: 0,
    questions: [
      [
        'Từ khoá nào khai báo hằng số trong C++?',
        ['const', 'final', 'static', 'let'],
        0,
      ],
      [
        'Toán tử nào truy cập thành viên qua con trỏ đối tượng?',
        ['.', '->', '::', '&&'],
        1,
      ],
      [
        'Kết quả của 7 / 2 với hai số nguyên trong C++ là…',
        ['3,5', '4', '2', '3'],
        3,
      ],
      [
        'Cấu trúc nào lưu cặp khoá-giá trị đã sắp xếp theo khoá?',
        ['std::map', 'std::vector', 'std::stack', 'std::array'],
        0,
      ],
    ],
  },
  {
    id: '0c000000-0000-4000-8000-000000000004',
    owner: 'ha',
    title: 'Đồ thị: BFS và DFS',
    description: 'Đang soạn dở.',
    status: 'DRAFT',
    visibility: 'PRIVATE',
    plays: 0,
    questions: [
      [
        'BFS dùng cấu trúc dữ liệu nào để duyệt?',
        ['Hàng đợi', 'Ngăn xếp', 'Cây', ''],
        0,
      ],
    ],
  },
  {
    id: '0c000000-0000-4000-8000-000000000005',
    owner: 'huy',
    title: 'Nhập môn lập trình: biến và vòng lặp',
    slug: 'nhap-mon-lap-trinh-bien-va-vong-lap',
    description: 'Ôn nhanh CSC10001 trước giờ thực hành.',
    status: 'PUBLISHED',
    visibility: 'PUBLIC',
    plays: 342,
    questions: [
      [
        'Vòng lặp nào luôn chạy thân ít nhất một lần?',
        ['for', 'while', 'do…while', 'for-each'],
        2,
      ],
      [
        'Biến khai báo trong một hàm có phạm vi là…',
        [
          'Cục bộ trong hàm đó',
          'Toàn chương trình',
          'Toàn tệp',
          'Chỉ trong vòng lặp gần nhất',
        ],
        0,
      ],
      ['Kết quả của 10 % 3 là…', ['3', '1', '0', '3,33'], 1],
      [
        'Câu lệnh nào thoát ngay khỏi vòng lặp hiện tại?',
        ['continue', 'return 0', 'exit loop', 'break'],
        3,
      ],
    ],
  },
  {
    id: '0c000000-0000-4000-8000-000000000006',
    owner: 'yen',
    title: 'Toán rời rạc: mệnh đề và đếm',
    slug: 'toan-roi-rac-menh-de-va-dem',
    description: 'Logic mệnh đề, lượng từ, tổ hợp cơ bản.',
    status: 'PUBLISHED',
    visibility: 'PUBLIC',
    plays: 211,
    questions: [
      [
        'Mệnh đề p → q sai khi nào?',
        [
          'p sai và q đúng',
          'p đúng và q sai',
          'Cả hai đều sai',
          'Cả hai đều đúng',
        ],
        1,
      ],
      [
        'Phủ định của "mọi x đều thoả P(x)" là…',
        [
          'Tồn tại x không thoả P(x)',
          'Mọi x không thoả P(x)',
          'Không tồn tại x thoả P(x)',
          'Tồn tại x thoả P(x)',
        ],
        0,
      ],
      ['Số tập con của một tập có 4 phần tử là…', ['8', '4', '16', '24'], 2],
      ['Có bao nhiêu cách xếp 3 người vào 3 ghế?', ['6', '3', '9', '27'], 0],
    ],
  },
  {
    id: '0c000000-0000-4000-8000-000000000007',
    owner: 'ha',
    title: 'CSC10004 · Cấu trúc dữ liệu tổng hợp',
    description: 'Bài kiểm tra 10 câu cho lớp CSC10004 · Nhóm 2.',
    status: 'PUBLISHED',
    visibility: 'PRIVATE',
    plays: 0,
    questions: [
      [
        'Cấu trúc dữ liệu nào hoạt động theo nguyên tắc vào trước, ra trước?',
        ['Hàng đợi', 'Ngăn xếp', 'Cây nhị phân', 'Bảng băm'],
        0,
      ],
      [
        'Tìm kiếm nhị phân trên mảng đã sắp xếp có độ phức tạp thời gian là…',
        ['O(n)', 'O(log n)', 'O(n log n)', 'O(1)'],
        1,
      ],
      [
        'Phép duyệt cây nào thường cho thứ tự tăng dần trên cây tìm kiếm nhị phân?',
        ['Pre-order', 'Post-order', 'In-order', 'Level-order'],
        2,
      ],
      [
        'Trong danh sách liên kết đơn, phần tử cuối có con trỏ next bằng…',
        ['Phần tử đầu', 'Chính nó', 'Một nút bất kỳ', 'null'],
        3,
      ],
      [
        'Thuật toán sắp xếp nào có độ phức tạp trung bình O(n log n)?',
        ['Merge sort', 'Linear search', 'Bubble sort luôn luôn', 'Hashing'],
        0,
      ],
      [
        'Trong bảng băm, va chạm xảy ra khi…',
        [
          'Bảng không còn ô trống',
          'Hai khoá có cùng vị trí băm',
          'Khoá có giá trị âm',
          'Một phần tử bị xoá',
        ],
        1,
      ],
      [
        'Cây AVL duy trì điều kiện nào sau mỗi phép cập nhật?',
        [
          'Mọi nút có đúng hai con',
          'Mọi lá ở cùng một mức',
          'Hệ số cân bằng mỗi nút thuộc {-1, 0, 1}',
          'Gốc luôn là phần tử nhỏ nhất',
        ],
        2,
      ],
      [
        'Độ phức tạp bộ nhớ của một ngăn xếp chứa n phần tử là…',
        ['O(1)', 'O(log n)', 'O(n)', 'O(n²)'],
        2,
      ],
      [
        'Trong đồ thị, BFS thường sử dụng cấu trúc nào để lưu các đỉnh chờ duyệt?',
        ['Hàng đợi', 'Ngăn xếp', 'Heap tối đa', 'Bảng ánh xạ'],
        0,
      ],
      [
        'Một cạnh của đồ thị vô hướng nối…',
        ['Một đỉnh với chính nó', 'Hai đỉnh', 'Ba đỉnh', 'Một cây'],
        1,
      ],
    ],
  },
  {
    id: '0c000000-0000-4000-8000-000000000008',
    owner: 'huy',
    title: 'CSC10001 · Nhập môn lập trình',
    description: 'Bài kiểm tra 5 câu có kết quả mẫu cho lớp CSC10001.',
    status: 'PUBLISHED',
    visibility: 'PRIVATE',
    plays: 0,
    questions: [
      [
        'Kiểu dữ liệu nào thường lưu một số nguyên trong C++?',
        ['int', 'string', 'bool', 'char'],
        0,
      ],
      [
        'Từ khoá nào dùng để rẽ nhánh theo điều kiện?',
        ['for', 'if', 'include', 'return'],
        1,
      ],
      [
        'Vòng lặp nào kiểm tra điều kiện sau khi chạy thân vòng lặp?',
        ['for', 'while', 'do…while', 'switch'],
        2,
      ],
      [
        'Chỉ số đầu tiên của mảng trong C++ thường là…',
        ['-1', '0', '1', 'Tuỳ kích thước mảng'],
        1,
      ],
      ['Toán tử so sánh bằng trong C++ là…', ['=', '==', '!=', '=>'], 1],
    ],
  },
  // Quiz của tài khoản soạn quiz ngoài tổ chức: công khai, riêng tư, nháp và một quiz chờ duyệt.
  {
    id: '0c000000-0000-4000-8000-000000000009',
    owner: 'canhan',
    title: 'Mạng máy tính: mô hình OSI',
    slug: 'mang-may-tinh-mo-hinh-osi',
    description: 'Ôn bảy tầng OSI cho CSC10008.',
    status: 'PUBLISHED',
    visibility: 'PUBLIC',
    plays: 27,
    questions: [
      [
        'Tầng nào của mô hình OSI định tuyến gói tin?',
        ['Tầng mạng', 'Tầng liên kết dữ liệu', 'Tầng phiên', 'Tầng vật lý'],
        0,
      ],
      [
        'Giao thức TCP thuộc tầng nào?',
        ['Tầng ứng dụng', 'Tầng giao vận', 'Tầng mạng', 'Tầng trình diễn'],
        1,
      ],
      [
        'Địa chỉ MAC được dùng ở tầng nào?',
        ['Tầng mạng', 'Tầng phiên', 'Tầng liên kết dữ liệu', 'Tầng ứng dụng'],
        2,
      ],
    ],
  },
  {
    id: '0c000000-0000-4000-8000-00000000000a',
    owner: 'canhan',
    title: 'Cơ sở dữ liệu: SQL cơ bản',
    description: 'Câu lệnh SELECT, JOIN, GROUP BY cho CSC10006.',
    status: 'PUBLISHED',
    visibility: 'PRIVATE',
    plays: 0,
    questions: [
      [
        'Mệnh đề nào lọc nhóm sau GROUP BY?',
        ['WHERE', 'HAVING', 'ORDER BY', 'LIMIT'],
        1,
      ],
      [
        'INNER JOIN trả về những dòng nào?',
        [
          'Dòng khớp ở cả hai bảng',
          'Mọi dòng của bảng trái',
          'Mọi dòng của bảng phải',
          'Tích Descartes của hai bảng',
        ],
        0,
      ],
    ],
  },
  {
    id: '0c000000-0000-4000-8000-00000000000b',
    owner: 'canhan',
    title: 'Hệ điều hành: tiến trình và luồng',
    description: 'Đang soạn dở.',
    status: 'DRAFT',
    visibility: 'PRIVATE',
    plays: 0,
    questions: [
      [
        'Trạng thái nào không phải trạng thái của tiến trình?',
        ['Sẵn sàng', 'Đang chạy', 'Chờ', ''],
        0,
      ],
    ],
  },
  {
    id: '0c000000-0000-4000-8000-00000000000c',
    owner: 'canhan',
    title: 'Kỹ năng bảo mật tài khoản sinh viên',
    description: 'Mẹo đặt mật khẩu và nhận diện email lừa đảo.',
    status: 'PUBLISHED',
    visibility: 'PENDING_REVIEW',
    plays: 0,
    questions: [
      [
        'Dấu hiệu nào cho thấy email có thể là lừa đảo?',
        [
          'Yêu cầu nhập mật khẩu qua đường dẫn lạ',
          'Gửi từ địa chỉ @hcmus.edu.vn quen thuộc',
          'Không có tệp đính kèm',
          'Có chữ ký của khoa',
        ],
        0,
      ],
      [
        'Mật khẩu nào an toàn nhất?',
        ['123456', 'hcmus2026', 'Tên và ngày sinh', 'Cụm từ dài, ngẫu nhiên'],
        3,
      ],
    ],
  },
];

/** Quiz chờ quản trị nền tảng duyệt (RB-99) và báo cáo vi phạm chưa xử lý (RB-68), để hàng chờ có việc. */
const PENDING_MODERATION_ID = '0e000000-0000-4000-8000-000000000001';
const PENDING_MODERATION_QUIZ = '0c000000-0000-4000-8000-00000000000c';
const OPEN_REPORTS: {
  quizId: string;
  reporterKey: string;
  reason: 'SPAM' | 'INAPPROPRIATE' | 'COPYRIGHT' | 'INCORRECT' | 'OTHER';
  note: string;
}[] = [
  {
    quizId: '0c000000-0000-4000-8000-000000000005',
    reporterKey: 'learner01',
    reason: 'INCORRECT',
    note: 'Câu 1 có đáp án chưa đúng.',
  },
  {
    quizId: '0c000000-0000-4000-8000-000000000005',
    reporterKey: 'learner02',
    reason: 'SPAM',
    note: '',
  },
  {
    quizId: '0c000000-0000-4000-8000-000000000009',
    reporterKey: 'learner03',
    reason: 'COPYRIGHT',
    note: 'Nội dung giống giáo trình của khoa.',
  },
];

type QuizFixture = (typeof QUIZZES)[number];
type AttemptFixture = {
  id: string;
  accountKey: string;
  status: 'SUBMITTED' | 'AUTO_CLOSED';
  choices: (number | null)[];
};

const CLASS_HA_ID = '0d000000-0000-4000-8000-000000000001';
const CLASS_HUY_ID = '0d000000-0000-4000-8000-000000000002';
const ASSIGNMENT_10_ID = '0e000000-0000-4000-8000-000000000001';
const ASSIGNMENT_5_ID = '0e000000-0000-4000-8000-000000000002';

function findQuiz(id: string): QuizFixture {
  const quiz = QUIZZES.find((item) => item.id === id);
  if (!quiz) throw new Error(`Thiếu quiz mẫu ${id}`);
  return quiz;
}

function findPerson(key: string): Person {
  const person = PEOPLE.find((item) => item.key === key);
  if (!person) throw new Error(`Thiếu người mẫu ${key}`);
  return person;
}

function questionSnapshot(quiz: QuizFixture) {
  return quiz.questions.map(([text, options, correctIndex]) => ({
    text,
    options,
    correctIndex,
  }));
}

function wrongChoice(correctIndex: number): number {
  return (correctIndex + 1) % 4;
}

function choicesWithCorrectCount(questions: Q[], correctCount: number) {
  return questions.map(([, , correctIndex], index) =>
    index < correctCount ? correctIndex : wrongChoice(correctIndex),
  );
}

async function seedAssignment(
  now: number,
  ids: Record<string, string>,
  quiz: QuizFixture,
  config: {
    id: string;
    ownerKey: string;
    classId: string;
    title: string;
    status: 'OPEN' | 'CLOSED';
    recipientKeys: readonly string[];
    attempts: readonly AttemptFixture[];
  },
) {
  const openedAt = new Date(now - 2 * DAY);
  const closedAt = config.status === 'CLOSED' ? new Date(now - DAY) : null;
  const snapshot = questionSnapshot(quiz);

  await prisma.assignment.upsert({
    where: { id: config.id },
    update: {
      ownerId: ids[config.ownerKey],
      quizId: quiz.id,
      classId: config.classId,
      title: config.title,
      questions: snapshot,
      status: config.status,
      openedAt,
      closedAt,
    },
    create: {
      id: config.id,
      ownerId: ids[config.ownerKey],
      quizId: quiz.id,
      classId: config.classId,
      title: config.title,
      questions: snapshot,
      status: config.status,
      openedAt,
      closedAt,
    },
  });

  // Xoá con của fixture trước khi tạo lại để seed nhiều lần vẫn cho cùng một kết quả.
  await prisma.attempt.deleteMany({ where: { assignmentId: config.id } });
  await prisma.assignmentRecipient.deleteMany({
    where: { assignmentId: config.id },
  });
  await prisma.assignmentRecipient.createMany({
    data: config.recipientKeys.map((key) => ({
      assignmentId: config.id,
      accountId: ids[key],
      name: findPerson(key).name,
    })),
  });

  for (const [index, fixture] of config.attempts.entries()) {
    const startedAt = new Date(now - (index + 1) * 60 * 60 * 1000);
    const submittedAt =
      fixture.status === 'SUBMITTED'
        ? new Date(startedAt.getTime() + 20 * 60 * 1000)
        : null;
    const attemptClosedAt = fixture.status === 'AUTO_CLOSED' ? closedAt : null;
    const closeReason =
      fixture.status === 'AUTO_CLOSED' ? ('ASSIGNMENT_CLOSED' as const) : null;
    const attempt = await prisma.attempt.upsert({
      where: {
        assignmentId_accountId: {
          assignmentId: config.id,
          accountId: ids[fixture.accountKey],
        },
      },
      update: {
        status: fixture.status,
        currentIndex: fixture.choices.length,
        version: 2,
        startedAt,
        submittedAt,
        closedAt: attemptClosedAt,
        closeReason,
      },
      create: {
        id: fixture.id,
        assignmentId: config.id,
        accountId: ids[fixture.accountKey],
        status: fixture.status,
        currentIndex: fixture.choices.length,
        version: 2,
        startedAt,
        submittedAt,
        closedAt: attemptClosedAt,
        closeReason,
      },
    });
    await prisma.attemptAnswer.deleteMany({ where: { attemptId: attempt.id } });
    await prisma.attemptAnswer.createMany({
      data: fixture.choices.map((choice, questionIndex) => ({
        attemptId: attempt.id,
        questionIndex,
        choice,
        updatedAt: submittedAt ?? attemptClosedAt ?? startedAt,
      })),
    });
  }
}

async function main() {
  const now = Date.now();
  const ids: Record<string, string> = {};
  for (const [i, p] of PEOPLE.entries()) ids[p.key] = await ensureAccount(p, i);
  await prisma.account.update({
    where: { id: ids['vinh'] },
    data: { kind: 'ORG_ADMIN' },
  });
  // Tài khoản mẫu đồng ý sẵn điều khoản bản hiện hành (RB-62) để đăng nhập nhanh vào thẳng trang làm việc.
  // Chỉ cập nhật tài khoản chưa đồng ý bản này, giữ nguyên thời điểm của tài khoản đã đồng ý.
  await prisma.account.updateMany({
    where: {
      id: { in: Object.values(ids) },
      OR: [
        { termsVersion: null },
        { termsVersion: { not: LEGAL_TERMS_VERSION } },
      ],
    },
    data: { termsVersion: LEGAL_TERMS_VERSION, termsAcceptedAt: new Date(now) },
  });

  await prisma.organization.upsert({
    where: { id: ORG_HCMUS },
    update: {},
    create: {
      id: ORG_HCMUS,
      name: 'Trường Đại học Khoa học Tự nhiên, ĐHQG TP.HCM',
      domain: 'hcmus.edu.vn',
    },
  });
  await prisma.organization.upsert({
    where: { id: ORG_CSC },
    update: {},
    create: {
      id: ORG_CSC,
      name: 'Trung tâm Tin học, Trường ĐH Khoa học Tự nhiên',
      domain: 'csc.hcmus.edu.vn',
    },
  });

  // Giảng viên mẫu có gói Cá nhân Pro không hết hạn để thử mọi tính năng của lớp mới (RB-125); tài khoản khác dùng Miễn phí.
  for (const key of ['ha', 'huy']) {
    const { name } = PEOPLE.find((p) => p.key === key) as { name: string };
    const space = await prisma.organization.upsert({
      where: { ownerId: ids[key] },
      update: {},
      create: { name, kind: 'PERSONAL', ownerId: ids[key] },
      include: { subscriptions: { select: { id: true }, take: 1 } },
    });
    if (space.subscriptions.length) continue;
    await prisma.orgSubscription.create({
      data: {
        orgId: space.id,
        planId: PLAN_PERSONAL_PRO,
        startsAt: new Date(now),
        note: 'Dữ liệu mẫu',
      },
    });
    await prisma.organization.update({
      where: { id: space.id },
      data: { planId: PLAN_PERSONAL_PRO, planExpiresAt: null },
    });
  }

  // Thành viên: Vinh là tài khoản quản trị riêng (RB-43); Hà, Huy là Giảng viên; còn lại là Người học.
  const members: [key: string, org: string, role: OrgRole][] = [
    ['vinh', ORG_HCMUS, 'ADMIN'],
    ['ha', ORG_HCMUS, 'TEACHER'],
    ['huy', ORG_HCMUS, 'TEACHER'],
    ['minh', ORG_HCMUS, 'LEARNER'],
    ['trang', ORG_HCMUS, 'LEARNER'],
    ['linh', ORG_HCMUS, 'LEARNER'],
    ['manh', ORG_HCMUS, 'LEARNER'],
    ['chi', ORG_HCMUS, 'LEARNER'],
    ...HCMUS_LEARNER_KEYS.slice(5).map((key): [string, string, OrgRole] => [
      key,
      ORG_HCMUS,
      'LEARNER',
    ]),
    [OUTSIDE_CLASS_KEY, ORG_HCMUS, 'LEARNER'],
    ['yen', ORG_CSC, 'TEACHER'],
    // Nhiều vai trò: Người học ở HCMUS và Giảng viên ở Trung tâm Tin học (tổ chức đang dùng là dòng sau cùng).
    ['phong', ORG_HCMUS, 'LEARNER'],
    ['phong', ORG_CSC, 'TEACHER'],
  ];
  for (const [key, orgId, role] of members) {
    const person = PEOPLE.find((p) => p.key === key);
    if (!person) throw new Error(`Thiếu người mẫu ${key}`);
    await prisma.orgMember.upsert({
      where: { orgId_email: { orgId, email: person.email } },
      update: { role, status: 'JOINED', accountId: ids[key] },
      create: {
        orgId,
        email: person.email,
        name: person.name,
        role,
        status: 'JOINED',
        accountId: ids[key],
        invitedById:
          key === 'vinh' || key === 'yen'
            ? null
            : orgId === ORG_CSC
              ? ids['yen']
              : ids['vinh'],
        invitedAt: new Date(now - 40 * DAY),
        expiresAt: new Date(now - 33 * DAY),
        respondedAt: new Date(now - 39 * DAY),
      },
    });
    await prisma.account.update({
      where: { id: ids[key] },
      data: { activeOrgId: orgId },
    });
  }

  for (const key of PLATFORM_ADMIN_KEYS)
    await prisma.account.update({
      where: { id: ids[key] },
      data: { isPlatformAdmin: true },
    });

  // Lời mời đang chờ: Trung tâm Tin học mời Trần Minh làm Giảng viên (TH1, I-01).
  const invite = await prisma.orgMember.upsert({
    where: { orgId_email: { orgId: ORG_CSC, email: 'minh.tran@hcmus.edu.vn' } },
    update: { status: 'PENDING', expiresAt: new Date(now + 7 * DAY) },
    create: {
      orgId: ORG_CSC,
      email: 'minh.tran@hcmus.edu.vn',
      name: 'Trần Minh',
      role: 'TEACHER',
      status: 'PENDING',
      accountId: ids['minh'],
      invitedById: ids['yen'],
      expiresAt: new Date(now + 7 * DAY),
    },
  });
  await prisma.notification.deleteMany({ where: { memberId: invite.id } });
  await prisma.notification.create({
    data: {
      accountId: ids['minh'],
      kind: 'INVITE',
      title: 'Lời mời vào Trung tâm Tin học, Trường ĐH Khoa học Tự nhiên',
      text: 'Lương Hải Yến mời bạn tham gia với vai trò Giảng viên. Lời mời hết hạn sau 7 ngày.',
      memberId: invite.id,
    },
  });

  for (const q of QUIZZES) {
    const data = {
      ownerId: ids[q.owner],
      title: q.title,
      description: q.description,
      status: q.status,
      visibility: q.visibility,
      plays: q.plays,
      publishedAt: q.status === 'PUBLISHED' ? new Date(now - 3 * DAY) : null,
    };
    await prisma.quiz.upsert({
      where: { id: q.id },
      update: data,
      create: { id: q.id, slug: q.slug, ...data },
    });
    await prisma.question.deleteMany({ where: { quizId: q.id } });
    await prisma.question.createMany({
      data: q.questions.map(([text, options, correct], position) => ({
        quizId: q.id,
        position,
        text,
        options,
        correctIndex:
          q.status === 'DRAFT' && options.includes('') ? null : correct,
      })),
    });
  }

  const pendingQuiz = await prisma.quiz.findUniqueOrThrow({
    where: { id: PENDING_MODERATION_QUIZ },
    select: { version: true },
  });
  const moderation = {
    quizId: PENDING_MODERATION_QUIZ,
    quizVersion: pendingQuiz.version,
    trigger: 'MAKE_PUBLIC' as const,
    verdict: 'SUSPICIOUS' as const,
    categories: ['SCAM_SPAM'],
    aiReason: 'Quiz nói về email lừa đảo, cần người xem lại ngữ cảnh.',
    aiModel: 'seed',
    checkedAt: new Date(now - DAY),
    status: 'PENDING' as const,
    decidedById: null,
    decidedAt: null,
    decisionReason: null,
  };
  await prisma.quizModeration.upsert({
    where: { id: PENDING_MODERATION_ID },
    update: moderation,
    create: { id: PENDING_MODERATION_ID, ...moderation },
  });
  for (const r of OPEN_REPORTS) {
    const reporterId = ids[r.reporterKey];
    await prisma.quizReport.upsert({
      where: { quizId_reporterId: { quizId: r.quizId, reporterId } },
      update: { reason: r.reason, note: r.note, resolvedAt: null },
      create: {
        quizId: r.quizId,
        reporterId,
        reason: r.reason,
        note: r.note,
        createdAt: new Date(now - 2 * DAY),
      },
    });
  }

  const classFixtures = [
    {
      id: CLASS_HA_ID,
      ownerKey: 'ha',
      name: 'CSC10004 · Nhóm 2',
      code: 'K7M2QX',
      memberKeys: HCMUS_LEARNER_KEYS,
    },
    {
      id: CLASS_HUY_ID,
      ownerKey: 'huy',
      name: 'CSC10001 · Nhóm 1',
      code: 'M4R7TX',
      memberKeys: HCMUS_LEARNER_KEYS.slice(0, 10),
    },
  ] as const;
  for (const fixture of classFixtures) {
    await prisma.classroom.upsert({
      where: { id: fixture.id },
      update: {
        orgId: ORG_HCMUS,
        ownerId: ids[fixture.ownerKey],
        name: fixture.name,
        code: fixture.code,
        archivedAt: null,
      },
      create: {
        id: fixture.id,
        orgId: ORG_HCMUS,
        ownerId: ids[fixture.ownerKey],
        name: fixture.name,
        code: fixture.code,
      },
    });
    await prisma.classMember.deleteMany({ where: { classId: fixture.id } });
    await prisma.classMember.createMany({
      data: fixture.memberKeys.map((key) => ({
        classId: fixture.id,
        accountId: ids[key],
      })),
    });
  }

  const quiz10 = findQuiz('0c000000-0000-4000-8000-000000000007');
  const quiz5 = findQuiz('0c000000-0000-4000-8000-000000000008');
  const submittedAttempts = HCMUS_LEARNER_KEYS.slice(0, 20).map(
    (accountKey, index): AttemptFixture => ({
      id: `0f000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
      accountKey,
      status: 'SUBMITTED',
      // Mười hai kết quả bằng 500 điểm để thử đồng hạng; các kết quả còn lại đa dạng.
      choices: choicesWithCorrectCount(
        quiz10.questions,
        index < 12 ? 5 : index - 11,
      ),
    }),
  );
  await seedAssignment(now, ids, quiz10, {
    id: ASSIGNMENT_10_ID,
    ownerKey: 'ha',
    classId: CLASS_HA_ID,
    title: 'Bài kiểm tra CSC10004 · 10 câu',
    status: 'OPEN',
    recipientKeys: HCMUS_LEARNER_KEYS,
    attempts: submittedAttempts,
  });

  const fiveChoices = quiz5.questions.map(([, , correctIndex], index) =>
    index < 3 ? correctIndex : index === 3 ? wrongChoice(correctIndex) : null,
  );
  await seedAssignment(now, ids, quiz5, {
    id: ASSIGNMENT_5_ID,
    ownerKey: 'huy',
    classId: CLASS_HUY_ID,
    title: 'Bài kiểm tra CSC10001 · 5 câu',
    status: 'CLOSED',
    recipientKeys: HCMUS_LEARNER_KEYS.slice(0, 10),
    attempts: [
      {
        id: '0f000000-0000-4000-8000-000000000021',
        accountKey: 'minh',
        status: 'SUBMITTED',
        choices: fiveChoices,
      },
      {
        id: '0f000000-0000-4000-8000-000000000022',
        accountKey: 'trang',
        status: 'AUTO_CLOSED',
        choices: [
          quiz5.questions[0][2],
          wrongChoice(quiz5.questions[1][2]),
          null,
          quiz5.questions[3][2],
          null,
        ],
      },
    ],
  });

  console.log(
    `Đã seed ${PEOPLE.length} tài khoản (30 người học trong lớp, 1 ngoài lớp, 1 soạn quiz ngoài tổ chức, ` +
      `1 quản trị nền tảng, 1 nhiều vai trò), 2 tổ chức, ${QUIZZES.length} quiz, 2 lớp, 2 bài giao, ` +
      `1 quiz chờ duyệt, ${OPEN_REPORTS.length} báo cáo vi phạm.` +
      (admin
        ? ' Đăng nhập bằng email ở trên, mật khẩu SEED_PASSWORD trong apps/api/.env.'
        : ' Không có Supabase Auth: tài khoản chỉ có trong bảng accounts, chưa đăng nhập được.'),
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
