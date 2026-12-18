import { act, render } from '@testing-library/react';

// Site Key đọc lúc nạp module nên phải đặt trước khi require.
process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = 'site-key-thu';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { useCaptcha } = require('./Turnstile') as typeof import('./Turnstile');

function Widget() {
  return <>{useCaptcha().widget}</>;
}

async function renderOptions(theme?: 'light' | 'dark') {
  if (theme) document.documentElement.dataset.theme = theme;
  const renderSpy = jest.fn(
    (_el: HTMLElement, _opts: Record<string, unknown>) => 'w1',
  );
  window.turnstile = { render: renderSpy, reset: jest.fn(), remove: jest.fn() };
  await act(async () => {
    render(<Widget />);
  });
  return renderSpy.mock.calls[0]?.[1];
}

describe('ô Turnstile', () => {
  afterEach(() => {
    delete window.turnstile;
    delete document.documentElement.dataset.theme;
  });

  it('ẩn khi Cloudflare tự xác nhận được, hiện thì giãn theo bề ngang form', async () => {
    expect(await renderOptions()).toMatchObject({
      sitekey: 'site-key-thu',
      appearance: 'interaction-only',
      size: 'flexible',
      theme: 'light',
    });
  });

  it('theo giao diện Tối đang vẽ trên trang', async () => {
    expect(await renderOptions('dark')).toMatchObject({ theme: 'dark' });
  });
});
