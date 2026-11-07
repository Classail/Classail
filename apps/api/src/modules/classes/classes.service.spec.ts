import { Test } from '@nestjs/testing';
import type { AuthUser } from '../../common/auth/auth-user';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { ClassesPolicy } from './classes.policy';
import {
  CLASSES_REPOSITORY,
  type ClassesRepository,
  type ClassroomWithStats,
} from './classes.repository';
import { ClassesService } from './classes.service';

// Mẫu unit test cho service: repository là đối tượng giả (jest.fn), không cần database.
// Viết test cho từng quy tắc trước khi viết thân hàm; đổi it.todo thành it khi làm xong.

const HCMUS = '55555555-5555-4555-8555-555555555555';
const HA: AuthUser = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'ha.nt@hcmus.edu.vn',
  name: 'Nguyễn Thu Hà',
  activeOrgId: HCMUS,
  memberships: [{ orgId: HCMUS, role: 'TEACHER' }],
};
const GV_KHAC: AuthUser = {
  ...HA,
  id: '22222222-2222-4222-8222-222222222222',
  email: 'minh.lv@hcmus.edu.vn',
  name: 'Lê Văn Minh',
};
const NOW = new Date('2026-11-07T08:00:00.000Z');

const classroom = (
  patch: Partial<ClassroomWithStats> = {},
): ClassroomWithStats => ({
  id: '66666666-6666-4666-8666-666666666666',
  orgId: HCMUS,
  ownerId: HA.id,
  name: 'CSC10004 · Nhóm 2',
  code: 'K7M2QX',
  archivedAt: null,
  createdAt: NOW,
  org: { name: 'Trường ĐH Khoa học Tự nhiên, ĐHQG-HCM' },
  _count: { members: 0 },
  ...patch,
});

async function setup() {
  const repo: jest.Mocked<Pick<ClassesRepository, 'findById'>> = {
    findById: jest.fn(),
  };
  const moduleRef = await Test.createTestingModule({
    providers: [
      ClassesService,
      ClassesPolicy,
      { provide: CLASSES_REPOSITORY, useValue: repo },
      { provide: ClockService, useValue: { now: () => NOW } },
    ],
  }).compile();
  return { service: moduleRef.get(ClassesService), repo };
}

describe('ClassesService', () => {
  describe('khung dựng sẵn (findOwned)', () => {
    it('trả CLASS_NOT_FOUND khi không có lớp', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(null);
      await expect(service.get(HA, classroom().id)).rejects.toMatchObject({
        code: 'CLASS_NOT_FOUND',
      });
    });

    it('chặn giáo viên khác đọc danh sách lớp (NOT_OWNER, AC-11)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(classroom());
      await expect(
        service.listMembers(GV_KHAC, classroom().id),
      ).rejects.toMatchObject({ code: 'NOT_OWNER' });
    });

    it('chặn chủ lớp không còn vai trò Giảng viên trong tổ chức (ORG_ROLE_REQUIRED, RB-46)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(classroom());
      const daDoiVaiTro: AuthUser = {
        ...HA,
        memberships: [{ orgId: HCMUS, role: 'LEARNER' }],
      };
      await expect(
        service.get(daDoiVaiTro, classroom().id),
      ).rejects.toMatchObject({ code: 'ORG_ROLE_REQUIRED' });
    });
  });

  describe('newClassCode', () => {
    it.todo(
      'sinh đúng 6 ký tự, chỉ trong ABCDEFGHJKLMNPQRSTUVWXYZ23456789 (RB-21)',
    );
  });

  describe('list', () => {
    it.todo('chỉ lớp của người gọi trong tổ chức đang làm việc (RB-31, RB-46)');
    it.todo(
      'chưa chọn tổ chức hoặc không phải Giảng viên thì ORG_ROLE_REQUIRED',
    );
    it.todo('lọc archived true/false, bỏ trống thì mọi lớp');
    it.todo('memberCount không đếm người đã bị loại');
  });

  describe('create', () => {
    it.todo('tạo lớp trong activeOrgId, chủ lớp là người gọi (BR-09)');
    it.todo(
      'chặn tài khoản ngoài tổ chức và tài khoản quản trị (RB-43, RB-46)',
    );
    it.todo('sinh lại mã khi trùng, tối đa 5 lần (RB-21)');
  });

  describe('rename, archive', () => {
    it.todo('đổi tên lớp lưu trữ thì CLASS_ARCHIVED');
    it.todo('lưu trữ ghi archivedAt theo giờ máy chủ');
    it.todo('lưu trữ lớp đã lưu trữ thì CLASS_ARCHIVED');
  });

  describe('rotateCode', () => {
    it.todo('đổi mã, mã cũ hết hiệu lực (RB-21)');
    it.todo('lớp lưu trữ thì CLASS_ARCHIVED');
  });

  describe('listMembers, removeMember', () => {
    it.todo('chỉ người chưa bị loại, sắp theo tên');
    it.todo('loại người học ghi removedAt, không xoá dòng (RB-23)');
    it.todo('tài khoản chưa từng ở lớp thì MEMBER_NOT_FOUND');
    it.todo('loại lặp không đổi removedAt');
    it.todo('lớp lưu trữ thì CLASS_ARCHIVED');
  });

  describe('enroll', () => {
    it.todo(
      'tài khoản không có vai trò Người học thì ORG_ROLE_REQUIRED (AC-11)',
    );
    it.todo('mã sai hoặc mã cũ thì CLASS_CODE_INVALID (RB-21)');
    it.todo(
      'Người học của tổ chức khác nhập đúng mã thì ORG_ROLE_REQUIRED (RB-46)',
    );
    it.todo('lớp lưu trữ thì CLASS_ARCHIVED (RB-21)');
    it.todo('vào lặp trả alreadyMember true, không tạo trùng (RB-21)');
    it.todo('người đã bị loại nhập lại mã thì vào lại, alreadyMember false');
  });

  describe('listMine', () => {
    it.todo('chỉ lớp đang là thành viên (removedAt null), mới vào trước');
    it.todo(
      'tài khoản không có vai trò Người học thì ORG_ROLE_REQUIRED (RB-46)',
    );
  });
});
