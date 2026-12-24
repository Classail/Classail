// SCRUM-403: tìm người theo email phải khớp đúng từng chữ (chỉ bỏ qua hoa thường). Chạy trên Postgres thật vì unit test
// giả lập Prisma không thấy câu SQL được sinh ra.
// Mỗi cặp email chỉ khác nhau một ký tự: `-` của người có sẵn, `_` của người được thêm.
import { LEGAL_TERMS_VERSION } from '@classail/contracts';
import { CLASSES, ORGS } from '../support/data';
import { hasDatabase, sha256, withDb } from '../support/db';
import { as, asAccount, anon, expectStatus } from '../support/http';

const describeDb = hasDatabase() ? describe : describe.skip;

const id = (n: number) =>
  `0e000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

type Person = { account: string; member: string; email: string };
/** Người có sẵn trong HCMUS, đã tham gia. */
const OWNER: Person = {
  account: id(901),
  member: id(911),
  email: 'sv-khop@hcmus.edu.vn',
};
/** Người khác, chưa kích hoạt, chỉ có dòng ở Trung tâm Tin học. */
const OTHER: Person = {
  account: id(902),
  member: id(912),
  email: 'sv_khop@hcmus.edu.vn',
};
/** Hai người chưa kích hoạt trong HCMUS, dùng cho gửi lại email kích hoạt và danh sách lời mời. */
const WAITING: Person = {
  account: id(903),
  member: id(913),
  email: 'gv-cho@hcmus.edu.vn',
};
const READER: Person = {
  account: id(904),
  member: id(914),
  email: 'gv_cho@hcmus.edu.vn',
};
const READER_TOKEN = 'e2e-khop-email-activation-token';

const ACCOUNT_IDS = [
  OWNER.account,
  OTHER.account,
  WAITING.account,
  READER.account,
];

async function cleanUp(): Promise<void> {
  await withDb(async (db) => {
    await db.query(
      `delete from class_members where account_id = any($1::uuid[])`,
      [ACCOUNT_IDS],
    );
    await db.query(
      `delete from org_members where lower(email) = any($1::text[]) or account_id = any($2::uuid[])`,
      [[OWNER.email, OTHER.email, WAITING.email, READER.email], ACCOUNT_IDS],
    );
    await db.query(`delete from accounts where id = any($1::uuid[])`, [
      ACCOUNT_IDS,
    ]);
  });
}

async function addPerson(
  person: Person,
  orgId: string,
  status: 'JOINED' | 'INACTIVE',
): Promise<void> {
  await withDb(async (db) => {
    await db.query(
      `insert into accounts (id, email, name, terms_version) values ($1, $2, 'Người khớp email', $3)`,
      [person.account, person.email, LEGAL_TERMS_VERSION],
    );
    await db.query(
      `insert into org_members (id, org_id, account_id, email, name, role, status, expires_at)
       values ($1, $2, $3, $4, 'Người khớp email', 'LEARNER', $5::"MemberStatus", now() + interval '7 days')`,
      [person.member, orgId, person.account, person.email, status],
    );
  });
}

const memberRow = (memberId: string) =>
  withDb(async (db) => {
    const res = await db.query(`select * from org_members where id = $1`, [
      memberId,
    ]);
    return res.rows[0];
  });

const memberByEmail = (email: string) =>
  withDb(async (db) => {
    const res = await db.query<{ account_id: string; status: string }>(
      `select account_id, status from org_members where org_id = $1 and email = $2`,
      [ORGS.hcmus, email],
    );
    return res.rows;
  });

describeDb('Khớp email đúng từng chữ (SCRUM-403)', () => {
  beforeEach(async () => {
    await cleanUp();
    await addPerson(OWNER, ORGS.hcmus, 'JOINED');
    await addPerson(OTHER, ORGS.csc, 'INACTIVE');
    await addPerson(WAITING, ORGS.hcmus, 'INACTIVE');
    await addPerson(READER, ORGS.hcmus, 'INACTIVE');
  });
  afterAll(cleanUp);

  it('thêm sinh viên vào lớp không đổi dòng của người có email gần giống', async () => {
    const before = await memberRow(OWNER.member);

    // Lớp cũ của HCMUS: danh bạ của lớp là danh bạ HCMUS, nơi có người email gần giống. Lớp tạo mới nằm trong không
    // gian cá nhân nên không gặp tình huống này.
    const res = await as('ha').post(`/classes/${CLASSES.haClass}/members`, {
      studentId: '20129901',
      name: 'Sinh viên khác',
      email: OTHER.email,
    });
    expectStatus(res, [201], 'Hà thêm sinh viên có email gần giống');

    expect(await memberRow(OWNER.member)).toEqual(before);
    expect(await memberByEmail(OTHER.email)).toEqual([
      { account_id: OTHER.account, status: 'INACTIVE' },
    ]);
  });

  it('mời vào tổ chức không ghi đè dòng của người có email gần giống', async () => {
    const before = await memberRow(OWNER.member);

    const res = await as('vinh').post(
      `/organizations/${ORGS.hcmus}/invitations`,
      { emails: [OTHER.email], role: 'LEARNER' },
    );
    expectStatus(res, [200, 201], 'Vinh mời người có email gần giống');

    expect(await memberRow(OWNER.member)).toEqual(before);
    expect(await memberByEmail(OTHER.email)).toEqual([
      expect.objectContaining({ account_id: OTHER.account }),
    ]);
  });

  it('gửi lại email kích hoạt chỉ đổi liên kết của đúng người giữ liên kết', async () => {
    // Dòng của người có email gần giống mới hơn, nên khớp nhầm thì sẽ được chọn trước.
    await withDb(async (db) => {
      await db.query(
        `update org_members set activation_token_hash = $2, invited_at = now() - interval '1 day' where id = $1`,
        [READER.member, sha256(READER_TOKEN)],
      );
    });
    const before = await memberRow(WAITING.member);

    expectStatus(
      await anon().post(`/activations/${READER_TOKEN}/resend`),
      [200],
      'gửi lại liên kết kích hoạt',
    );

    expect(await memberRow(WAITING.member)).toEqual(before);
    const after = await memberRow(READER.member);
    expect(after.activation_send_count).toBe(1);
    expect(after.activation_token_hash).not.toBe(sha256(READER_TOKEN));
  });

  it('danh sách lời mời chỉ có lời mời của đúng email, không phân biệt hoa thường', async () => {
    // Lời mời chưa gắn tài khoản nên chỉ tìm được theo email.
    await withDb(async (db) => {
      await db.query(
        `update org_members set status = 'PENDING', account_id = null, email = upper(email) where id = $1`,
        [WAITING.member],
      );
      await db.query(`delete from org_members where id = $1`, [READER.member]);
    });

    const mine = await asAccount(WAITING.account).get('/me/invitations');
    expectStatus(mine, [200], 'người được mời xem lời mời');
    expect(JSON.stringify(mine.data)).toContain(WAITING.member);

    const other = await asAccount(READER.account).get('/me/invitations');
    expectStatus(other, [200], 'người có email gần giống xem lời mời');
    expect(JSON.stringify(other.data)).not.toContain(WAITING.member);
  });
});
