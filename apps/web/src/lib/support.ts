/** Email hỗ trợ (F24): đặt NEXT_PUBLIC_SUPPORT_EMAIL ở môi trường release; để trống thì không hiện địa chỉ. */
export const SUPPORT_EMAIL =
  process.env.NEXT_PUBLIC_SUPPORT_EMAIL?.trim() ?? '';

/** Mở ứng dụng thư với tiêu đề và nội dung soạn sẵn; người dùng tự xem lại rồi gửi. */
export const supportMailto = (subject: string, body: string) =>
  `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
