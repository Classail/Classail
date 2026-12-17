import type { Locale } from '@classail/web-core/i18n';
import {
  LIVE_NAME_WORDS,
  type LiveNameWords,
} from '@/lib/i18n/messages/b-live-names';

/** Tên hiển thị trong live dài tối đa 16 ký tự (RB-40); máy chủ vẫn kiểm tra và đánh số tên trùng. */
export const LIVE_NAME_MAX_LENGTH = 16;

/** Mọi tên ghép được từ một bộ từ mà vừa giới hạn độ dài, theo thứ tự từ của ngôn ngữ. */
export function liveNameCandidates(words: LiveNameWords): string[] {
  const names: string[] = [];
  for (const noun of words.nouns)
    for (const adjective of words.adjectives) {
      const name = words.nounFirst
        ? `${noun} ${adjective}`
        : `${adjective} ${noun}`;
      if (name.length <= LIVE_NAME_MAX_LENGTH) names.push(name);
    }
  return names;
}

/**
 * Tên ngẫu nhiên an toàn cho khách vào live mở (nút "Tên ngẫu nhiên" ở JoinRoom). Theo ngôn ngữ giao diện, khác tên
 * `previous` (bấm lại thì ra tên khác). `random` truyền vào để test cố định kết quả.
 */
export function randomLiveName(
  locale: Locale,
  previous = '',
  random: () => number = Math.random,
): string {
  const words = LIVE_NAME_WORDS[locale] ?? LIVE_NAME_WORDS.vi;
  const all = liveNameCandidates(words);
  const pool = all.filter((name) => name !== previous.trim());
  const list = pool.length ? pool : all;
  const index = Math.min(Math.floor(random() * list.length), list.length - 1);
  return list[Math.max(0, index)];
}
