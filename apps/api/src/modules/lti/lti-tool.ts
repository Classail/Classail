import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  createCipheriv,
  createDecipheriv,
  createPrivateKey,
  createPublicKey,
  generateKeyPair,
  hkdfSync,
  type KeyObject,
  randomBytes,
  randomUUID,
} from 'node:crypto';
import { lookup as dnsLookup } from 'node:dns/promises';
import type { IncomingMessage } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { BlockList, isIP } from 'node:net';
import type { LtiToolInfo } from '@classail/contracts';
import { promisify } from 'node:util';
import type { Env } from '../../config/env.validation';
import type { LtiRepository, LtiToolKeyRow } from './lti.repository';

/** Khoá và địa chỉ của Classail khi đóng vai công cụ LTI; đọc một lần từ biến môi trường (không nằm trong database). */
export interface LtiToolConfig {
  launchUrl: string;
  loginUrl: string;
  jwksUrl: string;
  webUrl: string;
  keyId: string;
  privateKey: KeyObject;
}

/** Khoá dùng để ký một thông điệp gửi LMS. */
export type LtiSigner = Pick<LtiToolConfig, 'keyId' | 'privateKey'>;

type ToolKeyStore = Pick<
  LtiRepository,
  'findToolKey' | 'createToolKey' | 'replaceToolKey'
>;

