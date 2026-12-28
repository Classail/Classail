import { defineMessages } from '@classail/web-core/i18n';

/** Trang Cài đặt (C-07, gồm mục Tài khoản), Thông báo (N-01) và xem trước email hệ thống (E-01..E-04). */
export const aAccount = defineMessages(
  {
    settings: {
      title: 'Cài đặt',
      sub: 'Tài khoản, gói và cách Classail hiện với bạn.',
      navLabel: 'Các mục cài đặt',
      section: {
        account: 'Tài khoản',
        plan: 'Gói',
        lms: 'Tích hợp LMS',
        appearance: 'Giao diện',
        language: 'Ngôn ngữ',
        privacy: 'Quyền riêng tư',
      },
      appearanceIntro:
        'Chọn giao diện sáng, tối hoặc theo thiết bị. Lựa chọn lưu theo tài khoản nên máy khác cũng giữ.',
      languageIntro:
        'Chọn ngôn ngữ của giao diện. Lựa chọn lưu theo tài khoản nên máy khác cũng giữ.',
    },
    account: {
      loading: 'Đang tải',
      loadFailedTitle: 'Không tải được tài khoản',
      loadFailedText: 'Máy chủ không phản hồi. Kiểm tra mạng rồi bấm Thử lại.',
      orgRole: {
        ADMIN: 'Quản trị',
        TEACHER: 'Giảng viên',
        LEARNER: 'Người học',
      },
      nameInvalid: 'Nhập tên hiển thị, tối đa {max} ký tự.',
      saved: 'Đã lưu thay đổi',
      saveFailed: 'Chưa lưu được hồ sơ.',
      switchedOrg: 'Đã chuyển sang {org} ({role})',
      switchedPersonal: 'Đã chuyển sang tài khoản cá nhân',
      switchFailed: 'Chưa chuyển được tổ chức.',
      saveFailedTitle: 'Chưa lưu được hồ sơ',
      saveFailedText:
        'Mất kết nối hoặc tên chưa hợp lệ. Sửa tên rồi bấm Lưu thay đổi; các thay đổi khác không bị mất.',
      profile: 'Hồ sơ',
      name: 'Tên hiển thị',
      nameHint: 'Tên hiện với lớp, người học và bảng xếp hạng.',
      email: 'Email',
      emailHint: 'Email dùng để đăng nhập, không đổi ở đây.',
      orgs: 'Tổ chức',
      change: 'Đổi',
      orgsIntro:
        'Một tài khoản có thể thuộc nhiều tổ chức, mỗi tổ chức một vai trò. Chọn tổ chức đang làm việc để xem thành viên và lời mời của tổ chức đó.',
      noOrgs:
        'Bạn chưa thuộc tổ chức nào. Tài khoản cá nhân vẫn soạn quiz, tổ chức live và giao bài.',
      roleLine: 'Vai trò: {role}',
      inviteLine: 'Vai trò: {role} · {name} mời',
      activeOrg: 'Đang làm việc',
      switchTo: 'Chuyển sang',
      pendingInvites: 'Lời mời đang chờ',
      expired: 'Hết hạn',
      viewInvite: 'Xem lời mời',
      invitesFailed: 'Không tải được lời mời đang chờ.',
      signInSection: 'Đăng nhập',
      changePassword: 'Đổi mật khẩu',
      signOut: 'Đăng xuất',
      signOutHint:
        'Chỉ đăng xuất khỏi thiết bị này. Các thiết bị khác vẫn giữ phiên đăng nhập.',
      switchDialog: 'Chuyển tổ chức đang làm việc',
      switch: 'Chuyển',
      personal: 'Tài khoản cá nhân',
      personalHint:
        'Không thuộc tổ chức nào; vẫn soạn quiz, tổ chức live và giao bài.',
    },
    notifications: {
      title: 'Thông báo',
      today: 'Hôm nay {time}',
      yesterday: 'Hôm qua {time}',
      viewInvite: 'Xem lời mời',
      viewResult: 'Xem kết quả',
      viewGroups: 'Xem nhóm',
      viewAll: 'Xem tất cả thông báo',
      markFailed: 'Chưa đánh dấu được thông báo.',
      markRead: 'Đánh dấu đã đọc',
      markAllRead: 'Đọc tất cả',
      unread: 'Chưa đọc',
      unreadCount: '{count} thông báo mới',
      noUnread: 'Không có thông báo mới',
      loading: 'Đang tải',
      loadFailedTitle: 'Không tải được thông báo',
      loadFailedText:
        'Máy chủ không phản hồi. Kiểm tra mạng rồi bấm Thử lại; lời mời và bài giao của bạn không bị mất.',
      loadFailedShort: 'Kiểm tra kết nối mạng rồi bấm Thử lại.',
      emptyTitle: 'Chưa có thông báo',
      emptyText:
        'Lời mời tham gia, bài mới được giao và kết quả được công bố sẽ hiện ở đây.',
      new: 'Mới',
      newCount: '{count} mới',
      home: 'Về trang chính',
    },
    email: {
      kind: 'Email · {tag}',
      to: 'Đến:',
      subject: 'Tiêu đề:',
      footer:
        'Classail · Quiz cho lớp học. Bạn nhận email này vì địa chỉ của bạn được dùng ở Classail. Nếu không phải bạn, hãy bỏ qua email.',
      demo: 'Đây là bản xem trước trong demo; ứng dụng chưa gửi email thật.',
      invitation: {
        tag: 'Lời mời tham gia, email đã có tài khoản',
        subject:
          'Trung tâm Tin học, Trường ĐH Khoa học Tự nhiên mời bạn vào Classail',
        title:
          'Bạn được mời vào Trung tâm Tin học, Trường ĐH Khoa học Tự nhiên',
        body1: 'Lương Hải Yến đã mời bạn tham gia với vai trò Giảng viên.',
        body2:
          'Chấp nhận hoặc từ chối trong Classail. Lời mời hết hạn sau 7 ngày.',
        cta: 'Xem lời mời',
        note: 'Bạn cũng thấy lời mời này ở mục Thông báo trong ứng dụng.',
      },
      activation: {
        tag: 'Mời và kích hoạt, email chưa có tài khoản',
        subject: 'Kích hoạt tài khoản Classail của bạn',
        title: 'Tài khoản Classail của bạn đã sẵn sàng',
        body1:
          'Trung tâm Tin học, Trường ĐH Khoa học Tự nhiên đã tạo tài khoản cho bạn. Kích hoạt để đặt tên hiển thị và mật khẩu, rồi chấp nhận hoặc từ chối lời mời.',
        body2: 'Liên kết kích hoạt có hiệu lực 7 ngày.',
        cta: 'Kích hoạt tài khoản',
        note: 'Hết hạn thì nhờ quản trị viên gửi lại lời mời.',
      },
      verify: {
        tag: 'Xác minh email khi đăng ký',
        subject: 'Xác minh email Classail',
        title: 'Xác minh địa chỉ email của bạn',
        body1:
          'Bấm nút dưới đây để hoàn tất đăng ký. Bạn cần xác minh trước khi soạn quiz hoặc làm bài.',
        body2: '',
        cta: 'Xác minh email',
        note: 'Mã và liên kết có hiệu lực 1 giờ. Hết hạn thì yêu cầu gửi lại ở màn Xác minh email.',
      },
      reset: {
        tag: 'Khôi phục mật khẩu',
        subject: 'Đặt lại mật khẩu Classail',
        title: 'Đặt lại mật khẩu',
        body1:
          'Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản này. Bấm nút dưới đây để chọn mật khẩu mới.',
        body2: '',
        cta: 'Đặt lại mật khẩu',
        note: 'Nếu bạn không yêu cầu, hãy bỏ qua email này; mật khẩu hiện tại giữ nguyên. Mã và liên kết có hiệu lực 1 giờ.',
      },
    },
  },
  {
    settings: {
      title: 'Settings',
      sub: 'Your account, plan and how Classail looks to you.',
      navLabel: 'Settings sections',
      section: {
        account: 'Account',
        plan: 'Plan',
        lms: 'LMS integration',
        appearance: 'Appearance',
        language: 'Language',
        privacy: 'Privacy',
      },
      appearanceIntro:
        'Choose light, dark or match your device. Saved to your account, so your other devices keep it too.',
      languageIntro:
        'Choose the interface language. Saved to your account, so your other devices keep it too.',
    },
    account: {
      loading: 'Loading',
      loadFailedTitle: "Couldn't load your account",
      loadFailedText:
        "The server isn't responding. Check your connection, then select Try again.",
      orgRole: {
        ADMIN: 'Admin',
        TEACHER: 'Teacher',
        LEARNER: 'Learner',
      },
      nameInvalid: 'Enter a display name of up to {max} characters.',
      saved: 'Changes saved',
      saveFailed: "Couldn't save your profile.",
      switchedOrg: 'Switched to {org} ({role})',
      switchedPersonal: 'Switched to your personal account',
      switchFailed: "Couldn't switch organization.",
      saveFailedTitle: "Couldn't save your profile",
      saveFailedText:
        'Connection lost or the name is invalid. Fix the name, then select Save changes; your other changes are kept.',
      profile: 'Profile',
      name: 'Display name',
      nameHint: 'Shown to your classes, learners and on leaderboards.',
      email: 'Email',
      emailHint: "Used to sign in. It can't be changed here.",
      orgs: 'Organizations',
      change: 'Change',
      orgsIntro:
        'One account can belong to several organizations, with one role in each. Choose your working organization to see its members and invitations.',
      noOrgs:
        "You're not in any organization yet. With a personal account you can still create quizzes, run live sessions and assign work.",
      roleLine: 'Role: {role}',
      inviteLine: 'Role: {role} · Invited by {name}',
      activeOrg: 'Current',
      switchTo: 'Switch',
      pendingInvites: 'Pending invitations',
      expired: 'Expired',
      viewInvite: 'View invitation',
      invitesFailed: "Couldn't load pending invitations.",
      signInSection: 'Sign-in',
      changePassword: 'Change password',
      signOut: 'Sign out',
      signOutHint:
        'Sign out of this device only. Other devices will stay signed in.',
      switchDialog: 'Switch working organization',
      switch: 'Switch',
      personal: 'Personal account',
      personalHint:
        'Not part of any organization; you can still create quizzes, run live sessions and assign work.',
    },
    notifications: {
      title: 'Notifications',
      today: 'Today {time}',
      yesterday: 'Yesterday {time}',
      viewInvite: 'View invitation',
      viewResult: 'View results',
      viewGroups: 'View groups',
      viewAll: 'View all notifications',
      markFailed: "Couldn't mark the notification as read.",
      markRead: 'Mark as read',
      markAllRead: 'Mark all as read',
      unread: 'Unread',
      unreadCount:
        '{count, plural, one {# new notification} other {# new notifications}}',
      noUnread: 'No new notifications',
      loading: 'Loading',
      loadFailedTitle: "Couldn't load notifications",
      loadFailedText:
        "The server isn't responding. Check your connection, then select Try again; your invitations and assignments are safe.",
      loadFailedShort: 'Check your connection, then select Try again.',
      emptyTitle: 'No notifications yet',
      emptyText:
        'Invitations, new assignments and published results will show up here.',
      new: 'New',
      newCount: '{count} new',
      home: 'Go to home',
    },
    email: {
      kind: 'Email · {tag}',
      to: 'To:',
      subject: 'Subject:',
      footer:
        "Classail · Quizzes for the classroom. You're receiving this email because your address was used on Classail. If this wasn't you, ignore this email.",
      demo: "This is a demo preview; the app doesn't send real emails yet.",
      invitation: {
        tag: 'Invitation, email already has an account',
        subject:
          'Trung tâm Tin học, Trường ĐH Khoa học Tự nhiên invited you to Classail',
        title:
          "You've been invited to Trung tâm Tin học, Trường ĐH Khoa học Tự nhiên",
        body1: 'Lương Hải Yến invited you to join as a Teacher.',
        body2:
          'Accept or decline in Classail. The invitation expires in 7 days.',
        cta: 'View invitation',
        note: "You'll also see this invitation under Notifications in the app.",
      },
      activation: {
        tag: 'Invitation and activation, email has no account yet',
        subject: 'Activate your Classail account',
        title: 'Your Classail account is ready',
        body1:
          'Trung tâm Tin học, Trường ĐH Khoa học Tự nhiên created an account for you. Activate it to set your display name and password, then accept or decline the invitation.',
        body2: 'The activation link is valid for 7 days.',
        cta: 'Activate account',
        note: 'If it expires, ask your admin to send the invitation again.',
      },
      verify: {
        tag: 'Email verification at sign-up',
        subject: 'Verify your Classail email',
        title: 'Verify your email address',
        body1:
          'Select the button below to finish signing up. You need to verify before creating quizzes or taking them.',
        body2: '',
        cta: 'Verify email',
        note: 'The code and link are valid for 1 hour. If they expire, request a new email on the Verify email screen.',
      },
      reset: {
        tag: 'Password recovery',
        subject: 'Reset your Classail password',
        title: 'Reset password',
        body1:
          'We received a request to reset the password for this account. Select the button below to choose a new password.',
        body2: '',
        cta: 'Reset password',
        note: "If you didn't request this, ignore this email; your current password stays the same. The code and link are valid for 1 hour.",
      },
    },
  },
);
