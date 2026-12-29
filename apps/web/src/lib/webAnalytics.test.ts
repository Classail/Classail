import { hasNoCode, startWebAnalytics } from './webAnalytics';

const beacon = () =>
  document.querySelector<HTMLScriptElement>('script[data-cf-beacon]');
const preload = () =>
  document.querySelector<HTMLLinkElement>('link[rel="preload"]');
const setReferrer = (value: string) =>
  Object.defineProperty(document, 'referrer', { value, configurable: true });
const open = (path: string) => window.history.replaceState(null, '', path);
const finishPreload = () => preload()?.dispatchEvent(new Event('load'));

describe('webAnalytics (F87)', () => {
  const sendBeacon = jest.fn(() => true);

  beforeEach(() => {
    document.head.innerHTML = '';
    open('/');
    setReferrer('');
    sendBeacon.mockClear();
    Object.defineProperty(navigator, 'sendBeacon', {
      value: sendBeacon,
      configurable: true,
      writable: true,
    });
  });

  it.each(['/', '/login', '/forgot-password', '/learn/results/'])(
    'đếm được trang cố định %s',
    (path) => expect(hasNoCode(path)).toBe(true),
  );

  it.each([
    '/activate/Zk3-token_kich_hoat',
    '/groups/0d000000-0000-4000-8000-000000000001',
    '/room/abcdefab-cdef-4abc-8def-abcdefabcdef',
    '/practice/12345',
    '/practice/cay-avl-va-cay-do-den',
  ])('không đếm trang có mã trong đường dẫn %s', (path) =>
    expect(hasNoCode(path)).toBe(false),
  );

  it.each([undefined, ''])('không có token (%s) thì không tải gì', (token) => {
    startWebAnalytics(token);
    expect(preload()).toBeNull();
    expect(beacon()).toBeNull();
  });

  it('gắn script, tắt theo dõi chuyển trang bên trong', () => {
    open('/join?pin=123456');
    setReferrer('https://www.google.com/');
    startWebAnalytics('ma-trang');
    expect(beacon()).toBeNull();
    finishPreload();
    expect(beacon()?.src).toBe(
      'https://static.cloudflareinsights.com/beacon.min.js',
    );
    expect(JSON.parse(beacon()?.dataset.cfBeacon ?? '')).toEqual({
      token: 'ma-trang',
      spa: false,
    });
  });

  it('không tải gì ở trang kích hoạt, kể cả khi vừa rời trang đó', () => {
    open('/activate/Token-1');
    startWebAnalytics('ma-trang');
    open('/login');
    setReferrer(`${window.location.origin}/activate/Token-1`);
    startWebAnalytics('ma-trang');
    expect(preload()).toBeNull();
  });

  it('sang trang có mã trong lúc script đang tải thì không gắn', () => {
    startWebAnalytics('ma-trang');
    open('/room/0d000000-0000-4000-8000-000000000001');
    finishPreload();
    expect(beacon()).toBeNull();
  });

  it('chặn gói đo tốc độ lúc đóng trang, không chặn sendBeacon của nơi khác', () => {
    startWebAnalytics('ma-trang');
    finishPreload();
    navigator.sendBeacon('https://cloudflareinsights.com/cdn-cgi/rum', '{}');
    expect(sendBeacon).not.toHaveBeenCalled();
    navigator.sendBeacon('https://vi-du.test/log', 'x');
    expect(sendBeacon).toHaveBeenCalledWith('https://vi-du.test/log', 'x');
  });
});
