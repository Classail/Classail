'use client';

import { Link } from '@classail/web-core/router';
import { useT } from '@classail/web-core/i18n';
import { P } from '../routes';
import { AppVersion } from '../components/AppVersion';
import { gPrivacy } from '../lib/i18n/messages/g-privacy';
import { gHelp } from '../lib/i18n/messages/g-help';

/** Chân trang của trang vào và các trang dùng PublicShell: Điều khoản, Quyền riêng tư, Trợ giúp, phiên bản. */
export function PublicFooter() {
  const tp = useT(gPrivacy);
  const th = useT(gHelp);
  return (
    <footer
      className="legal-foot"
      style={{
        padding: '16px 20px',
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: 'center',
        borderTop: '1.5px dashed var(--border)',
      }}
    >
      <Link to="/terms">{tp('footer.terms')}</Link>
      <Link to="/privacy">{tp('footer.privacy')}</Link>
      <Link to={P.help()}>{th('footer')}</Link>
      <AppVersion />
    </footer>
  );
}
