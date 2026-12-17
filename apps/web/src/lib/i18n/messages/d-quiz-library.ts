import { defineMessages } from '@classail/web-core/i18n';

/** T-01 Thư viện quiz (QuizLibrary.tsx). */
export const dQuizLibrary = defineMessages(
  {
    createFailed: 'Chưa tạo được quiz. Hãy thử lại.',
    copyName: '{title} (bản sao)',
    duplicated: 'Đã nhân bản quiz',
    duplicateFailed: 'Chưa nhân bản được quiz. Hãy thử lại.',
    deleted: 'Đã xoá quiz',
    deleteFailed: 'Chưa xoá được quiz. Hãy thử lại.',
    title: 'Quiz của tôi',
    /** Dải sóng đầu trang T-01: dòng chào và lời dẫn (không đoán xưng hô cô/thầy). */
    greeting: 'Chào {name}, chúc một ngày dạy nhẹ nhàng',
    lead: 'Soạn quiz, xuất bản rồi tổ chức live hoặc giao bài.',
    importFromFile: 'Nhập từ file',
    createQuiz: 'Tạo quiz',
    loadFailed: {
      title: 'Không tải được danh sách quiz',
      text: 'Máy chủ không phản hồi. Kiểm tra mạng rồi bấm Thử lại; quiz của bạn không bị mất.',
    },
    col: {
      name: 'Tên quiz',
      status: 'Trạng thái',
      questions: 'Số câu',
      updated: 'Cập nhật',
    },
    empty: {
      title: 'Chưa có quiz nào',
      text: 'Tạo quiz đầu tiên: đặt tên, thêm câu hỏi 4 lựa chọn rồi xuất bản để tổ chức.',
    },
    public: 'Công khai',
    hasRevision: 'Có bản sửa',
    questionOne: '1 câu',
    questionCount: '{n} câu',
    host: 'Tổ chức',
    duplicateAria: 'Nhân bản quiz {title}',
    deleteAria: 'Xoá quiz {title}',
    exportAria: 'Xuất câu hỏi của quiz {title} ra tệp',
    noMatch: 'Không có quiz nào khớp “{term}”.',
    dupDialog: {
      title: 'Nhân bản quiz {title}',
      confirm: 'Nhân bản',
      text: 'Tạo một bản nháp mới có đủ {count} câu để chỉnh sửa và dùng lại. Quiz gốc và các hoạt động đã mở không đổi.',
      nameLabel: 'Tên bản sao',
    },
    delDialog: {
      title: 'Xoá quiz {title}?',
      confirm: 'Xoá quiz',
      hasRuns:
        'Quiz này đã có hoạt động (live hoặc bài giao), máy chủ sẽ không cho xoá để giữ báo cáo. Bạn vẫn nhân bản hoặc tạo bản sửa được.',
      noRuns: 'Quiz và mọi câu hỏi trong đó sẽ bị xoá, không khôi phục được.',
    },
    search: 'Tìm quiz',
    quizCount: '{count} quiz',
  },
  {
    createFailed: "Couldn't create the quiz. Try again.",
    copyName: '{title} (copy)',
    duplicated: 'Quiz duplicated',
    duplicateFailed: "Couldn't duplicate the quiz. Try again.",
    deleted: 'Quiz deleted',
    deleteFailed: "Couldn't delete the quiz. Try again.",
    title: 'My quizzes',
    greeting: 'Hi {name}, have a calm day of teaching',
    lead: 'Create quizzes, publish them, then host live or assign them.',
    importFromFile: 'Import from file',
    createQuiz: 'Create quiz',
    loadFailed: {
      title: "Couldn't load your quizzes",
      text: "The server isn't responding. Check your connection and press Try again; your quizzes are safe.",
    },
    col: {
      name: 'Quiz name',
      status: 'Status',
      questions: 'Questions',
      updated: 'Updated',
    },
    empty: {
      title: 'No quizzes yet',
      text: 'Create your first quiz: give it a name, add 4-option questions, then publish it to host.',
    },
    public: 'Public',
    hasRevision: 'Has revision',
    questionOne: '1 question',
    questionCount: '{n, plural, one {# question} other {# questions}}',
    host: 'Host',
    duplicateAria: 'Duplicate quiz {title}',
    deleteAria: 'Delete quiz {title}',
    exportAria: 'Export questions of quiz {title} to a file',
    noMatch: 'No quizzes match “{term}”.',
    dupDialog: {
      title: 'Duplicate quiz {title}',
      confirm: 'Duplicate',
      text: 'Creates a new draft with {count, plural, one {its # question} other {all # questions}} to edit and reuse. The original quiz and open activities stay the same.',
      nameLabel: 'Copy name',
    },
    delDialog: {
      title: 'Delete quiz {title}?',
      confirm: 'Delete quiz',
      hasRuns:
        "This quiz already has activities (live or assignments), so the server won't allow deleting it, to keep the reports. You can still duplicate it or create a revision.",
      noRuns:
        "The quiz and all its questions will be deleted. This can't be undone.",
    },
    search: 'Search quizzes',
    quizCount: '{count, plural, one {# quiz} other {# quizzes}}',
  },
);
