import { defineMessages } from '@classail/web-core/i18n';

/** Hộp thoại nhập câu hỏi từ file JSON, CSV, Excel (ImportQuestionsDialog.tsx). */
export const dImportQuestions = defineMessages(
  {
    tooLarge: 'Chọn file có dữ liệu, tối đa {mb} MB.',
    readFailed: 'Không đọc được file. Thử lại.',
    imported: 'Đã nhập {count} câu hỏi',
    importFailed: 'Không nhập được file. Thử lại.',
    titleInto: 'Nhập thêm câu hỏi từ file',
    titleNew: 'Tạo quiz từ file',
    processing: 'Đang xử lý…',
    submit: 'Nhập câu hỏi',
    intro:
      'Nhận file JSON, CSV (UTF-8) hoặc Excel (.xlsx), tối đa {mb} MB. Mỗi lần nhập ghi vào một quiz, mà một quiz tối đa {count} câu, nên mỗi file cũng tối đa {count} câu.',
    introInto:
      'Quiz đang có {current} câu; sau khi nhập, tổng số câu tối đa {count}.',
    overTotal:
      'Quiz đang có {current} câu, file có {incoming} câu: vượt giới hạn {max} câu của một quiz. Bỏ bớt câu trong file hoặc trong quiz rồi chọn lại file.',
    reject:
      'Có lỗi ở bất kỳ dòng nào thì cả file bị từ chối. Xem trước sẽ liệt kê từng dòng lỗi để bạn sửa.',
    formatGuide: 'Xem mẫu định dạng',
    newTab: '(mở ở thẻ mới)',
    templateFile: 'mau-cau-hoi.{format}',
    templateFailed: 'Không tải được file mẫu. Thử lại.',
    downloadTemplate: 'Tải mẫu .{format}',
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
    tooLarge: 'Choose a file with data, up to {mb} MB.',
    readFailed: "Couldn't read the file. Try again.",
    imported: 'Imported {count, plural, one {# question} other {# questions}}',
    importFailed: "Couldn't import the file. Try again.",
    titleInto: 'Import more questions from file',
    titleNew: 'Create quiz from file',
    processing: 'Processing…',
    submit: 'Import questions',
    intro:
      'Accepts JSON, CSV (UTF-8) or Excel (.xlsx) files, up to {mb} MB. Each import goes into one quiz, and a quiz can have at most {count} questions, so a file can have at most {count} questions too.',
    introInto:
      'This quiz has {current} questions; after importing, it can have at most {count} in total.',
    overTotal:
      'This quiz has {current} questions and the file has {incoming}: that exceeds the {max}-question limit for a quiz. Remove some questions from the file or the quiz, then choose the file again.',
    reject:
      'If any row has an error, the whole file is rejected. The preview lists each row with an error so you can fix it.',
    formatGuide: 'View format guide',
    newTab: '(opens in a new tab)',
    templateFile: 'question-template.{format}',
    templateFailed: "Couldn't download the template.",
    downloadTemplate: 'Download .{format} template',
    chooseFile: 'Choose file',
    browse: 'Browse files',
    noFile: 'No file chosen',
    errorTitle: "Couldn't import the file",
    summary:
      '{valid, plural, one {# valid question} other {# valid questions}}, {issues, plural, one {# error} other {# errors}}.',
    fixFirst: 'Fix all errors before importing',
    row: 'Row {row}',
    quizName: 'Quiz name',
  },
);
