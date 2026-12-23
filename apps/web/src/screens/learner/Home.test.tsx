import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import type { MyAssignmentView, MyClassView } from '@classail/contracts';
import { tr } from '@classail/web-core/i18n';
import { cLearner } from '../../lib/i18n/messages/c-learner';
import { Home } from './Home';

let mobile = true;
let query: {
  state: 'loading' | 'error' | 'empty' | 'ready';
  data?: { rows: MyAssignmentView[]; myClasses: MyClassView[] };
};

jest.mock('@classail/web-core/router', () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }) => (
    <a href={to}>{children}</a>
  ),
  useNavigate: () => jest.fn(),
}));

jest.mock('../../lib/useIsMobile', () => ({ useIsMobile: () => mobile }));

jest.mock('@classail/web-core/query', () => ({
  useApiQuery: () => ({ ...query, retry: jest.fn() }),
}));

jest.mock('@classail/web-core/session', () => ({
  useMe: () => ({ id: 'u1', name: 'Trần Minh Anh', modes: ['learner'] }),
  useSession: (pick: (s: { setMode: () => void }) => unknown) =>
    pick({ setMode: jest.fn() }),
}));

// Khung người học thật đọc phiên và dựng thanh bên; ở đây chỉ cần dòng phụ của dải sóng máy tính.
jest.mock('../../shells', () => ({
  LearnerShell: ({
    children,
    wave,
  }: {
    children: ReactNode;
    wave?: { sub?: ReactNode };
  }) => (
    <div>
      {wave && <p data-testid="wave-sub">{wave.sub}</p>}
      {children}
    </div>
  ),
}));

jest.mock('./data', () => {
  const actual = jest.requireActual('./data');
  return {
    ...actual,
    AssignmentCard: ({ r }: { r: MyAssignmentView }) => <p>{r.title}</p>,
    fetchMyAssignments: jest.fn(),
    fetchMyClasses: jest.fn(),
  };
});

const row = (
  id: string,
  over: Partial<MyAssignmentView> = {},
): MyAssignmentView =>
  ({
    id,
    title: `Bài ${id}`,
    status: 'OPEN',
    attemptStatus: null,
    classId: 'c1',
    className: 'CSC10004 · Nhóm 2',
    questionCount: 10,
    ...over,
  }) as MyAssignmentView;

const cls = { id: 'c1', name: 'CSC10004 · Nhóm 2' } as MyClassView;

const name = () =>
  screen.getByRole('heading', { level: 1, name: 'Trần Minh Anh' });

beforeEach(() => {
  mobile = true;
});

describe('Home (S-01) trên điện thoại: dòng tóm tắt dưới tên', () => {
  it('đếm bài đang mở (chưa làm, đang làm), bỏ bài chờ công bố và đã đóng', () => {
    query = {
      state: 'ready',
      data: {
        rows: [
          row('a', { attemptStatus: 'IN_PROGRESS' }),
          row('b'),
          row('c', { attemptStatus: 'SUBMITTED' }),
          row('d', { status: 'CLOSED' }),
        ],
        myClasses: [cls],
      },
    };
    render(<Home />);
    const line = screen.getByText(tr(cLearner, 'home.openMany', { count: 2 }));
    expect(name().nextElementSibling).toBe(line);
  });

  it('một bài đang mở', () => {
    query = { state: 'ready', data: { rows: [row('a')], myClasses: [cls] } };
    render(<Home />);
    expect(name().nextElementSibling).toHaveTextContent(
      tr(cLearner, 'home.openOne'),
    );
  });

  it('có bài nhưng không bài nào đang mở', () => {
    query = {
      state: 'ready',
      data: { rows: [row('d', { status: 'CLOSED' })], myClasses: [cls] },
    };
    render(<Home />);
    expect(name().nextElementSibling).toHaveTextContent(
      tr(cLearner, 'home.openNone'),
    );
  });

  it('chưa có bài nào (S-01 rỗng)', () => {
    query = { state: 'empty', data: { rows: [], myClasses: [] } };
    render(<Home />);
    expect(name().nextElementSibling).toHaveTextContent(
      tr(cLearner, 'home.noneAssignedYet'),
    );
  });

  it('đã vào lớp nhưng chưa được giao bài nào', () => {
    query = { state: 'ready', data: { rows: [], myClasses: [cls] } };
    render(<Home />);
    expect(name().nextElementSibling).toHaveTextContent(
      tr(cLearner, 'home.noneAssignedYet'),
    );
  });

  it('đang tải thì chưa có dòng tóm tắt', () => {
    query = { state: 'loading' };
    render(<Home />);
    expect(name().nextElementSibling).toBeNull();
  });
});

describe('Home (S-01) trên máy tính giữ nguyên', () => {
  it('dòng tóm tắt ở dải sóng, cột nội dung không có khối chào', () => {
    mobile = false;
    query = { state: 'ready', data: { rows: [row('a')], myClasses: [cls] } };
    render(<Home />);
    expect(screen.getByTestId('wave-sub')).toHaveTextContent(
      tr(cLearner, 'home.openOne'),
    );
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
  });
});
