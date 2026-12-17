import { defineMessages } from '@classail/web-core/i18n';

/** Nút âm thanh của quiz live (SCRUM-344): màn chiếu của giảng viên và máy người học. */
export const bLiveSound = defineMessages(
  {
    toggle: 'Âm thanh',
    on: 'Âm thanh đang bật. Bấm để tắt.',
    off: 'Âm thanh đang tắt. Bấm để bật.',
    volume: 'Âm lượng',
    unlock: 'Bật âm thanh',
    unlockHint: 'Trình duyệt chờ bạn bấm trước khi phát tiếng.',
  },
  {
    toggle: 'Sound',
    on: 'Sound is on. Click to turn it off.',
    off: 'Sound is off. Click to turn it on.',
    volume: 'Volume',
    unlock: 'Turn on sound',
    unlockHint: 'The browser waits for a click before playing sound.',
  },
);
