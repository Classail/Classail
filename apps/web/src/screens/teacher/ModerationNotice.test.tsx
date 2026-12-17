import { render, screen } from '@testing-library/react';
import { tr } from '@classail/web-core/i18n';
import { moderation } from '../../lib/i18n/messages/moderation';
import type { QuizDetail } from '@classail/contracts';
import {
  ModerationNotice,
  RejectedBadge,
  RejectedReason,
} from './ModerationNotice';

describe('Khung chờ duyệt ở màn Tổ chức quiz (SCRUM-272)', () => {
  it('nói quản trị nền tảng duyệt, không nói hệ thống tự kiểm nội dung', () => {
    const quiz = {
      visibility: 'PENDING_REVIEW',
      moderation: null,
    } as unknown as QuizDetail;
    render(<ModerationNotice quiz={quiz} />);
    expect(
      screen.getByText(tr(moderation, 'pending.title')),
    ).toBeInTheDocument();
    const text = screen.getByText(tr(moderation, 'pending.text')).textContent;
    // v1.0 tắt AI kiểm duyệt: mọi quiz bật Công khai đều chờ duyệt tay (RB-99), nên câu không được ngụ ý máy đã chấm nội dung.
    expect(text).not.toMatch(/Hệ thống|chưa chắc/i);
    expect(text).toMatch(/quản trị nền tảng/i);
  });
});

describe('Thư viện quiz: quiz bị từ chối công khai', () => {
  it('có nhãn và lý do khi quiz bị từ chối', () => {
    const quiz = { rejectedReason: 'Câu 2 sai kiến thức về CSC10004.' };
    render(
      <>
        <RejectedBadge quiz={quiz} />
        <RejectedReason quiz={quiz} />
      </>,
    );
    expect(
      screen.getByText(tr(moderation, 'rejectedBadge')),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        tr(moderation, 'rejectedReason', {
          reason: 'Câu 2 sai kiến thức về CSC10004.',
        }),
      ),
    ).toBeInTheDocument();
  });

  it('không bị từ chối thì không vẽ gì', () => {
    const { container } = render(
      <>
        <RejectedBadge quiz={{ rejectedReason: null }} />
        <RejectedReason quiz={{ rejectedReason: null }} />
      </>,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
