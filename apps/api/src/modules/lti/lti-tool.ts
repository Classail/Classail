import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createPrivateKey, createPublicKey, type KeyObject } from 'node:crypto';
import type { LtiToolInfo } from '@classail/contracts';
import type { Env } from '../../config/env.validation';

/** Khoá và địa chỉ của Classail khi đóng vai công cụ LTI; đọc một lần từ biến môi trường (không nằm trong database). */
export interface LtiToolConfig {
  launchUrl: string;
  loginUrl: string;
  jwksUrl: string;
  webUrl: string;
  keyId: string;
  privateKey: KeyObject;
}

/** …/lti/launch → …/lti/<name>. */
function sibling(launchUrl: string, name: string): string {
  const url = new URL(launchUrl);
  url.pathname = url.pathname.replace(/\/[^/]*\/?$/, `/${name}`);
  url.search = '';
  return url.toString();
}

/**
 * LTI_PRIVATE_KEY, LTI_KEY_ID, LTI_TOOL_URL, LTI_WEB_URL (ADR-0013). Thiếu biến hay khoá hỏng thì `config` là null:
 * API vẫn chạy, route LTI trả 503, trang quản trị báo chưa cấu hình khoá.
 */
@Injectable()
export class LtiToolKeys {
  private readonly logger = new Logger(LtiToolKeys.name);
  private cached: LtiToolConfig | null | undefined;

  constructor(private readonly env: ConfigService<Env, true>) {}

  get config(): LtiToolConfig | null {
    if (this.cached === undefined) this.cached = this.read();
    return this.cached;
  }

  /** Địa chỉ cho trang quản trị; có LTI_TOOL_URL thì hiện kể cả khi thiếu khoá. */
  info(): LtiToolInfo {
    const launchUrl = this.get('LTI_TOOL_URL');
    let urls: Omit<LtiToolInfo, 'keyConfigured'> = {
      loginUrl: null,
      launchUrl: null,
      jwksUrl: null,
    };
    try {
      if (launchUrl)
        urls = {
          launchUrl,
          loginUrl: sibling(launchUrl, 'login'),
          jwksUrl: sibling(launchUrl, 'jwks'),
        };
    } catch {
      // LTI_TOOL_URL không phải URL: để null, read() đã ghi log.
    }
    return { ...urls, keyConfigured: this.config !== null };
  }

  /** JWKS công khai của Classail (LMS kiểm chữ ký phản hồi Deep Linking và client_assertion khi cấp token). */
  jwks(): { keys: Record<string, unknown>[] } {
    const cfg = this.config;
    if (!cfg) return { keys: [] };
    const jwk = createPublicKey(cfg.privateKey).export({ format: 'jwk' });
    return { keys: [{ ...jwk, kid: cfg.keyId, alg: 'RS256', use: 'sig' }] };
  }

  private get(key: keyof Env): string | undefined {
    return this.env.get(key, { infer: true }) as string | undefined;
  }

  private read(): LtiToolConfig | null {
    const pem = this.get('LTI_PRIVATE_KEY');
    const keyId = this.get('LTI_KEY_ID');
    const launchUrl = this.get('LTI_TOOL_URL');
    if (!pem || !keyId || !launchUrl) return null;
    try {
      const webUrl =
        this.get('LTI_WEB_URL') ??
        String(this.get('WEB_ORIGIN') ?? 'http://localhost:3000')
          .split(',')[0]
          .trim();
      return {
        launchUrl,
        loginUrl: sibling(launchUrl, 'login'),
        jwksUrl: sibling(launchUrl, 'jwks'),
        webUrl: webUrl.replace(/\/+$/, ''),
        keyId,
        // Biến môi trường một dòng: \n viết dạng chữ.
        privateKey: createPrivateKey(pem.replace(/\\n/g, '\n')),
      };
    } catch (e) {
      this.logger.error(
        `Cấu hình LTI hỏng (LTI_PRIVATE_KEY hoặc LTI_TOOL_URL): ${(e as Error).message}`,
      );
      return null;
    }
  }
}
