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

const SEED_PASSWORD = 'Aquora@2026';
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
];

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
  visibility: 'PRIVATE' | 'PUBLIC';
  plays: number;
  questions: Q[];
}[] = [
  {
    id: '0c000000-0000-4000-8000-000000000001',
    owner: 'ha',
    title: 'Cây AVL và cây đỏ-đen',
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
];

async function main() {
  const now = Date.now();
  const ids: Record<string, string> = {};
  for (const [i, p] of PEOPLE.entries()) ids[p.key] = await ensureAccount(p, i);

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
    ['yen', ORG_CSC, 'TEACHER'],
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
        invitedById: key === 'vinh' || key === 'yen' ? null : ids['vinh'],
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
      create: { id: q.id, ...data },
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

  // Lớp của Thu Hà, mã K7M2QX (dùng trong hướng dẫn demo).
  const CLASS_ID = '0d000000-0000-4000-8000-000000000001';
  await prisma.classroom.upsert({
    where: { id: CLASS_ID },
    update: {},
    create: {
      id: CLASS_ID,
      orgId: ORG_HCMUS,
      ownerId: ids['ha'],
      name: 'CSC10004 · Nhóm 2',
      code: 'K7M2QX',
    },
  });
  for (const key of ['minh', 'trang', 'linh', 'manh', 'chi']) {
    await prisma.classMember.upsert({
      where: { classId_accountId: { classId: CLASS_ID, accountId: ids[key] } },
      update: { removedAt: null },
      create: { classId: CLASS_ID, accountId: ids[key] },
    });
  }

  console.log(
    `Đã seed ${PEOPLE.length} tài khoản, 2 tổ chức, ${QUIZZES.length} quiz, 1 lớp.` +
      (admin
        ? ` Đăng nhập bằng email ở trên, mật khẩu ${SEED_PASSWORD}.`
        : ' Không có Supabase Auth: tài khoản chỉ có trong bảng accounts, chưa đăng nhập được.'),
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
