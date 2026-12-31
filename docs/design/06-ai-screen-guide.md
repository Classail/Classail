# Hướng dẫn cho AI sinh màn hình mới

Dành cho thành viên dùng AI (Claude Code, Codex, Cursor, Antigravity…) để thêm màn hình phát sinh vào `apps/web` mà không lệch giao diện. Nguyên tắc: **AI không vẽ lại giao diện, AI lắp ghép từ bộ thành phần và khung có sẵn.**

## 1. Đưa gì cho AI

Đặt các tệp sau vào ngữ cảnh (hoặc bảo AI tự đọc):

| Tệp                                                   | Để làm gì                                                                      |
| ----------------------------------------------------- | ------------------------------------------------------------------------------ |
| `DESIGN.md`                                           | Màu theo vai trò, chữ, công thức nút/thẻ, trạng thái, giọng văn, nên/không nên |
| `apps/web/README.md`                                  | Cấu trúc thư mục, quy ước, cách tải dữ liệu                                    |
| `docs/design/components.md`                           | Chọn component nào, thuộc tính gì                                              |
| `apps/web/src/routes.ts`                              | Đường dẫn dùng chung (`P.xxx`)                                                 |
| Một màn hình tương tự trong `apps/web/src/screens/**` | Làm mẫu về bố cục và cách viết (xem bảng §4)                                   |
| Đoạn BRD liên quan (mã BR/RB/AC)                      | Quy tắc nghiệp vụ; AI không được thêm tính năng ngoài BRD §5.1                 |

## 2. Prompt mẫu

Thay phần trong ngoặc vuông. Giữ nguyên các dòng ràng buộc.

```text
Thêm màn hình [mã và tên, ví dụ T-13 Chi tiết người học trong lớp] cho apps/web.

Ngữ cảnh: đọc DESIGN.md, docs/design/components.md, apps/web/README.md và
apps/web/src/screens/groups/Groups.tsx (làm mẫu bố cục). Quy tắc nghiệp vụ: [dán BR/RB liên quan].

Yêu cầu:
- Người dùng: [Tài khoản thường | Khách | Quản trị tổ chức]; dùng khung [PageShell | LearnerShell | GuestShell | HostShell | PublicShell | OrgShell].
- Nội dung: [liệt kê khối, bảng, hành động; nút chính là gì].
- Dữ liệu: gọi API qua api() và useApiQuery của @classail/web-core, kiểu lấy từ @classail/contracts; endpoint: [đường dẫn ở docs/backend/rest-api.md]. Không dùng apps/web/src/mock.
- Đủ trạng thái: rỗng, đang tải, lỗi [và mất kết nối | đã khoá | không có quyền nếu áp dụng].
- Đường dẫn: thêm vào routes.ts, đặt màn hình ở screens/[nhóm]/ và gắn route bằng page.tsx trong src/app/ (nhóm (app) nếu cần đăng nhập).

Ràng buộc:
- Chỉ dùng thành phần ở libs/shared/ui (import từ '@classail/ui') và khung ở apps/web/src/shells; không viết hex, không emoji, không thư viện UI mới.
- Chữ trên nút màu là màu mực; nhãn lựa chọn A–D là chữ cái trong viên tròn; không hiện đúng/sai/điểm cho người học trước khi công bố.
- Chữ hiển thị đặt trong defineMessages (tiếng Việt và tiếng Anh), không viết cứng trong màn hình.
- Copy tiếng Việt theo DESIGN.md §8 (câu chủ động, sentence case, không viết hoa toàn bộ).
- Điều hướng (Link, useNavigate, useParams, useSearchParams) import từ '@classail/web-core/router'; mọi tệp màn hình bắt đầu bằng 'use client'.
- Chạy: pnpm nx typecheck @classail/web, pnpm nx lint @classail/web, pnpm nx build @classail/web,
  pnpm nx run @classail/web:check-i18n.
Trả về: danh sách tệp đã thêm/sửa và cách mở màn hình để kiểm tra.
```

