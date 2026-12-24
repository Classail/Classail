import { Module } from '@nestjs/common';
import { createRemoteJWKSet, customFetch, type JWTVerifyGetKey } from 'jose';
import { PlatformSystemModule } from '../platform-system/platform-system.module';
import { LtiAdminController } from './lti-admin.controller';
import { LTI_URL_CHECK, LtiAdminService } from './lti-admin.service';
import { fetchPublicHttps, isPublicHttpsUrl, LtiToolKeys } from './lti-tool';
import { LtiController } from './lti.controller';
import { LtiPrismaRepository } from './lti.prisma-repository';
import { LTI_REPOSITORY } from './lti.repository';
import {
  LTI_FETCH,
  LTI_PLATFORM_KEYS,
  LtiService,
  type LtiFetchFn,
  type PlatformKeysFn,
} from './lti.service';

/** Số bộ JWKS giữ trong bộ nhớ; quá thì bỏ bộ tạo sớm nhất (người dùng tự khai báo được địa chỉ mới). */
const MAX_KEY_SETS = 500;

/** Một bộ JWKS từ xa (có cache của jose) cho mỗi Public keyset URL. */
function platformKeys(): PlatformKeysFn {
  const sets = new Map<string, JWTVerifyGetKey>();
  return (url, publicOnly) => {
    const key = `${publicOnly} ${url}`;
    let set = sets.get(key);
    if (!set) {
      set = createRemoteJWKSet(
        new URL(url),
        publicOnly
          ? { [customFetch]: (u, init) => fetchPublicHttps(u, init) }
          : undefined,
      );
      if (sets.size >= MAX_KEY_SETS)
        sets.delete(sets.keys().next().value as string);
      sets.set(key, set);
    }
    return set;
  };
}

const ltiFetch: LtiFetchFn = (url, init, publicOnly) =>
  publicOnly ? fetchPublicHttps(url, init) : fetch(url, init);

/**
 * Tích hợp LMS qua LTI 1.3 (F95, ADR-0013): launch, chọn nội dung, gửi điểm cho mọi LMS khai báo trong database;
 * tài khoản Pro tự khai báo LMS của mình (F96, ADR-0015), quản trị nền tảng bật tắt, khai báo và xác minh LMS ở apps/admin.
 */
@Module({
  // PlansService: tính năng LMS, số LMS và số người học theo gói của chủ lớp (RB-125, RB-136, RB-138).
  imports: [PlatformSystemModule],
  controllers: [LtiController, LtiAdminController],
  providers: [
    LtiService,
    LtiAdminService,
    LtiToolKeys,
    { provide: LTI_REPOSITORY, useClass: LtiPrismaRepository },
    { provide: LTI_PLATFORM_KEYS, useFactory: platformKeys },
    { provide: LTI_FETCH, useValue: ltiFetch },
    {
      provide: LTI_URL_CHECK,
      useValue: (url: string) => isPublicHttpsUrl(url),
    },
  ],
})
export class LtiModule {}
