import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { KeywordGameContent } from '@classail/contracts';
import { AppError } from '../../common/errors/app-error';
import type { AuthUser } from '../../common/auth/auth-user';
import type { Game } from '../../generated/prisma/client';
import { PAPER_SHEET_IMAGE_STORE } from '../paper-exams/paper-exams.image-store';
import { PlansService } from '../platform-system/plans.service';
import { GamesPolicy } from './games.policy';
import { GAMES_REPOSITORY, type GamesRepository } from './games.repository';
import { GamesService, parseContent } from './games.service';

// Trò chơi lớp học (F42, F43; BRD v1.0 RB-83 đến RB-86). Repository và kho ảnh là đối tượng giả.

const NOW = new Date('2026-12-28T08:00:00.000Z');
const ORG_ID = '99999999-9999-4999-8999-999999999999';
const GAME_ID = '0e000000-0000-4000-8000-000000000001';
const HA: AuthUser = {
  kind: 'REGULAR',
  id: '11111111-1111-4111-8111-111111111111',
  email: 'ha.nt@hcmus.edu.vn',
  name: 'Nguyễn Thu Hà',
  activeOrgId: ORG_ID,
  memberships: [{ orgId: ORG_ID, role: 'TEACHER' }],
};
const HUY: AuthUser = {
  ...HA,
  kind: 'REGULAR',
  id: '44444444-4444-4444-8444-444444444444',
  email: 'huy.pq@hcmus.edu.vn',
};
const LEARNER: AuthUser = {
  ...HA,
  kind: 'REGULAR',
  id: '22222222-2222-4222-8222-222222222222',
  memberships: [{ orgId: ORG_ID, role: 'LEARNER' }],
};

const keyword = (): KeywordGameContent => ({
  kind: 'KEYWORD',
  keyword: 'MAP',
  hint: '',
  rows: [
    {
      question: 'Cấu trúc lưu cặp khoá giá trị',
      answer: 'map',
      keyIndex: null,
    },
    { question: 'Mảng các ô', answer: 'mảng', keyIndex: null },
    {
      question: 'Kiểu dữ liệu số nguyên dương',
      answer: 'uint',
      keyIndex: null,
    },
  ],
});

const game = (patch: Partial<Game> = {}): Game => ({
  id: GAME_ID,
  ownerId: HA.id,
  kind: 'KEYWORD',
  title: 'Ôn tập CSC10004',
  content: keyword() as never,
  imagePath: null,
  createdAt: NOW,
  updatedAt: NOW,
  ...patch,
});

async function setup() {
  const repo = {
    list: jest.fn(),
    findById: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  } satisfies Record<keyof GamesRepository, jest.Mock>;
  const images = {
    put: jest.fn().mockResolvedValue('games/x/anh.jpg'),
    signedUrl: jest
      .fn()
      .mockResolvedValue({ url: 'https://ky/anh', expiresAt: NOW }),
    remove: jest.fn().mockResolvedValue(undefined),
    get: jest.fn(),
  };
  // Gói của chỗ chứa (RB-134): mặc định có đủ tính năng; test chặn đặt mockRejectedValue.
  const plans = {
    requireAccountFeature: jest.fn().mockResolvedValue(undefined),
  };
  const moduleRef = await Test.createTestingModule({
    providers: [
      GamesService,
      GamesPolicy,
      { provide: GAMES_REPOSITORY, useValue: repo },
      { provide: PAPER_SHEET_IMAGE_STORE, useValue: images },
      { provide: PlansService, useValue: plans },
    ],
  }).compile();
  return { service: moduleRef.get(GamesService), repo, images, plans };
}