const generateRsa = promisify(generateKeyPair);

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

  /** JWKS chung, cho LMS đội vận hành khai báo (LMS kiểm chữ ký phản hồi Deep Linking và client_assertion khi cấp token). */
  jwks(): { keys: Record<string, unknown>[] } {
    const cfg = this.config;
    if (!cfg) return { keys: [] };
    const jwk = createPublicKey(cfg.privateKey).export({ format: 'jwk' });
    return { keys: [{ ...jwk, kid: cfg.keyId, alg: 'RS256', use: 'sig' }] };
  }

  /** Địa chỉ cho người tự khai báo LMS: như info() nhưng Public keyset URL là của riêng họ; null khi chưa có khoá. */
  infoFor(key: Pick<LtiToolKeyRow, 'id'> | null): LtiToolInfo {
    const info = this.info();
    return {
      ...info,
      jwksUrl: key && info.jwksUrl ? `${info.jwksUrl}/${key.id}` : null,
    };
  }

  /**
   * Khoá ký cho một LMS. LMS có người khai báo luôn dùng khoá của người đó, không bao giờ dùng khoá chung: người khai báo
   * nhận được mọi thứ Classail ký cho LMS của họ, và Moodle cấp token gửi điểm mà không kiểm `aud`, nên chữ ký bằng khoá
   * chung sẽ dùng lại được ở LMS của trường khác có cùng Client ID.
   */
  async signerFor(
    platform: { ownerId: string | null },
    store: ToolKeyStore,
  ): Promise<LtiSigner> {
    if (platform.ownerId)
      return (await this.ownerKey(platform.ownerId, store)).signer;
    const { keyId, privateKey } = this.required();
    return { keyId, privateKey };
  }

  /**
   * Khoá riêng của một tài khoản, tạo ở lần dùng đầu. Khoá cũ không giải mã được (LTI_PRIVATE_KEY đã đổi) thì thay khoá mới,
   * giữ nguyên địa chỉ JWKS nên LMS tự lấy lại được.
   */
  async ownerKey(
    ownerId: string,
    store: ToolKeyStore,
  ): Promise<{ row: LtiToolKeyRow; signer: LtiSigner }> {
    const current = await store.findToolKey(ownerId);
    const signer = current && this.unseal(current);
    if (current && signer) return { row: current, signer };
    const fresh = await this.newKey(current?.id ?? randomUUID());
    if (current) await store.replaceToolKey(ownerId, current.kid, fresh);
    else await store.createToolKey(ownerId, fresh);
    // Đọc lại: hai request cùng lúc thì cả hai dùng khoá đã lưu, không phải khoá vừa sinh.
    const saved = await store.findToolKey(ownerId);
    const savedSigner = saved && this.unseal(saved);
    if (!saved || !savedSigner)
      throw new Error('không lưu được khoá LTI của tài khoản');
    return { row: saved, signer: savedSigner };
  }

  private async newKey(id: string): Promise<LtiToolKeyRow> {
    const { privateKey, publicKey } = await generateRsa('rsa', {
      modulusLength: 2048,
    });
    const kid = randomUUID();
    return {
      id,
      kid,
      publicJwk: {
        ...publicKey.export({ format: 'jwk' }),
        kid,
        alg: 'RS256',
        use: 'sig',
      },
      sealedPrivateKey: this.seal(id, privateKey),
    };
  }

  /** iv.tag.nội dung mã hoá, mỗi phần base64url; `id` là dữ liệu xác thực kèm nên không đổi chỗ khoá giữa hai dòng được. */
  private seal(id: string, key: KeyObject): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.sealingKey(), iv);
    cipher.setAAD(Buffer.from(id));
    const body = Buffer.concat([
      cipher.update(key.export({ format: 'der', type: 'pkcs8' })),
      cipher.final(),
    ]);
    return [iv, cipher.getAuthTag(), body]
      .map((b) => b.toString('base64url'))
      .join('.');
  }

  private unseal(row: LtiToolKeyRow): LtiSigner | null {
    const sealingKey = this.sealingKey();
    try {
      const [iv, tag, body] = row.sealedPrivateKey
        .split('.')
        .map((x) => Buffer.from(x, 'base64url'));
      const decipher = createDecipheriv('aes-256-gcm', sealingKey, iv, {
        authTagLength: 16,
      });
      decipher.setAAD(Buffer.from(row.id));
      decipher.setAuthTag(tag);
      const der = Buffer.concat([decipher.update(body), decipher.final()]);
      return {
        keyId: row.kid,
        privateKey: createPrivateKey({
          key: der,
          format: 'der',
          type: 'pkcs8',
        }),
      };
    } catch {
      this.logger.warn(
        `Khoá LTI ${row.id} không giải mã được (LTI_PRIVATE_KEY đã đổi?).`,
      );
      return null;
    }
  }

  private sealingKey(): Buffer {
    const secret = this.required().privateKey.export({
      format: 'der',
      type: 'pkcs8',
    });
    return Buffer.from(
      hkdfSync('sha256', secret, '', 'classail-lti-tool-key', 32),
    );
  }

  private required(): LtiToolConfig {
    const cfg = this.config;
    if (!cfg) throw new Error('máy chủ chưa cấu hình khoá LTI');
    return cfg;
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

// ---------- Gọi địa chỉ do người dùng khai báo (RB-136, ADR-0015 quyết định 6, RISK-19) ----------

/** Dải IPv4 không phải địa chỉ công khai: nội bộ, loopback, link-local (gồm metadata của máy chủ đám mây), dành riêng. */
const PRIVATE_IPV4 = new BlockList();
for (const [net, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
] as const)
  PRIVATE_IPV4.addSubnet(net, prefix, 'ipv4');

/** IPv6 công khai chỉ nằm trong 2000::/3; trừ các dải dành riêng và dải bọc địa chỉ IPv4 (Teredo, 6to4). */
const GLOBAL_IPV6 = new BlockList();
GLOBAL_IPV6.addSubnet('2000::', 3, 'ipv6');
const RESERVED_IPV6 = new BlockList();
RESERVED_IPV6.addSubnet('2001::', 23, 'ipv6');
RESERVED_IPV6.addSubnet('2001:db8::', 32, 'ipv6');
RESERVED_IPV6.addSubnet('2002::', 16, 'ipv6');
RESERVED_IPV6.addSubnet('3fff::', 20, 'ipv6');

/** Địa chỉ IP công khai trên Internet. */
export function isPublicAddress(ip: string): boolean {
  switch (isIP(ip)) {
    case 4:
      return !PRIVATE_IPV4.check(ip, 'ipv4');
    case 6:
      return GLOBAL_IPV6.check(ip, 'ipv6') && !RESERVED_IPV6.check(ip, 'ipv6');
    default:
      return false;
  }
}

interface ResolvedAddress {
  address: string;
  family: number;
}

/** Thay được trong test; bản thật dùng DNS và https của Node. */
export interface PublicFetchDeps {
  lookup: (host: string) => Promise<ResolvedAddress[]>;
  request: typeof httpsRequest;
  timeoutMs: number;
  maxBytes: number;
}

const DEFAULT_DEPS: PublicFetchDeps = {
  lookup: (host) => dnsLookup(host, { all: true, verbatim: true }),
  request: httpsRequest,
  timeoutMs: 10_000,
  maxBytes: 1024 * 1024,
};

async function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('quá thời gian')), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Tra tên miền của một URL https và trả địa chỉ sẽ kết nối. Từ chối khi không phải https, có tài khoản trong URL, hoặc có
 * bất kỳ địa chỉ nào không công khai (tên miền trỏ cả vào trong lẫn ra ngoài cũng bị từ chối).
 */
