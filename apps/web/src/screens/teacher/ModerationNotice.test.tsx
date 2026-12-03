import { render, screen } from '@testing-library/react';
import { tr } from '../../lib/i18n';
import { moderation } from '../../lib/i18n/messages/moderation';
import { RejectedBadge, RejectedReason } from './ModerationNotice';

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
