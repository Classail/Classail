'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { useT } from '@classail/web-core/i18n';
import { pageTitles } from '@/lib/i18n/messages/page-titles';
import { composeTitle, usePageNameStore } from '@/lib/pageTitle';

/**
 * Đặt tiêu đề thẻ trình duyệt theo trang, ngôn ngữ đang chọn và tên quiz, nhóm, bài đã tải (SCRUM-445). Máy chủ không
 * biết ngôn ngữ và không có phiên đăng nhập nên chỉ dựng được tên chung. Next.js ghi lại thẻ `<title>` của mình sau mỗi
 * lần chuyển trang, có khi sau effect này, nên phải theo dõi `<head>` và đặt lại.
 */
export function DocumentTitle() {
  const pathname = usePathname();
  const name = usePageNameStore((s) => s.name);
  const title = composeTitle(pathname ?? '/', name, useT(pageTitles));
  useEffect(() => {
    const apply = () => {
      if (document.title !== title) document.title = title;
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.head, {
      childList: true,
      characterData: true,
      subtree: true,
    });
    return () => observer.disconnect();
  }, [title]);
  return null;
}
