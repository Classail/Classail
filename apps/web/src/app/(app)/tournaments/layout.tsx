/**
 * Giải đấu trong tổ chức, lớp (F61, BRD v1.0 BR-31, RB-111): mọi thành viên tổ chức (quản trị, giảng viên, người học)
 * vào được; tài khoản chưa thuộc tổ chức nào sang trang Không có quyền. Ẩn sau cờ `NEXT_PUBLIC_TOURNAMENTS`
 * (lib/features.ts) tới khi API xong.
 */
import { notFound } from 'next/navigation';
import { RequireOrgMember } from '@/components/Guards';
import { FEATURES } from '@/lib/features';

export default function Layout({ children }: { children: React.ReactNode }) {
  if (!FEATURES.tournaments) notFound();
  return <RequireOrgMember>{children}</RequireOrgMember>;
}
