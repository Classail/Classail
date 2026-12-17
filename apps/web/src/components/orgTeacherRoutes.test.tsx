import { render, screen } from '@testing-library/react';
import { P } from '@/routes';
import ClassesLayout from '@/app/(app)/teacher/classes/layout';
import SubjectsLayout from '@/app/(app)/teacher/subjects/layout';

const redirects: string[] = [];
let canTeachClasses = false;

jest.mock('@classail/web-core/router', () => ({
  Navigate: ({ to }: { to: string }) => {
    redirects.push(to);
    return null;
  },
}));

jest.mock('@classail/web-core/session', () => ({
  useMe: () => ({ id: 'minh', canTeachClasses }),
  canTeachClasses: (me: { canTeachClasses: boolean } | null) =>
    !!me && me.canTeachClasses,
}));

beforeEach(() => {
  redirects.length = 0;
});

/** Trang chỉ dành cho Giảng viên trong tổ chức: API trả ORG_ROLE_REQUIRED cho người khác (RB-46). */
describe.each([
  ['/teacher/classes', ClassesLayout],
  ['/teacher/subjects', SubjectsLayout],
])('%s', (_path, Layout) => {
  it('Người học trong tổ chức sang trang Không có quyền, không thấy khung thao tác Giảng viên', () => {
    canTeachClasses = false;
    render(
      <Layout>
        <button>+ Tạo môn</button>
      </Layout>,
    );
    expect(redirects).toEqual([P.forbiddenNeed('teacher')]);
    expect(screen.queryByText('+ Tạo môn')).not.toBeInTheDocument();
  });

  it('Giảng viên trong tổ chức vào được', () => {
    canTeachClasses = true;
    render(
      <Layout>
        <button>+ Tạo môn</button>
      </Layout>,
    );
    expect(redirects).toEqual([]);
    expect(screen.getByText('+ Tạo môn')).toBeInTheDocument();
  });
});
