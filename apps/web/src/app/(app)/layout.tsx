import { RequireAuth } from '@/components/Guards';
import { PaperScanUploads } from '@/components/PaperScanUploads';
import { FEATURES } from '@/lib/features';

/** Mọi màn trong nhóm này cần đăng nhập (giáo viên, người học, tổ chức, tài khoản, thông báo, host). */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireAuth>
      {FEATURES.paperExams && <PaperScanUploads />}
      {children}
    </RequireAuth>
  );
}
