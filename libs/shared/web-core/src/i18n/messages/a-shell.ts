import { defineMessages } from '../core';

/** Khung trang (shells/), menu tài khoản, chặn quyền (Guards), trang Không có quyền và 404. */
export const aShell = defineMessages(
  {
    tagline: 'Quiz cho lớp học',
    authArtTitle: 'Hỏi cả lớp trong một phút, biết ngay ai đã hiểu.',
    authArtText: 'Chiếu câu hỏi lên bảng, cả lớp trả lời ngay trên điện thoại.',
    navigation: 'Điều hướng',
    backToEnter: 'Về trang vào Classail',
    teacherNav: {
      quiz: 'Quiz',
      activities: 'Hoạt động',
      subjects: 'Môn học',
      classes: 'Lớp',
      games: 'Trò chơi',
      examRooms: 'Phòng thi',
      tournaments: 'Giải đấu',
      members: 'Thành viên',
      platform: 'Quản trị nền tảng',
      platformAudit: 'Nhật ký thao tác',
      groupOrg: 'Tổ chức',
      groupWork: 'Làm việc',
      groupClasses: 'Lớp của tôi',
      allClasses: 'Tất cả lớp',
      newClass: 'Tạo lớp',
    },
    collapseSide: 'Thu gọn thanh bên',
    expandSide: 'Mở rộng thanh bên',
    personalNav: { myQuizzes: 'Quiz của tôi' },
    learnerNav: {
      home: 'Trang chính',
      classes: 'Lớp của tôi',
      grades: 'Điểm của tôi',
      history: 'Lịch sử',
      tournaments: 'Giải đấu',
      account: 'Tài khoản',
      group: 'Học tập',
    },
    drawer: {
      open: 'Mở menu',
      close: 'Đóng menu',
      label: 'Menu',
    },
    join: {
      enterCode: 'Nhập mã tham gia',
      pinLabel: 'Nhập mã PIN tham gia, về Trang chủ',
      pinTitle: 'Nhập mã PIN tham gia',
    },
    bell: {
      label: 'Thông báo',
      unread: 'Thông báo, {count} mới',
    },
    mode: {
      admin: 'Quản trị tổ chức',
      learner: 'Người học',
      teacher: 'Giảng viên',
      author: 'Soạn quiz',
    },
    menu: {
      settings: 'Cài đặt',
      platform: 'Quản trị nền tảng',
      switchTo: 'Sang {mode}',
      registerOrg: 'Đăng ký tổ chức',
      activities: 'Hoạt động',
      open: 'Tài khoản: {name}, {role}',
      signOut: 'Đăng xuất',
    },
    public: {
      signIn: 'Đăng nhập',
      signUp: 'Đăng ký',
    },
    session: {
      loadFailedTitle: 'Không tải được tài khoản',
      loadFailed: 'Không tải được tài khoản.',
    },
    forbidden: {
      title: 'Không có quyền',
      joinClass: 'Vào lớp bằng mã',
      home: 'Về trang chính',
      orgTitle: 'Trang này chỉ có trong tổ chức',
      roleTitle: 'Trang này thuộc giao diện khác',
      genericTitle: 'Bạn chưa có quyền xem trang này',
      assignmentTitle: 'Bài này được giao cho lớp khác',
      ownClassTitle: 'Đây không phải lớp của bạn',
      needTeacherTitle: 'Trang này dành cho Giảng viên',
      needAdminTitle: 'Trang này dành cho Quản trị tổ chức',
      needLearnerTitle: 'Trang này dành cho Người học',
      orgText:
        'Lớp học, bài được giao và giao diện Người học chỉ dành cho thành viên của một tổ chức (trường). Nhờ quản trị viên của trường mời bạn vào tổ chức với vai trò Giảng viên hoặc Người học. Bạn vẫn soạn quiz và mở live bằng PIN được.',
      roleText:
        'Quản trị tổ chức dùng tài khoản riêng, tách khỏi Giảng viên và Người học. Đăng nhập bằng tài khoản có vai trò phù hợp để mở trang này.',
      genericText:
        'Nội dung này thuộc về người khác. Về trang chính hoặc nhờ chủ sở hữu chia sẻ đúng cách.',
      assignmentText:
        'Bạn chưa trong danh sách lớp được giao bài này. Hỏi giáo viên để được thêm vào lớp, hoặc vào lớp bằng mã.',
      ownClassText:
        'Lớp này do giảng viên khác phụ trách. Chỉ giảng viên tạo lớp mới xem được danh sách, bài giao và bảng điểm của lớp. Về trang chính để mở lớp của bạn.',
      needTeacherText:
        'Lớp học, môn học và giao bài cần vai trò Giảng viên trong tổ chức; tài khoản của bạn chưa có vai trò này. Nhờ quản trị viên của trường cấp vai trò Giảng viên nếu bạn cần. Bạn vẫn soạn quiz và mở live bằng PIN được.',
      needAdminText:
        'Thành viên và lời mời của tổ chức chỉ Quản trị tổ chức quản lý được; tài khoản của bạn chưa có vai trò này. Nhờ quản trị viên của trường nếu cần thay đổi thành viên.',
      needLearnerText:
        'Bài được giao và vào lớp bằng mã cần vai trò Người học trong tổ chức; tài khoản của bạn chưa có vai trò này. Nhờ quản trị viên của trường mời bạn với vai trò Người học nếu bạn cần.',
    },
    notFound: {
      home: 'Về trang chính',
      otherPin: 'Nhập mã PIN khác',
      title: 'Không tìm thấy trang',
      text: 'Liên kết sai hoặc nội dung đã bị xoá. Về trang chính hoặc nhập mã PIN khác.',
    },
  },
  {
    tagline: 'Quizzes for the classroom',
    authArtTitle: 'Ask the whole class in a minute and see who got it.',
    authArtText:
      'Put the question on the screen; everyone answers on their phone.',
    navigation: 'Navigation',
    backToEnter: 'Back to the Classail start page',
    teacherNav: {
      quiz: 'Quizzes',
      activities: 'Activities',
      subjects: 'Courses',
      classes: 'Classes',
      games: 'Games',
      examRooms: 'Exam rooms',
      tournaments: 'Tournaments',
      members: 'Members',
      platform: 'Platform admin',
      platformAudit: 'Audit log',
      groupOrg: 'Organization',
      groupWork: 'Workspace',
      groupClasses: 'My classes',
      allClasses: 'All classes',
      newClass: 'New class',
    },
    collapseSide: 'Collapse sidebar',
    expandSide: 'Expand sidebar',
    personalNav: { myQuizzes: 'My quizzes' },
    learnerNav: {
      home: 'Home',
      classes: 'My classes',
      grades: 'My grades',
      history: 'History',
      tournaments: 'Tournaments',
      account: 'Account',
      group: 'Learning',
    },
    drawer: {
      open: 'Open menu',
      close: 'Close menu',
      label: 'Menu',
    },
    join: {
      enterCode: 'Enter join code',
      pinLabel: 'Enter a join PIN, go to Home',
      pinTitle: 'Enter a join PIN',
    },
    bell: {
      label: 'Notifications',
      unread: 'Notifications, {count} new',
    },
    mode: {
      admin: 'Organization admin',
      learner: 'Learner',
      teacher: 'Teacher',
      author: 'Create quizzes',
    },
    menu: {
      settings: 'Settings',
      platform: 'Platform admin',
      switchTo: 'Switch to {mode}',
      registerOrg: 'Register an organization',
      activities: 'Activities',
      open: 'Account: {name}, {role}',
      signOut: 'Sign out',
    },
    public: {
      signIn: 'Sign in',
      signUp: 'Sign up',
    },
    session: {
      loadFailedTitle: "Couldn't load your account",
      loadFailed: "Couldn't load your account.",
    },
    forbidden: {
      title: 'No access',
      joinClass: 'Join a class with a code',
      home: 'Go to home',
      orgTitle: 'This page is only available in an organization',
      roleTitle: 'This page belongs to a different workspace',
      genericTitle: "You don't have access to this page",
      assignmentTitle: 'This assignment is for a different class',
      ownClassTitle: "This isn't your class",
      needTeacherTitle: 'This page is for Teachers',
      needAdminTitle: 'This page is for Organization admins',
      needLearnerTitle: 'This page is for Learners',
      orgText:
        "Classes, assignments and the Learner workspace are only for members of an organization (school). Ask your school's admin to invite you to the organization as a Teacher or Learner. You can still create quizzes and run live sessions with a PIN.",
      roleText:
        'Organization admins use a separate account from Teachers and Learners. Sign in with an account that has the right role to open this page.',
      genericText:
        'This content belongs to someone else. Go to home or ask the owner to share it properly.',
      assignmentText:
        "You're not on the list of the class this was assigned to. Ask your teacher to add you, or join the class with a code.",
      ownClassText:
        'This class belongs to another teacher. Only the teacher who created a class can see its roster, assignments and gradebook. Go to home to open your own classes.',
      needTeacherText:
        "Classes, courses and assignments need the Teacher role in an organization, and your account doesn't have it. Ask your school's admin to give you the Teacher role if you need it. You can still create quizzes and run live sessions with a PIN.",
      needAdminText:
        "Only Organization admins can manage the organization's members and invitations, and your account doesn't have that role. Ask your school's admin if members need to change.",
      needLearnerText:
        "Assignments and joining a class with a code need the Learner role in an organization, and your account doesn't have it. Ask your school's admin to invite you as a Learner if you need it.",
    },
    notFound: {
      home: 'Go to home',
      otherPin: 'Enter a different PIN',
      title: 'Page not found',
      text: 'The link is wrong or the content was deleted. Go to home or enter a different PIN.',
    },
  },
);
