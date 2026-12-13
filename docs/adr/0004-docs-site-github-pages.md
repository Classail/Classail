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

## Cập nhật 13/12/2026 (SCRUM-355)

- Repo đã chuyển sang Public (11/12/2026), nên phút GitHub Actions cho workflow `Docs` không còn bị giới hạn; workflow vẫn chỉ chạy khi `docs/`, `DESIGN.md`, `README.md`, `apps/api/README.md`, `apps/admin/README.md`, `apps/docs/` hoặc chính tệp workflow đổi.
- Landing và giao diện site theo `DESIGN.md` v3.0 "Biển": bảng xanh biển ở cả Sáng và Tối, logo thuyền gấp phẳng, dải sóng cung tròn (`apps/docs/src/components/Hero.astro`). Chữ thân bài 16 / 28, cột chữ khoảng 65–70 ký tự (`--aq-measure` trong `apps/docs/src/styles/custom.css`); bảng, khối mã và sơ đồ rộng hết cột nội dung.
- Tài liệu chia thành tám mục, theo yêu cầu chủ dự án không gom vào một sidebar dài: Bắt đầu, Nghiệp vụ, System Design, Architecture, Kiểm thử, Vận hành, Giao diện, Mobile. Mỗi nhóm cấp 1 của `sidebar` trong `apps/docs/astro.config.mjs` là một mục trên thanh mục ở đầu trang (`src/components/Header.astro`); `src/routeData.ts` (route middleware của Starlight) chỉ giữ sidebar của mục chứa trang đang đọc, và nút Trang trước / Trang sau không nhảy sang mục khác.
- Site có thêm `apps/api/README.md`, `apps/admin/README.md` (mục Architecture) và `docs/mobile.md` (mục Mobile), khai báo ở `ROUTES` của `apps/docs/scripts/sync-docs.mjs`; hướng dẫn dùng app giảng viên chuyển từ Vận hành sang Mobile bằng `OVERRIDES`.
- Giữ Starlight thay vì chuyển sang VitePress hay Jekyll: site đã chạy ổn từ 05/11, đã có tìm kiếm, sơ đồ Mermaid và bước quét secret; đổi công cụ chỉ đổi giao diện mà tốn công viết lại script đồng bộ.
