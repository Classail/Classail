'use client';

import { ChevronRight } from 'lucide-react';
import { Ic } from '@classail/ui';
import { Link } from '@classail/web-core/router';
import { PlanBanner } from '../components/PlanBanner';
import { useIsMobile } from '../lib/useIsMobile';
import { PublicFooter } from './PublicFooter';
import { PublicHeader } from './PublicHeader';

/**
 * Khung trang có đầu trang năm tab (RB-149): Nhóm, tạo nhóm, Quiz, Hoạt động, bài được giao. Nội dung một cột tối đa
 * 1280 (`width` cho biểu mẫu hẹp hơn), không thanh bên. Điện thoại: tiêu đề nằm ở đầu trang cạnh ☰, `actions` xếp dọc
 * trải ngang ngay dưới.
 */
export function PageShell({
  title,
  heading,
  sub,
  actions,
  crumb,
  width,
  onClasses = false,
  phoneEnd,
  phoneFooter,
  children,
}: {
  /** Tên trang: tiêu đề h1 và đầu trang trên điện thoại. */
  title: string;
  /** Thay h1 bằng khối riêng (ví dụ cờ nhóm và tên nhóm); điện thoại vẫn hiện `title` ở đầu trang. */
  heading?: React.ReactNode;
  sub?: React.ReactNode;
  actions?: React.ReactNode;
  /** Trang cha, hiện thành đường dẫn trên tiêu đề. */
  crumb?: { label: string; to: string };
  width?: number;
  /** Trang có tính năng theo gói: dải nhắc cả khi gói đã về Miễn phí (PlanBanner). */
  onClasses?: boolean;
  /** Điện thoại: nội dung bên phải đầu trang, thay cho chuông. */
  phoneEnd?: React.ReactNode;
  /** Điện thoại: nút dính ở đáy màn, xếp dọc, nút chính trên cùng. */
  phoneFooter?: React.ReactNode;
  children: React.ReactNode;
}) {
  const phone = useIsMobile(768);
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
                <span>{title}</span>
              </p>
            )}
            {heading ?? <h1 className={phone ? 'sr-only' : 'h1'}>{title}</h1>}
            {sub && <p className="muted">{sub}</p>}
          </div>
          {actions && <div className="page-actions">{actions}</div>}
        </div>
        {children}
      </main>
      {phone && phoneFooter && <div className="page-foot">{phoneFooter}</div>}
      <PublicFooter />
    </div>
  );
}
