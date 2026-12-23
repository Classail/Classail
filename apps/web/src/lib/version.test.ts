import { versionLabel } from './version';

const commit = '15fed190329c3753b64bb2bf0b2e1bc50211f2c8';

describe('versionLabel', () => {
  it('production chỉ hiện số phiên bản', () => {
    expect(
      versionLabel({ version: '0.0.1', environment: 'production', commit }),
    ).toBe('0.0.1');
  });

  it('staging hiện thêm môi trường và 7 ký tự đầu của commit', () => {
    expect(
      versionLabel({ version: '0.0.1', environment: 'staging', commit }),
    ).toBe('0.0.1 · staging · 15fed19');
  });

  it('thiếu môi trường hay commit (máy dev) thì bỏ phần đó', () => {
    expect(versionLabel({ version: '0.0.1', environment: '' })).toBe('0.0.1');
    expect(versionLabel({ version: '0.0.1', commit })).toBe('0.0.1 · 15fed19');
  });

  it('không có số phiên bản thì để trống', () => {
    expect(versionLabel({ environment: 'staging', commit })).toBe('');
  });
});
