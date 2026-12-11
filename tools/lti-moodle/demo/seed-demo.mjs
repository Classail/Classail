// Dữ liệu cho clip demo LTI (ADR-0013): giảng viên mẫu Nguyễn Thu Hà soạn quiz "Ngăn xếp và hàng đợi" nhiều dạng câu,
// xuất bản riêng tư và giao cho lớp CSC10004 · Nhóm 2. Gọi API thật bằng chế độ AUTH_DEV_BYPASS (chỉ máy dev).
// demo.sh gọi script này sau db-seed; chạy tay: node tools/lti-moodle/demo/seed-demo.mjs [http://localhost:3333/api/v1]
const api = process.argv[2] ?? 'http://localhost:3333/api/v1';
const HA = '0b000000-0000-4000-8000-000000000001';
const CLASS_CSC10004 = '0d000000-0000-4000-8000-000000000001';

async function call(method, path, body) {
  const res = await fetch(`${api}${path}`, {
    method,
    headers: {
      'X-Dev-Account-Id': HA,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status}: ${text}`);
  return text ? JSON.parse(text) : null;
}

// Sáu câu, năm dạng; mỗi dạng một câu ngắn để quay nhanh. Đáp án: A, A+C, Sai, "LIFO", ghép 3 cặp, A.
const questions = [
  {
    type: 'SINGLE_CHOICE',
    text: 'Cấu trúc dữ liệu nào hoạt động theo nguyên tắc vào trước, ra trước (FIFO)?',
    options: ['Hàng đợi', 'Ngăn xếp', 'Cây nhị phân', 'Bảng băm'],
    correctIndex: 0,
  },
  {
    type: 'MULTIPLE_CHOICE',
    text: 'Những thao tác nào của ngăn xếp có độ phức tạp O(1)?',
    options: [
      'Đẩy một phần tử (push)',
      'Tìm một phần tử bất kỳ',
      'Lấy phần tử ở đỉnh (pop)',
      'Sắp xếp các phần tử',
    ],
    correctIndexes: [0, 2],
  },
  {
    type: 'TRUE_FALSE',
    text: 'Duyệt đồ thị theo chiều rộng (BFS) dùng ngăn xếp để lưu các đỉnh chờ duyệt.',
    correct: false,
  },
  {
    type: 'FILL_IN',
    text: 'Ngăn xếp hoạt động theo nguyên tắc nào? (viết tắt 4 chữ cái tiếng Anh)',
    acceptedAnswers: ['LIFO'],
    caseSensitive: false,
    ignoreDiacritics: false,
    ignoreWhitespace: true,
    numeric: false,
  },
  {
    type: 'MATCHING',
    text: 'Ghép mỗi cấu trúc dữ liệu với ứng dụng phù hợp.',
    pairs: [
      { left: 'Ngăn xếp', right: 'Hoàn tác (Undo) trong trình soạn thảo' },
      { left: 'Hàng đợi', right: 'Hàng chờ in tài liệu' },
      { left: 'Hàng đợi ưu tiên', right: 'Thuật toán Dijkstra' },
    ],
  },
  {
    type: 'SINGLE_CHOICE',
    text: 'Biểu thức hậu tố 3 4 + 2 * có giá trị bằng bao nhiêu?',
    options: ['14', '11', '24', '10'],
    correctIndex: 0,
  },
];

const quiz = await call('POST', '/quizzes');
const saved = await call('PUT', `/quizzes/${quiz.id}`, {
  title: 'Ngăn xếp và hàng đợi',
  description:
    'Kiểm tra nhanh 6 câu cho CSC10004 · Cấu trúc dữ liệu và giải thuật.',
  questions,
  version: quiz.version,
});
await call('POST', `/quizzes/${saved.id}/publish`, { visibility: 'PRIVATE' });
const assignment = await call('POST', '/assignments', {
  quizId: saved.id,
  classId: CLASS_CSC10004,
});
console.log(
  `Đã tạo quiz "Ngăn xếp và hàng đợi" (${saved.id}) và bài giao cho CSC10004 · Nhóm 2 (${assignment.id}).`,
);
