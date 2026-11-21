import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.validation';
import { ConsoleMailService } from './console-mail.service';
import { MAIL_SERVICE } from './mail.service';
import { SmtpMailService } from './smtp-mail.service';

/** Có SMTP_HOST thì gửi email thật (SmtpMailService), không có thì in ra log (ConsoleMailService). */
@Global()
@Module({
  providers: [
    ConsoleMailService,
    SmtpMailService,
    {
      provide: MAIL_SERVICE,
      inject: [ConfigService, ConsoleMailService, SmtpMailService],
      useFactory: (
        config: ConfigService<Env, true>,
        consoleMail: ConsoleMailService,
        smtpMail: SmtpMailService,
      ) => (config.get('SMTP_HOST', { infer: true }) ? smtpMail : consoleMail),
    },
  ],
  exports: [MAIL_SERVICE],
})
export class MailModule {}
