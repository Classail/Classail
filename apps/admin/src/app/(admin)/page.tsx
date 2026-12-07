import { Navigate } from '@aquora/web-core/router';
import { P } from '@/routes';

/** Trang đầu: sang hàng chờ duyệt. Quyền đã kiểm ở layout (admin). */
export default function Page() {
  return <Navigate to={P.platform} replace />;
}
