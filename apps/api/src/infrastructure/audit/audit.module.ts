import { Global, Module } from '@nestjs/common';
import { AuditListener } from './audit.listener';

// Nghe EVENTS.auditAction từ mọi mô-đun và ghi audit_logs (NFR-07, RB-69, F38). Mô-đun phát không import mô-đun này.
@Global()
@Module({
  providers: [AuditListener],
})
export class AuditModule {}
