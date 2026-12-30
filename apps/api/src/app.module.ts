import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { validateEnv } from './config/env.validation';
import {
  SupabaseJwtGuard,
  VERIFIED_SESSION_ACTIVATION,
} from './common/auth/supabase-jwt.guard';
import { ProblemDetailsFilter } from './common/errors/problem-details.filter';
import { CreatedLocationInterceptor } from './common/http/paginated';
import { RateLimitInterceptor } from './common/http/rate-limit';
import { PrismaModule } from './infrastructure/prisma/prisma.module';
import { SupabaseAdminModule } from './infrastructure/supabase/supabase-admin.module';
import { R2StorageModule } from './infrastructure/r2/r2-storage.module';
import { ClockModule } from './infrastructure/clock/clock.module';
import { RedisModule } from './infrastructure/redis/redis.module';
import { AuditModule } from './infrastructure/audit/audit.module';
import { HealthModule } from './modules/health/health.module';
import { QuestionImagesModule } from './modules/question-images/question-images.module';
import { QuizzesModule } from './modules/quizzes/quizzes.module';
import { AccountsModule } from './modules/accounts/accounts.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { OrganizationsModule } from './modules/organizations/organizations.module';
import { OrganizationsService } from './modules/organizations/organizations.service';
import { PublicQuizzesModule } from './modules/public-quizzes/public-quizzes.module';
import { ClassesModule } from './modules/classes/classes.module';
import { AssignmentsModule } from './modules/assignments/assignments.module';
import { LiveModule } from './modules/live/live.module';
import { ReportsModule } from './modules/reports/reports.module';
import { PaperExamsModule } from './modules/paper-exams/paper-exams.module';
import { SubjectsModule } from './modules/subjects/subjects.module';
import { GradebookModule } from './modules/gradebook/gradebook.module';
import { EssayExamsModule } from './modules/essay-exams/essay-exams.module';
import { GamesModule } from './modules/games/games.module';
import { ExamRoomsModule } from './modules/exam-rooms/exam-rooms.module';
import { PlatformAdminModule } from './modules/platform-admin/platform-admin.module';
import { PlatformSystemModule } from './modules/platform-system/platform-system.module';
import { TournamentsModule } from './modules/tournaments/tournaments.module';
import { LtiModule } from './modules/lti/lti.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
      // Chỉ đọc bản đã kiểm tra: biến để rỗng đã bị validateEnv bỏ, không lấy lại chuỗi rỗng từ process.env (SCRUM-286).
      skipProcessEnv: true,
      // Chạy từ gốc repo (nx serve, Docker) đọc apps/api/.env; chạy trong apps/api đọc .env.
      envFilePath: ['apps/api/.env', '.env'],
    }),
    EventEmitterModule.forRoot(),
    PrismaModule,
    SupabaseAdminModule,
    R2StorageModule,
    ClockModule,
    RedisModule,
    AuditModule,
    HealthModule,
    QuestionImagesModule,
    QuizzesModule,
    AccountsModule,
    NotificationsModule,
    OrganizationsModule,
    PublicQuizzesModule,
    ClassesModule,
    AssignmentsModule,
    LiveModule,
    ReportsModule,
    PaperExamsModule,
    SubjectsModule,
    GradebookModule,
    EssayExamsModule,
    GamesModule,
    ExamRoomsModule,
    PlatformAdminModule,
    PlatformSystemModule,
    TournamentsModule,
    LtiModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: SupabaseJwtGuard },
    // Guard kích hoạt lời mời của phiên Google/Microsoft qua OrganizationsService (F65, RB-133).
    { provide: VERIFIED_SESSION_ACTIVATION, useExisting: OrganizationsService },
    { provide: APP_FILTER, useClass: ProblemDetailsFilter },
    { provide: APP_INTERCEPTOR, useClass: RateLimitInterceptor },
    { provide: APP_INTERCEPTOR, useClass: CreatedLocationInterceptor },
  ],
})
export class AppModule {}
