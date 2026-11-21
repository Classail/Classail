import { Injectable, NotImplementedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.validation';
import type { MailMessage, MailService } from './mail.service';

/**
 * Gửi email thật qua SMTP (F12, SCRUM-147; docs/operations/email.md). MailModule dùng lớp này khi có SMTP_HOST.
 * Chọn thư viện (ví dụ nodemailer), mở một transport dùng lại cho mọi email, gửi cả bản chữ và bản HTML theo mẫu
 * ở apps/web/src/screens/common/EmailPreview.tsx. Lỗi gửi thì ghi log kèm địa chỉ nhận, không ghi token kích hoạt.
 */
@Injectable()
export class SmtpMailService implements MailService {
  constructor(private readonly config: ConfigService<Env, true>) {}

  async send(message: MailMessage): Promise<void> {
    const host = this.config.get('SMTP_HOST', { infer: true });
    throw new NotImplementedException(
      `TODO(SCRUM-147): gửi "${message.subject}" tới ${message.to} qua SMTP ${host}`,
    );
  }
}
