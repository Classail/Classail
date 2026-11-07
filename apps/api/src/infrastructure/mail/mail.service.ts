/** Một email cần gửi. Nội dung tiếng Việt theo mẫu ở apps/web/src/screens/common/EmailPreview.tsx. */
export interface MailMessage {
  to: string;
  subject: string;
  /** Nội dung thuần chữ; bản HTML thêm khi có nhà cung cấp email thật. */
  text: string;
}

/**
 * Cổng gửi email (Adapter). Service nhận qua `@Inject(MAIL_SERVICE)`, không biết gửi bằng cách nào.
 * Khi phát triển dùng ConsoleMailService (in ra log); trước pilot thay bằng SMTP mà không sửa service.
 * Email xác minh và đặt lại mật khẩu do Supabase Auth gửi, không đi qua đây.
 */
export interface MailService {
  send(message: MailMessage): Promise<void>;
}

export const MAIL_SERVICE = Symbol('MAIL_SERVICE');
