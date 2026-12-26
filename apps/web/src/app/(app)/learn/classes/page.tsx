/** Cần đăng nhập (xem (app)/layout.tsx). Không có `?id=` thì chuyển sang trang Nhóm (next.config.js). */
import { JoinedGroup } from '@/screens/groups/JoinedGroup';

export default function Page() {
  return <JoinedGroup />;
}
