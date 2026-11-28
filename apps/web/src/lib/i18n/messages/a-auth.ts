import { defineMessages } from '../core';

/** Đăng nhập, đăng ký, xác minh email, quên và đặt lại mật khẩu (C-02..C-05), CAPTCHA, Supabase Auth. */
export const aAuth = defineMessages(
  {
    emailPlaceholder: 'ban@hcmus.edu.vn',
    field: {
      email: 'Email',
      password: 'Mật khẩu',
      newPassword: 'Mật khẩu mới',
      passwordAgain: 'Nhập lại mật khẩu',
      passwordHint: 'Ít nhất 8 ký tự.',
      name: 'Tên hiển thị',
      namePlaceholder: 'Tên hiện với lớp và bảng xếp hạng',
    },
    error: {
      emailFormat: 'Email chưa đúng định dạng, ví dụ ban@hcmus.edu.vn.',
      notConfigured:
        'Đăng nhập chưa được cấu hình: thiếu NEXT_PUBLIC_SUPABASE_URL hoặc NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.',
      supabaseNotConfigured: 'Supabase chưa được cấu hình.',
      emailNotConfirmed:
        'Email chưa được xác minh. Mở liên kết trong email rồi đăng nhập lại.',
      invalidCredentials:
        'Email hoặc mật khẩu không đúng. Thử lại hoặc đặt lại mật khẩu.',
      alreadyRegistered:
        'Email này đã có tài khoản. Đăng nhập hoặc đặt lại mật khẩu.',
      rateLimited: 'Bạn thao tác quá nhanh. Đợi một phút rồi thử lại.',
      weakPassword: 'Mật khẩu chưa hợp lệ: cần ít nhất 8 ký tự.',
      network: 'Không kết nối được máy chủ đăng nhập.',
      passwordShort: 'Mật khẩu cần ít nhất 8 ký tự.',
      passwordMismatch: 'Hai mật khẩu chưa giống nhau.',
      nameInvalid: 'Nhập tên hiển thị, tối đa {max} ký tự.',
    },
    captcha: {
      pending:
        'Đang kiểm tra bạn không phải máy tự động. Đợi ô kiểm tra hiện dấu tích rồi bấm lại.',
      loadFailed:
        'Không tải được ô kiểm tra chống máy tự động. Tải lại trang hoặc kiểm tra mạng.',
    },
    login: {
      title: 'Đăng nhập',
      noAccount: 'Chưa có tài khoản?',
      signUp: 'Đăng ký',
      returnNotice: 'Sau khi đăng nhập bạn sẽ quay về trang bạn đang mở.',
      forgot: 'Quên mật khẩu?',
      submitting: 'Đang đăng nhập…',
      submit: 'Đăng nhập',
      loadFailed: 'Không tải được tài khoản. Kiểm tra máy chủ rồi thử lại.',
      noSupabaseDev:
        'Máy này chạy không có Supabase: chọn một tài khoản mẫu bên dưới.',
      devAccountMissing:
        'Không tìm thấy tài khoản mẫu. Chạy pnpm nx run api:db-seed trên database của máy rồi thử lại.',
      devAccounts: 'Tài khoản mẫu',
      devTitle: 'Chế độ phát triển: đăng nhập bằng tài khoản mẫu',
      devText:
        'Chỉ có khi bật NEXT_PUBLIC_AUTH_DEV_BYPASS và API bật AUTH_DEV_BYPASS.',
      devTextPassword:
        'Chỉ hiện khi đặt NEXT_PUBLIC_DEV_LOGIN_PASSWORD. Tài khoản từ pnpm nx run api:db-seed; bản Live không đặt biến này.',
    },
    register: {
      title: 'Đăng ký',
      heading: 'Tạo tài khoản',
      haveAccount: 'Đã có tài khoản?',
      signIn: 'Đăng nhập',
      failed: 'Chưa tạo được tài khoản. Thử lại sau.',
      submitting: 'Đang tạo tài khoản…',
      submit: 'Tạo tài khoản',
      orgBefore:
        'Đăng ký cho trường, đơn vị? Tạo tài khoản bằng một email riêng cho việc quản trị, rồi',
      orgLink: 'đăng ký tổ chức',
      note: 'Một tài khoản dùng chung cho mọi lớp và tổ chức (BR-01, Q04). Không cần chọn vai trò; bạn có thể tự do soạn quiz, tổ chức live và làm bài. Vai trò (Quản trị, Giảng viên, Người học) chỉ do Quản trị viên chỉ định khi tham gia Tổ chức (RB-31).',
    },
    verify: {
      title: 'Xác minh email',
      changeEmail: 'Đổi email',
      signIn: 'Đăng nhập',
      sendFailed: 'Chưa gửi được email xác minh.',
      resent: 'Đã gửi lại email xác minh',
      failedHeading: 'Chưa gửi được email',
      failedText:
        'Không gửi được liên kết xác minh đến {email}. Kiểm tra địa chỉ rồi thử lại.',
      resend: 'Gửi lại email',
      heading: 'Kiểm tra hộp thư',
      sentBefore: 'Đã gửi liên kết xác minh đến',
      sentAfter: '. Bấm liên kết để bắt đầu dùng Aquora.',
      resendIn: 'Gửi lại được sau {time}',
      done: 'Tôi đã xác minh',
    },
    forgot: {
      title: 'Quên mật khẩu',
      back: 'Quay lại đăng nhập',
      sendFailed: 'Chưa gửi được liên kết đặt lại mật khẩu.',
      sentHeading: 'Đã gửi liên kết',
      sentText:
        'Nếu {email} đã đăng ký, bạn sẽ nhận liên kết đặt lại mật khẩu có hiệu lực 30 phút.',
      heading: 'Đặt lại mật khẩu',
      intro:
        'Nhập email đã đăng ký. Chúng tôi gửi liên kết đặt lại có hiệu lực 30 phút.',
      submitting: 'Đang gửi…',
      submit: 'Gửi liên kết đặt lại',
    },
    reset: {
      title: 'Đặt lại mật khẩu',
      back: 'Quay lại đăng nhập',
      expired:
        'Liên kết đặt lại đã hết hạn hoặc không hợp lệ. Gửi lại liên kết mới.',
      done: 'Đã đổi mật khẩu. Đăng nhập bằng mật khẩu mới.',
      heading: 'Chọn mật khẩu mới',
      submitting: 'Đang đổi mật khẩu…',
      submit: 'Đổi mật khẩu',
    },
  },
  {
    emailPlaceholder: 'you@hcmus.edu.vn',
    field: {
      email: 'Email',
      password: 'Password',
      newPassword: 'New password',
      passwordAgain: 'Confirm password',
      passwordHint: 'At least 8 characters.',
      name: 'Display name',
      namePlaceholder: 'Shown to your classes and on leaderboards',
    },
    error: {
      emailFormat: 'Enter a valid email, for example you@hcmus.edu.vn.',
      notConfigured:
        'Sign-in is not configured: NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is missing.',
      supabaseNotConfigured: 'Supabase is not configured.',
      emailNotConfirmed:
        "Your email isn't verified yet. Open the link in the email, then sign in again.",
      invalidCredentials:
        'Wrong email or password. Try again or reset your password.',
      alreadyRegistered:
        'This email already has an account. Sign in or reset your password.',
      rateLimited: "You're going too fast. Wait a minute and try again.",
      weakPassword: 'Invalid password: use at least 8 characters.',
      network: "Can't reach the sign-in server.",
      passwordShort: 'Password must be at least 8 characters.',
      passwordMismatch: "The passwords don't match.",
      nameInvalid: 'Enter a display name of up to {max} characters.',
    },
    captcha: {
      pending:
        "Checking that you're not a bot. Wait for the check mark, then try again.",
      loadFailed:
        "Couldn't load the bot check. Reload the page or check your connection.",
    },
    login: {
      title: 'Sign in',
      noAccount: "Don't have an account?",
      signUp: 'Sign up',
      returnNotice: "After signing in, you'll return to the page you were on.",
      forgot: 'Forgot password?',
      submitting: 'Signing in…',
      submit: 'Sign in',
      loadFailed: "Couldn't load your account. Check the server and try again.",
      noSupabaseDev:
        'This machine runs without Supabase: pick a sample account below.',
      devAccountMissing:
        'Sample account not found. Run pnpm nx run api:db-seed on your local database and try again.',
      devAccounts: 'Sample accounts',
      devTitle: 'Development mode: sign in with a sample account',
      devText:
        'Only available when NEXT_PUBLIC_AUTH_DEV_BYPASS is on and the API has AUTH_DEV_BYPASS on.',
      devTextPassword:
        'Only shown when NEXT_PUBLIC_DEV_LOGIN_PASSWORD is set. Accounts come from pnpm nx run api:db-seed; Live does not set this variable.',
    },
    register: {
      title: 'Sign up',
      heading: 'Create account',
      haveAccount: 'Already have an account?',
      signIn: 'Sign in',
      failed: "Couldn't create the account. Try again later.",
      submitting: 'Creating account…',
      submit: 'Create account',
      orgBefore:
        'Signing up for a school or unit? Create an account with a separate admin email, then',
      orgLink: 'register the organization',
      note: "One account works across all classes and organizations (BR-01, Q04). You don't pick a role; you can create quizzes, run live sessions and take quizzes freely. Roles (Admin, Teacher, Learner) are assigned only by an admin when you join an organization (RB-31).",
    },
    verify: {
      title: 'Verify email',
      changeEmail: 'Change email',
      signIn: 'Sign in',
      sendFailed: "Couldn't send the verification email.",
      resent: 'Verification email sent again',
      failedHeading: "Couldn't send the email",
      failedText:
        "Couldn't send the verification link to {email}. Check the address and try again.",
      resend: 'Resend email',
      heading: 'Check your inbox',
      sentBefore: 'We sent a verification link to',
      sentAfter: '. Open the link to start using Aquora.',
      resendIn: 'You can resend in {time}',
      done: "I've verified",
    },
    forgot: {
      title: 'Forgot password',
      back: 'Back to sign in',
      sendFailed: "Couldn't send the password reset link.",
      sentHeading: 'Link sent',
      sentText:
        "If {email} is registered, you'll get a password reset link that's valid for 30 minutes.",
      heading: 'Reset password',
      intro:
        "Enter the email you signed up with. We'll send a reset link that's valid for 30 minutes.",
      submitting: 'Sending…',
      submit: 'Send reset link',
    },
    reset: {
      title: 'Reset password',
      back: 'Back to sign in',
      expired: 'The reset link has expired or is invalid. Request a new link.',
      done: 'Password changed. Sign in with your new password.',
      heading: 'Choose a new password',
      submitting: 'Changing password…',
      submit: 'Change password',
    },
  },
);
