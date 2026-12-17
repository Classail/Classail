import { defineMessages } from '@classail/web-core/i18n';

/** Trang mẫu định dạng file nhập câu hỏi (ImportFormatGuide.tsx). */
export const dImportFormat = defineMessages(
  {
    title: 'Mẫu định dạng file nhập câu hỏi',
    sub: 'Cột, cách ghi đáp án và ví dụ đủ các dạng câu cho từng loại file.',
    rules: {
      title: 'Quy tắc chung',
      formats: 'Nhận file JSON, CSV (UTF-8) hoặc Excel (.xlsx).',
      limits:
        'Mỗi file tối đa {mb} MB và {count} câu, bằng giới hạn của một quiz vì mỗi lần nhập ghi vào một quiz. Nhập thêm vào quiz đang có thì tổng số câu cũng tối đa {count}.',
      reject:
        'Có lỗi ở bất kỳ dòng nào thì cả file bị từ chối, không câu nào được nhập. Hộp nhập liệt kê từng dòng lỗi để bạn sửa.',
      after:
        'Câu điền đáp án nhập từ CSV, Excel dùng cách so mặc định; chỉnh thêm trên trang soạn quiz.',
    },
    tabsLabel: 'Loại file',
    tab: { csv: 'CSV', xlsx: 'Excel', json: 'JSON' },
    intro: {
      csv: 'File văn bản UTF-8. Dòng đầu là tiêu đề cột, mỗi dòng sau là một câu. Ô có dấu phẩy thì bọc trong nháy kép, ví dụ "A,C".',
      xlsx: 'Hệ thống đọc trang tính đầu tiên. Dòng 1 là tiêu đề cột, mỗi dòng sau là một câu. Không dùng công thức trong ô.',
      json: 'Một mảng, mỗi phần tử là một câu hỏi với trường type, text và các trường riêng của dạng câu. JSON đặt được cả cách so đáp án điền và giới hạn ký tự của câu trả lời mở.',
    },
    download: 'Tải file mẫu .{format}',
    templateFile: 'mau-cau-hoi.{format}',
    downloadFailed: 'Không tải được file mẫu. Thử lại.',
    copy: {
      csv: 'Sao chép nội dung CSV',
      xlsx: 'Sao chép bảng để dán vào Excel',
      json: 'Sao chép JSON',
    },
    copied: 'Đã sao chép ví dụ',
    copyFailed:
      'Không sao chép được. Chọn nội dung ví dụ rồi sao chép thủ công.',
    columns: {
      title: 'Các cột',
      caption: 'Các cột của file, theo đúng thứ tự từ trái sang phải',
      column: 'Cột',
      meaning: 'Ý nghĩa',
      type: 'Mã dạng câu, xem bảng bên dưới. Bỏ trống là {fallback}.',
      text: 'Nội dung câu hỏi, tối đa {max} ký tự.',
      options:
        'Lựa chọn, mục cần sắp xếp hoặc cặp cần ghép, mỗi ô một mục, tối đa {max} ký tự. Để trống ô không dùng.',
      answer: 'Đáp án đúng, cách ghi theo dạng câu ở bảng bên dưới.',
    },
    types: {
      title: 'Cách ghi theo dạng câu',
      caption: 'Cách điền từng dạng câu',
      kind: 'Dạng câu',
      code: 'Mã type',
      options: 'option1 … option6',
      answer: 'answer',
      fields: 'Trường riêng',
      meaning: 'Cách ghi',
      empty: 'Để trống',
      optionsRule: {
        choice: 'Đúng {count} lựa chọn',
        ordering: '{min} đến {max} mục, theo thứ tự đúng',
        matching: '{min} đến {max} cặp, mỗi ô ghi “vế trái | vế phải”',
        poll: '{min} đến {max} lựa chọn',
      },
      answerRule: {
        SINGLE_CHOICE: 'Một chữ cái A–D hoặc số 1–4, ví dụ B',
        MULTIPLE_CHOICE:
          'Các chữ cái cách nhau bằng dấu phẩy, ví dụ A,C (ở CSV bọc nháy kép)',
        TRUE_FALSE: 'Đúng hoặc Sai (true, false cũng được)',
        FILL_IN:
          '1 đến {max} đáp án chấp nhận, cách nhau bằng |, ví dụ CSC10004|CSC 10004',
        ungraded: 'Để trống, dạng này không tính điểm',
      },
      json: {
        SINGLE_CHOICE:
          'options: {count} lựa chọn; correctIndex: vị trí đáp án đúng, tính từ 0 (0 là A).',
        MULTIPLE_CHOICE:
          'options: {count} lựa chọn; correctIndexes: mảng vị trí các đáp án đúng, tính từ 0.',
        TRUE_FALSE: 'correct: true là Đúng, false là Sai.',
        FILL_IN:
          'acceptedAnswers: 1 đến {max} đáp án chấp nhận. Bốn trường true/false đặt cách so (phân biệt hoa thường, bỏ dấu, bỏ khoảng trắng, đáp án số); bỏ qua là false.',
        ORDERING: 'items: {min} đến {max} mục, theo thứ tự đúng.',
        MATCHING:
          'pairs: {min} đến {max} cặp đúng, mỗi cặp có left (vế trái) và right (vế phải).',
        POLL: 'options: {min} đến {max} lựa chọn, không có đáp án đúng.',
        OPEN_ENDED:
          'maxLength: số ký tự tối đa của câu trả lời, đến {max}; bỏ qua là {fallback}.',
      },
    },
    example: {
      title: 'Ví dụ đủ {count} dạng câu',
      tableCaption: 'File ví dụ, dòng đầu là tiêu đề cột, mỗi dòng sau một câu',
      fileLabel: 'Nội dung file {format} ví dụ',
      hint: 'Sao chép ví dụ, lưu thành file .{format} rồi nhập thử để xem hộp nhập đọc file thế nào.',
      hintXlsx:
        'Sao chép bảng, dán vào ô A1 của trang tính mới trong Excel, lưu thành .xlsx rồi nhập thử.',
    },
  },
  {
    title: 'Question import file format',
    sub: 'Columns, how to write answers, and an example with every question type for each file type.',
    rules: {
      title: 'General rules',
      formats: 'Accepts JSON, CSV (UTF-8) or Excel (.xlsx) files.',
      limits:
        'Up to {mb} MB and {count} questions per file, the same limit as one quiz because each import goes into one quiz. When importing into an existing quiz, the total is also at most {count}.',
      reject:
        'If any row has an error, the whole file is rejected and no questions are imported. The import dialog lists each row with an error so you can fix it.',
      after:
        'Fill-in questions imported from CSV or Excel use the default matching rules; adjust them in the quiz editor.',
    },
    tabsLabel: 'File type',
    tab: { csv: 'CSV', xlsx: 'Excel', json: 'JSON' },
    intro: {
      csv: 'A UTF-8 text file. The first row holds the column headers; each following row is one question. Wrap a cell that contains a comma in double quotes, for example "A,C".',
      xlsx: 'Only the first worksheet is read. Row 1 holds the column headers; each following row is one question. Do not use formulas in cells.',
      json: 'An array where each item is one question with type, text and the fields of its question type. JSON can also set fill-in matching rules and the character limit of open-ended answers.',
    },
    download: 'Download .{format} template',
    templateFile: 'question-template.{format}',
    downloadFailed: "Couldn't download the template. Try again.",
    copy: {
      csv: 'Copy CSV content',
      xlsx: 'Copy table to paste into Excel',
      json: 'Copy JSON',
    },
    copied: 'Example copied',
    copyFailed: "Couldn't copy. Select the example and copy it manually.",
    columns: {
      title: 'Columns',
      caption: 'File columns, in order from left to right',
      column: 'Column',
      meaning: 'Meaning',
      type: 'Question type code, see the table below. Empty means {fallback}.',
      text: 'Question text, up to {max} characters.',
      options:
        'Options, items to order or pairs to match, one per cell, up to {max} characters each. Leave unused cells empty.',
      answer:
        'The correct answer, written as shown for each question type below.',
    },
    types: {
      title: 'How to fill in each question type',
      caption: 'How to fill in each question type',
      kind: 'Question type',
      code: 'type code',
      options: 'option1 … option6',
      answer: 'answer',
      fields: 'Type fields',
      meaning: 'How to write',
      empty: 'Leave empty',
      optionsRule: {
        choice: 'Exactly {count} options',
        ordering: '{min} to {max} items, in the correct order',
        matching: '{min} to {max} pairs, each cell “left | right”',
        poll: '{min} to {max} options',
      },
      answerRule: {
        SINGLE_CHOICE: 'One letter A–D or number 1–4, for example B',
        MULTIPLE_CHOICE:
          'Letters separated by commas, for example A,C (quoted in CSV)',
        TRUE_FALSE: 'Đúng or Sai (true or false also work)',
        FILL_IN:
          '1 to {max} accepted answers separated by |, for example CSC10004|CSC 10004',
        ungraded: 'Leave empty; this type is not scored',
      },
      json: {
        SINGLE_CHOICE:
          'options: {count} options; correctIndex: position of the correct answer, starting at 0 (0 is A).',
        MULTIPLE_CHOICE:
          'options: {count} options; correctIndexes: array of correct positions, starting at 0.',
        TRUE_FALSE: 'correct: true means True, false means False.',
        FILL_IN:
          'acceptedAnswers: 1 to {max} accepted answers. Four true/false fields set the matching rules (case sensitive, ignore diacritics, ignore spaces, numeric answer); omitted means false.',
        ORDERING: 'items: {min} to {max} items, in the correct order.',
        MATCHING:
          'pairs: {min} to {max} correct pairs, each with left and right.',
        POLL: 'options: {min} to {max} options, with no correct answer.',
        OPEN_ENDED:
          'maxLength: maximum answer length in characters, up to {max}; omitted means {fallback}.',
      },
    },
    example: {
      title: 'Example with all {count} question types',
      tableCaption:
        'Example file; the first row is the header, each following row is one question',
      fileLabel: 'Example {format} file content',
      hint: 'Copy the example, save it as a .{format} file, then import it to see how the dialog reads it.',
      hintXlsx:
        'Copy the table, paste it into cell A1 of a new Excel worksheet, save as .xlsx, then import it.',
    },
  },
);
