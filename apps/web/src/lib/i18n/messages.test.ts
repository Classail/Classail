import { RATE_LIMITS } from '@classail/contracts';
import { tr, useLocale } from '@classail/web-core/i18n';
import { aAccount } from './messages/a-account';
import { bLiveHost } from './messages/b-live-host';
import { cAdmin } from './messages/c-admin';
import { cLearner } from './messages/c-learner';
import { dQuizHost } from './messages/d-quiz-host';

// Chữ số ít/số nhiều của các nhóm chữ ở web (khung i18n ở @classail/web-core có test riêng).
describe('tr: chữ tiếng Anh có số ít/số nhiều đúng, tiếng Việt giữ nguyên', () => {
  afterEach(() => useLocale.setState({ locale: 'vi' }));

  it('thông báo mới và người học', () => {
    useLocale.setState({ locale: 'en' });
    expect(tr(aAccount, 'notifications.unreadCount', { count: 1 })).toBe(
      '1 new notification',
    );
    expect(tr(aAccount, 'notifications.unreadCount', { count: 2 })).toBe(
      '2 new notifications',
    );
    expect(tr(dQuizHost, 'classAssignSub', { count: 1 })).toMatch(
      /^1 learner\. /,
    );
    expect(tr(dQuizHost, 'classAssignSub', { count: 30 })).toMatch(
      /^30 learners\. /,
    );
    expect(tr(cLearner, 'intro.questions', { count: 1 })).toBe('question');
    expect(tr(cLearner, 'intro.questions', { count: 10 })).toBe('questions');

    useLocale.setState({ locale: 'vi' });
    expect(tr(aAccount, 'notifications.unreadCount', { count: 1 })).toBe(
      aAccount.vi.notifications.unreadCount.replace('{count}', '1'),
    );
  });

  it('không còn khoá mô tả cứng "4 lựa chọn mỗi câu" ở màn giới thiệu bài', () => {
    expect('choicesPer' in cLearner.en.intro).toBe(false);
    expect('choicesPer' in cLearner.vi.intro).toBe(false);
  });

  it('mô tả lời mời TH1 và quyền theo vai trò đúng ở cả hai ngôn ngữ', () => {
    expect(cAdmin.vi.invite.kind.TH1.note).toContain('thông báo của app');
    expect(cAdmin.en.invite.kind.TH1.note).toContain('app notifications');
    expect(cAdmin.vi.members.roleNote).toContain('tạo lớp, giao bài');
    expect(cAdmin.vi.members.roleNote).toContain('vào lớp và làm bài');
    expect(cAdmin.en.members.roleNote).toContain('creating classes');
    expect(cAdmin.en.members.roleNote).toContain('joining classes');
    expect(cAdmin.vi.invite.kind.TH1.note).not.toMatch(/email/i);
    expect(cAdmin.en.invite.kind.TH1.note).not.toMatch(/email/i);
    expect(cAdmin.vi.members.roleSub.TEACHER).toContain('tạo lớp, giao bài');
    expect(cAdmin.vi.members.roleSub.LEARNER).toContain(
      'vào lớp, làm bài được giao',
    );
    expect(cAdmin.en.members.roleSub.TEACHER).toContain('create classes');
    expect(cAdmin.en.members.roleSub.LEARNER).toContain('join classes');
    expect(cAdmin.vi.members.roleDialogNote).not.toContain('phân nhóm');
    expect(cAdmin.vi.members.roleDialogNote).toContain(
      'Giảng viên tạo lớp, giao bài',
    );
    expect(cAdmin.en.members.roleDialogNote).not.toContain('grouping');
    expect(cAdmin.en.members.roleDialogNote).toContain(
      'Teachers create classes',
    );
  });

  it('thông báo giới hạn gửi lại email lấy số lần từ hợp đồng dùng chung', () => {
    const limit = RATE_LIMITS.resendEmail.limit;
    const window = '1 giờ';

    expect(tr(cAdmin, 'activate.rateLimited', { limit, window })).toContain(
      `mạng hiện tại đã đạt giới hạn ${limit} lần trong ${window}`,
    );

    useLocale.setState({ locale: 'en' });
    expect(
      tr(cAdmin, 'activate.rateLimitedWait', {
        limit,
        window: '1 hour',
        wait: '75 seconds',
      }),
    ).toContain(`this network have reached the limit of ${limit} in 1 hour`);
  });

  it('màn host và hộp QR live lớp mô tả vào bằng PIN và MSSV, không đòi đăng nhập tài khoản (RB-58)', () => {
    expect(bLiveHost.vi.info.classKind).toContain('MSSV');
    expect(bLiveHost.vi.info.classKind).not.toMatch(/tài khoản/i);
    expect(bLiveHost.vi.qr.classHint).toMatch(/không cần tài khoản/i);
    expect(bLiveHost.vi.qr.classHint).toContain('MSSV');

    expect(bLiveHost.en.info.classKind).toMatch(/student ID/i);
    expect(bLiveHost.en.info.classKind).not.toMatch(/account required/i);
    expect(bLiveHost.en.qr.classHint).toMatch(/no account needed/i);
    expect(bLiveHost.en.qr.classHint).toMatch(/student ID/i);
  });
});
