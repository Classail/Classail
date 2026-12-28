import { defineMessages } from '@classail/web-core/i18n';

/** Mở ảnh người dùng chọn trước khi tải lên: ảnh đại diện (RB-151), ảnh bìa quiz (RB-101). */
export const photo = defineMessages(
  {
    opening: 'Đang mở ảnh…',
    tooBig:
      'Ảnh này nặng {size} MB, quá mức {max} MB. Chọn ảnh khác, hoặc giảm dung lượng rồi tải lại.',
    wrongImage:
      'Classail chưa nhận ảnh {kind}. Chọn ảnh JPEG, PNG, WebP hoặc HEIC.',
    wrongFile: 'Tệp này không phải ảnh. Chọn ảnh JPEG, PNG, WebP hoặc HEIC.',
    unreadable: 'Không đọc được ảnh này, có thể tệp bị hỏng. Chọn ảnh khác.',
    decoderFailed:
      'Chưa tải được phần đọc ảnh HEIC. Kiểm tra mạng rồi chọn lại ảnh.',
  },
  {
    opening: 'Opening photo…',
    tooBig:
      'This photo is {size} MB, over the {max} MB limit. Choose another photo, or make it smaller and upload it again.',
    wrongImage:
      "Classail doesn't accept {kind} images yet. Choose a JPEG, PNG, WebP or HEIC image.",
    wrongFile:
      "This file isn't an image. Choose a JPEG, PNG, WebP or HEIC image.",
    unreadable:
      "Couldn't read this image. The file may be damaged. Choose another one.",
    decoderFailed:
      "Couldn't load the HEIC reader. Check your connection and choose the photo again.",
  },
);
