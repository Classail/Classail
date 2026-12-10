# Nguồn gốc

Skill `impeccable` được sao chép nguyên văn từ repo [pbakaus/impeccable](https://github.com/pbakaus/impeccable)
(thư mục `.agents/skills/impeccable`), commit `c29671555913125836585775f5a4da2808bbb426` (09/12/2026),
phiên bản skill 4.13.1, engine 0.1.35. Giấy phép Apache-2.0, xem `LICENSE.txt`. Ngoài tệp này và
`LICENSE.txt`, không tệp nào bị sửa.

Chỉ chép thư mục skill. Không chạy trình cài (`npx impeccable install`) và không chép `hooks.json`
của repo gốc, vì trình cài ghi hook chạy sau mỗi lần sửa tệp vào cấu hình của từng công cụ.

Lần đầu một agent chạy `scripts/impeccable`, launcher tải engine của đúng phiên bản trên từ
GitHub Releases của repo gốc về `~/.impeccable/bin/` và chỉ chạy khi mã SHA-256 khớp
`scripts/engine-checksums.txt`. Không tải được thì skill tự đọc `DESIGN.md` thay cho engine.

Cập nhật: chép đè cả thư mục `.agents/skills/impeccable` từ repo gốc (giữ lại `NOTICE.md` này,
sửa commit và phiên bản ở trên), chép lại `LICENSE`, rồi chạy `pnpm agents:link`.

## Thông báo bên thứ ba (trích nguyên văn từ NOTICE.md của repo gốc, phần thuộc thư mục skill)

> ## Platform Design Skills
>
> The `skill/reference/ios.md` and `skill/reference/android.md` platform reference files are distilled from ehmo's `platform-design-skills` (Apple Human Interface Guidelines and Material Design 3 rules), rewritten in Impeccable's voice.
>
> **Original work:** https://github.com/ehmo/platform-design-skills
> **Original license:** MIT
> **Author:** ehmo

Trong bản chép này hai tệp đó nằm ở `reference/ios.md` và `reference/android.md`.
