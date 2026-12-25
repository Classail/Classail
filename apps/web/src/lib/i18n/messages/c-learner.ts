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
      backHome: 'Về trang chính',
      backToTournament: 'Quay lại giải đấu',
      joinByCode: 'Vào lớp bằng mã',
    },
    home: {
      hello: 'Xin chào',
      /** Dòng phụ trên dải sóng S-01 (máy tính). */
      openOne: 'Hôm nay có 1 bài đang mở chờ bạn.',
      openMany: 'Hôm nay có {count} bài đang mở chờ bạn.',
      openNone: 'Hiện chưa có bài nào đang mở.',
      noneAssignedYet: 'Chưa có bài nào được giao cho bạn.',
      teachTitle: 'Bạn cũng soạn quiz được',
      teachText: 'Mọi tài khoản đều tạo quiz, tổ chức live và giao bài.',
      errorTitle: 'Không tải được trang chính',
      errorText:
        'Máy chủ không phản hồi. Bài đang làm của bạn vẫn được lưu; bấm Thử lại.',
      emptyTitle: 'Chưa có bài nào được giao',
      emptyText:
        'Vào lớp bằng mã giáo viên đưa để nhận bài và tham gia live của lớp.',
      assigned: 'Bài được giao',
      classLabel: 'Lớp',
      allClasses: 'Tất cả lớp',
      statusLabel: 'Trạng thái',
      allStatuses: 'Tất cả trạng thái',
      statusTodo: 'Chưa làm',
      statusDoing: 'Đang làm',
      statusWaiting: 'Đã nộp',
      statusClosed: 'Đã đóng',
      noneAssigned: 'Chưa có bài nào được giao cho bạn.',
      noMatch: 'Không có bài phù hợp với bộ lọc.',
      myClasses: 'Lớp của tôi',
      assignmentCount: '{count} bài',
    },
    classes: {
      title: 'Lớp của tôi',
      errorTitle: 'Không tải được lớp',
      errorText:
        'Máy chủ không phản hồi. Bài của bạn vẫn được lưu; bấm Thử lại.',
      emptyTitle: 'Bạn chưa vào lớp nào',
      emptyText: 'Nhập mã lớp hoặc quét mã QR của giáo viên để vào lớp.',
      ownerLine: {
        CLASS: 'Giảng viên: {teacher}, {count} người học',
        GROUP: 'Trưởng nhóm: {teacher}, {count} người học',
      },
      archivedNote:
        'Lớp đã lưu trữ: không nhận bài hay live mới, lịch sử của bạn vẫn được giữ.',
      classAssignments: 'Bài được giao của lớp',
      noAssignments: 'Lớp chưa có bài được giao cho bạn.',
      archived: 'Lớp đã lưu trữ',
      privacy:
        'Bạn chỉ thấy bài của mình và số người học trong lớp, không thấy danh sách người học khác.',
    },
    join: {
      title: 'Vào lớp',
      heading: 'Vào lớp bằng mã',
      notJoined: 'Chưa vào được lớp. Thử lại.',
      hint: 'Giáo viên đưa mã này ở màn hình Chi tiết lớp.',
      presetNamed:
        'Mã được điền sẵn từ mã QR bạn vừa quét (lớp {name}). Kiểm tra rồi bấm Vào lớp.',
      preset:
        'Mã được điền sẵn từ mã QR bạn vừa quét. Kiểm tra rồi bấm Vào lớp.',
      invalid: 'Mã không hợp lệ hoặc lớp đã lưu trữ. Hỏi giáo viên mã mới.',
      archived:
        'Lớp này đã lưu trữ và không nhận thành viên mới. Hỏi giáo viên.',
      submit: 'Vào lớp',
      codeLabel: 'Mã lớp',
      codePlaceholder: '6 ký tự, ví dụ K7P2QX',
      signedInAs: 'Bạn đã đăng nhập là {name}',
      signedInText:
        'Vào lớp bằng tài khoản này. Mỗi người chỉ có một lần tham gia mỗi lớp.',
      alreadyMember: 'Bạn đã là thành viên lớp {name}',
      joined: 'Đã vào lớp {name}',
      joinedInfo: 'Giáo viên: {teacher} · {count} người học. ',
      joinedNext: 'Bài giao mới sẽ hiện ở Trang chính.',
    },
    history: {
      title: 'Lịch sử',
      rank: ' · hạng {rank}/{total}',
      liveSub: 'Live · {where}',
      openLive: 'Live mở',
      correct: ' · {correct}/{total} đúng',
      assignSub: 'Giao bài · {where}',
      errorTitle: 'Không tải được lịch sử',
      errorText: 'Kiểm tra kết nối mạng rồi bấm Thử lại.',
      emptyTitle: 'Chưa có bài nào',
      emptyText: 'Bài đã nộp và live đã tham gia sẽ hiện ở đây.',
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
        'Bài này không còn hoặc đường dẫn chưa đúng. Về Trang chính để chọn bài khác.',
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
      joinByCode: 'Join class with code',
    },
    home: {
      hello: 'Hello',
      openOne: '1 open assignment is waiting for you today.',
      openMany: '{count} open assignments are waiting for you today.',
      openNone: 'No assignments are open right now.',
      noneAssignedYet: 'No assignments have been given to you yet.',
      teachTitle: 'You can create quizzes too',
      teachText:
        'Every account can create quizzes, host live sessions and assign work.',
      errorTitle: "Couldn't load home",
      errorText:
        "The server isn't responding. Your work in progress is still saved; select Try again.",
      emptyTitle: 'No assignments yet',
      emptyText:
        'Join a class with the code from your teacher to get assignments and take part in class live sessions.',
      assigned: 'Assignments',
      classLabel: 'Class',
      allClasses: 'All classes',
      statusLabel: 'Status',
      allStatuses: 'All statuses',
      statusTodo: 'Not started',
      statusDoing: 'In progress',
      statusWaiting: 'Submitted',
      statusClosed: 'Closed',
      noneAssigned: "You don't have any assignments yet.",
      noMatch: 'No assignments match the filters.',
      myClasses: 'My classes',
      assignmentCount: 'Assignments: {count}',
    },
    classes: {
      title: 'My classes',
      errorTitle: "Couldn't load classes",
      errorText:
        "The server isn't responding. Your work is still saved; select Try again.",
      emptyTitle: "You haven't joined any classes",
      emptyText:
        "Enter a class code or scan your teacher's QR code to join a class.",
      ownerLine: {
        CLASS: 'Teacher: {teacher}, learners: {count}',
        GROUP: 'Group leader: {teacher}, learners: {count}',
      },
      archivedNote:
        'This class is archived: no new assignments or live sessions, and your history is kept.',
      classAssignments: 'Class assignments',
      noAssignments: 'This class has no assignments for you yet.',
      archived: 'Archived classes',
      privacy:
        'You only see your own work and the number of learners in the class, not the list of other learners.',
    },
    join: {
      title: 'Join class',
      heading: 'Join class with code',
      notJoined: "Couldn't join the class. Try again.",
      hint: 'Your teacher shows this code on the Class details screen.',
      presetNamed:
        'The code was filled in from the QR code you just scanned (class {name}). Check it, then select Join class.',
      preset:
        'The code was filled in from the QR code you just scanned. Check it, then select Join class.',
      invalid:
        'The code is invalid or the class is archived. Ask your teacher for a new code.',
      archived:
        "This class is archived and isn't accepting new members. Ask your teacher.",
      submit: 'Join class',
      codeLabel: 'Class code',
      codePlaceholder: '6 characters, e.g. K7P2QX',
      signedInAs: "You're signed in as {name}",
      signedInText:
        'You will join with this account. Each person can join a class only once.',
      alreadyMember: "You're already a member of {name}",
      joined: 'Joined {name}',
      joinedInfo: 'Teacher: {teacher} · Learners: {count}. ',
      joinedNext: 'New assignments will appear on Home.',
    },
    history: {
      title: 'History',
      rank: ' · rank {rank}/{total}',
      liveSub: 'Live · {where}',
      openLive: 'Open live',
      correct: ' · {correct}/{total} correct',
      assignSub: 'Assignment · {where}',
      errorTitle: "Couldn't load history",
      errorText: 'Check your connection, then select Try again.',
      emptyTitle: 'Nothing here yet',
      emptyText:
        'Submitted assignments and live sessions you joined will appear here.',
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
