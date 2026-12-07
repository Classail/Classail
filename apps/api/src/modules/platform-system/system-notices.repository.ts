import type { SystemNotice } from '../../generated/prisma/client';

export type NoticeRow = SystemNotice & {
  orgName: string | null;
  createdByName: string | null;
};

export interface NoticeData {
  level: 'INFO' | 'WARNING';
  textVi: string;
  textEn: string;
  startsAt: Date;
  endsAt: Date;
  orgId: string | null;
}

export const SYSTEM_NOTICES_REPOSITORY = Symbol('SYSTEM_NOTICES_REPOSITORY');

export interface SystemNoticesRepository {
  /** Mới tạo trước. */
  list(): Promise<NoticeRow[]>;
  find(id: string): Promise<NoticeRow | null>;
  create(data: NoticeData & { createdById: string }): Promise<NoticeRow>;
  update(id: string, data: NoticeData): Promise<NoticeRow>;
  /** Ghi removedAt; đã gỡ thì không đổi. */
  remove(id: string, at: Date): Promise<NoticeRow>;
  /** Chưa gỡ, startsAt <= now < endsAt, orgId null hoặc thuộc `orgIds`. */
  findActive(now: Date, orgIds: string[]): Promise<SystemNotice[]>;
  orgExists(orgId: string): Promise<boolean>;
}
