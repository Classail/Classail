import { Global, Module } from '@nestjs/common';
import { RedisService } from './redis.service';

/** Redis dùng chung (F56): Socket.IO adapter, bộ đếm giới hạn tần suất, cache phiên live. */
@Global()
@Module({
  providers: [RedisService],
  exports: [RedisService],
})
export class RedisModule {}
