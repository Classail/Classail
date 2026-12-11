import { Module } from '@nestjs/common';
import { createRemoteJWKSet, type JWTVerifyGetKey } from 'jose';
import { PlatformSystemModule } from '../platform-system/platform-system.module';
import { LtiAdminController } from './lti-admin.controller';
import { LtiAdminService } from './lti-admin.service';
import { LtiToolKeys } from './lti-tool';
import { LtiController } from './lti.controller';
import { LtiPrismaRepository } from './lti.prisma-repository';
import { LTI_REPOSITORY } from './lti.repository';
import {
  LTI_FETCH,
  LTI_PLATFORM_KEYS,
  LtiService,
  type PlatformKeysFn,
} from './lti.service';

/** Một bộ JWKS từ xa (có cache của jose) cho mỗi Public keyset URL. */
function platformKeys(): PlatformKeysFn {
  const sets = new Map<string, JWTVerifyGetKey>();
  return (url) => {
    let set = sets.get(url);
    if (!set) {
      set = createRemoteJWKSet(new URL(url));
      sets.set(url, set);
    }
    return set;
  };
}

/**
 * Tích hợp LMS qua LTI 1.3 (F95, ADR-0013): launch, chọn nội dung, gửi điểm cho mọi LMS khai báo trong database;
 * quản trị nền tảng bật tắt và khai báo LMS ở apps/admin.
 */
@Module({
  // PlansService: thành viên mới từ LMS tính vào hạn mức gói (RB-117).
  imports: [PlatformSystemModule],
  controllers: [LtiController, LtiAdminController],
  providers: [
    LtiService,
    LtiAdminService,
    LtiToolKeys,
    { provide: LTI_REPOSITORY, useClass: LtiPrismaRepository },
    { provide: LTI_PLATFORM_KEYS, useFactory: platformKeys },
    {
      provide: LTI_FETCH,
      useValue: (url: string, init?: RequestInit) => fetch(url, init),
    },
  ],
})
export class LtiModule {}