## 3. Giải phẫu một màn hình

Mọi màn hình có dữ liệu máy chủ theo cùng một khuôn (rút gọn từ `screens/groups/Groups.tsx`):

```tsx
'use client';

export default function Groups() {
  const me = useMe();
  const t = useT(eGroups); // chữ hai ngôn ngữ, không viết cứng
  const q = useApiQuery(['groups', me?.id], loadGroups, { enabled: !!me });
  const managed = q.data?.managed ?? [];

  return (
    <PageShell
      title={t('title')}
      actions={
        <Button to={P.groupNew} icon={Plus}>
          {t('create')}
        </Button>
      }
    >
      <Gate
        state={q.state}
        retry={q.retry}
        apiError={q.error}
        error={{ title: t('loadFailed') }}
        loading={<SkelCards n={3} />}
      >
        {managed.length === 0 ? (
          <EmptyState
            illustration={<IllNoClasses />}
            title={t('managedEmptyTitle')}
            text={t('managedEmpty')}
          />
        ) : (
          <GroupList items={managed} />
        )}
      </Gate>
    </PageShell>
  );
}
```

- Khoá của `useApiQuery` có id tài khoản, để đổi tài khoản không thấy dữ liệu của người trước.
- Hàm tải (`loadGroups`) đặt trong tệp `data.ts` cạnh màn hình, gọi `api()`.
- Quyền do API quyết định. Web ẩn nút cho gọn, không dựa vào đó để bảo vệ dữ liệu.
- Màn cũ có thể còn chỗ chưa đạt §7. Chép bố cục từ mẫu, còn chữ và component thì đối chiếu §7.

## 4. Chọn khung, mẫu và thành phần

| Loại màn hình                              | Khung                                | Màn hình mẫu                                          |
| ------------------------------------------ | ------------------------------------ | ----------------------------------------------------- |
| Trang của một trong năm tab, biểu mẫu ngắn | `PageShell`                          | `groups/Groups.tsx`, `groups/Group.tsx`               |
| Trang bên trong: chi tiết, soạn thảo       | `PageShell` có `parent` hoặc `crumb` | `teacher/SubjectDetail.tsx`, `teacher/QuizEditor.tsx` |
| Quản trị tổ chức                           | `OrgShell`                           | `admin/Members.tsx`                                   |
| Màn tập trung, không điều hướng            | `LearnerShell`                       | `learner/Attempt.tsx`                                 |
| Khách live, live lớp                       | `GuestShell`                         | `live/Room.tsx`                                       |
| Chiếu cho cả phòng                         | `HostShell` (nền tối)                | `live/HostLive.tsx`                                   |
| Đăng nhập, lỗi, trang đơn                  | `PublicShell`                        | `common/AuthPages.tsx`                                |

Component và cách chọn: [danh mục component](components.md). Icon: `lucide-react` qua `Ic`. Màu: biến CSS (`var(--ink)`, `var(--c-primary)`…) hoặc lớp Tailwind đã ánh xạ (`text-ink`, `bg-c-primary`).

## 5. Trạng thái bắt buộc

Mỗi màn hình có dữ liệu máy chủ có đủ: **rỗng** (lời mời hành động), **đang tải** (skeleton, không spinner toàn trang), **lỗi** (chuyện gì và làm gì tiếp, nút Thử lại). Thêm khi áp dụng: **mất kết nối** (`OfflineBanner`, nút gửi bị khoá), **đã khoá** (hết giờ, đã nộp, đã đóng), **không có quyền** (`Navigate` tới `P.forbidden`, RB-19).

## 6. Đăng ký màn hình

