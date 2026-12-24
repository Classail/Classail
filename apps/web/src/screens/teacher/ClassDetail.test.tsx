import type { ReactNode } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type {
  ClassDetail as ClassDetailView,
  ClassGradebook,
  ClassMemberView,
} from '@classail/contracts';
import { tr } from '@classail/web-core/i18n';
import { eClass } from '../../lib/i18n/messages/e-class';
import ClassDetail from './ClassDetail';

const CLASS_ID = 'class-1';

/** Danh sách lớp phía "máy chủ": thao tác ghi trong test đổi biến này, lần GET sau trả bản mới. */
let roster: ClassMemberView[] = [];
const apiMock = jest.fn();

jest.mock('@classail/web-core/router', () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }) => (
    <a href={to}>{children}</a>
  ),
  useNavigate: () => jest.fn(),
  useParams: () => ({ classId: 'class-1' }),
}));

// jsdom không có matchMedia.
jest.mock('../../lib/useIsMobile', () => ({ useIsMobile: () => false }));

jest.mock('../../shells', () => ({
  TeacherShell: ({
    actions,
    children,
  }: {
    actions?: ReactNode;
    children: ReactNode;
  }) => (
    <div>
      {actions}
      {children}
    </div>
  ),
}));

jest.mock('@classail/web-core/api', () => ({
  ...jest.requireActual('@classail/web-core/api'),
  api: (...a: unknown[]) => apiMock(...a),
}));

/** Hộp thoại nhập thật đọc tệp CSV; ở đây chỉ cần nó báo nhập xong như sau khi máy chủ trả 200. */
jest.mock('./ImportStudentsDialog', () => ({
  ImportStudentsDialog: ({ onSuccess }: { onSuccess: () => void }) => (
    <button
      type="button"
      onClick={() => {
        roster = [
          student('s1', 'Nguyễn Văn An'),
          student('s2', 'Trần Thị Bình'),
        ];
        onSuccess();
      }}
    >
      stub-import-done
    </button>
  ),
}));

function student(accountId: string, name: string): ClassMemberView {
  return {
    accountId,
    name,
    email: `${accountId}@student.hcmus.edu.vn`,
    studentId: `2312${accountId.slice(1).padStart(4, '0')}`,
    status: 'INACTIVE',
    joinedAt: '2026-12-02T10:00:00.000Z',
  };
}

function classView(): ClassDetailView {
  return {
    id: CLASS_ID,
    orgId: 'org-1',
    orgName: 'Trường Đại học Khoa học Tự nhiên',
    name: 'CSC22101 Lập trình hướng đối tượng',
    code: 'ABC123',
    archived: false,
    memberCount: roster.length,
    createdAt: '2026-11-20T10:00:00.000Z',
    liveForm: null,
  };
}

function gradebook(): ClassGradebook {
  return {
    classId: CLASS_ID,
    className: 'CSC22101 Lập trình hướng đối tượng',
    columns: [],
    rows: roster.map((m) => ({
      accountId: m.accountId,
      studentId: m.studentId ?? null,
      name: m.name,
      activated: false,
      left: false,
      cells: [],
      average10: null,
    })),
  };
}

beforeEach(() => {
  roster = [];
  apiMock.mockReset();
  apiMock.mockImplementation(
    async (path: string, opts?: { method?: string }) => {
      if (opts?.method === 'DELETE') {
        const id = path.split('/').pop();
        roster = roster.filter((m) => m.accountId !== id);
        return undefined;
      }
      if (path === `/classes/${CLASS_ID}`) return classView();
      if (path === `/classes/${CLASS_ID}/members`) return roster;
      if (path === `/classes/${CLASS_ID}/gradebook`) return gradebook();
      if (path === '/assignments' || path === '/quizzes')
        return { data: [], page: 1, pageSize: 100, total: 0 };
      throw new Error(`Không có dữ liệu mẫu cho ${path}`);
    },
  );
});

const noStudents = tr(eClass, 'gradebook.noStudentsTitle');
const noScores = tr(eClass, 'gradebook.noScoresTitle');

describe('ClassDetail: Bảng điểm làm mới khi danh sách lớp đổi', () => {
  it('nhập sinh viên xong thì Bảng điểm hết "Lớp chưa có sinh viên" ngay, không cần rời trang', async () => {
    const user = userEvent.setup();
    render(<ClassDetail />);
    expect(await screen.findByText(noStudents)).toBeInTheDocument();

    await user.click(
      screen.getAllByRole('button', {
        name: tr(eClass, 'detail.importStudents'),
      })[0],
    );
    await user.click(screen.getByRole('button', { name: 'stub-import-done' }));

    expect(await screen.findByText('Nguyễn Văn An')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByText(noStudents)).not.toBeInTheDocument(),
    );
    expect(screen.getByText(noScores)).toBeInTheDocument();
  });

  it('loại người học cuối cùng thì Bảng điểm quay về "Lớp chưa có sinh viên"', async () => {
    roster = [student('s1', 'Nguyễn Văn An')];
    const user = userEvent.setup();
    render(<ClassDetail />);
    expect(await screen.findByText(noScores)).toBeInTheDocument();

    const removeLabel = tr(eClass, 'detail.roster.remove', { noun: 'lớp' });
    await user.click(screen.getByRole('button', { name: removeLabel }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: removeLabel }));

    expect(await screen.findByText(noStudents)).toBeInTheDocument();
  });
});
