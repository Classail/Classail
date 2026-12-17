import { act, render, screen, waitFor } from '@testing-library/react';
import type { OrgPlanUsage, PlanState } from '@classail/contracts';
import { api } from '@classail/web-core/api';
import { tr, useLocale } from '@classail/web-core/i18n';
import { cAdmin } from '@/lib/i18n/messages/c-admin';
import { PlanBanner } from './PlanBanner';

jest.mock('@classail/web-core/api', () => ({ api: jest.fn() }));

const apiMock = api as unknown as jest.Mock;
const ORG_ID = '0a000000-0000-4000-8000-000000000001';

function usage(state: PlanState): OrgPlanUsage {
  return {
    planId: 'a0000000-0000-4000-8000-000000000002',
    planName: 'Tiêu chuẩn',
    state,
    expiresAt: '2026-12-05T00:00:00.000Z',
    graceEndsAt: '2026-12-12T00:00:00.000Z',
    limits: {
      maxMembers: 200,
      maxClasses: 50,
      maxConcurrentLive: 5,
      aiCallsPerMonth: 2000,
    },
    used: { members: 12, classes: 3, concurrentLive: 0, aiCallsThisMonth: 0 },
  };
}

beforeEach(() => apiMock.mockReset());
afterEach(() => useLocale.setState({ locale: 'vi' }));

describe('PlanBanner (F69, RB-117)', () => {
  it.each(['EXPIRING', 'GRACE', 'READ_ONLY'] as const)(
    'gói %s: hiện cảnh báo cho quản trị tổ chức',
    async (state) => {
      apiMock.mockResolvedValue(usage(state));
      render(<PlanBanner orgId={ORG_ID} />);
      const title = tr(cAdmin, `plan.${state}.title`, {
        plan: 'Tiêu chuẩn',
      });
      expect(await screen.findByText(title)).toBeInTheDocument();
      expect(apiMock).toHaveBeenCalledWith(`/organizations/${ORG_ID}/plan`);
    },
  );

  it.each(['NONE', 'ACTIVE'] as const)(
    'gói %s: không hiện gì',
    async (state) => {
      apiMock.mockResolvedValue(usage(state));
      const { container } = render(<PlanBanner orgId={ORG_ID} />);
      await waitFor(() => expect(apiMock).toHaveBeenCalled());
      await act(async () => undefined);
      expect(container).toBeEmptyDOMElement();
    },
  );

  it('chữ theo ngôn ngữ đang chọn (tiếng Anh)', async () => {
    useLocale.setState({ locale: 'en' });
    apiMock.mockResolvedValue(usage('READ_ONLY'));
    render(<PlanBanner orgId={ORG_ID} />);
    expect(
      await screen.findByText('Your organization is read-only'),
    ).toBeInTheDocument();
  });

  it('chưa biết tổ chức thì không gọi API', () => {
    const { container } = render(<PlanBanner orgId={null} />);
    expect(apiMock).not.toHaveBeenCalled();
    expect(container).toBeEmptyDOMElement();
  });
});
