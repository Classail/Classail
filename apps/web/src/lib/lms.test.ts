import { tr } from '@classail/web-core/i18n';
import { eLms } from './i18n/messages/e-lms';
import { lmsDraft, validateLms } from './lms';

const M = 'https://courses.fit.hcmus.edu.vn';
const ok = {
  ...lmsDraft(),
  name: ' Moodle Khoa CNTT ',
  issuer: M,
  clientId: ' abc ',
  deploymentIds: '1, 2,, 1',
  jwksUrl: `${M}/mod/lti/certs.php`,
  tokenUrl: `${M}/mod/lti/token.php`,
  authUrl: `${M}/mod/lti/auth.php`,
};

describe('validateLms (RB-136)', () => {
  it('cắt khoảng trắng, tách Deployment ID theo dấu phẩy và bỏ mã trùng', () => {
    expect(validateLms(ok)).toEqual({
      body: expect.objectContaining({
        name: 'Moodle Khoa CNTT',
        clientId: 'abc',
        deploymentIds: ['1', '2'],
      }),
    });
  });

  it('báo ở đúng ô khi địa chỉ không phải https hoặc thiếu mã', () => {
    expect(
      validateLms({
        ...ok,
        issuer: 'http://moodle.local',
        clientId: ' ',
        deploymentIds: ',',
      }),
    ).toEqual({
      errors: {
        issuer: tr(eLms, 'error.url'),
        clientId: tr(eLms, 'error.clientId'),
        deploymentIds: tr(eLms, 'error.deployment'),
      },
    });
  });
});
