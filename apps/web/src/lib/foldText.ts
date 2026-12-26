/** Chữ thường, bỏ dấu tiếng Việt: gõ "nguyen dat" vẫn tìm thấy "Nguyễn Đạt". */
export const foldText = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/đ/g, 'd')
    .trim();
