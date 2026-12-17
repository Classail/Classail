// RB-62: điều khoản phải được áp dụng ở API, không chỉ ở giao diện web.
import { LEGAL_TERMS_VERSION } from '@classail/contracts';
import { ACCOUNTS } from '../support/data';
import { hasDatabase, withDb } from '../support/db';
import { as, expectStatus } from '../support/http';

describe('Bảo mật: đồng ý điều khoản (RB-62)', () => {
  const itDb = hasDatabase() ? it : it.skip;

  itDb(
    'chặn chức năng sau đăng nhập và cho phép xem/đồng ý điều khoản',
    async () => {
      await withDb((db) =>
        db.query(
          'update accounts set terms_version = null, terms_accepted_at = null where id = $1',
          [ACCOUNTS.terms],
        ),
      );

      const profile = await as('terms').get('/me');
      expectStatus(profile, [200], 'tài khoản chưa đồng ý xem hồ sơ');
      expect(profile.data.mustAcceptTerms).toBe(true);

      const denied = await as('terms').post('/quizzes', {});
      if (!expectStatus(denied, [403], 'tài khoản chưa đồng ý tạo quiz'))
        return;
      expect(denied.data.code).toBe('TERMS_NOT_ACCEPTED');

      const accepted = await as('terms').post('/me/terms-acceptance', {
        termsVersion: LEGAL_TERMS_VERSION,
      });
      expectStatus(accepted, [200], 'tài khoản đồng ý điều khoản');
      expect(accepted.data.mustAcceptTerms).toBe(false);

      const notifications = await as('terms').get('/me/notifications');
      expectStatus(notifications, [200], 'tài khoản đã đồng ý dùng API');
    },
  );
});
