import { defineMessages } from '@classail/web-core/i18n';

/** Điều khoản, quyền riêng tư và quyền quản lý dữ liệu cá nhân (F36). */
export const gPrivacy = defineMessages(
  {
    footer: {
      terms: 'Điều khoản sử dụng',
      privacy: 'Chính sách quyền riêng tư',
    },
    register: {
      before: 'Khi đăng ký, bạn sẽ được yêu cầu xem và đồng ý',
      terms: 'Điều khoản sử dụng',
      and: 'và',
      privacy: 'Chính sách quyền riêng tư',
    },
    consent: {
      newTitle: 'Đồng ý điều khoản sử dụng',
      updatedTitle: 'Điều khoản đã được cập nhật',
      body: 'Phiên bản {version}, hiệu lực {date}. Đọc hết nội dung bên dưới rồi đồng ý để tiếp tục.',
      docLabel: 'Điều khoản sử dụng và Chính sách quyền riêng tư',
      scrollFirst: 'Cuộn đến cuối văn bản để bấm đồng ý.',
      both: 'Bạn đồng ý với cả Điều khoản sử dụng và Chính sách quyền riêng tư ở trên.',
      accept: 'Tôi đã đọc và đồng ý',
      failed: 'Chưa thể ghi nhận đồng ý.',
    },
    terms: {
      title: 'Điều khoản sử dụng',
      version: 'Phiên bản {version} · Hiệu lực {date}',
      intro:
        'Khi sử dụng Classail, bạn đồng ý dùng nền tảng cho hoạt động dạy và học hợp pháp, cung cấp thông tin chính xác và bảo vệ thông tin đăng nhập của mình.',
      accountTitle: 'Tài khoản và nội dung',
      accountBody:
        'Bạn chịu trách nhiệm với hoạt động trên tài khoản và nội dung mình tạo. Không đăng tải nội dung vi phạm pháp luật, quyền của người khác hoặc gây mất an toàn cho người dùng.',
      dataTitle: 'Dữ liệu và quyền của bạn',
      dataBody:
        'Classail xử lý dữ liệu để xác thực, vận hành lớp học, tổ chức quiz, chấm điểm và cung cấp báo cáo. Bạn có thể xem Chính sách quyền riêng tư, tải bản sao dữ liệu và yêu cầu xoá tài khoản ở Cài đặt, mục Quyền riêng tư.',
      changesTitle: 'Thay đổi và liên hệ',
      changesBody:
        'Khi điều khoản thay đổi, Classail sẽ yêu cầu bạn xem và đồng ý phiên bản mới trước khi tiếp tục vào khu vực làm việc. Liên hệ nhóm quản lý Classail/HCMUS để gửi yêu cầu hỗ trợ.',
    },
    privacy: {
      title: 'Chính sách quyền riêng tư',
      version: 'Phiên bản {version} · Hiệu lực {date}',
      intro:
        'Áp dụng cho giáo viên, người học và khách tham gia quiz live tại HCMUS.',
      dataTitle: 'Dữ liệu và mục đích',
      dataBody:
        'Classail xử lý email, tên hiển thị, vai trò, lớp, mã sinh viên nếu được nhập, bài làm, câu trả lời, điểm, dữ liệu phiên live và thông tin điều khoản đã đồng ý để cung cấp đăng nhập, dạy học, chấm điểm và báo cáo. Khách vào live bằng PIN không cần email hay tài khoản. Ảnh đại diện không bắt buộc: nếu bạn đăng nhập bằng Google hoặc Microsoft, Classail chép ảnh hồ sơ của bạn từ đó; bạn cũng có thể tải ảnh lên hoặc chọn ảnh có sẵn. Vị trí và thông tin máy chụp trong ảnh bị bỏ trước khi lưu.',
      accessTitle: 'Ai được xem',
      accessBody:
        'Giáo viên xem dữ liệu lớp, bài và báo cáo thuộc phạm vi của mình. Người học xem dữ liệu và kết quả của mình theo trạng thái công bố. Email không hiển thị trong bảng xếp hạng hoặc quiz công khai. Ảnh đại diện hiện cạnh tên bạn trong danh sách thành viên và bảng điểm của lớp; quiz công khai chỉ hiện tên bạn. Bạn đổi hoặc gỡ ảnh được bất cứ lúc nào.',
      storageTitle: 'Lưu trữ và bên cung cấp',
      storageBody:
        'Dữ liệu ứng dụng lưu ở Supabase tại Singapore; ảnh đại diện lưu ở kho tệp riêng tư của Supabase hoặc Cloudflare; API và giao diện được vận hành qua các nhà cung cấp nêu trong chính sách dữ liệu của dự án. Classail đếm lượt mở trang bằng Cloudflare Web Analytics: không dùng cookie, không nhận diện bạn qua địa chỉ IP, không gắn với tài khoản của bạn. Khi bạn gửi góp ý hay báo lỗi từ web, nội dung bạn viết, email nếu bạn điền, tên trang đang mở, loại trình duyệt và kích thước màn hình được lưu ở Sentry; tên và email tài khoản không được gửi kèm. Kết nối dùng HTTPS và quyền truy cập được giới hạn theo vai trò.',
      retentionTitle: 'Lưu giữ và quyền kiểm soát',
      retentionBody:
        'Bạn có thể tải dữ liệu JSON hoặc tự yêu cầu xoá tài khoản ở Cài đặt, mục Quyền riêng tư. Khi xoá, tên và email được ẩn danh, ảnh đại diện bị xoá; bản ghi kết quả được giữ để bảo toàn báo cáo của lớp. Một số trường hợp đang quản trị tổ chức, mở live, bài giao hoặc bài kiểm tra sẽ tạm thời không thể xoá.',
      contactTitle: 'Liên hệ và cập nhật',
      contactBody:
        'Liên hệ nhóm quản lý Classail/HCMUS để hỏi về dữ liệu cá nhân hoặc gửi yêu cầu. Phiên bản mới sẽ được thông báo và cần bạn đồng ý trước khi tiếp tục sử dụng khu vực làm việc.',
    },
    account: {
      title: 'Dữ liệu cá nhân',
      intro:
        'Tải bản sao JSON hoặc yêu cầu ẩn danh và xoá tài khoản. Bản ghi kết quả vẫn được giữ để bảo toàn báo cáo lớp.',
      download: 'Tải dữ liệu của tôi',
      check: 'Kiểm tra điều kiện xoá',
      canDelete: 'Có thể xoá tài khoản',
      cannotDelete: 'Chưa thể xoá tài khoản',
      blocker: {
        ORG_ADMIN_WITH_MEMBERS:
          'Bạn đang là quản trị viên tổ chức còn thành viên.',
        LIVE_RUNNING: 'Bạn đang có phiên live chưa kết thúc.',
        ASSIGNMENT_OPEN: 'Bạn đang có bài giao còn mở.',
        PAPER_EXAM_OPEN:
          'Bạn đang có bài kiểm tra giấy chưa công bố đã có phiếu.',
      },
      confirmIntro:
        'Xoá là thao tác không thể hoàn tác. Nhập email tài khoản để xác nhận.',
      email: 'Email xác nhận',
      delete: 'Xoá tài khoản của tôi',
      downloadFailed: 'Chưa tải được dữ liệu.',
      checkFailed: 'Chưa kiểm tra được điều kiện xoá.',
      deleteFailed: 'Chưa xoá được tài khoản.',
    },
    live: {
      terms: 'Điều khoản sử dụng',
      privacy: 'Chính sách quyền riêng tư',
    },
  },
  {
    footer: {
      terms: 'Terms of use',
      privacy: 'Privacy policy',
    },
    register: {
      before: 'When you sign up, you will be asked to review and accept the',
      terms: 'Terms of use',
      and: 'and',
      privacy: 'Privacy policy',
    },
    consent: {
      newTitle: 'Agree to the terms of use',
      updatedTitle: 'The terms have changed',
      body: 'Version {version}, effective {date}. Read everything below, then agree to continue.',
      docLabel: 'Terms of use and Privacy policy',
      scrollFirst: 'Scroll to the end of the text to agree.',
      both: 'You are agreeing to both the Terms of use and the Privacy policy above.',
      accept: 'I have read and agree',
      failed: 'We could not record your consent.',
    },
    terms: {
      title: 'Terms of use',
      version: 'Version {version} · Effective {date}',
      intro:
        'By using Classail, you agree to use the platform for lawful teaching and learning, provide accurate information, and protect your sign-in details.',
      accountTitle: 'Accounts and content',
      accountBody:
        'You are responsible for activity on your account and the content you create. Do not post content that violates the law, others’ rights, or user safety.',
      dataTitle: 'Your data and rights',
      dataBody:
        'Classail processes data to authenticate users, run classes and quizzes, grade work, and provide reports. You can review the Privacy policy, download a copy of your data, and request account deletion in Settings, under Privacy.',
      changesTitle: 'Updates and contact',
      changesBody:
        'When these terms change, Classail will ask you to review and accept the new version before you return to the workspace. Contact the Classail/HCMUS team for support.',
    },
    privacy: {
      title: 'Privacy policy',
      version: 'Version {version} · Effective {date}',
      intro:
        'This policy applies to teachers, learners, and guests who join live quizzes at HCMUS.',
      dataTitle: 'Data and purpose',
      dataBody:
        'Classail processes email, display name, role, class membership, student ID when provided, work, answers, scores, live session data, and records of accepted terms to provide sign-in, teaching, grading, and reports. Guests joining with a PIN do not need an email or account. A profile photo is optional: if you sign in with Google or Microsoft, Classail copies your profile photo from there, and you can also upload a photo or choose a built-in one. Location and camera details are removed from photos before they are stored.',
      accessTitle: 'Who can see your data',
      accessBody:
        'Teachers can see class, assignment, and report data within their scope. Learners can see their own data and results when released. Email addresses are not shown on leaderboards or public quizzes. Your profile photo appears next to your name in class member lists and gradebooks. Public quizzes show only your name. You can change or remove it at any time.',
      storageTitle: 'Storage and providers',
      storageBody:
        'Application data is stored in Supabase in Singapore. Profile photos are kept in private file storage at Supabase or Cloudflare. The API and web interface use the providers listed in the project data policy. Classail counts page visits with Cloudflare Web Analytics, which uses no cookies, does not identify you by IP address, and is not linked to your account. When you send feedback from the website, your message, your email if you enter one, the page you were on, your browser type, and your screen size are stored in Sentry. Your name and account email are not included. Connections use HTTPS and access is limited by role.',
      retentionTitle: 'Retention and your choices',
      retentionBody:
        'You can download your data as JSON or request account deletion in Settings, under Privacy. On deletion, your name and email are anonymized and your profile photo is deleted, while result records are retained to preserve class reports. Deletion is temporarily unavailable in certain cases, including an active organization admin role, live session, open assignment, or paper test with submitted sheets.',
      contactTitle: 'Contact and updates',
      contactBody:
        'Contact the Classail/HCMUS team with privacy questions or requests. We will notify you of a new version and ask you to accept it before you continue using the workspace.',
    },
    account: {
      title: 'Personal data',
      intro:
        'Download a JSON copy or request anonymization and account deletion. Result records are retained to preserve class reports.',
      download: 'Download my data',
      check: 'Check deletion eligibility',
      canDelete: 'Your account can be deleted',
      cannotDelete: 'Your account cannot be deleted yet',
      blocker: {
        ORG_ADMIN_WITH_MEMBERS:
          'You are an organization admin and other members remain.',
        LIVE_RUNNING: 'You have a live session that has not ended.',
        ASSIGNMENT_OPEN: 'You have an open assignment.',
        PAPER_EXAM_OPEN:
          'You have an unpublished paper test with submitted sheets.',
      },
      confirmIntro:
        'Deletion cannot be undone. Enter your account email to confirm.',
      email: 'Confirmation email',
      delete: 'Delete my account',
      downloadFailed: 'We could not download your data.',
      checkFailed: 'We could not check deletion eligibility.',
      deleteFailed: 'We could not delete your account.',
    },
    live: {
      terms: 'Terms of use',
      privacy: 'Privacy policy',
    },
  },
);
