import { defineMessages } from '../core';

/** Hộp thoại nhập câu hỏi từ file JSON, CSV, Excel (ImportQuestionsDialog.tsx). */
export const dImportQuestions = defineMessages(
  {
    tooLarge: 'Chọn file có dữ liệu, tối đa 2 MB.',
    readFailed: 'Không đọc được file. Thử lại.',
    imported: 'Đã nhập {count} câu hỏi',
    importFailed: 'Không nhập được file. Thử lại.',
    titleInto: 'Nhập thêm câu hỏi từ file',
    titleNew: 'Tạo quiz từ file',
    processing: 'Đang xử lý…',
    submit: 'Nhập câu hỏi',
    intro:
      'JSON, CSV UTF-8 hoặc Excel (.xlsx). Tối đa 2 MB, 200 câu mỗi file; một quiz tối đa 100 câu. Có lỗi ở bất kỳ dòng nào sẽ không nhập câu nào.',
    templateFile: 'mau-cau-hoi.{format}',
    templateFailed: 'Không tải được mẫu.',
    downloadTemplate: 'Tải mẫu .{format}',
    hideGuide: 'Ẩn hướng dẫn',
    showGuide: 'Hướng dẫn định dạng',
    guide: {
      headerBefore: 'CSV/Excel có dòng tiêu đề:',
      headerAfter: '. JSON là mảng câu hỏi.',
      type: 'type: mã dạng câu; bỏ trống là SINGLE_CHOICE.',
      options:
        'option1..6: lựa chọn; ORDERING là thứ tự đúng, MATCHING là “vế trái | vế phải” (3–6 cặp).',
      answer:
        'answer: A..D hoặc 1..4 cho một đáp án; A,C cho nhiều đáp án; Đúng/Sai cho TRUE_FALSE; đáp án điền cách nhau bằng |.',
      blank:
        'ORDERING, MATCHING, POLL, OPEN_ENDED để trống answer. Các quy tắc so đáp án điền và giới hạn ký tự nâng cao đặt trong JSON hoặc sửa sau khi nhập.',
    },
    chooseFile: 'Chọn file',
    browse: 'Chọn file từ máy',
    noFile: 'Chưa chọn file nào',
    errorTitle: 'Chưa nhập được file',
    summary: '{valid} câu hợp lệ, {issues} lỗi.',
    fixFirst: 'Sửa hết lỗi trước khi nhập',
    row: 'Dòng {row}',
    quizName: 'Tên quiz',
  },
  {
    tooLarge: 'Choose a file with data, up to 2 MB.',
    readFailed: "Couldn't read the file. Try again.",
    imported: 'Imported {count} questions',
    importFailed: "Couldn't import the file. Try again.",
    titleInto: 'Import more questions from file',
    titleNew: 'Create quiz from file',
    processing: 'Processing…',
    submit: 'Import questions',
    intro:
      'JSON, UTF-8 CSV or Excel (.xlsx). Up to 2 MB and 200 questions per file; a quiz can have at most 100 questions. If any row has an error, nothing is imported.',
    templateFile: 'question-template.{format}',
    templateFailed: "Couldn't download the template.",
    downloadTemplate: 'Download .{format} template',
    hideGuide: 'Hide guide',
    showGuide: 'Format guide',
    guide: {
      headerBefore: 'CSV/Excel needs a header row:',
      headerAfter: '. JSON is an array of questions.',
      type: 'type: question type code; empty means SINGLE_CHOICE.',
      options:
        'option1..6: options; for ORDERING, the correct order; for MATCHING, “left | right” (3–6 pairs).',
      answer:
        'answer: A..D or 1..4 for single choice; A,C for multiple choice; true/false for TRUE_FALSE; separate fill-in answers with |.',
      blank:
        'Leave answer empty for ORDERING, MATCHING, POLL, OPEN_ENDED. Advanced fill-in matching rules and character limits go in JSON or can be edited after import.',
    },
    chooseFile: 'Choose file',
    browse: 'Browse files',
    noFile: 'No file chosen',
    errorTitle: "Couldn't import the file",
    summary: '{valid} valid questions, {issues} errors.',
    fixFirst: 'Fix all errors before importing',
    row: 'Row {row}',
    quizName: 'Quiz name',
  },
);
