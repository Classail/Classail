# Hướng dẫn cho AI sinh màn hình mới

Dành cho thành viên dùng AI (Claude Code, Codex, Cursor, Antigravity…) để thêm màn hình phát sinh vào `apps/web` mà không lệch giao diện. Frontend do một người sở hữu; tài liệu này giúp người khác đóng góp màn hình mà người đó chỉ cần review. Nguyên tắc: **AI không vẽ lại giao diện, AI lắp ghép từ bộ thành phần và khung có sẵn.**

## 1. Đưa gì cho AI

Đặt các tệp sau vào ngữ cảnh (hoặc bảo AI tự đọc):

| Tệp                                                   | Để làm gì                                                                      |
| ----------------------------------------------------- | ------------------------------------------------------------------------------ |
| `DESIGN.md`                                           | Màu theo vai trò, chữ, công thức nút/thẻ, trạng thái, giọng văn, nên/không nên |
| `apps/web/README.md`                                  | Cấu trúc thư mục, quy ước, cách mock hoạt động                                 |
| `docs/design/02-mvp-design-restructure.md` §4, §5     | Bản đồ màn hình và ma trận trạng thái bắt buộc                                 |
| `apps/web/src/routes.ts`                              | Đường dẫn dùng chung (`P.xxx`)                                                 |
| Một màn hình tương tự trong `apps/web/src/screens/**` | Làm mẫu về bố cục và cách viết (xem bảng §4)                                   |
| Đoạn BRD liên quan (mã BR/RB/AC)                      | Quy tắc nghiệp vụ; AI không được thêm tính năng ngoài BRD §5.1                 |

## 2. Prompt mẫu

Thay phần trong ngoặc vuông. Giữ nguyên các dòng ràng buộc.

```text
Thêm màn hình [mã và tên, ví dụ T-13 Chi tiết người học trong lớp] cho apps/web.

Ngữ cảnh: đọc DESIGN.md, apps/web/README.md và apps/web/src/screens/teacher/Classes.tsx
(làm mẫu bố cục). Quy tắc nghiệp vụ: [dán BR/RB liên quan].

Yêu cầu:
- Vai trò: [Giáo viên | Người học | Khách | Quản trị tổ chức]; dùng khung [TeacherShell | LearnerShell | GuestShell | HostShell | PublicShell].
- Nội dung: [liệt kê khối, bảng, hành động; nút chính là gì].
- Dữ liệu: dùng store ở apps/web/src/mock/store.ts; nếu thiếu thì thêm hành động nhỏ vào store và dữ liệu vào seed.ts.
- Đủ trạng thái: rỗng, đang tải, lỗi [và mất kết nối | đã khoá | không có quyền nếu áp dụng].
- Đường dẫn: thêm vào routes.ts, đặt màn hình ở screens/[nhóm]/ và gắn route bằng page.tsx trong src/app/ (nhóm (app) nếu cần đăng nhập).

Ràng buộc:
- Chỉ dùng thành phần ở libs/shared/ui (import từ '@classail/ui') và khung ở apps/web/src/shells; không viết hex, không emoji, không thư viện UI mới.
- Chữ trên nút màu là màu mực; nhãn lựa chọn A–D là chữ cái trong viên tròn; không hiện đúng/sai/điểm cho người học trước khi công bố.
- Copy tiếng Việt theo DESIGN.md §8 (câu chủ động, sentence case, không viết hoa toàn bộ).
- Điều hướng (Link, useNavigate, useParams, useSearchParams) import từ '@classail/web-core/router'; mọi tệp màn hình bắt đầu bằng 'use client'.
- Chạy: pnpm nx typecheck @classail/web, pnpm nx lint @classail/web, pnpm nx build @classail/web.
Trả về: danh sách tệp đã thêm/sửa và cách mở màn hình để kiểm tra.
```

## 3. Giải phẫu một màn hình

Mọi màn hình có dữ liệu máy chủ theo cùng một khuôn (rút gọn từ `screens/teacher/Classes.tsx`):

