/** Trang công khai: ai cũng xem được các gói; chọn gói khi chưa đăng nhập thì qua C-04 rồi quay lại. Ẩn sau cờ. */
import { notFound } from 'next/navigation';
import { OrgCreatePage } from '@/screens/admin/OrgCreate';
import { FEATURES } from '@/lib/features';

export default function Page() {
  if (!FEATURES.organizations) notFound();
  return <OrgCreatePage />;
}
