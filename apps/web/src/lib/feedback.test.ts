/**
 * Nạp bản trình duyệt của Sentry thay vì bản máy chủ.
 * @jest-environment-options {"customExportConditions": ["browser"]}
 */
import { act } from '@testing-library/react';
import {
  closeFeedback,
  openFeedback,
  parseUserAgent,
  safePath,
  sendFeedback,
  useFeedbackDialog,
  type FeedbackContext,
} from './feedback';

// Chạy SDK Sentry thật với fetch giả: đọc đúng gói tin sẽ rời khỏi trình duyệt.
const DSN = 'https://abc123@o1.ingest.sentry.io/42';
const context: FeedbackContext = {
  path: '/activate/…',
  version: 'Classail 0.0.2',
  browser: 'Chrome 142',
  os: 'macOS',
  width: 1280,
  height: 800,
};
const fetchMock = jest.fn();

/** Gói tin gửi Sentry: ba dòng JSON (đầu gói, đầu mục, sự kiện). */
const envelope = async () => {
  const body = fetchMock.mock.calls[0][1].body;
  const raw =
    typeof body === 'string' ? body : new TextDecoder().decode(await body);
  const [header, item, event] = raw.split('\n').map((l) => JSON.parse(l));
  return { raw, header, item, event };
};
const reply = (status: number) =>
  Promise.resolve({ status, headers: { get: () => null } });

beforeEach(() => {
  process.env.NEXT_PUBLIC_SENTRY_DSN = DSN;
  fetchMock.mockReset();
  (globalThis as { fetch: unknown }).fetch = fetchMock;
  window.history.pushState(null, '', '/activate/token-bi-mat?pin=482913#x');
});
afterEach(() => {
  delete process.env.NEXT_PUBLIC_SENTRY_DSN;
  act(() => closeFeedback());
});

describe('sendFeedback', () => {
  it('chỉ gửi nội dung, email tự điền và phần "Gửi kèm"; không có mã, PIN, tài khoản hay trang vừa mở', async () => {
    const Sentry = await import('@sentry/nextjs');
    // Dữ liệu client báo lỗi đã ghi lại trước đó: không được đi theo góp ý.
    Sentry.getGlobalScope().setUser({ email: 'anh.tm@hcmus.edu.vn' });
    Sentry.getIsolationScope().addBreadcrumb({
      category: 'navigation',
      data: { to: '/activate/token-bi-mat' },
    });
    Sentry.getCurrentScope().setExtra('pin', '482913');
    fetchMock.mockReturnValue(reply(200));

    await sendFeedback({
      kind: 'bug',
      message: 'Trang trắng khi bấm Nhập từ file.',
      email: 'ha.nt@hcmus.edu.vn',
      context,
    });

    const { raw, header, item, event } = await envelope();
    expect(raw).not.toMatch(/token-bi-mat|482913|anh\.tm/);
    expect(item.type).toBe('feedback');
    // `trace` chỉ là mã ngẫu nhiên của riêng gói tin này.
    expect(Object.keys(event.contexts).sort()).toEqual(['feedback', 'trace']);
    expect(event.contexts).toMatchObject({
      feedback: {
        message: 'Trang trắng khi bấm Nhập từ file.',
        contact_email: 'ha.nt@hcmus.edu.vn',
        url: 'http://localhost/activate/…',
        source: 'classail-web',
      },
    });
    expect(event.tags).toEqual({
      kind: 'bug',
      page: '/activate/…',
      web_version: 'Classail 0.0.2',
      device: 'Chrome 142, macOS',
      viewport: '1280x800',
    });
    expect(event).not.toHaveProperty('user');
    expect(event).not.toHaveProperty('request');
    expect(event).not.toHaveProperty('breadcrumbs');
    expect(event).not.toHaveProperty('extra');
    // Sentry không tự suy ra địa chỉ IP của người gửi.
    expect(JSON.stringify([header, event])).toContain('"infer_ip":"never"');
  });

  it('gửi từ nhóm bị ẩn thì kèm tên nhóm', async () => {
    fetchMock.mockReturnValue(reply(200));
    await sendFeedback({
      kind: 'idea',
      message: 'Nhờ mở lại nhóm.',
      context: { ...context, group: 'CSC10001 · Ôn giữa kỳ' },
    });
    const { event } = await envelope();
    expect(event.tags.group).toBe('CSC10001 · Ôn giữa kỳ');
    expect(event.contexts.feedback).not.toHaveProperty('contact_email');
  });

  it.each([
    ['Sentry từ chối', () => reply(403)],
    ['hết hạn mức', () => reply(429)],
    ['mất mạng hay bị tiện ích chặn', () => Promise.reject(new TypeError())],
  ])('%s: báo lỗi để hộp giữ nội dung', async (_name, result) => {
    fetchMock.mockImplementation(result);
    await expect(
      sendFeedback({ kind: 'bug', message: 'Lỗi', context }),
    ).rejects.toThrow('feedback status');
  });
});

describe('openFeedback', () => {
  it('ghi lại trang lúc mở, đã bỏ mã và tham số', () => {
    act(() => openFeedback());
    const { opening } = useFeedbackDialog.getState();
    expect(opening?.kind).toBe('bug');
    expect(opening?.context.path).toBe('/activate/…');
    expect(opening?.context).not.toHaveProperty('group');
  });
});

describe('safePath', () => {
  it.each([
    ['/', '/'],
    ['/quizzes', '/quizzes'],
    ['/quizzes/import-format', '/quizzes/import-format'],
    ['/groups/0d00-01/learners/0e00-02', '/groups/…/learners/…'],
    ['/practice/toan-roi-rac', '/practice/…'],
    ['/khong-co/token123', '/…'],
  ])('%s thành %s', (path, safe) => expect(safePath(path)).toBe(safe));
});

describe('parseUserAgent', () => {
  const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)';
  const webkit = 'AppleWebKit/537.36 (KHTML, like Gecko)';
  it.each([
    [
      `${mac} ${webkit} Chrome/142.0.0.0 Safari/537.36`,
      0,
      'Chrome 142',
      'macOS',
    ],
    [
      `Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${webkit} Chrome/142.0.0.0 Safari/537.36 Edg/142.0.0.0`,
      0,
      'Edge 142',
      'Windows',
    ],
    [
      'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1',
      5,
      'Safari 26',
      'iOS',
    ],
    [
      `${mac} AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15`,
      5,
      'Safari 26',
      'iPadOS',
    ],
    [
      'Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0',
      0,
      'Firefox 140',
      'Linux',
    ],
    ['', 0, null, null],
  ])('%s', (ua, touch, browser, os) =>
    expect(parseUserAgent(ua, touch)).toEqual({ browser, os }),
  );
});
