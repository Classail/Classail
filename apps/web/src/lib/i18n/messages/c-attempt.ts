import { defineMessages } from '@aquora/web-core/i18n';

/** Màn làm bài (S-04, S-05, S-08) và kết quả bài tự làm (S-06, S-07). */
export const cAttempt = defineMessages(
  {
    nav: {
      label: 'Điều hướng câu',
      item: 'Câu {n}, {state}',
      answered: 'đã trả lời',
      unanswered: 'chưa trả lời',
      viewing: ' (đang xem)',
    },
    editor: {
      choices: 'Các lựa chọn',
      true: 'Đúng',
      false: 'Sai',
      answer: 'Câu trả lời',
      notMatched: 'Chưa ghép',
      up: 'Lên',
      down: 'Xuống',
      moveUp: 'Đưa {item} lên',
      moveDown: 'Đưa {item} xuống',
      movedTo: '{item} ở vị trí {position} / {total}.',
      orderHint: 'Dùng nút Lên, Xuống để xếp các mục theo đúng thứ tự.',
      multiHint: 'Chọn tất cả đáp án đúng.',
      questionAnnounce: 'Câu {n}/{total}: {text}',
    },
    attempt: {
      title: 'Làm bài',
      questionTitle: 'Câu {n}/{total}',
      saveFailed: 'Chưa lưu được câu trả lời.',
      loadErrorTitle: 'Không tải được câu hỏi',
      loadErrorText:
        'Đáp án đã chọn vẫn được giữ. Kiểm tra mạng rồi bấm Thử lại.',
      submitted: 'Đã nộp bài',
      submitFailed: 'Chưa nộp được bài. Thử lại.',
      submit: 'Nộp bài',
      viewStatus: 'Xem trạng thái',
      prev: 'Câu trước',
      next: 'Câu tiếp',
      offline: 'Chưa lưu được câu {list}. Kiểm tra mạng rồi bấm Thử lại.',
      offlineSub: 'Các câu đã lưu trước đó vẫn an toàn.',
    },
    confirm: {
      title: 'Nộp bài?',
      review: 'Xem lại',
      empties: 'Còn {count} câu chưa trả lời: câu {list}. ',
      complete: 'Bạn đã trả lời đủ {total} câu. ',
      final:
        'Sau khi nộp không sửa được. Nộp lại sau đó chỉ trả về cùng trạng thái đã nộp.',
    },
    submitError: {
      title: 'Chưa nộp được bài',
      later: 'Để sau',
      text: 'Mạng không ổn định. Bài của bạn vẫn được lưu, chưa bị tính là đã nộp. Bấm Thử lại để nộp.',
    },
    conflict: {
      title: 'Bài đã được cập nhật ở thiết bị khác',
      reload: 'Tải lại',
      and: ' và ',
      questionsOne:
        'Câu {list} vừa được trả lời trên thiết bị khác lúc {time}. ',
      questionsMany:
        'Câu {list} vừa được trả lời trên thiết bị khác lúc {time}. ',
      updated: 'Bài vừa được cập nhật trên thiết bị khác lúc {time}. ',
      next: 'Tải lại để tiếp tục từ bản mới nhất; không có câu nào bị ghi đè.',
    },
    closed: {
      title: 'Bài đã đóng',
      viewResult: 'Xem kết quả',
      text: 'Giáo viên đã đóng bài. Lượt của bạn được chốt với {answered}/{total} câu đã trả lời. Kết quả hiện ở Trang chính.',
    },
    result: {
      title: 'Kết quả',
      errorTitle: 'Không tải được kết quả',
      errorText: 'Kết quả của bạn vẫn an toàn. Kiểm tra mạng rồi bấm Thử lại.',
      forbiddenTitle: 'Bạn không xem được kết quả này',
      forbiddenText:
        'Kết quả chỉ hiện cho người đã làm bài này. Nếu bạn nghĩ đây là nhầm lẫn, hỏi giáo viên của lớp.',
      submittedTitle: 'Đã nộp bài',
      submittedText:
        'Chờ giáo viên đóng bài để xem điểm và đáp án. Bạn sẽ thấy kết quả ở Trang chính.',
      rowAssignment: 'Bài',
      rowSubmittedAt: 'Nộp lúc',
      rowAttempt: 'Lượt làm',
      notTakenTitle: 'Bạn chưa làm bài này',
      notTakenText:
        'Bài đã đóng khi bạn chưa bắt đầu nên không có lượt làm hay điểm.',
      closedSuffix: '{where} · Đã đóng',
      points: 'điểm',
      accuracy: 'độ chính xác',
      correctCount: '{count} đúng',
      wrongCount: '{count} sai',
      blankCount: '{count} chưa trả lời',
      autoClosedTitle: 'Lượt của bạn bị chốt khi đóng bài',
      autoClosedText:
        'Bài được đóng khi bạn chưa nộp; các câu đã chọn được tính, câu chưa làm tính là chưa trả lời.',
      review: 'Xem lại từng câu',
      ungraded: 'Không chấm',
      blank: 'Chưa trả lời',
      correct: 'Đúng',
      wrong: 'Sai',
      questionLine: 'Câu {n} · {text}',
      yourAnswer: 'Bạn trả lời {answer}',
      correctPublished: 'Đáp án đúng được công bố trong dữ liệu chấm',
    },
  },
  {
    nav: {
      label: 'Question navigation',
      item: 'Question {n}, {state}',
      answered: 'answered',
      unanswered: 'not answered',
      viewing: ' (current)',
    },
    editor: {
      choices: 'Choices',
      true: 'True',
      false: 'False',
      answer: 'Answer',
      notMatched: 'Not matched',
      up: 'Up',
      down: 'Down',
      moveUp: 'Move {item} up',
      moveDown: 'Move {item} down',
      movedTo: '{item} is now at position {position} of {total}.',
      orderHint: 'Use Up and Down to put the items in the right order.',
      multiHint: 'Select all correct answers.',
      questionAnnounce: 'Question {n}/{total}: {text}',
    },
    attempt: {
      title: 'Assignment',
      questionTitle: 'Question {n}/{total}',
      saveFailed: "Couldn't save your answer.",
      loadErrorTitle: "Couldn't load the questions",
      loadErrorText:
        'Your selected answers are kept. Check your connection, then select Try again.',
      submitted: 'Submitted',
      submitFailed: "Couldn't submit. Try again.",
      submit: 'Submit',
      viewStatus: 'View status',
      prev: 'Previous',
      next: 'Next',
      offline:
        "Couldn't save question {list}. Check your connection, then select Try again.",
      offlineSub: 'Questions saved earlier are safe.',
    },
    confirm: {
      title: 'Submit assignment?',
      review: 'Review',
      empties: 'Unanswered questions ({count}): {list}. ',
      complete:
        "You've answered {total, plural, one {the only question} other {all # questions}}. ",
      final:
        "You can't make changes after submitting. Submitting again only returns the same submitted state.",
    },
    submitError: {
      title: "Couldn't submit",
      later: 'Later',
      text: "Your connection is unstable. Your work is still saved and hasn't been counted as submitted. Select Try again to submit.",
    },
    conflict: {
      title: 'This assignment was updated on another device',
      reload: 'Reload',
      and: ' and ',
      questionsOne:
        'Question {list} was just answered on another device at {time}. ',
      questionsMany:
        'Questions {list} were just answered on another device at {time}. ',
      updated: 'The assignment was just updated on another device at {time}. ',
      next: 'Reload to continue from the latest version; no answers were overwritten.',
    },
    closed: {
      title: 'Assignment closed',
      viewResult: 'View result',
      text: 'Your teacher closed the assignment. Your attempt was locked with {answered}/{total, plural, one {# question} other {# questions}} answered. Results will appear on Home.',
    },
    result: {
      title: 'Result',
      errorTitle: "Couldn't load the result",
      errorText:
        'Your result is safe. Check your connection, then select Try again.',
      forbiddenTitle: "You can't view this result",
      forbiddenText:
        "Results are only shown to people who took this assignment. If you think this is a mistake, ask the class's teacher.",
      submittedTitle: 'Submitted',
      submittedText:
        'Wait for your teacher to close the assignment to see your score and answers. Your result will appear on Home.',
      rowAssignment: 'Assignment',
      rowSubmittedAt: 'Submitted at',
      rowAttempt: 'Attempt',
      notTakenTitle: "You didn't take this assignment",
      notTakenText:
        'The assignment closed before you started, so there is no attempt or score.',
      closedSuffix: '{where} · Closed',
      points: 'points',
      accuracy: 'accuracy',
      correctCount: '{count} correct',
      wrongCount: '{count} wrong',
      blankCount: '{count} unanswered',
      autoClosedTitle: 'Your attempt was locked when the assignment closed',
      autoClosedText:
        "The assignment closed before you submitted; your selected answers count, and questions you didn't answer count as unanswered.",
      review: 'Review each question',
      ungraded: 'Not graded',
      blank: 'Unanswered',
      correct: 'Correct',
      wrong: 'Wrong',
      questionLine: 'Question {n} · {text}',
      yourAnswer: 'Your answer: {answer}',
      correctPublished: 'The correct answer is published in the grading data',
    },
  },
);
