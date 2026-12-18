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
      accountSuspended: 'Tài khoản đã bị khoá. Liên hệ đội vận hành Classail.',
      passwordShort: 'Mật khẩu cần ít nhất 8 ký tự.',
      passwordMismatch: 'Hai mật khẩu chưa giống nhau.',
      nameInvalid: 'Nhập tên hiển thị, tối đa {max} ký tự.',
    },
    captcha: {
      pending:
        'Đang kiểm tra bạn không phải máy tự động. Đợi vài giây rồi bấm lại; nếu hiện ô kiểm tra thì làm theo hướng dẫn trong ô.',
      loadFailed:
        'Không tải được ô kiểm tra chống máy tự động. Tải lại trang hoặc kiểm tra mạng.',
    },
    /** Nút đăng nhập, đăng ký bằng Google và Microsoft ở đầu C-02, C-04 (F65). */
    sso: {
      google: 'Tiếp tục với Google',
      googleRedirect: 'Đang chuyển tới Google…',
      microsoft: 'Tiếp tục với Microsoft',
      microsoftRedirect: 'Đang chuyển tới Microsoft…',
      failed: 'Chưa thể đăng nhập. Thử lại hoặc dùng email và mật khẩu.',
      or: 'hoặc dùng email',
    },
    callback: {
      title: 'Hoàn tất đăng nhập',
      waiting: 'Đang xác nhận phiên đăng nhập…',
      failed: 'Không hoàn tất được đăng nhập bằng nhà cung cấp này.',
      adminOnly:
        'Tài khoản quản trị tổ chức chỉ đăng nhập bằng email và mật khẩu.',
      backToLogin: 'Quay lại đăng nhập',
    },
    login: {
      title: 'Đăng nhập',
      noAccount: 'Chưa có tài khoản?',
      signUp: 'Đăng ký',
      returnNotice: 'Sau khi đăng nhập bạn sẽ quay về trang bạn đang mở.',
      forgot: 'Quên mật khẩu?',
      submitting: 'Đang đăng nhập…',
      submit: 'Đăng nhập',
      loadFailed: 'Không tải được tài khoản. Đợi một lát rồi đăng nhập lại.',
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
    },
    code: {
      label: 'Mã trong email',
      hint: 'Mã gồm {n} chữ số, ở đầu email Classail vừa gửi.',
      incomplete: 'Nhập đủ {n} chữ số của mã trong email.',
      invalid:
        'Mã không đúng hoặc đã hết hạn. Kiểm tra mã trong email mới nhất, hoặc bấm gửi lại để nhận mã mới.',
      failed: 'Chưa xác nhận được mã. Thử lại sau.',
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
      sentBefore: 'Đã gửi mã {n} số đến',
      sentAfter:
        '. Nhập mã dưới đây để bắt đầu dùng Classail, hoặc bấm nút trong email.',
      resendIn: 'Gửi lại được sau {time}',
      verify: 'Xác minh',
      verifying: 'Đang xác minh…',
      verified: 'Đã xác minh email',
      done: 'Tôi đã bấm liên kết trong email',
    },
    forgot: {
      title: 'Quên mật khẩu',
      back: 'Quay lại đăng nhập',
      sendFailed: 'Chưa gửi được email đặt lại mật khẩu.',
      sentHeading: 'Nhập mã trong email',
      sentText:
        'Nếu {email} đã đăng ký, bạn sẽ nhận email có mã {n} số. Nhập mã dưới đây để đặt mật khẩu mới, hoặc bấm nút trong email.',
      heading: 'Đặt lại mật khẩu',
      intro:
        'Nhập email đã đăng ký. Chúng tôi gửi mã và liên kết để đặt mật khẩu mới.',
      submitting: 'Đang gửi…',
      submit: 'Gửi mã đặt lại',
      verify: 'Tiếp tục',
      verifying: 'Đang kiểm tra mã…',
      resend: 'Gửi lại mã',
      resent: 'Đã gửi lại email đặt lại mật khẩu',
      changeEmail: 'Đổi email',
    },
    reset: {
      title: 'Đặt lại mật khẩu',
      back: 'Quay lại đăng nhập',
      expired:
        'Phiên đặt lại mật khẩu đã hết hạn hoặc không hợp lệ. Vào Quên mật khẩu để nhận mã mới.',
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
      accountSuspended:
        'This account is suspended. Contact the Classail team for details.',
      passwordShort: 'Password must be at least 8 characters.',
      passwordMismatch: "The passwords don't match.",
      nameInvalid: 'Enter a display name of up to {max} characters.',
    },
    captcha: {
      pending:
        "Checking that you're not a bot. Wait a few seconds and try again; if a check box appears, follow its instructions.",
      loadFailed:
        "Couldn't load the bot check. Reload the page or check your connection.",
    },
    sso: {
      google: 'Continue with Google',
      googleRedirect: 'Redirecting to Google…',
      microsoft: 'Continue with Microsoft',
      microsoftRedirect: 'Redirecting to Microsoft…',
      failed: 'Sign-in failed. Try again or use your email and password.',
      or: 'or use email',
    },
    callback: {
      title: 'Finishing sign-in',
      waiting: 'Confirming your sign-in session…',
      failed: 'Could not complete sign-in with this provider.',
      adminOnly:
        'Organization admin accounts can only sign in with email and password.',
      backToLogin: 'Back to sign in',
    },
    login: {
      title: 'Sign in',
      noAccount: "Don't have an account?",
      signUp: 'Sign up',
      returnNotice: "After signing in, you'll return to the page you were on.",
      forgot: 'Forgot password?',
      submitting: 'Signing in…',
      submit: 'Sign in',
      loadFailed:
        "Couldn't load your account. Wait a moment and sign in again.",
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
    },
    code: {
      label: 'Code from the email',
      hint: 'The {n}-digit code at the top of the email Classail just sent.',
      incomplete: 'Enter all {n} digits of the code in the email.',
      invalid:
        'The code is wrong or has expired. Check the code in the latest email, or resend to get a new one.',
      failed: "Couldn't confirm the code. Try again later.",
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
      sentBefore: 'We sent a {n}-digit code to',
      sentAfter:
        '. Enter it below to start using Classail, or click the button in the email.',
      resendIn: 'You can resend in {time}',
      verify: 'Verify',
      verifying: 'Verifying…',
      verified: 'Email verified',
      done: 'I clicked the link in the email',
    },
    forgot: {
      title: 'Forgot password',
      back: 'Back to sign in',
      sendFailed: "Couldn't send the password reset email.",
      sentHeading: 'Enter the code from the email',
      sentText:
        "If {email} is registered, you'll get an email with a {n}-digit code. Enter it below to set a new password, or click the button in the email.",
      heading: 'Reset password',
      intro:
        "Enter the email you signed up with. We'll send a code and a link to set a new password.",
      submitting: 'Sending…',
      submit: 'Send reset code',
      verify: 'Continue',
      verifying: 'Checking code…',
      resend: 'Resend code',
      resent: 'Password reset email sent again',
      changeEmail: 'Change email',
    },
    reset: {
      title: 'Reset password',
      back: 'Back to sign in',
      expired:
        'Your password reset session has expired or is invalid. Go to Forgot password to get a new code.',
      done: 'Password changed. Sign in with your new password.',
      heading: 'Choose a new password',
      submitting: 'Changing password…',
      submit: 'Change password',
    },
  },
);
