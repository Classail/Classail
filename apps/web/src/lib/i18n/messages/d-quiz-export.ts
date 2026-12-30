import { defineMessages } from '@classail/web-core/i18n';

/** Hộp thoại xuất câu hỏi ra tệp CSV, Excel (ExportQuestionsDialog.tsx). */
export const dQuizExport = defineMessages(
  {
    title: 'Xuất câu hỏi ra tệp',
    intro:
      'Tệp theo đúng mẫu nhập: sửa hàng loạt trong Excel rồi nhập lại, hoặc nhập vào quiz khác.',
    formatLabel: 'Định dạng',
    format: {
      csv: 'CSV (UTF-8)',
      xlsx: 'Excel (.xlsx)',
    },
    formatSub: {
      csv: 'Mở được bằng Excel, Google Trang tính và mọi trình soạn văn bản.',
      xlsx: 'Một trang tính, dòng đầu là tên cột.',
    },
    scope:
      'Tệp chỉ chứa câu hỏi. Tên, mô tả và ảnh bìa của quiz không nằm trong tệp.',
    warningTitle: 'Một số câu không giữ nguyên khi nhập lại',
    warning: {
      incomplete:
        'Câu {question} chưa đủ nội dung: nhập lại sẽ báo lỗi ở dòng {row}.',
      fillInMatching:
        'Câu {question}: mẫu không có cách so đáp án (phân biệt hoa thường, bỏ dấu, bỏ khoảng trắng, so theo số). Nhập lại sẽ dùng cách so mặc định.',
      openEndedMaxLength:
        'Câu {question}: mẫu không có giới hạn ký tự của câu trả lời. Nhập lại sẽ dùng {max} ký tự.',
      images:
        'Câu {question}: ảnh không nằm trong tệp, nhập lại phải thêm ảnh.',
      separator:
        'Câu {question}: đáp án hoặc cặp ghép chứa ký tự "|", mẫu dùng ký tự này để tách nên nhập lại sẽ sai.',
    },
    empty: 'Quiz chưa có câu hỏi nào để xuất.',
    loading: 'Đang tải câu hỏi…',
    loadFailed: 'Không tải được câu hỏi của quiz. Thử lại.',
    exportFailed: 'Không tạo được tệp. Thử lại.',
    download: 'Tải tệp',
    preparing: 'Đang tạo tệp…',
    exported: 'Đã xuất {count} câu hỏi',
    sheetName: 'Câu hỏi',
    fileFallback: 'cau-hoi',
  },
  {
    title: 'Export questions to file',
    intro:
      'The file follows the import template: edit in bulk in Excel and import it back, or import it into another quiz.',
    formatLabel: 'Format',
    format: {
      csv: 'CSV (UTF-8)',
      xlsx: 'Excel (.xlsx)',
    },
    formatSub: {
      csv: 'Opens in Excel, Google Sheets and any text editor.',
      xlsx: 'One sheet, the first row holds the column names.',
    },
    scope:
      'The file only holds questions. The quiz name, description and cover image are not included.',
    warningTitle: 'Some questions will change when imported back',
    warning: {
      incomplete:
        'Question {question} is incomplete: importing it back reports an error on row {row}.',
      fillInMatching:
        'Question {question}: the template has no answer matching rules (case sensitive, ignore accents, ignore spaces, numeric). Importing back uses the default rules.',
      openEndedMaxLength:
        'Question {question}: the template has no answer length limit. Importing back uses {max} characters.',
      images:
        'Question {question}: images are not in the file. Add them again after importing.',
      separator:
        'Question {question}: an answer or matching pair contains "|", which the template uses as a separator, so importing back splits it wrongly.',
    },
    empty: 'This quiz has no questions to export.',
    loading: 'Loading questions…',
    loadFailed: "Couldn't load the quiz questions. Try again.",
    exportFailed: "Couldn't create the file. Try again.",
    download: 'Download file',
    preparing: 'Creating file…',
    exported: 'Exported {count, plural, one {# question} other {# questions}}',
    sheetName: 'Questions',
    fileFallback: 'questions',
  },
);
