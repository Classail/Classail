import { defineMessages } from '@classail/web-core/i18n';

/** Màn quản trị tổ chức: đăng ký tổ chức, thành viên, mời thành viên, lời mời, kích hoạt tài khoản. */
export const cAdmin = defineMessages(
  {
    role: {
      ADMIN: 'Quản trị',
      TEACHER: 'Giảng viên',
      LEARNER: 'Người học',
    },
    enterprise: 'Gói Enterprise',
    plan: {
      EXPIRING: {
        title: 'Gói {plan} sắp hết hạn',
        text: 'Gói hết hạn ngày {expires}. Liên hệ Classail để gia hạn. Sau ngày hết hạn, tổ chức vẫn dùng bình thường thêm 7 ngày.',
      },
      GRACE: {
        title: 'Gói {plan} đã hết hạn',
        text: 'Tổ chức đang trong 7 ngày ân hạn, tới ngày {graceEnds}. Sau đó tổ chức chỉ xem được dữ liệu: không tạo lớp, giao bài, mở live lớp hay mời thành viên. Liên hệ Classail để gia hạn.',
      },
      READ_ONLY: {
        title: 'Tổ chức đang ở chế độ chỉ đọc',
        text: 'Gói {plan} hết hạn ngày {expires} và đã qua 7 ngày ân hạn. Thành viên vẫn xem được dữ liệu nhưng không tạo lớp, giao bài, mở live lớp hay mời thành viên được. Liên hệ Classail để gia hạn.',
      },
    },
    orgCreate: {
      nameRequired: 'Nhập tên trường hoặc tổ chức.',
      domainInvalid: 'Tên miền chưa đúng, ví dụ hcmus.edu.vn.',
      created: 'Đã tạo tổ chức',
      createFailed: 'Chưa tạo được tổ chức.',
      title: 'Đăng ký tổ chức',
      sub: 'Chọn gói phù hợp với trường hoặc đơn vị của bạn. Đổi gói được sau.',
      formSub:
        'Điền thông tin tổ chức. Tài khoản đang đăng nhập thành quản trị viên đầu tiên.',
      nameLabel: 'Tên trường / tổ chức',
      namePlaceholder: 'Ví dụ: Trường Đại học Khoa học Tự nhiên, ĐHQG TP.HCM',
      domainLabel: 'Tên miền email (tuỳ chọn)',
      domainHint:
        'Thành viên có email thuộc tên miền này được gợi ý tự động khi mời.',
      ownerLabel: 'Người đại diện',
      ownerHint:
        'Tài khoản đang đăng nhập thành tài khoản quản trị riêng: chỉ quản lý thành viên, không soạn quiz hay dạy nữa.',
      blockedTitle: 'Cần một tài khoản quản trị riêng',
      blockedText:
        'Tài khoản này đang dùng để dạy hoặc học nên không đăng ký tổ chức được. Đăng xuất, đăng ký tài khoản mới bằng email khác rồi quay lại trang này.',
      submit: 'Tạo tổ chức',
      recommended: 'Đề xuất',
      notIncluded: 'Không gồm:',
      chosenPlan: 'Gói đã chọn',
      changePlan: 'Đổi gói',
      demoNote:
        'Bản demo: giá và giới hạn là dữ liệu mẫu, chưa áp dụng và chưa có bước thanh toán. Gói nào cũng tạo tổ chức dùng được ngay, giai đoạn thử nghiệm chưa tính phí.',
      signInNote: 'Bấm chọn gói, đăng nhập rồi điền thông tin tổ chức.',
      plan: {
        free: {
          name: 'Miễn phí',
          price: '0 đ',
          period: 'mãi mãi',
          tagline: 'Cho nhóm nhỏ dùng thử',
          choose: 'Dùng miễn phí',
        },
        standard: {
          name: 'Tiêu chuẩn',
          price: '990.000 đ',
          period: '/ năm',
          tagline: 'Cho khoa, bộ môn',
          choose: 'Chọn Tiêu chuẩn',
        },
        enterprise: {
          name: 'Enterprise',
          price: '2.400.000 đ',
          period: '/ năm',
          tagline: 'Cho cả trường, đủ tính năng',
          choose: 'Chọn Enterprise',
        },
      },
      feature: {
        members30: 'Tối đa 30 thành viên',
        members100: 'Tối đa 100 thành viên',
        members200: 'Tối đa 200 thành viên',
        teachers3: 'Tối đa 3 giảng viên',
        teachersUnlimited: 'Không giới hạn giảng viên',
        classes: 'Lớp học, giao bài, live lớp và bảng điểm',
        paper: 'Kiểm tra giấy chấm bằng ảnh phiếu tô',
        mobileApp: 'App giảng viên quét phiếu trên điện thoại',
        essayAi: 'Chấm tự luận có AI gợi ý điểm',
        support: 'Hỗ trợ ưu tiên khi triển khai',
      },
    },
    invitation: {
      joined: 'Đã tham gia tổ chức',
      declined: 'Đã từ chối lời mời',
      answerFailed: 'Chưa trả lời được lời mời.',
      loadFailed: 'Chưa tải được lời mời',
      invitedBy: 'Người mời',
      role: 'Vai trò',
      deadline: 'Hạn chấp nhận',
      optionalTitle: 'Không bắt buộc',
      optionalText:
        'Bạn vẫn soạn quiz, tổ chức live và làm bài như bình thường dù không tham gia. Tham gia để được xếp vào nhóm của trường.',
      joinedTitle: 'Đã tham gia {org}',
      joinedText:
        'Vai trò: {role}. Quản trị viên có thể đổi vai trò của bạn sau.',
      expiredTitle: 'Lời mời đã hết hạn',
      expiredText:
        'Hạn chấp nhận là {date}. Hỏi quản trị viên gửi lại lời mời.',
      declinedTitle: 'Bạn đã từ chối lời mời',
      declinedText:
        'Tài khoản của bạn không thay đổi. Nếu đổi ý, hỏi quản trị viên gửi lại lời mời.',
      accept: 'Chấp nhận',
      decline: 'Từ chối',
      backHome: 'Về trang chính',
      title: 'Lời mời',
      heading: 'Lời mời vào tổ chức',
    },
    activate: {
      emailRequired: 'Vui lòng nhập địa chỉ email của bạn.',
      resentText:
        'Đã gửi lại email kích hoạt mới. Vui lòng kiểm tra hộp thư của bạn.',
      resentToast: 'Đã gửi lại email kích hoạt',
      rateLimited:
        'Yêu cầu gửi lại email từ mạng hiện tại đã đạt giới hạn {limit} lần trong {window}. Vui lòng thử lại sau.',
      rateLimitedWait:
        'Yêu cầu gửi lại email từ mạng hiện tại đã đạt giới hạn {limit} lần trong {window}. Vui lòng thử lại sau {wait}.',
      duration: {
        day: '{count} ngày',
        hour: '{count} giờ',
        minute: '{count} phút',
        second: '{count} giây',
      },
      alreadyActive: 'Tài khoản này đã được kích hoạt. Vui lòng đăng nhập.',
      notFound: 'Không tìm thấy thông tin kích hoạt cho email này.',
      resendFailed: 'Không thể gửi lại email kích hoạt. Vui lòng thử lại sau.',
      nameRequired: 'Nhập tên hiển thị.',
      passwordShort: 'Mật khẩu cần ít nhất 8 ký tự.',
      activated: 'Đã kích hoạt tài khoản',
      activatedSignIn:
        'Đã kích hoạt tài khoản. Đăng nhập bằng email và mật khẩu vừa đặt.',
      activateFailed: 'Chưa kích hoạt được. Hỏi quản trị viên gửi lại lời mời.',
      invalidTitle: 'Liên kết kích hoạt không còn hiệu lực hoặc đã dùng',
      expiredTitle: 'Liên kết kích hoạt đã hết hạn',
      invalidText:
        'Liên kết sai hoặc đã được sử dụng để kích hoạt tài khoản. Nếu đã kích hoạt, hãy đăng nhập; nếu chưa, bạn có thể gửi lại email kích hoạt bên dưới.',
      expiredTextFor:
        'Liên kết có hiệu lực 7 ngày. Bạn có thể yêu cầu gửi lại email kích hoạt mới cho {email}.',
      expiredText:
        'Liên kết có hiệu lực 7 ngày. Bạn có thể yêu cầu gửi lại email kích hoạt mới.',
      sentTitle: 'Đã gửi email kích hoạt',
      resendErrorTitle: 'Không thể gửi lại',
      yourEmail: 'Email của bạn',
      emailPlaceholder: 'nhap.email@hcmus.edu.vn',
      sending: 'Đang gửi...',
      resend: 'Gửi lại email kích hoạt',
      toLogin: 'Đến trang đăng nhập',
      toHome: 'Về trang chủ',
      loadFailed: 'Chưa tải được lời mời',
      displayName: 'Tên hiển thị',
      displayNamePlaceholder: 'Tên hiện với lớp và bảng xếp hạng',
      password: 'Mật khẩu',
      passwordHint: 'Ít nhất 8 ký tự.',
      afterNote:
        'Sau khi kích hoạt, bạn chọn chấp nhận hoặc từ chối lời mời vào tổ chức.',
      submit: 'Kích hoạt và tiếp tục',
      title: 'Kích hoạt',
      heading: 'Kích hoạt tài khoản',
      intro: '{org} đã tạo tài khoản cho bạn. Đặt tên và mật khẩu để bắt đầu.',
      orgFallback: 'Tổ chức',
    },
    invite: {
      kind: {
        TH1: {
          note: 'Đã có tài khoản · nhận lời mời trong thông báo của app',
          tag: 'TH1 · Mời',
        },
        TH2: {
          note: 'Chưa có tài khoản · tạo tài khoản, gửi liên kết kích hoạt',
          tag: 'TH2 · Tạo',
        },
        INVALID: {
          note: 'Chưa đúng định dạng email',
          tag: 'Sai',
        },
        BUSY: {
          note: 'Tài khoản này đang dùng để dạy hoặc học. Quản trị cần email riêng',
          tag: 'Không mời',
        },
        ADMIN: {
          note: 'Đây là tài khoản quản trị, không mời làm Giảng viên hay Người học',
          tag: 'Không mời',
        },
        SKIP: {
          note: 'Đã là thành viên hoặc đang có lời mời, sẽ bỏ qua',
          tag: 'Bỏ qua',
        },
        FAILED: {
          note: 'Chưa gửi được lời mời cho email này, thử gửi lại sau',
          tag: 'Lỗi',
        },
      },
      previewFailed: 'Chưa xem trước được danh sách email.',
      tooMany: 'Mỗi lần mời tối đa {max} email. Bớt email rồi gửi lại.',
      invalidAt: 'Email thứ {n} chưa đúng định dạng. Sửa rồi gửi lại.',
      nothingToSend: 'Không có email nào cần mời. Danh sách đã thay đổi.',
      sentOne: 'Đã gửi lời mời',
      sentMany: 'Đã gửi {count} lời mời',
      failedSome: 'Chưa gửi được lời mời cho {count} email. Thử gửi lại sau.',
      authNotConfigured:
        'Máy chủ chưa cấu hình dịch vụ đăng nhập nên chưa tạo được tài khoản cho email mới (TH2). Chỉ mời được email đã có tài khoản.',
      sendFailed: 'Chưa gửi được lời mời.',
      title: 'Mời thành viên',
      sendCount: 'Gửi lời mời ({count})',
      send: 'Gửi lời mời',
      emailsLabel: 'Email (mỗi dòng một email)',
      roleLabel: 'Vai trò trong tổ chức',
      roleHint:
        'Giảng viên và Người học đổi qua lại được. Quản trị là tài khoản riêng.',
      offline: 'Đang mất kết nối. Chờ kết nối lại rồi gửi lời mời.',
      preview: 'Xem trước · {count} email',
    },
    members: {
      roleSub: {
        ADMIN: 'Tài khoản quản trị riêng: chỉ mời và quản lý thành viên.',
        TEACHER:
          'Có thể tạo lớp, giao bài; như mọi tài khoản, được soạn quiz và tổ chức live.',
        LEARNER:
          'Có thể vào lớp, làm bài được giao; như mọi tài khoản, được soạn quiz và tổ chức live.',
      },
      head: {
        name: 'Tên',
        email: 'Email',
        role: 'Vai trò',
        status: 'Trạng thái',
      },
      invite: 'Mời thành viên',
      roleSaved: 'Đã lưu vai trò',
      roleSaveFailed: 'Chưa lưu được vai trò.',
      needAdmin: 'Tổ chức cần ít nhất một quản trị viên.',
      reinvited: 'Đã mời lại',
      resent: 'Đã gửi lại lời mời',
      resendFailed: 'Chưa gửi lại được lời mời.',
      removed: 'Đã loại {name} khỏi tổ chức',
      removeFailed: 'Chưa loại được thành viên.',
      loadErrorTitle: 'Không tải được danh sách thành viên',
      loadErrorText:
        'Máy chủ không phản hồi. Dữ liệu của bạn không bị mất; kiểm tra mạng rồi bấm Thử lại.',
      emptyTitle: 'Chưa có thành viên nào',
      emptyText:
        'Mời đồng nghiệp và người học bằng email. Email đã có tài khoản nhận lời mời; email chưa có sẽ được tạo tài khoản và kích hoạt.',
      statMembers: 'Thành viên',
      statMembersSub: 'đã tham gia',
      statPending: 'Chờ chấp nhận',
      statPendingSub: 'đã có tài khoản (TH1)',
      statInactive: 'Chưa kích hoạt',
      statInactiveSub: 'tài khoản do tổ chức tạo (TH2)',
      statDeclined: 'Đã từ chối',
      searchPlaceholder: 'Tìm theo tên hoặc email',
      filterLabel: 'Lọc theo vai trò',
      all: 'Tất cả',
      roleOf: 'Vai trò của {name}',
      adminFixed: 'Quản trị là tài khoản riêng, không đổi vai trò.',
      expiredOn: 'Hết hạn {date}',
      resend: 'Gửi lại',
      reinvite: 'Mời lại',
      moreActions: 'Thêm hành động cho {name}',
      noMatch: 'Không có thành viên phù hợp. Thử đổi từ khoá hoặc bộ lọc.',
      pageInfo: 'Trang {page}/{pages} · {total} thành viên',
      prevPage: 'Trang trước',
      nextPage: 'Trang sau',
      roleNote:
        'Mọi tài khoản đều có thể soạn quiz và tổ chức live. Vai trò Giảng viên cho phép tạo lớp, giao bài; vai trò Người học cho phép vào lớp và làm bài được giao.',
      title: 'Thành viên',
      offlineSub:
        'Chưa thể mời hay đổi vai trò. Dữ liệu đang xem là bản đã tải.',
      changeRole: 'Đổi vai trò',
      remove: 'Loại khỏi tổ chức',
      lastAdmin: 'Quản trị viên cuối cùng không thể bị loại.',
      removeTitle: 'Loại {name} khỏi tổ chức?',
      removeText:
        'Quiz, lớp và kết quả do bạn ấy tạo vẫn được giữ; chỉ gỡ vai trò trong tổ chức. Bạn ấy có thể được mời lại sau.',
      roleTitle: 'Đổi vai trò của {name}',
      saveRole: 'Lưu vai trò',
      lastAdminBlocked:
        'Tổ chức cần ít nhất một quản trị viên. Chọn người khác làm quản trị trước khi đổi vai trò này.',
      roleDialogNote:
        'Đổi giữa Giảng viên và Người học là đổi quyền trong tổ chức: Giảng viên tạo lớp, giao bài; Người học vào lớp, làm bài được giao. Quiz và kết quả đã có vẫn giữ nguyên. Quản trị là tài khoản riêng: muốn đổi thì loại khỏi tổ chức rồi mời tài khoản khác.',
    },
  },
  {
    role: {
      ADMIN: 'Admin',
      TEACHER: 'Teacher',
      LEARNER: 'Learner',
    },
    enterprise: 'Enterprise plan',
    plan: {
      EXPIRING: {
        title: 'Your {plan} plan expires soon',
        text: 'The plan expires on {expires}. Contact Classail to renew. After it expires, your organization keeps working normally for 7 more days.',
      },
      GRACE: {
        title: 'Your {plan} plan has expired',
        text: 'Your organization is in a 7-day grace period until {graceEnds}. After that it becomes read-only: no new classes, assignments, class live sessions or invitations. Contact Classail to renew.',
      },
      READ_ONLY: {
        title: 'Your organization is read-only',
        text: 'The {plan} plan expired on {expires} and the 7-day grace period is over. Members can still view data but can’t create classes, assign quizzes, start class live sessions or invite members. Contact Classail to renew.',
      },
    },
    orgCreate: {
      nameRequired: 'Enter the name of your school or organization.',
      domainInvalid: "The domain isn't valid, e.g. hcmus.edu.vn.",
      created: 'Organization created',
      createFailed: "Couldn't create the organization.",
      title: 'Register organization',
      sub: 'Pick the plan that fits your school or unit. You can change it later.',
      formSub:
        'Fill in your organization details. The signed-in account becomes the first admin.',
      nameLabel: 'School / organization name',
      namePlaceholder: 'e.g. University of Science, VNU-HCM',
      domainLabel: 'Email domain (optional)',
      domainHint:
        'Members with an email on this domain are suggested automatically when inviting.',
      ownerLabel: 'Representative',
      ownerHint:
        'The signed-in account becomes a dedicated admin account: it only manages members and no longer creates quizzes or teaches.',
      blockedTitle: 'A dedicated admin account is required',
      blockedText:
        "This account is used for teaching or learning, so it can't register an organization. Sign out, sign up for a new account with a different email, then come back to this page.",
      submit: 'Create organization',
      recommended: 'Recommended',
      notIncluded: 'Not included:',
      chosenPlan: 'Selected plan',
      changePlan: 'Change plan',
      demoNote:
        "Demo: prices and limits are sample data, not enforced, and there's no payment step yet. Every plan creates an organization you can use right away, free during the trial period.",
      signInNote:
        'Pick a plan, sign in, then fill in your organization details.',
      plan: {
        free: {
          name: 'Free',
          price: '0 VND',
          period: 'forever',
          tagline: 'For small teams trying it out',
          choose: 'Start for free',
        },
        standard: {
          name: 'Standard',
          price: '990,000 VND',
          period: '/ year',
          tagline: 'For faculties and departments',
          choose: 'Choose Standard',
        },
        enterprise: {
          name: 'Enterprise',
          price: '2,400,000 VND',
          period: '/ year',
          tagline: 'For a whole school, every feature',
          choose: 'Choose Enterprise',
        },
      },
      feature: {
        members30: 'Up to 30 members',
        members100: 'Up to 100 members',
        members200: 'Up to 200 members',
        teachers3: 'Up to 3 teachers',
        teachersUnlimited: 'Unlimited teachers',
        classes: 'Classes, assignments, class live sessions and gradebook',
        paper: 'Paper tests graded from photos of bubble sheets',
        mobileApp: 'Teacher app for scanning sheets on a phone',
        essayAi: 'Essay grading with AI score suggestions',
        support: 'Priority support during rollout',
      },
    },
    invitation: {
      joined: 'Joined the organization',
      declined: 'Invitation declined',
      answerFailed: "Couldn't respond to the invitation.",
      loadFailed: "Couldn't load the invitation",
      invitedBy: 'Invited by',
      role: 'Role',
      deadline: 'Accept by',
      optionalTitle: 'Optional',
      optionalText:
        "You can still create quizzes, host live sessions and take assignments as usual if you don't join. Join to be grouped with your school.",
      joinedTitle: 'Joined {org}',
      joinedText: 'Role: {role}. An admin can change your role later.',
      expiredTitle: 'Invitation expired',
      expiredText:
        'The invitation had to be accepted by {date}. Ask an admin to send it again.',
      declinedTitle: 'You declined the invitation',
      declinedText:
        "Your account hasn't changed. If you change your mind, ask an admin to send the invitation again.",
      accept: 'Accept',
      decline: 'Decline',
      backHome: 'Back to home',
      title: 'Invitation',
      heading: 'Invitation to join an organization',
    },
    activate: {
      emailRequired: 'Please enter your email address.',
      resentText:
        'A new activation email has been sent. Please check your inbox.',
      resentToast: 'Activation email sent again',
      rateLimited:
        'Resend requests from this network have reached the limit of {limit} in {window}. Please try again later.',
      rateLimitedWait:
        'Resend requests from this network have reached the limit of {limit} in {window}. Please try again after {wait}.',
      duration: {
        day: '{count, plural, one {# day} other {# days}}',
        hour: '{count, plural, one {# hour} other {# hours}}',
        minute: '{count, plural, one {# minute} other {# minutes}}',
        second: '{count, plural, one {# second} other {# seconds}}',
      },
      alreadyActive: 'This account is already activated. Please sign in.',
      notFound: 'No activation details found for this email.',
      resendFailed:
        "Couldn't resend the activation email. Please try again later.",
      nameRequired: 'Enter a display name.',
      passwordShort: 'Password must be at least 8 characters.',
      activated: 'Account activated',
      activatedSignIn:
        'Account activated. Sign in with your email and the password you just set.',
      activateFailed:
        "Couldn't activate. Ask an admin to send the invitation again.",
      invalidTitle: 'This activation link is no longer valid or has been used',
      expiredTitle: 'This activation link has expired',
      invalidText:
        "The link is wrong or has already been used to activate an account. If you've activated it, sign in; if not, you can resend the activation email below.",
      expiredTextFor:
        'The link is valid for 7 days. You can request a new activation email for {email}.',
      expiredText:
        'The link is valid for 7 days. You can request a new activation email.',
      sentTitle: 'Activation email sent',
      resendErrorTitle: "Couldn't resend",
      yourEmail: 'Your email',
      emailPlaceholder: 'your.email@hcmus.edu.vn',
      sending: 'Sending...',
      resend: 'Resend activation email',
      toLogin: 'Go to sign in',
      toHome: 'Back to home',
      loadFailed: "Couldn't load the invitation",
      displayName: 'Display name',
      displayNamePlaceholder: 'Name shown to your class and on leaderboards',
      password: 'Password',
      passwordHint: 'At least 8 characters.',
      afterNote:
        "After activating, you'll choose to accept or decline the invitation to the organization.",
      submit: 'Activate and continue',
      title: 'Activate',
      heading: 'Activate account',
      intro:
        '{org} created an account for you. Set your name and password to get started.',
      orgFallback: 'Your organization',
    },
    invite: {
      kind: {
        TH1: {
          note: 'Has an account · receives the invitation in app notifications',
          tag: 'TH1 · Invite',
        },
        TH2: {
          note: 'No account · an account is created and an activation link sent',
          tag: 'TH2 · Create',
        },
        INVALID: {
          note: 'Invalid email format',
          tag: 'Invalid',
        },
        BUSY: {
          note: 'This account is used for teaching or learning. Admins need a separate email',
          tag: "Won't invite",
        },
        ADMIN: {
          note: "This is an admin account and can't be invited as a Teacher or Learner",
          tag: "Won't invite",
        },
        SKIP: {
          note: 'Already a member or has a pending invitation; will be skipped',
          tag: 'Skipped',
        },
        FAILED: {
          note: "Couldn't send the invitation to this email. Try again later",
          tag: 'Failed',
        },
      },
      previewFailed: "Couldn't preview the email list.",
      tooMany:
        'You can invite up to {max} emails at a time. Remove some, then send again.',
      invalidAt: 'Email #{n} has an invalid format. Fix it, then send again.',
      nothingToSend: 'No emails need an invitation. The list has changed.',
      sentOne: 'Invitation sent',
      sentMany: '{count} invitations sent',
      failedSome:
        "Couldn't send invitations to {count} emails. Try again later.",
      authNotConfigured:
        "The server hasn't set up the sign-in service, so accounts can't be created for new emails (TH2). Only emails with an existing account can be invited.",
      sendFailed: "Couldn't send the invitations.",
      title: 'Invite members',
      sendCount: 'Send invitations ({count})',
      send: 'Send invitations',
      emailsLabel: 'Emails (one per line)',
      roleLabel: 'Role in the organization',
      roleHint:
        'Teacher and Learner can be switched. Admin is a separate account.',
      offline:
        "You're offline. Wait for the connection to return, then send the invitations.",
      preview: 'Preview · {count, plural, one {# email} other {# emails}}',
    },
    members: {
      roleSub: {
        ADMIN: 'Dedicated admin account: only invites and manages members.',
        TEACHER:
          'Can create classes and assign work; like every account, can create quizzes and host live sessions.',
        LEARNER:
          'Can join classes and take assigned work; like every account, can create quizzes and host live sessions.',
      },
      head: {
        name: 'Name',
        email: 'Email',
        role: 'Role',
        status: 'Status',
      },
      invite: 'Invite members',
      roleSaved: 'Role saved',
      roleSaveFailed: "Couldn't save the role.",
      needAdmin: 'The organization needs at least one admin.',
      reinvited: 'Invited again',
      resent: 'Invitation resent',
      resendFailed: "Couldn't resend the invitation.",
      removed: 'Removed {name} from the organization',
      removeFailed: "Couldn't remove the member.",
      loadErrorTitle: "Couldn't load the member list",
      loadErrorText:
        "The server isn't responding. Your data isn't lost; check your connection, then select Try again.",
      emptyTitle: 'No members yet',
      emptyText:
        'Invite colleagues and learners by email. Emails with an account receive an invitation; emails without one get a new account to activate.',
      statMembers: 'Members',
      statMembersSub: 'joined',
      statPending: 'Pending',
      statPendingSub: 'has an account (TH1)',
      statInactive: 'Not activated',
      statInactiveSub: 'account created by the organization (TH2)',
      statDeclined: 'Declined',
      searchPlaceholder: 'Search by name or email',
      filterLabel: 'Filter by role',
      all: 'All',
      roleOf: 'Role of {name}',
      adminFixed: "Admin is a separate account; the role can't be changed.",
      expiredOn: 'Expired {date}',
      resend: 'Resend',
      reinvite: 'Invite again',
      moreActions: 'More actions for {name}',
      noMatch: 'No matching members. Try a different keyword or filter.',
      pageInfo: 'Page {page}/{pages} · Members: {total}',
      prevPage: 'Previous page',
      nextPage: 'Next page',
      roleNote:
        'Every account can create quizzes and host live sessions. Teacher role allows creating classes and assigning work; Learner role allows joining classes and taking assigned work.',
      title: 'Members',
      offlineSub:
        "You can't invite or change roles right now. You're viewing the data already loaded.",
      changeRole: 'Change role',
      remove: 'Remove from organization',
      lastAdmin: "The last admin can't be removed.",
      removeTitle: 'Remove {name} from the organization?',
      removeText:
        'Quizzes, classes and results they created are kept; only their role in the organization is removed. They can be invited again later.',
      roleTitle: 'Change role for {name}',
      saveRole: 'Save role',
      lastAdminBlocked:
        'The organization needs at least one admin. Make someone else an admin before changing this role.',
      roleDialogNote:
        'Switching between Teacher and Learner changes what they can do in the organization: Teachers create classes and assign work; Learners join classes and take assigned work. Existing quizzes and results are kept. Admin is a separate account: to change it, remove them from the organization and invite another account.',
    },
  },
);
