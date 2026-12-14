import { RATE_LIMITS } from '@aquora/contracts';
import { tr, useLocale } from '@aquora/web-core/i18n';
import { aAccount } from './messages/a-account';
import { cAdmin } from './messages/c-admin';
import { cLearner } from './messages/c-learner';
import { dQuizHost } from './messages/d-quiz-host';

// Chữ số ít/số nhiều của các nhóm chữ ở web (khung i18n ở @aquora/web-core có test riêng).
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

  it('thông báo giới hạn gửi lại email lấy số lần từ hợp đồng dùng chung', () => {
    const limit = RATE_LIMITS.resendEmail.limit;

    expect(tr(cAdmin, 'activate.rateLimited', { limit })).toContain(
      `(tối đa ${limit} lần)`,
    );

    useLocale.setState({ locale: 'en' });
    expect(tr(cAdmin, 'activate.rateLimited', { limit })).toContain(
      `(up to ${limit})`,
    );
  });
});
