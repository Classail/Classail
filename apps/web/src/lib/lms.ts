import {
  LTI_LIMITS,
  type LtiVendor,
  type MyLtiPlatformView,
  type SaveMyLtiPlatformRequest,
} from '@classail/contracts';
import { tr } from '@classail/web-core/i18n';
import { eLms } from './i18n/messages/e-lms';

/** Các ô của form khai báo LMS; Deployment ID gõ chung một ô, cách nhau bằng dấu phẩy. */
export interface LmsDraft {
  vendor: LtiVendor;
  name: string;
  issuer: string;
  clientId: string;
  deploymentIds: string;
  jwksUrl: string;
  tokenUrl: string;
  authUrl: string;
}
export type LmsErrors = Partial<Record<keyof LmsDraft, string>>;

export const lmsDraft = (p?: MyLtiPlatformView): LmsDraft => ({
  vendor: p?.vendor ?? 'MOODLE',
  name: p?.name ?? '',
  issuer: p?.issuer ?? '',
  clientId: p?.clientId ?? '',
  deploymentIds: p?.deploymentIds.join(', ') ?? '',
  jwksUrl: p?.jwksUrl ?? '',
  tokenUrl: p?.tokenUrl ?? '',
  authUrl: p?.authUrl ?? '',
});

/** Kiểm trước khi gửi để báo ở đúng ô; địa chỉ có công khai trên Internet hay không thì chỉ API kiểm được (RB-136). */
export function validateLms(
  d: LmsDraft,
): { errors: LmsErrors } | { body: SaveMyLtiPlatformRequest } {
  const errors: LmsErrors = {};
  const { nameMaxLength, urlMaxLength, idMaxLength, deploymentsMax } =
    LTI_LIMITS;
  const tooLong = (max: number) => tr(eLms, 'error.long', { max });
  const name = d.name.trim();
  if (!name) errors.name = tr(eLms, 'error.name');
  else if (name.length > nameMaxLength)
    errors.name = tr(eLms, 'error.nameLong', { max: nameMaxLength });
  const url = (key: 'issuer' | 'jwksUrl' | 'tokenUrl' | 'authUrl') => {
    const value = d[key].trim();
    if (!/^https:\/\/[^\s/]+\S*$/i.test(value))
      errors[key] = tr(eLms, 'error.url');
    else if (value.length > urlMaxLength) errors[key] = tooLong(urlMaxLength);
    return value;
  };
  const clientId = d.clientId.trim();
  if (!clientId) errors.clientId = tr(eLms, 'error.clientId');
  else if (clientId.length > idMaxLength)
    errors.clientId = tooLong(idMaxLength);
  const deploymentIds = [
    ...new Set(
      d.deploymentIds
        .split(/[,\n]/)
        .map((x) => x.trim())
        .filter(Boolean),
    ),
  ];
  if (!deploymentIds.length)
    errors.deploymentIds = tr(eLms, 'error.deployment');
  else if (deploymentIds.length > deploymentsMax)
    errors.deploymentIds = tr(eLms, 'error.deploymentMany', {
      max: deploymentsMax,
    });
  else if (deploymentIds.some((x) => x.length > idMaxLength))
    errors.deploymentIds = tooLong(idMaxLength);
  const body: SaveMyLtiPlatformRequest = {
    name,
    vendor: d.vendor,
    issuer: url('issuer'),
    clientId,
    deploymentIds,
    jwksUrl: url('jwksUrl'),
    tokenUrl: url('tokenUrl'),
    authUrl: url('authUrl'),
  };
  return Object.keys(errors).length ? { errors } : { body };
}

/** Body PATCH giữ nguyên kết nối, dùng khi chỉ bật tắt. */
export const lmsBody = (p: MyLtiPlatformView): SaveMyLtiPlatformRequest => ({
  name: p.name,
  vendor: p.vendor,
  issuer: p.issuer,
  clientId: p.clientId,
  deploymentIds: p.deploymentIds,
  authUrl: p.authUrl,
  tokenUrl: p.tokenUrl,
  jwksUrl: p.jwksUrl,
});

const LAUNCH_KEY = 'classail-lti-launch';

/**
 * Mã lần mở từ LMS tự khai báo (`#l=…`, 30 phút, dùng một lần). Giữ trong tab để qua được bước đăng nhập hay đăng ký;
 * không đưa vào đường dẫn. Trình duyệt chặn bộ nhớ thì chỉ mất bước quay lại sau đăng nhập.
 */
export const ltiLaunchCode = {
  read(): string | null {
    try {
      return sessionStorage.getItem(LAUNCH_KEY);
    } catch {
      return null;
    }
  },
  save(code: string) {
    try {
      sessionStorage.setItem(LAUNCH_KEY, code);
    } catch {
      /* bộ nhớ bị chặn */
    }
  },
  clear() {
    try {
      sessionStorage.removeItem(LAUNCH_KEY);
    } catch {
      /* bộ nhớ bị chặn */
    }
  },
};