async function publicAddressOf(
  url: URL,
  deps: PublicFetchDeps,
): Promise<ResolvedAddress> {
  if (url.protocol !== 'https:' || url.username || url.password)
    throw new Error('chỉ gọi địa chỉ https');
  // URL đã đổi các cách viết lạ (0x7f.1, 2130706433) về dạng chuẩn; IPv6 nằm trong ngoặc vuông.
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const family = isIP(host);
  const addresses = family
    ? [{ address: host, family }]
    : await withTimeout(deps.lookup(host), deps.timeoutMs);
  if (!addresses.length || !addresses.every((a) => isPublicAddress(a.address)))
    throw new Error('địa chỉ không công khai');
  return addresses[0];
}

/** Địa chỉ https công khai; không tra được tên miền cũng là false. */
export async function isPublicHttpsUrl(
  url: string,
  deps: Partial<PublicFetchDeps> = {},
): Promise<boolean> {
  try {
    await publicAddressOf(new URL(url), { ...DEFAULT_DEPS, ...deps });
    return true;
  } catch {
    return false;
  }
}

/**
 * Gọi máy chủ LMS tự khai báo: chỉ https công khai, kết nối đúng địa chỉ vừa kiểm (tên miền đổi địa chỉ giữa hai lần tra
 * không lách được), không theo chuyển hướng (3xx trả nguyên cho nơi gọi, coi như lỗi), có hạn thời gian và kích thước.
 */
export async function fetchPublicHttps(
  input: string,
  init: RequestInit = {},
  overrides: Partial<PublicFetchDeps> = {},
): Promise<Response> {
  const deps = { ...DEFAULT_DEPS, ...overrides };
  const url = new URL(input);
  const target = await publicAddressOf(url, deps);
  const timeout = AbortSignal.timeout(deps.timeoutMs);
  const res = await new Promise<{ message: IncomingMessage; body: Buffer }>(
    (resolve, reject) => {
      const req = deps.request(
        url,
        {
          method: init.method ?? 'GET',
          headers: Object.fromEntries(new Headers(init.headers)),
          signal: init.signal
            ? AbortSignal.any([init.signal, timeout])
            : timeout,
          // Không dùng lại kết nối của lần gọi khác.
          agent: false,
          lookup: (_host, options, callback) => {
            if (options.all) callback(null, [target]);
            else callback(null, target.address, target.family);
          },
        },
        (message) => {
          const chunks: Buffer[] = [];
          let size = 0;
          message.on('data', (chunk: Buffer) => {
            size += chunk.length;
            if (size > deps.maxBytes) {
              // Báo lỗi trước khi huỷ: phản hồi có thể đã nhận xong, khi đó huỷ không phát lỗi.
              reject(new Error('phản hồi quá lớn'));
              req.destroy();
            } else chunks.push(chunk);
          });
          message.on('end', () =>
            resolve({ message, body: Buffer.concat(chunks) }),
          );
          message.on('error', reject);
        },
      );
      req.on('error', reject);
      req.end(init.body == null ? undefined : String(init.body));
    },
  );
  const status = res.message.statusCode ?? 502;
  const type = res.message.headers['content-type'];
  return new Response(
    [204, 205, 304].includes(status) ? null : new Uint8Array(res.body),
    { status, headers: type ? { 'content-type': type } : {} },
  );
}
