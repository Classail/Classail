import { defineMessages } from '@classail/web-core/i18n';

/** Màn người học: trang chính, lớp của tôi, vào lớp, lịch sử, điểm của tôi, bài tự luận, trước khi làm bài. */
export const cLearner = defineMessages(
  {
    date: {
      today: 'Hôm nay',
    },
    card: {
      viaLink: 'Giao qua link',
      openProgress: 'Đang mở · {answered}/{total} câu',
      continue: 'Tiếp tục làm bài',
      open: 'Đang mở',
      start: 'Bắt đầu làm bài',
      waiting: 'Chờ công bố',
      submitted: 'Đã nộp',
      correctOf: '{correct}/{total} đúng',
      noSubmission: 'Không có lượt nộp',
      closed: 'Đã chốt · {got}',
      viewResult: 'Xem kết quả',
      viewDetails: 'Xem chi tiết',
    },
    common: {
      backHome: 'Về Trang chủ',
      backToTournament: 'Quay lại giải đấu',
      joinByCode: 'Vào nhóm bằng mã',
    },
    home: {
      errorTitle: 'Không tải được bài được giao',
      errorText:
        'Máy chủ không phản hồi. Bài đang làm của bạn vẫn được lưu; bấm Thử lại.',
      emptyTitle: 'Chưa có bài nào được giao',
      emptyText:
        'Vào nhóm bằng mã chủ nhóm đưa để nhận bài và tham gia live của nhóm.',
      assigned: 'Bài được giao',
      classLabel: 'Nhóm',
      allClasses: 'Tất cả nhóm',
      statusLabel: 'Trạng thái',
      allStatuses: 'Tất cả trạng thái',
      statusTodo: 'Chưa làm',
      statusDoing: 'Đang làm',
      statusWaiting: 'Đã nộp',
      statusClosed: 'Đã đóng',
      noMatch: 'Không có bài phù hợp với bộ lọc.',
    },
    join: {
      title: 'Vào nhóm',
      notJoined: 'Chưa vào được nhóm. Thử lại.',
      hint: 'Chủ nhóm lấy mã này ở trang của nhóm.',
      presetNamed:
        'Mã được điền sẵn từ mã QR bạn vừa quét (nhóm {name}). Kiểm tra rồi bấm Vào nhóm.',
      preset:
        'Mã được điền sẵn từ mã QR bạn vừa quét. Kiểm tra rồi bấm Vào nhóm.',
      invalid: 'Mã không hợp lệ hoặc nhóm đã lưu trữ. Hỏi chủ nhóm mã mới.',
      archived:
        'Nhóm này đã lưu trữ và không nhận thành viên mới. Hỏi chủ nhóm.',
      submit: 'Vào nhóm',
      openGroup: 'Mở nhóm',
      codeLabel: 'Mã nhóm',
      codePlaceholder: '6 ký tự, ví dụ K7P2QX',
      signedInAs: 'Bạn đã đăng nhập là {name}',
      signedInText:
        'Vào nhóm bằng tài khoản này. Mỗi người chỉ tham gia mỗi nhóm một lần.',
      alreadyMember: 'Bạn đã là thành viên nhóm {name}',
      joined: 'Đã vào nhóm {name}',
      joinedInfo: 'Chủ nhóm: {teacher}, {count} thành viên. ',
      joinedNext: 'Bài giao mới sẽ hiện ở Trang chủ.',
    },
    grades: {
      title: 'Điểm của tôi',
      errorTitle: 'Không tải được điểm',
      emptyTitle: 'Chưa có lớp đang học',
      emptyText: 'Vào lớp để theo dõi điểm đã công bố của bạn.',
      courseCode: 'Mã môn: {code}',
      average: 'Trung bình (thang 10):',
      noGrade: 'Chưa có điểm',
      noPublished: 'Lớp chưa có điểm đã công bố.',
      regionLabel: 'Điểm của tôi tại {name}',
      correctOf: '{correct}/{total} câu đúng',
      notJoined: 'Chưa tham gia',
      scale10: 'thang 10',
      publishedOn: 'Công bố {date}',
    },
    essay: {
      title: 'Bài tự luận',
      errorTitle: 'Chưa xem được điểm bài này',
      total: 'thang 10 · {points}/{max} điểm',
      question: 'Câu {n} · {points}/{max} điểm',
      comment: 'Nhận xét:',
    },
    intro: {
      fallbackTitle: 'Bài được giao',
      errorTitle: 'Không mở được bài',
      errorText:
        'Chưa lấy được thông tin bài và lượt của bạn. Thử lại; tiến độ đã lưu không bị mất.',
      notFoundTitle: 'Không tìm thấy bài',
      notFoundText:
        'Bài này không còn hoặc đường dẫn chưa đúng. Về Trang chủ để chọn bài khác.',
      questions: 'câu',
      noTimeLimit: 'Không giới hạn giờ',
      timeLimit: 'Giới hạn {minutes} phút',
      otherClassTitle: 'Bài này được giao cho lớp khác',
      otherClassText:
        'Bạn không trong danh sách {list} lúc giao bài. Hỏi giáo viên để được thêm vào lớp.',
      assignedList: 'được giao',
      startFailed: 'Chưa bắt đầu được bài. Thử lại.',
      yourAttempt: 'Lượt của bạn',
      answeredBefore: 'Đã trả lời',
      answeredAfter: 'câu.',
      startHint: 'Bấm Bắt đầu để tạo lượt. Có thể dừng và tiếp tục sau.',
      startHintTimed:
        'Bấm Bắt đầu thì đồng hồ {minutes} phút bắt đầu chạy. Thoát ra đồng hồ vẫn chạy.',
      fact: {
        timeLimit: 'Giới hạn thời gian',
        minutes: '{count} phút',
        noLimit: 'Không giới hạn',
        questions: 'Số câu',
        questionCount: '{count} câu',
        notStarted: 'Chưa bắt đầu',
        answered: 'Đã trả lời {done}/{total} câu',
      },
      shortTitle: 'Bắt đầu bây giờ bạn chỉ có {span}',
      shortTextTimed:
        'Hạn nộp đến trước khi hết {minutes} phút. Tới hạn, bài được chốt với các câu đã lưu.',
      shortText: 'Tới hạn nộp, bài được chốt với các câu đã lưu.',
      once: 'Mỗi tài khoản làm một lượt. Câu trả lời lưu ngay khi chạm; dừng lại rồi làm tiếp sau cũng được.',
      onceTimed:
        'Mỗi tài khoản làm một lượt. Câu trả lời lưu ngay khi chạm. Thoát ra thì đồng hồ vẫn chạy.',
      oneAttemptTitle: 'Mỗi tài khoản một lượt',
      resumeText:
        'Bạn tiếp tục đúng chỗ đã dừng, trên bất kỳ thiết bị nào. Câu đã chọn được lưu ngay.',
      startText:
        'Nộp xong không sửa được. Chưa nộp thì bài vẫn mở đến khi giáo viên đóng.',
      startTextTimed:
        'Nộp xong không sửa được. Hết giờ thì bài tự chốt với các câu đã lưu.',
    },
  },
  {
    date: {
      today: 'Today',
    },
    card: {
      viaLink: 'Assigned by link',
      openProgress: 'Open · {answered}/{total} answered',
      continue: 'Continue assignment',
      open: 'Open',
      start: 'Start assignment',
      waiting: 'Awaiting results',
      submitted: 'Submitted',
      correctOf: '{correct}/{total} correct',
      noSubmission: 'No submission',
      closed: 'Closed · {got}',
      viewResult: 'View result',
      viewDetails: 'View details',
    },
    common: {
      backHome: 'Back to home',
      backToTournament: 'Back to tournament',
      joinByCode: 'Join a group with a code',
    },
    home: {
      errorTitle: "Couldn't load your assignments",
      errorText:
        "The server isn't responding. Your work in progress is still saved; select Try again.",
      emptyTitle: 'No assignments yet',
      emptyText:
        'Join a group with the code from its owner to get assignments and take part in its live sessions.',
      assigned: 'Assignments',
      classLabel: 'Group',
      allClasses: 'All groups',
      statusLabel: 'Status',
      allStatuses: 'All statuses',
      statusTodo: 'Not started',
      statusDoing: 'In progress',
      statusWaiting: 'Submitted',
      statusClosed: 'Closed',
      noMatch: 'No assignments match the filters.',
    },
    join: {
      title: 'Join a group',
      notJoined: "Couldn't join the group. Try again.",
      hint: 'The owner finds this code on the group page.',
      presetNamed:
        'The code was filled in from the QR code you just scanned (group {name}). Check it, then select Join group.',
      preset:
        'The code was filled in from the QR code you just scanned. Check it, then select Join group.',
      invalid:
        'The code is invalid or the group is archived. Ask the owner for a new code.',
      archived:
        "This group is archived and isn't accepting new members. Ask the owner.",
      submit: 'Join group',
      openGroup: 'Open group',
      codeLabel: 'Group code',
      codePlaceholder: '6 characters, e.g. K7P2QX',
      signedInAs: "You're signed in as {name}",
      signedInText:
        'You will join with this account. Each person can join a group only once.',
      alreadyMember: "You're already a member of {name}",
      joined: 'Joined {name}',
      joinedInfo:
        'Owner: {teacher}, {count, plural, one {# member} other {# members}}. ',
      joinedNext: 'New assignments will appear on Home.',
    },
    grades: {
      title: 'My grades',
      errorTitle: "Couldn't load grades",
      emptyTitle: 'No active classes',
      emptyText: 'Join a class to follow your published grades.',
      courseCode: 'Course code: {code}',
      average: 'Average (out of 10):',
      noGrade: 'No grade yet',
      noPublished: 'This class has no published grades yet.',
      regionLabel: 'My grades in {name}',
      correctOf: '{correct}/{total} correct',
      notJoined: 'Did not take part',
      scale10: 'out of 10',
      publishedOn: 'Published {date}',
    },
    essay: {
      title: 'Essay',
      errorTitle: "Couldn't view the grade for this essay",
      total:
        'out of 10 · {points}/{max, plural, one {# point} other {# points}}',
      question:
        'Question {n} · {points}/{max, plural, one {# point} other {# points}}',
      comment: 'Feedback:',
    },
    intro: {
      fallbackTitle: 'Assignment',
      errorTitle: "Couldn't open the assignment",
      errorText:
        "Couldn't get the assignment and your attempt. Try again; saved progress won't be lost.",
      notFoundTitle: 'Assignment not found',
      notFoundText:
        'This assignment no longer exists or the link is wrong. Go back to Home to choose another one.',
      questions: '{count, plural, one {question} other {questions}}',
      noTimeLimit: 'No time limit',
      timeLimit: '{minutes}-minute limit',
      otherClassTitle: 'This assignment was given to another class',
      otherClassText:
        "You weren't on the list for {list} when it was assigned. Ask your teacher to add you to the class.",
      assignedList: 'this assignment',
      startFailed: "Couldn't start the assignment. Try again.",
      yourAttempt: 'Your attempt',
      answeredBefore: 'Answered',
      answeredAfter: '{count, plural, one {question.} other {questions.}}',
      startHint:
        'Select Start to create your attempt. You can stop and continue later.',
      startHintTimed:
        'The {minutes}-minute timer begins when you select Start. It keeps running if you leave.',
      fact: {
        timeLimit: 'Time limit',
        minutes: '{count, plural, one {# minute} other {# minutes}}',
        noLimit: 'No time limit',
        questions: 'Questions',
        questionCount: '{count, plural, one {# question} other {# questions}}',
        notStarted: 'Not started',
        answered:
          '{done}/{total, plural, one {# question} other {# questions}} answered',
      },
      shortTitle: 'If you start now, you only have {span}',
      shortTextTimed:
        'The due date comes before the {minutes}-minute limit runs out. When it arrives, your saved answers are submitted.',
      shortText: 'When the due date arrives, your saved answers are submitted.',
      once: 'One attempt per account. Answers are saved as soon as you tap; you can stop and continue later.',
      onceTimed:
        'One attempt per account. Answers are saved as soon as you tap. The timer keeps running if you leave.',
      oneAttemptTitle: 'One attempt per account',
      resumeText:
        'You pick up exactly where you left off, on any device. Your choices are saved instantly.',
      startText:
        "You can't make changes after submitting. Until you submit, the assignment stays open until your teacher closes it.",
      startTextTimed:
        "You can't make changes after submitting. When time runs out, your saved answers are submitted as they are.",
    },
  },
);
