import { LIVE_NAME_WORDS } from '@/lib/i18n/messages/b-live-names';
import {
  LIVE_NAME_MAX_LENGTH,
  liveNameCandidates,
  randomLiveName,
} from './randomName';

describe('tên ngẫu nhiên khi vào live mở', () => {
  it.each(['vi', 'en'] as const)(
    'mọi tên ghép (%s) không rỗng, không thừa khoảng trắng, tối đa 16 ký tự',
    (locale) => {
      const names = liveNameCandidates(LIVE_NAME_WORDS[locale]);
      expect(names.length).toBeGreaterThan(100);
      for (const name of names) {
        expect(name.trim()).toBe(name);
        expect(name.length).toBeGreaterThan(0);
        expect(name.length).toBeLessThanOrEqual(LIVE_NAME_MAX_LENGTH);
        expect(name.normalize('NFC')).toBe(name);
      }
    },
  );

  it('mỗi từ đều dùng được ít nhất một lần', () => {
    for (const words of Object.values(LIVE_NAME_WORDS)) {
      const names = liveNameCandidates(words);
      for (const word of [...words.nouns, ...words.adjectives])
        expect(
          names.some(
            (name) => name.split(' ').length > 1 && name.includes(word),
          ),
        ).toBe(true);
    }
  });

  it('tiếng Việt danh từ đứng trước, tiếng Anh tính từ đứng trước', () => {
    expect(randomLiveName('vi', '', () => 0)).toBe('Rùa Nhanh Nhẹn');
    expect(randomLiveName('en', '', () => 0)).toBe('Swift Turtle');
  });

  it('lấy từ theo ngôn ngữ giao diện', () => {
    for (let i = 0; i < 50; i++) {
      const vi = randomLiveName('vi');
      const en = randomLiveName('en');
      expect(LIVE_NAME_WORDS.vi.nouns.some((n) => vi.startsWith(`${n} `))).toBe(
        true,
      );
      expect(LIVE_NAME_WORDS.en.nouns.some((n) => en.endsWith(` ${n}`))).toBe(
        true,
      );
    }
  });

  it('bấm lại ra tên khác tên đang có', () => {
    const first = randomLiveName('vi', '', () => 0);
    expect(randomLiveName('vi', first, () => 0)).not.toBe(first);
    expect(randomLiveName('vi', ` ${first} `, () => 0)).not.toBe(first);
  });

  it('random trả về sát 1 vẫn ra tên hợp lệ', () => {
    const name = randomLiveName('en', '', () => 0.999999);
    expect(name.length).toBeGreaterThan(0);
    expect(name.length).toBeLessThanOrEqual(LIVE_NAME_MAX_LENGTH);
  });
});
