'use client';

import { ChevronRight } from 'lucide-react';
import { Ic } from '@classail/ui';
import { Link } from '@classail/web-core/router';
import { useT } from '@classail/web-core/i18n';
import { aShell } from '@classail/web-core/i18n/messages/a-shell';
import { PlanBanner } from '../components/PlanBanner';
import { useIsMobile } from '../lib/useIsMobile';
import { P } from '../routes';
import { PublicFooter } from './PublicFooter';
import { PublicHeader } from './PublicHeader';

/** Trang cha hay dùng của các màn bên trong: tên và địa chỉ của đường dẫn trên tiêu đề. */
const PARENTS = {
  home: { key: 'publicNav.home', to: P.enter },
  groups: { key: 'publicNav.groups', to: P.groups },
  quiz: { key: 'publicNav.quiz', to: P.quizzes },
  activities: { key: 'publicNav.activities', to: P.activities },
  subjects: { key: 'pageParent.subjects', to: P.subjects },
  games: { key: 'pageParent.games', to: P.games },
  examRooms: { key: 'pageParent.examRooms', to: P.examRooms },
  tournaments: { key: 'pageParent.tournaments', to: P.tournaments() },
} as const;
export type PageParent = keyof typeof PARENTS;

/**
 * Khung trang có đầu trang năm tab (RB-149), dùng cho mọi trang của tài khoản thường. Nội dung một cột tối đa 1280
 * (`width` cho biểu mẫu hẹp hơn), không thanh bên. Màn bên trong ghi trang cha bằng `parent` (hoặc `crumb` khi cha là
 * một mục cụ thể, ví dụ một nhóm). Điện thoại: tiêu đề nằm ở đầu trang cạnh ☰, `actions` xếp dọc trải ngang ngay dưới.
 */
export function PageShell({
  title,
  name,
  heading,
  sub,
  actions,
  parent,
  crumb: crumbProp,
  width,
  onClasses = parent === 'groups' || parent === 'subjects',
  phoneEnd,
  phoneFooter,
  footer,
  children,
}: {
  /** Tên trang: tiêu đề h1 và đầu trang trên điện thoại. */
  title: string;
  /** Trang của một bài, một môn…: tên riêng làm h1, hiện đủ cả trên điện thoại (đầu trang hẹp cắt chữ, chỉ giữ `title`). */
  name?: string;
  /** Thay h1 bằng khối riêng (ví dụ cờ nhóm và tên nhóm); điện thoại vẫn hiện `title` ở đầu trang. */
  heading?: React.ReactNode;
  sub?: React.ReactNode;
  actions?: React.ReactNode;
  /** Trang cha hay dùng, hiện thành đường dẫn trên tiêu đề. */
  parent?: PageParent;
  /** Trang cha khác các trang ở `parent`. */
  crumb?: { label: string; to: string };
  width?: number;
  /** Trang có tính năng theo gói: dải nhắc cả khi gói đã về Miễn phí (PlanBanner). */
  onClasses?: boolean;
  /** Điện thoại: nội dung bên phải đầu trang, thay cho chuông. */
  phoneEnd?: React.ReactNode;
  /** Điện thoại: nút dính ở đáy màn, xếp dọc, nút chính trên cùng. */
  phoneFooter?: React.ReactNode;
  /** Nút chính của màn: điện thoại dính ở đáy như `phoneFooter`, máy tính đứng cuối nội dung. */
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  const phone = useIsMobile(768);
  const t = useT(aShell);
  const crumb =
    crumbProp ??
    (parent && { label: t(PARENTS[parent].key), to: PARENTS[parent].to });
  return (
    <div
      className="aq page-bg"
      style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column' }}
    >
      <PublicHeader title={title} phoneEnd={phoneEnd} />
      <main
        className="page-main"
        style={width ? { maxWidth: width + 80 } : undefined}
      >
        <PlanBanner onClasses={onClasses} />
        <div className="page-head">
          <div className="page-head-text">
            {crumb && !phone && (
              <p className="crumbs">
                <Link to={crumb.to}>{crumb.label}</Link>
                <Ic i={ChevronRight} size={16} />
                <span>{name ?? title}</span>
              </p>
            )}
            {heading ?? (
              <h1 className={!phone ? 'h1' : name ? 'h2' : 'sr-only'}>
                {name ?? title}
              </h1>
            )}
            {sub && <p className="muted">{sub}</p>}
          </div>
          {actions && <div className="page-actions">{actions}</div>}
        </div>
        {children}
        {!phone && footer && <div className="page-end">{footer}</div>}
      </main>
      {phone && (phoneFooter ?? footer) && (
        <div className="page-foot">{phoneFooter ?? footer}</div>
      )}
      <PublicFooter />
    </div>
  );
}
