'use client';

import { useEffect } from 'react';
import { Navigate, useLocation } from '@/lib/router';
import {
  canTeachClasses,
  isAdminAccount,
  modesFor,
  useMe,
  useStore,
} from '@/mock/store';
import type { Mode } from '@/mock/types';
import { P } from '@/routes';

/** Cần đăng nhập: chưa đăng nhập thì sang C-04, sau đó quay về đúng đường dẫn (returnTo). */
export function RequireAuth({ children }: { children: React.ReactNode }) {
  const me = useMe();
  const loc = useLocation();
  if (!me) return <Navigate to={P.login(loc.pathname + loc.search)} replace />;
  return <>{children}</>;
}

/**
 * Nhóm màn thuộc một giao diện (Giáo viên, Người học, Quản trị). Tài khoản không có giao diện đó
 * sang C-06; có thì chuyển sang giao diện đó. Tài khoản chưa thuộc tổ chức nào vào Quản trị thì sang A-01.
 * Dùng bên trong RequireAuth.
 */
export function RequireMode({
  mode,
  children,
}: {
  mode: Mode;
  children: React.ReactNode;
}) {
  const me = useMe();
  const current = useStore((s) => s.mode);
  const setMode = useStore((s) => s.setMode);
  const allowed = !!me && modesFor(me).includes(mode);
  useEffect(() => {
    if (allowed && current !== mode) setMode(mode);
  }, [allowed, current, mode, setMode]);
  if (mode === 'admin' && me && me.memberships.length === 0)
    return <Navigate to={P.orgCreate} replace />;
  if (!allowed)
    return (
      <Navigate
        to={me && isAdminAccount(me) ? P.forbiddenRole : P.forbiddenOrg}
        replace
      />
    );
  return <>{children}</>;
}

/** Lớp và giao bài chỉ có trong tổ chức: cần vai trò Giảng viên ở một tổ chức. Dùng trong RequireMode teacher. */
export function RequireOrgTeacher({ children }: { children: React.ReactNode }) {
  const me = useMe();
  if (!canTeachClasses(me)) return <Navigate to={P.forbiddenOrg} replace />;
  return <>{children}</>;
}

/** Chỉ chủ sở hữu mở trang soạn, xuất bản, tổ chức của một quiz (RB-19). */
export function RequireQuizOwner({
  quizId,
  children,
}: {
  quizId: string;
  children: React.ReactNode;
}) {
  const me = useMe();
  const quiz = useStore((s) => s.quizzes.find((q) => q.id === quizId));
  if (quiz && quiz.ownerId !== me?.id)
    return <Navigate to={`${P.forbidden}?type=generic`} replace />;
  return <>{children}</>;
}
