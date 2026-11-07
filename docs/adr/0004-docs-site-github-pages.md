# ADR-0004: Site tài liệu bằng Astro Starlight trên GitHub Pages

- Trạng thái: Chấp nhận
- Ngày: 05/11/2026

## Bối cảnh

Tài liệu dự án (BRD, design, kiến trúc…) nằm rải rác trong `docs/` và `DESIGN.md`, chỉ đọc được trên GitHub. Cần một trang tổng hợp, dễ duyệt, có landing page, cập nhật cùng nhịp với code.

Repo là private. GitHub Pages của tài khoản cá nhân luôn **công khai**, kể cả khi repo private.

## Quyết định

- Site là project Nx `apps/docs` (Astro Starlight) ngay trong repo này.
- `docs/` và `DESIGN.md` vẫn là nguồn sự thật; `apps/docs/scripts/sync-docs.mjs` chép sang site lúc build, chỉ đọc các file trong danh sách cho phép.
- Deploy bằng GitHub Actions (`.github/workflows/docs.yml`) khi `main` thay đổi, không dùng nhánh `gh-pages`.
- Sau mỗi lần build, `scripts/check-secrets.mjs` quét `dist/` và chặn deploy nếu có chuỗi giống secret.

## Hệ quả

- Tài liệu và code được review trong cùng PR.
- Mọi nội dung trong `docs/` và `DESIGN.md` sẽ **công khai**. Không ghi secret, thông tin cá nhân hay dữ liệu thật vào đó.
- Chủ sở hữu chấp nhận việc công khai BRD và tài liệu thiết kế (05/11/2026), miễn là không lộ key trong `.env`.

## Phương án đã cân nhắc

- **Repo tài liệu riêng**: tách khỏi PR của code, dễ lệch phiên bản.
- **Cloudflare Pages + Access / Vercel có mật khẩu**: giữ được tài liệu riêng tư, nhưng thêm một dịch vụ phải quản lý; chưa cần ở giai đoạn này.
- **VitePress / Docusaurus**: đều được; Starlight chọn vì có sẵn landing (splash), tìm kiếm offline, giao diện tiếng Việt, và vẫn viết trang tuỳ biến bằng Astro được.