describe('GamesService (RB-83)', () => {
  it('mọi tài khoản thường (RB-46); người khác không đọc được trò chơi', async () => {
    const { service, repo } = await setup();
    repo.findById.mockResolvedValue(game());
    await expect(service.get(LEARNER, GAME_ID)).rejects.toMatchObject({
      code: 'NOT_OWNER',
    });
    await expect(
      service.get({ ...HA, kind: 'ORG_ADMIN' }, GAME_ID),
    ).rejects.toMatchObject({ code: 'REGULAR_ACCOUNT_ONLY' });
    await expect(service.get(HUY, GAME_ID)).rejects.toMatchObject({
      code: 'NOT_OWNER',
    });
    repo.findById.mockResolvedValue(null);
    await expect(service.get(HA, GAME_ID)).rejects.toMatchObject({
      code: 'GAME_NOT_FOUND',
    });
  });

  it('gói không có Trò chơi thì không tạo được, trò chơi đã có vẫn mở được (RB-134)', async () => {
    const { service, repo, plans } = await setup();
    plans.requireAccountFeature.mockRejectedValue(
      new AppError('PLAN_FEATURE_REQUIRED', 'Cần gói Cá nhân Pro.'),
    );
    await expect(
      service.create(HA, { title: 'Ô chữ CSC10004', kind: 'KEYWORD' }),
    ).rejects.toMatchObject({ code: 'PLAN_FEATURE_REQUIRED' });
    expect(plans.requireAccountFeature).toHaveBeenCalledWith(HA.id, 'GAMES');
    expect(repo.create).not.toHaveBeenCalled();
    repo.findById.mockResolvedValue(game());
    await expect(service.get(HA, GAME_ID)).resolves.toBeDefined();
  });

  it('tạo với nội dung trống: chưa hợp lệ, có danh sách lỗi', async () => {
    const { service, repo } = await setup();
    repo.create.mockImplementation(async (d) =>
      game({ ...d, content: d.content }),
    );
    const detail = await service.create(HA, {
      kind: 'KEYWORD',
      title: 'Ôn tập',
    });
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({ ownerId: HA.id, kind: 'KEYWORD' }),
    );
    expect(detail.valid).toBe(false);
    expect(detail.issues.map((i) => i.path)).toContain('keyword');
  });

  it('lưu bản nháp còn lỗi; nội dung hợp lệ thì valid (RB-84, RB-86)', async () => {
    const { service, repo } = await setup();
    repo.findById.mockResolvedValue(game());
    repo.update.mockImplementation(async (_id, p) => game({ ...p } as never));
    const bad = keyword();
    bad.rows[2].answer = 'int'; // không chứa chữ P
    const draft = await service.update(HA, GAME_ID, { content: bad });
    expect(draft.valid).toBe(false);
    expect(draft.issues).toEqual([
      {
        path: 'rows.2.answer',
        message: 'Đáp án hàng 3 phải chứa chữ "P" của từ khoá.',
      },
    ]);
    const good = keyword();
    good.rows[2].answer = 'pointer';
    const ok = await service.update(HA, GAME_ID, { content: good });
    expect(ok).toMatchObject({ valid: true, issues: [], itemCount: 3 });
  });

  it('body trống thì VALIDATION_FAILED, không ghi database (không đổi updatedAt)', async () => {
    const { service, repo } = await setup();
    repo.findById.mockResolvedValue(game());
    await expect(service.update(HA, GAME_ID, {})).rejects.toMatchObject({
      code: 'VALIDATION_FAILED',
      message: 'Cần gửi ít nhất một thay đổi.',
    });
    expect(repo.update).not.toHaveBeenCalled();
    repo.update.mockImplementation(async (_id, p) => game({ ...p }));
    await expect(
      service.update(HA, GAME_ID, { title: 'Ôn tập mới' }),
    ).resolves.toMatchObject({ title: 'Ôn tập mới' });
    expect(repo.update).toHaveBeenCalledWith(GAME_ID, { title: 'Ôn tập mới' });
  });

  it('nội dung khác loại hay sai cấu trúc thì VALIDATION_FAILED', async () => {
    const { service, repo } = await setup();
    repo.findById.mockResolvedValue(game());
    await expect(
      service.update(HA, GAME_ID, {
        content: { kind: 'PICTURE' } as never,
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    expect(() =>
      parseContent('KEYWORD', {
        kind: 'KEYWORD',
        keyword: 'MAP',
        rows: Array.from({ length: 16 }, () => ({
          question: 'x',
          answer: 'map',
        })),
      }),
    ).toThrow('Nội dung trò chơi không đúng định dạng.');
    expect(() =>
      parseContent('PICTURE', {
        kind: 'PICTURE',
        keyword: 'Cây',
        rows: 'ba',
        cols: 3,
        tiles: [],
      }),
    ).toThrow();
  });
});

describe('GamesService ảnh Lật tranh (RB-85)', () => {
  const picture = () =>
    game({
      kind: 'PICTURE',
      content: {
        kind: 'PICTURE',
        keyword: 'Cây nhị phân',
        alternatives: [],
        rows: 2,
        cols: 2,
        tiles: [
          { question: 'Nút không có con?', answer: 'lá' },
          { question: 'Nút trên cùng?', answer: 'gốc' },
          { question: 'Số con tối đa?', answer: '2' },
          { question: 'Duyệt trái gốc phải?', answer: 'trung thứ tự' },
        ],
      } as never,
    });

  it('chưa có ảnh thì chưa hợp lệ; tải ảnh thì thay ảnh cũ và trả URL có hạn', async () => {
    const { service, repo, images } = await setup();
    repo.findById.mockResolvedValue(picture());
    expect((await service.get(HA, GAME_ID)).issues.map((i) => i.path)).toEqual([
      'image',
    ]);
    repo.findById.mockResolvedValue(
      game({ ...picture(), imagePath: 'games/x/cu.jpg' }),
    );
    repo.update.mockImplementation(async (_id, p) =>
      game({ ...picture(), ...p } as never),
    );
    const detail = await service.putImage(HA, GAME_ID, {
      buffer: Buffer.from('anh'),
      mimetype: 'image/png',
      size: 2 * 1024 * 1024,
    });
    expect(images.put).toHaveBeenCalledWith(
      `games/${GAME_ID}`,
      expect.any(Buffer),
    );
    expect(images.remove).toHaveBeenCalledWith(['games/x/cu.jpg']);
    expect(detail).toMatchObject({ valid: true, imageUrl: 'https://ky/anh' });
  });

  it('ảnh sai định dạng, quá 5 MB, hay Ô chữ thì GAME_IMAGE_INVALID; người khác thì NOT_OWNER', async () => {
    const { service, repo } = await setup();
    repo.findById.mockResolvedValue(picture());
    await expect(
      service.putImage(HA, GAME_ID, {
        buffer: Buffer.from('x'),
        mimetype: 'image/gif',
        size: 10,
      }),
    ).rejects.toMatchObject({ code: 'GAME_IMAGE_INVALID' });
    await expect(
      service.putImage(HA, GAME_ID, {
        buffer: Buffer.from('x'),
        mimetype: 'image/jpeg',
        size: 6 * 1024 * 1024,
      }),
    ).rejects.toMatchObject({ code: 'GAME_IMAGE_INVALID' });
    await expect(
      service.putImage(HUY, GAME_ID, {
        buffer: Buffer.from('x'),
        mimetype: 'image/jpeg',
        size: 10,
      }),
    ).rejects.toMatchObject({ code: 'NOT_OWNER' });
    repo.findById.mockResolvedValue(game());
    await expect(
      service.putImage(HA, GAME_ID, {
        buffer: Buffer.from('x'),
        mimetype: 'image/jpeg',
        size: 10,
      }),
    ).rejects.toMatchObject({ code: 'GAME_IMAGE_INVALID' });
  });

  it('xoá trò chơi thì xoá luôn ảnh', async () => {
    const { service, repo, images } = await setup();
    repo.findById.mockResolvedValue(
      game({ ...picture(), imagePath: 'games/x/anh.jpg' }),
    );
    await service.remove(HA, GAME_ID);
    expect(repo.delete).toHaveBeenCalledWith(GAME_ID);
    expect(images.remove).toHaveBeenCalledWith(['games/x/anh.jpg']);
  });

  it('kho ảnh lỗi khi xoá ảnh cũ thì chỉ ghi log: xoá trò chơi, thay ảnh, bỏ ảnh vẫn hoàn tất', async () => {
    const { service, repo, images } = await setup();
    const withImage = () => game({ ...picture(), imagePath: 'games/x/cu.jpg' });
    repo.findById.mockResolvedValue(withImage());
    repo.update.mockImplementation(async (_id, p) =>
      game({ ...withImage(), ...p } as never),
    );
    images.remove.mockRejectedValue(new Error('storage down'));
    const warn = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);

    await expect(service.remove(HA, GAME_ID)).resolves.toBeUndefined();
    expect(repo.delete).toHaveBeenCalledWith(GAME_ID);
    await expect(
      service.putImage(HA, GAME_ID, {
        buffer: Buffer.from('anh'),
        mimetype: 'image/png',
        size: 10,
      }),
    ).resolves.toMatchObject({ imageUrl: 'https://ky/anh' });
    expect(repo.update).toHaveBeenLastCalledWith(GAME_ID, {
      imagePath: 'games/x/anh.jpg',
    });
    await expect(service.removeImage(HA, GAME_ID)).resolves.toMatchObject({
      imageUrl: null,
    });
    expect(repo.update).toHaveBeenLastCalledWith(GAME_ID, { imagePath: null });
    expect(images.remove).toHaveBeenCalledTimes(3);
    expect(warn).toHaveBeenCalledTimes(3);
    warn.mockRestore();
  });
});
