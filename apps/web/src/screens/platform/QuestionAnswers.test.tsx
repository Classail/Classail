import { render, screen, within } from '@testing-library/react';
import type { AnyQuestionInput } from '@aquora/contracts';
import { tr } from '@aquora/web-core/i18n';
import { platform } from '../../lib/i18n/messages/platform';
import { dQuestionEditor } from '../../lib/i18n/messages/d-question-editor';
import { dTeacherShared } from '../../lib/i18n/messages/d-teacher-shared';
import { QuestionReview } from './QuestionAnswers';

const show = (q: AnyQuestionInput) =>
  render(<QuestionReview question={q} n={1} />);

const typeLabel = (type: AnyQuestionInput['type'] & string) =>
  tr(dTeacherShared, `questionType.${type}`);

describe('QuestionReview: màn duyệt quiz hiện dạng câu và đáp án đúng', () => {
  it('Đúng/Sai: có nhãn dạng câu và đáp án đúng', () => {
    show({ type: 'TRUE_FALSE', text: 'CSC10001 dạy C++.', correct: false });
    expect(screen.getByText(typeLabel('TRUE_FALSE'))).toBeInTheDocument();
    expect(
      screen.getByText(
        tr(platform, 'answer.trueFalse', {
          value: tr(dQuestionEditor, 'false'),
        }),
      ),
    ).toBeInTheDocument();
  });

  it('một đáp án (câu cũ không có type): đánh dấu lựa chọn đúng', () => {
    show({
      text: 'Tầng nào định tuyến gói tin?',
      options: ['Mạng', 'Liên kết dữ liệu', 'Phiên', 'Vật lý'],
      correctIndex: 0,
    });
    expect(screen.getByText(typeLabel('SINGLE_CHOICE'))).toBeInTheDocument();
    const correct = screen
      .getAllByRole('listitem')
      .filter((li) => within(li).queryByText(tr(platform, 'answer.correct')));
    expect(correct).toHaveLength(1);
    expect(correct[0]).toHaveTextContent('Mạng');
  });

  it('nhiều đáp án: đánh dấu mọi lựa chọn đúng', () => {
    show({
      type: 'MULTIPLE_CHOICE',
      text: 'Giao thức nào thuộc tầng giao vận?',
      options: ['TCP', 'IP', 'UDP', 'HTTP'],
      correctIndexes: [0, 2],
    });
    const correct = screen
      .getAllByRole('listitem')
      .filter((li) => within(li).queryByText(tr(platform, 'answer.correct')));
    expect(correct.map((li) => li.textContent)).toEqual([
      expect.stringContaining('TCP'),
      expect.stringContaining('UDP'),
    ]);
  });

  it('điền đáp án, sắp xếp, ghép cặp: hiện đáp án chấp nhận, thứ tự và cặp đúng', () => {
    show({
      type: 'FILL_IN',
      text: 'Cổng mặc định của HTTP?',
      acceptedAnswers: ['80', 'tám mươi'],
      caseSensitive: false,
      ignoreDiacritics: true,
      ignoreWhitespace: false,
      numeric: false,
    });
    expect(
      screen.getByText(
        tr(platform, 'answer.accepted', { list: '80 · tám mươi' }),
      ),
    ).toBeInTheDocument();

    show({
      type: 'ORDERING',
      text: 'Sắp các tầng OSI từ dưới lên',
      items: ['Vật lý', 'Liên kết', 'Mạng'],
    });
    expect(screen.getByText(tr(platform, 'answer.order'))).toBeInTheDocument();

    show({
      type: 'MATCHING',
      text: 'Ghép giao thức với tầng',
      pairs: [
        { left: 'TCP', right: 'Giao vận' },
        { left: 'IP', right: 'Mạng' },
        { left: 'HTTP', right: 'Ứng dụng' },
      ],
    });
    expect(screen.getByText('TCP → Giao vận')).toBeInTheDocument();
  });

  it('khảo sát, trả lời mở: báo không chấm điểm', () => {
    show({ type: 'POLL', text: 'Bạn thích tầng nào?', options: ['A', 'B'] });
    expect(screen.getByText(typeLabel('POLL'))).toBeInTheDocument();
    expect(
      screen.getByText(tr(platform, 'answer.ungraded')),
    ).toBeInTheDocument();
  });

  it('có giải thích thì hiện giải thích', () => {
    show({
      type: 'TRUE_FALSE',
      text: 'UDP có bắt tay ba bước.',
      correct: false,
      explanation: 'Bắt tay ba bước là của TCP.',
    });
    expect(
      screen.getByText(
        tr(platform, 'answer.explanation', {
          text: 'Bắt tay ba bước là của TCP.',
        }),
      ),
    ).toBeInTheDocument();
  });
});
