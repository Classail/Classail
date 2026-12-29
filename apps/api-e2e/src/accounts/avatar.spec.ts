// SCRUM-442: ảnh đại diện (BRD BR-50, RB-150, RB-151, DR-41; AC-85, AC-86). Máy e2e không có kho ảnh nên phần lưu tệp
// thử ở test đơn vị (avatar.image-store.spec.ts); ở đây thử phần ghi database, các danh sách trả ảnh và lỗi tệp.
import { ACCOUNTS, CLASSES } from '../support/data';
import { hasDatabase, withDb } from '../support/db';
import { as, expectStatus } from '../support/http';

const describeDb = hasDatabase() ? describe : describe.skip;

const row = (accountId: string) =>
  withDb(async (db) => {
    const { rows } = await db.query(
      `select avatar_choice, avatar_preset, avatar_image_path, provider_avatar_path from accounts where id = $1`,
      [accountId],
    );
    return rows[0];
  });

const reset = () =>
  withDb((db) =>
    db.query(
      `update accounts set avatar_choice = 'PROVIDER', avatar_preset = null, avatar_image_path = null,
       provider_avatar_path = null, provider_avatar_checked_at = null where id = any($1::uuid[])`,
      [[ACCOUNTS.minh, ACCOUNTS.ha]],
    ),
  );

const form = (body: string | Uint8Array<ArrayBuffer>, type: string) => {
  const data = new FormData();
  data.append('file', new Blob([body], { type }), 'anh.jpg');
  return data;
};

describeDb('Ảnh đại diện (SCRUM-442)', () => {
  beforeAll(reset);
  afterAll(reset);

  it('tài khoản chưa chọn ảnh: hiện chữ cái đầu của tên (RB-150)', async () => {
    const me = await as('minh').get('/me');
    expectStatus(me, [200], 'Minh xem hồ sơ');
    expect(me.data).toMatchObject({
      avatar: null,
      avatarChoice: 'PROVIDER',
      providerAvatar: null,
    });
  });

  it('chọn ảnh có sẵn: chủ lớp thấy ở danh sách thành viên và bảng điểm, chỉ ở đúng người', async () => {
    const saved = await as('minh').put('/me/avatar', {
      choice: 'PRESET',
      preset: 'avatar-07',
    });
    expectStatus(saved, [200], 'Minh chọn ảnh có sẵn');
    const avatar = { kind: 'PRESET', preset: 'avatar-07' };
    expect(saved.data).toMatchObject({ avatarChoice: 'PRESET', avatar });

    const members = await as('ha').get(`/classes/${CLASSES.haClass}/members`);
    expectStatus(members, [200], 'Hà xem thành viên');
    const gradebook = await as('ha').get(
      `/classes/${CLASSES.haClass}/gradebook`,
    );
    expectStatus(gradebook, [200], 'Hà xem bảng điểm');
    for (const people of [members.data, gradebook.data.rows]) {
      const shown = people.filter(
        (p: { avatar: unknown }) => p.avatar !== null,
      );
      expect(shown).toEqual([
        expect.objectContaining({ accountId: ACCOUNTS.minh, avatar }),
      ]);
    }
  });

  it('quiz công khai chỉ trả tên tác giả, không trả ảnh (RB-45)', async () => {
    expectStatus(
      await as('ha').put('/me/avatar', {
        choice: 'PRESET',
        preset: 'avatar-02',
      }),
      [200],
      'Hà chọn ảnh có sẵn',
    );
    const list = await as('ha').get('/public-quizzes?pageSize=50');
    expectStatus(list, [200], 'xem quiz công khai');
    const mine = list.data.data.filter(
      (q: { authorName: string }) => q.authorName === 'Nguyễn Thu Hà',
    );
    expect(mine.length).toBeGreaterThan(0);
    const detail = await as('ha').get(`/public-quizzes/${mine[0].id}`);
    expectStatus(detail, [200], 'mở quiz công khai');
    for (const quiz of [...mine, detail.data])
      expect(quiz).not.toHaveProperty('authorAvatar');
  });

  it('đổi sang ảnh có sẵn thì bỏ đường dẫn ảnh tự tải lên, giữ bản chép của nhà cung cấp', async () => {
    await withDb((db) =>
      db.query(
        `update accounts set avatar_choice = 'UPLOAD', avatar_preset = null, avatar_image_path = 'x/tai-len.webp',
         provider_avatar_path = 'x/google.webp' where id = $1`,
        [ACCOUNTS.minh],
      ),
    );
    expectStatus(
      await as('minh').put('/me/avatar', {
        choice: 'PRESET',
        preset: 'avatar-01',
      }),
      [200],
      'Minh đổi ảnh',
    );
    expect(await row(ACCOUNTS.minh)).toEqual({
      avatar_choice: 'PRESET',
      avatar_preset: 'avatar-01',
      avatar_image_path: null,
      provider_avatar_path: 'x/google.webp',
    });
  });

  it('gỡ ảnh hai lần liền vẫn 200 và về chữ cái đầu', async () => {
    for (let i = 0; i < 2; i++) {
      const res = await as('minh').delete('/me/avatar');
      expectStatus(res, [200], 'Minh gỡ ảnh');
      expect(res.data).toMatchObject({ avatarChoice: 'NONE', avatar: null });
    }
  });

  it('từ chối mã ảnh lạ, tệp đổi đuôi, tệp quá 2 MB và thiếu tệp; ảnh đang dùng giữ nguyên', async () => {
    const before = await row(ACCOUNTS.minh);
    expectStatus(
      await as('minh').put('/me/avatar', {
        choice: 'PRESET',
        preset: 'avatar-99',
      }),
      [400],
      'mã ảnh lạ',
    );
    const files: [string, FormData][] = [
      ['PDF đổi đuôi', form('%PDF-1.7 đổi đuôi', 'image/jpeg')],
      ['quá 2 MB', form(new Uint8Array(2 * 1024 * 1024 + 1), 'image/jpeg')],
      ['không có tệp', new FormData()],
    ];
    for (const [label, body] of files) {
      const res = await as('minh').put('/me/avatar/image', body);
      expectStatus(res, [422], label);
      expect(res.data.code).toBe('ACCOUNT_AVATAR_INVALID');
    }
    expect(await row(ACCOUNTS.minh)).toEqual(before);
  });
});
