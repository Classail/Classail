import { Navigate } from '@aquora/web-core/router';
import { P } from '@/routes';

/** Trang đầu: sang tổng quan hệ thống (F67). Quyền đã kiểm ở layout (admin). */
export default function Page() {
  return <Navigate to={P.system} replace />;
}