```tsx
export default function Classes() {
  const me = useMe();
  const classes = useStore((s) => s.classes); // chọn dữ liệu GỐC từ store
  const mine = useMemo(
    () => classes.filter((c) => c.ownerId === me?.id),
    [classes, me],
  );
  const q = useMockQuery(mine, { isEmpty: (d) => d.length === 0 }); // mô phỏng tải/lỗi/rỗng

  return (
    <TeacherShell
      active="Lớp"
      title="Lớp"
      actions={<Button icon={Plus}>Tạo lớp</Button>}
    >
      <Gate
        state={q.state}
        retry={q.retry}
        loading={<SkelCards n={3} />}
        error={{ title: 'Không tải được danh sách lớp' }}
        empty={
          <Card>
            <EmptyState
              icon={Users}
              title="Chưa có lớp nào"
              text="Tạo lớp để có mã tham gia…"
            />
          </Card>
        }
      >
        {/* nội dung khi có dữ liệu */}
      </Gate>
    </TeacherShell>
  );
}
```

Quy tắc cho store (zustand v5): **không** viết bộ chọn trả về mảng/đối tượng mới như `useStore((s) => s.x.filter(...))`; chọn `s.x` rồi lọc bằng `useMemo` ở component. Làm sai sẽ gặp lỗi "getSnapshot should be cached" và trang trắng.

Màn hình mẫu dựng trước khi có §7, nên có thể còn chỗ chưa đạt (ví dụ T-12 ghi nhãn "Người học · 28" có dấu "·"). Chép bố cục từ mẫu, nhưng chữ và thành phần thì đối chiếu §7, không chép nguyên.

## 4. Chọn khung, mẫu và thành phần

| Loại màn hình                                | Khung                              | Màn hình mẫu                                 |
| -------------------------------------------- | ---------------------------------- | -------------------------------------------- |
| Trang của một trong năm tab, biểu mẫu ngắn   | `PageShell`                        | `groups/Groups.tsx`, `groups/GroupNew.tsx`   |
| Chi tiết của giáo viên (khung cũ)            | `TeacherShell` (`active` đúng mục) | `teacher/ClassDetail.tsx`                    |
| Form dài, soạn thảo                          | `TeacherShell`                     | `teacher/QuizEditor.tsx`                     |
| Quản trị tổ chức                             | `TeacherShell role="admin"`        | `admin/Members.tsx`                          |
| Màn học bên trong (mobile 360, có thanh bên) | `LearnerShell`                     | `learner/History.tsx`, `learner/Attempt.tsx` |
| Khách live, live lớp                         | `GuestShell`                       | `live/Room.tsx`                              |
| Chiếu cho cả phòng                           | `HostShell` (nền tối)              | `live/HostLive.tsx`                          |
| Đăng nhập, lỗi, trang đơn                    | `PublicShell`                      | `common/AuthPages.tsx`                       |

Thành phần ở `libs/shared/ui` (import từ `@classail/ui`): `Button` (primary, secondary, ghost, danger, success, purple, info; `size` sm/md/lg; `icon`; `to`), `TextField`, `TextArea`, `SelectField`, `Radio`, `Switch`, `StatusBadge`, `RoleBadge`, `Notice`, `OfflineBanner`, `SaveIndicator`, `EmptyState`, `ErrorState`, `Skel*`, `Card`, `Stat`, `Tabs`, `Chip`, `ProgressBar`, `Dialog`, `Choice` (A–D), `HostChoice`, `QrCard`, `Avatar`/`AvatarFace`, `toast`. Icon: `lucide-react` qua `Ic`. Màu: biến CSS (`var(--ink)`, `var(--c-primary)`…) hoặc lớp Tailwind đã ánh xạ (`text-ink`, `bg-c-primary`).

## 5. Trạng thái bắt buộc

Mỗi màn hình có dữ liệu máy chủ có đủ: **rỗng** (lời mời hành động), **đang tải** (skeleton, không spinner toàn trang), **lỗi** (chuyện gì và làm gì tiếp, nút Thử lại). Thêm khi áp dụng: **mất kết nối** (`useDemo().offline` + `OfflineBanner`, nút gửi bị khoá), **đã khoá** (hết giờ, đã nộp, đã đóng), **không có quyền** (`Navigate` tới `P.forbidden`, RB-19). Bảng **Demo** ở góc phải dưới của app ép các trạng thái này để kiểm tra từng màn.