1. Thêm đường dẫn vào `apps/web/src/routes.ts` (hàm khi có tham số, kèm chú thích mã màn hình). URL và tham số truy vấn viết tiếng Anh, chữ thường, nối bằng gạch ngang, ví dụ `/groups/[classId]`, `/learn/join-class?code=`.
2. Tạo tệp trong `apps/web/src/screens/<nhóm>/` (common, groups, teacher, live, learner, admin), dòng đầu là `'use client';`.
3. Gắn route: tạo `apps/web/src/app/(public)/<đường-dẫn>/page.tsx` cho trang công khai hoặc `apps/web/src/app/(app)/<đường-dẫn>/page.tsx` cho trang cần đăng nhập (nhóm `(app)` đã bọc `RequireAuth`). Màn của tài khoản thường đặt dưới `groups/`, `quizzes/`, `activities/`, `teacher/`, `learn/` (layout bọc `RequireRegularAccount`, tài khoản Quản trị không mở được); màn của Quản trị ở `org/members`, `org/invite` (`RequireOrgAdmin`). Màn quản trị nền tảng không đặt ở web mà ở `apps/admin/src/app/(admin)/platform/` (`apps/admin/README.md`); tham số động đặt tên đúng như màn hình đọc, ví dụ `[classId]`. `page.tsx` chỉ import và render màn hình, ví dụ `import Groups from '@/screens/groups/Groups'; export default function Page() { return <Groups />; }`.
4. Thêm tên trang vào `ROUTE_TITLES` (`lib/pageTitle.ts`) và `messages/page-titles.ts`; trang không công khai thêm đầu địa chỉ vào `PRIVATE_PATHS` (`lib/siteMetadata.ts`). Test báo đỏ nếu thiếu.
5. Liên kết từ màn hình khác dùng `P.xxx`, không viết chuỗi cứng.
6. Điều hướng và tham số dùng `@classail/web-core/router` (`Link to=…`, `useNavigate`, `useParams`, `useSearchParams`, `Navigate`), không import trực tiếp `next/navigation`: tệp này là bộ chuyển giữa API quen thuộc và Next.js App Router.
7. Mọi tệp màn hình, thành phần dùng hook phải có dòng đầu `'use client';`.

## 7. Danh sách kiểm tra chống lệch giao diện

- [ ] Chỉ dùng thành phần ở `ui/` và khung ở `shells/`; không có hex, `style` màu cứng, emoji, gradient, bóng mờ.
- [ ] Nút chính một cái mỗi màn, là nút nổi; nút khác phẳng; nút chính ở góc dưới phải (desktop) hoặc đáy trải rộng (mobile).
- [ ] Lựa chọn A–D dùng `Choice`: chữ cái trong viên tròn, cách nhau 20px; không nhân vật ở màn đang trả lời; không đúng/sai/điểm trước công bố.
- [ ] Trạng thái bằng nhãn chữ đúng thuật ngữ (`StatusBadge`), lỗi có chữ và icon, không chỉ màu.
- [ ] Thuật ngữ: Quiz, Phiên trực tiếp, Bài được giao, Lớp, Lượt làm, Người tham gia, Người học; không "người chơi", "học viên", "học sinh"; không mã BRD trong chữ hiển thị.
- [ ] Sentence case, không viết hoa toàn bộ, không "→" sau chữ nút, không dấu "·" nối chuỗi meta trong nội dung người dùng đọc.
- [ ] Đủ rỗng, đang tải, lỗi (và mất kết nối, đã khoá, không có quyền nếu áp dụng).
- [ ] Mobile 360 và desktop 1280 (Teacher từ 1024); vùng chạm ≥ 44px; thao tác được bằng bàn phím; focus ring thấy rõ.
- [ ] Không tính năng ngoài BRD §5.1; có chú thích mã BR/RB trong mô tả PR.
- [ ] `pnpm nx typecheck @classail/web`, `lint`, `build` đều qua.

## 8. Sau khi có màn hình mới

Làm tiếp bước 6 và 7 của quy trình "Thêm một màn hình" ở [README](README.md). Component mới hay đổi thuộc tính thì cập nhật [danh mục component](components.md) trong cùng PR.
