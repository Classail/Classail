'use client';

import { useSearchParams } from '@/lib/router';
import { Lock } from 'lucide-react';
import { Button, Ic } from '../../ui';
import { useMe } from '../../lib/session';
import { P } from '../../routes';
import { Frame, StatusIcon } from './Frame';

/** "Về trang chính" luôn là trang vào (người chơi thường), không phải trang quản lý của vai trò. */
function useHome() {
  return P.enter;
}

/** C-06 Không có quyền: giải thích và lối ra, không redirect im lặng (RB-19). */
export function ForbiddenPage() {
  const [sp] = useSearchParams();
  const me = useMe();
  const home = useHome();
  const type = sp.get('type');
  const role = type === 'role';
  const org = type === 'org';
  const generic = type === 'generic' || role || org;
  return (
    <Frame
      title="Không có quyền"
      center
      footer={
        <>
          {me && !generic && (
            <Button to={P.joinClass()} full>
              Vào lớp bằng mã
            </Button>
          )}
          <Button to={home} variant={me && !generic ? 'ghost' : 'primary'} full>
            Về trang chính
          </Button>
        </>
      }
    >
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 12,
          textAlign: 'center',
        }}
      >
        <StatusIcon tone="muted">
          <Ic i={Lock} size={28} />
        </StatusIcon>
        <h1 className="h3">
          {org
            ? 'Trang này chỉ có trong tổ chức'
            : role
              ? 'Trang này thuộc giao diện khác'
              : generic
                ? 'Bạn chưa có quyền xem trang này'
                : 'Bài này được giao cho lớp khác'}
        </h1>
        <p className="muted">
          {org
            ? 'Lớp học, bài được giao và giao diện Người học chỉ dành cho thành viên của một tổ chức (trường). Nhờ quản trị viên của trường mời bạn vào tổ chức với vai trò Giảng viên hoặc Người học. Bạn vẫn soạn quiz và mở live bằng PIN được.'
            : role
              ? 'Quản trị tổ chức dùng tài khoản riêng, tách khỏi Giáo viên và Người học. Đăng nhập bằng tài khoản có vai trò phù hợp để mở trang này.'
              : generic
                ? 'Nội dung này thuộc về người khác. Về trang chính hoặc nhờ chủ sở hữu chia sẻ đúng cách.'
                : 'Bạn chưa trong danh sách lớp CSC10004 · Nhóm 2. Hỏi giáo viên để được thêm vào lớp, hoặc vào lớp bằng mã.'}
        </p>
      </div>
    </Frame>
  );
}

/** C-06 404: liên kết sai hoặc nội dung đã bị xoá. */
export function NotFoundPage() {
  const home = useHome();
  return (
    <Frame
      title="Aquora"
      center
      footer={
        <>
          <Button to={home} full>
            Về trang chính
          </Button>
          <Button to={P.enter} variant="ghost" full>
            Nhập mã PIN khác
          </Button>
        </>
      }
    >
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 12,
          textAlign: 'center',
        }}
      >
        <span className="display muted num">404</span>
        <h1 className="h3">Không tìm thấy trang</h1>
        <p className="muted">
          Liên kết sai hoặc nội dung đã bị xoá. Về trang chính hoặc nhập mã PIN
          khác.
        </p>
      </div>
    </Frame>
  );
}