## 6. Đăng ký màn hình

1. Thêm đường dẫn vào `apps/web/src/routes.ts` (hàm khi có tham số, kèm chú thích mã màn hình). URL và tham số truy vấn viết tiếng Anh, chữ thường, nối bằng gạch ngang, ví dụ `/teacher/classes/[classId]`, `/learn/join-class?code=`.
2. Tạo tệp trong `apps/web/src/screens/<nhóm>/` (common, groups, teacher, live, learner, admin), dòng đầu là `'use client';`.
3. Gắn route: tạo `apps/web/src/app/(public)/<đường-dẫn>/page.tsx` cho trang công khai hoặc `apps/web/src/app/(app)/<đường-dẫn>/page.tsx` cho trang cần đăng nhập (nhóm `(app)` đã bọc `RequireAuth`). Màn của một giao diện đặt dưới thư mục giao diện đó để được `RequireMode` chặn đúng: `teacher/` (Giáo viên), `learn/` (Người học), `org/members`, `org/invite` (Quản trị; tài khoản Quản trị không mở được màn Giáo viên hay Người học). Màn quản trị nền tảng không đặt ở web mà ở `apps/admin/src/app/(admin)/platform/` (`apps/admin/README.md`); tham số động đặt tên đúng như màn hình đọc, ví dụ `[classId]`. `page.tsx` chỉ import và render màn hình, ví dụ `import Groups from '@/screens/groups/Groups'; export default function Page() { return <Groups />; }`.
4. Dữ liệu thiếu thì thêm vào `mock/types.ts`, `mock/seed.ts`, `mock/store.ts` (hành động nhỏ, có tên động từ). Quy tắc nghiệp vụ nằm trong hành động của store, không rải trong giao diện: khi có API NestJS, thân hành động đó được thay bằng lời gọi `fetch`.
5. Liên kết từ màn hình khác dùng `P.xxx`, không viết chuỗi cứng.
6. Điều hướng và tham số dùng `@classail/web-core/router` (`Link to=…`, `useNavigate`, `useParams`, `useSearchParams`, `Navigate`), không import trực tiếp `next/navigation`: tệp này là bộ chuyển giữa API quen thuộc và Next.js App Router.
7. Mọi tệp màn hình, thành phần dùng hook phải có dòng đầu `'use client';`.

## 7. Danh sách kiểm tra chống lệch giao diện

- [ ] Chỉ dùng thành phần ở `ui/` và khung ở `shells/`; không có hex, `style` màu cứng, emoji, gradient, bóng mờ.
- [ ] Nút chính một cái mỗi màn, theo màu vai trò; chữ trên nút màu là mực; nút chính ở góc dưới phải (desktop) hoặc đáy trải rộng (mobile).
- [ ] Lựa chọn A–D dùng `Choice`: chữ cái trong viên tròn, cách nhau 20px; không nhân vật ở màn đang trả lời; không đúng/sai/điểm trước công bố.
- [ ] Trạng thái bằng nhãn chữ đúng thuật ngữ (`StatusBadge`), lỗi có chữ và icon, không chỉ màu.
- [ ] Thuật ngữ: Quiz, Phiên trực tiếp, Bài được giao, Lớp, Lượt làm, Người tham gia, Người học; không "người chơi", "học viên", "học sinh"; không mã BRD trong chữ hiển thị.
- [ ] Sentence case, không viết hoa toàn bộ, không "→" sau chữ nút, không dấu "·" nối chuỗi meta trong nội dung người dùng đọc.
- [ ] Đủ rỗng, đang tải, lỗi (và mất kết nối, đã khoá, không có quyền nếu áp dụng).
- [ ] Mobile 360 và desktop 1280 (Teacher từ 1024); vùng chạm ≥ 44px; thao tác được bằng bàn phím; focus ring thấy rõ.
- [ ] Không tính năng ngoài BRD §5.1; có chú thích mã BR/RB trong mô tả PR.
- [ ] `pnpm nx typecheck @classail/web`, `lint`, `build` đều qua.

