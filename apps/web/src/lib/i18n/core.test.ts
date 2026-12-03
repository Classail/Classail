import { formatMessage, pluralCategory, tr, useLocale } from './core';
import { aAccount } from './messages/a-account';
import { cLearner } from './messages/c-learner';
import { dQuizHost } from './messages/d-quiz-host';

describe('pluralCategory', () => {
  it('tiếng Anh: 1 là số ít, còn lại số nhiều', () => {
    expect(pluralCategory('en', 1)).toBe('one');
    expect(pluralCategory('en', 0)).toBe('other');
    expect(pluralCategory('en', 2)).toBe('other');
    expect(pluralCategory('en', 1.5)).toBe('other');
  });

  it('tiếng Việt không đổi dạng theo số', () => {
    expect(pluralCategory('vi', 1)).toBe('other');
    expect(pluralCategory('vi', 2)).toBe('other');
  });
});

describe('formatMessage: chọn dạng số ít/số nhiều', () => {
  const learners = '{count, plural, one {# learner} other {# learners}}.';

  it('1 → số ít, 0 và 2 → số nhiều, # là giá trị', () => {
    expect(formatMessage(learners, { count: 1 }, 'en')).toBe('1 learner.');
    expect(formatMessage(learners, { count: 2 }, 'en')).toBe('2 learners.');
    expect(formatMessage(learners, { count: 0 }, 'en')).toBe('0 learners.');
  });

  it('=N khớp đúng số và thắng quy tắc ngôn ngữ', () => {
    const text = '{n, plural, =0 {No stars} one {# star} other {# stars}}';
    expect(formatMessage(text, { n: 0 }, 'en')).toBe('No stars');
    expect(formatMessage(text, { n: 1 }, 'en')).toBe('1 star');
    expect(formatMessage(text, { n: 5 }, 'en')).toBe('5 stars');
  });

  it('chỗ chèn thường trong và ngoài nhánh vẫn được điền', () => {
    const text =
      '{title} · {count, plural, one {# learner in {code}} other {# learners in {code}}}';
    expect(
      formatMessage(text, { title: 'CSC10001', count: 1, code: 'A1' }, 'en'),
    ).toBe('CSC10001 · 1 learner in A1');
  });

  it('nhiều chỗ số nhiều trong một câu, kể cả cùng biến', () => {
    const text =
      '{count, plural, one {# letter} other {# letters}}, {count, plural, one {# row} other {# rows}}; {issues, plural, one {# error} other {# errors}}';
    expect(formatMessage(text, { count: 1, issues: 3 }, 'en')).toBe(
      '1 letter, 1 row; 3 errors',
    );
  });

  it('giá trị là chuỗi số vẫn chọn đúng dạng, chuỗi không phải số dùng other', () => {
    const text = '{n, plural, one {# point} other {# points}}';
    expect(formatMessage(text, { n: '1' }, 'en')).toBe('1 point');
    expect(formatMessage(text, { n: '1,5' }, 'en')).toBe('1,5 points');
  });

  it('thiếu biến hay sai cú pháp thì giữ nguyên câu', () => {
    const text = '{count, plural, one {# item} other {# items}}';
    expect(formatMessage(text, { other: 1 }, 'en')).toBe(text);
    expect(
      formatMessage('{count, plural, one {# item', { count: 1 }, 'en'),
    ).toBe('{count, plural, one {# item');
  });

  it('câu tiếng Việt viết thường vẫn chèn như cũ', () => {
    expect(formatMessage('{count} người học.', { count: 1 }, 'vi')).toBe(
      '1 người học.',
    );
  });
});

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
});
