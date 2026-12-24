import { render, screen } from '@testing-library/react';
import { tr } from '@classail/web-core/i18n';
import { ePlan } from '../../lib/i18n/messages/e-plan';
import { plan } from '../../test/plan';
import { PlanBanner } from '../../components/PlanBanner';
import { PlanSection } from './PlanSection';

let me: { email: string; plan: ReturnType<typeof plan> };
jest.mock('@classail/web-core/session', () => ({
  useMe: () => me,
  useSession: { getState: () => ({ me }), setState: jest.fn() },
}));

const show = (p: ReturnType<typeof plan>) => {
  me = { email: 'ha.nt@hcmus.edu.vn', plan: p };
};

describe('Cài đặt, mục Gói (RB-125, RB-126)', () => {
  it('Miễn phí: mức đã dùng và phần Pro có thêm', () => {
    show(plan('FREE'));
    render(<PlanSection plan={me.plan} />);
    expect(
      screen.getByRole('heading', { name: 'Miễn phí' }),
    ).toBeInTheDocument();
    expect(screen.getByText('2/3')).toBeInTheDocument();
    expect(screen.getByText('34/50')).toBeInTheDocument();
    expect(screen.getByRole('table')).toBeInTheDocument();
  });

  it('Pro hết hạn mà còn nhiều lớp hơn hạn mức: nói lớp cũ vẫn dùng được', () => {
    show(
      plan('EXPIRED', {
        used: {
          classes: 5,
          learners: 120,
          concurrentLive: 0,
          aiCallsThisMonth: 0,
        },
      }),
    );
    render(<PlanSection plan={me.plan} />);
    expect(
      screen.getByText(tr(ePlan, 'section.overClasses', { max: 3 })),
    ).toBeInTheDocument();
    expect(
      screen.getByText(tr(ePlan, 'section.lockedTitle')),
    ).toBeInTheDocument();
  });
});

describe('Dải nhắc gói (RB-126)', () => {
  it('gói đã hết hạn chỉ nhắc ở trang lớp, môn học', () => {
    show(plan('EXPIRED'));
    const { rerender } = render(<PlanBanner onClasses={false} />);
    expect(screen.queryByRole('status')).toBeNull();
    rerender(<PlanBanner onClasses />);
    expect(screen.getByRole('status')).toHaveTextContent('Cá nhân Pro');
  });

  it('đang ân hạn thì nhắc ở mọi trang; Miễn phí không nhắc', () => {
    show(
      plan('PRO', {
        state: 'GRACE',
        expiresAt: '2026-12-20T00:00:00.000Z',
        graceEndsAt: '2026-12-27T00:00:00.000Z',
      }),
    );
    const { unmount } = render(<PlanBanner onClasses={false} />);
    expect(screen.getByRole('status')).toBeInTheDocument();
    unmount();
    show(plan('FREE'));
    render(<PlanBanner onClasses />);
    expect(screen.queryByRole('status')).toBeNull();
  });
});