## 8. Sau khi có màn hình mới

Làm tiếp theo quy trình "Thêm một màn hình mới" ở [`docs/design/README.md`](README.md): thêm artboard lên canvas, cập nhật số liệu ở `DESIGN.md`, `02` và `05`, mở PR có ảnh 360px và 1280px để chủ sản phẩm hoặc người phụ trách design review theo §7.

## 9. Kết quả dùng thử

Không bắt buộc: ngày 10/11/2026 chủ sản phẩm bỏ tiêu chí hai thành viên thử, gói hướng dẫn được coi là xong khi có `DESIGN.md` §10 và tài liệu này. Bảng dưới để ghi lần thử khi có, giúp phát hiện chỗ gói còn thiếu. Một kết quả tốt là đạt §7 với **không quá 3 chỗ sửa tay**.

Cách thử:

1. Chủ dự án chọn một màn hình chưa có trong `02` §4 nhưng nằm trong BRD §5.1, viết yêu cầu một đoạn (mục đích, dữ liệu, trạng thái cần có) và gửi giống hệt cho hai người.
2. Mỗi người làm riêng trên nhánh của mình: đưa ngữ cảnh theo §1, dùng prompt §2, không xem kết quả của người kia.
3. Đếm **chỗ sửa tay**: mỗi lần tự sửa code AI sinh ra để đạt một mục của §7 tính là một chỗ (đổi thành phần, sửa thuật ngữ, thêm trạng thái thiếu, bỏ màu cứng…). Lần nhờ AI sửa tiếp bằng prompt không tính.
4. Người review chấm từng mục §7 trên bản cuối, chụp 360px và 1280px.
5. Mục nào hay bị sửa tay thì bổ sung vào §1, §2 hoặc §7, rồi ghi ở cột cuối.

Yêu cầu màn hình dùng để thử (chủ dự án chọn ngày 10/11/2026):

> **T-13 Chi tiết người học trong lớp** (Giáo viên, `TeacherShell`). Mở từ tên người học trong roster của T-12. Hiện: tên, lớp, ngày vào lớp; số liệu tổng (bài được giao, lượt đã chốt, độ chính xác trung bình của các bài đã đóng, số phiên trực tiếp đã tham gia); bảng bài được giao cho người này (trạng thái bài, trạng thái lượt làm, điểm và độ chính xác chỉ khi bài đã đóng, RB-16); bảng phiên trực tiếp của lớp (đã tham gia hay không, điểm khi phiên đã kết thúc). Đủ trạng thái rỗng, đang tải, lỗi, không có quyền (không phải chủ lớp hoặc người không thuộc lớp, RB-19). Dữ liệu lấy từ store, không thêm hành động mới. Căn cứ: BR-CLS-02, BR-06.

| Ngày       | Người thử                         | Công cụ AI                        | Số lần nhờ AI sửa | Chỗ sửa tay (số, liệt kê)                                                                                  | Mục §7 chưa đạt | PR hoặc nhánh                                                                            | Đạt (≤ 3 chỗ, đủ §7) | Đã bổ sung vào gói                                                       |
| ---------- | --------------------------------- | --------------------------------- | ----------------- | ---------------------------------------------------------------------------------------------------------- | --------------- | ---------------------------------------------------------------------------------------- | -------------------- | ------------------------------------------------------------------------ |
| 10/11/2026 | Claude Code (agent AI, lần thử 1) | Claude Opus 5.5 trong Claude Code | 0                 | 2: hai nhãn số đếm dùng dấu "·" ("Bài được giao · 4") theo mẫu T-12, sai §7; đổi thành "Bài được giao (4)" | Không           | Nhánh `docs/SCRUM-1-SCRUM-73-SCRUM-98-chot-tai-lieu`, `screens/teacher/ClassLearner.tsx` | Đạt (2 chỗ, đủ §7)   | §3 thêm lưu ý: màn mẫu có thể chưa đạt §7, đối chiếu §7 thay vì chép mẫu |
|            |                                   |                                   |                   |                                                                                                            |                 |                                                                                          |                      |                                                                          |
