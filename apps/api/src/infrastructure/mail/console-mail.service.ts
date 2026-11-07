import { Injectable, Logger } from '@nestjs/common';
import type { MailMessage, MailService } from './mail.service';

/** Gửi email bằng cách in ra log. Dùng khi phát triển để đọc liên kết lời mời, kích hoạt. */
@Injectable()
export class ConsoleMailService implements MailService {
  private readonly logger = new Logger('Mail');

  async send(message: MailMessage): Promise<void> {
    this.logger.log(
      `Tới: ${message.to}\nTiêu đề: ${message.subject}\n${message.text}`,
    );
  }
}
