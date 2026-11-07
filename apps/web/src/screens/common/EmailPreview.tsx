'use client';

import { useParams } from '@/lib/router';
import { Button } from '../../ui';
import { LogoMark } from '../../shells';
import { P } from '../../routes';
import { NotFoundPage } from './StatusPages';

type Mail = {
  tag: string;
  to: string;
  subject: string;
  title: string;
  body: string[];
  cta: string;
  href: string;
  note: string;
};

/** Hạn liên kết (chủ dự án chốt 04/11/2026): mời 7 ngày, kích hoạt 7 ngày, xác minh 24 giờ, đặt lại 30 phút. */
const MAILS: Record<string, Mail> = {
  invitation: {
    tag: 'Mời vào tổ chức, email đã có tài khoản',
    to: 'minh.tran@hcmus.edu.vn',
    subject:
      'Trung tâm Tin học, Trường ĐH Khoa học Tự nhiên mời bạn vào Aquora',
    title: 'Bạn được mời vào Trung tâm Tin học, Trường ĐH Khoa học Tự nhiên',
    body: [
      'Lương Hải Yến đã mời bạn tham gia tổ chức với vai trò Giảng viên.',
      'Chấp nhận hoặc từ chối trong Aquora. Lời mời hết hạn sau 7 ngày.',
    ],
    cta: 'Xem lời mời',
    href: P.invitation('mem_sm_minh'),
    note: 'Bạn cũng thấy lời mời này ở mục Thông báo trong ứng dụng.',
  },
  activation: {
    tag: 'Mời và kích hoạt, email chưa có tài khoản',
    to: 'khanh.hg@csc.hcmus.edu.vn',
    subject: 'Kích hoạt tài khoản Aquora của bạn',
    title: 'Tài khoản Aquora của bạn đã sẵn sàng',
    body: [
      'Trung tâm Tin học, Trường ĐH Khoa học Tự nhiên đã tạo tài khoản cho bạn. Kích hoạt để đặt tên hiển thị và mật khẩu, rồi chấp nhận hoặc từ chối lời mời.',
      'Liên kết kích hoạt có hiệu lực 7 ngày.',
    ],
    cta: 'Kích hoạt tài khoản',
    href: P.activate('tk_khanh'),
    note: 'Hết hạn thì nhờ quản trị viên gửi lại lời mời.',
  },
  verify: {
    tag: 'Xác minh email khi đăng ký',
    to: 'ban@truong.edu.vn',
    subject: 'Xác minh email Aquora',
    title: 'Xác minh địa chỉ email của bạn',
    body: [
      'Bấm nút dưới đây để hoàn tất đăng ký. Bạn cần xác minh trước khi soạn quiz hoặc làm bài.',
    ],
    cta: 'Xác minh email',
    href: P.verifyEmail('ban@truong.edu.vn'),
    note: 'Liên kết có hiệu lực 24 giờ. Hết hạn thì yêu cầu gửi lại ở màn Xác minh email.',
  },
  reset: {
    tag: 'Khôi phục mật khẩu',
    to: 'ha.nt@hcmus.edu.vn',
    subject: 'Đặt lại mật khẩu Aquora',
    title: 'Đặt lại mật khẩu',
    body: [
      'Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản này. Bấm nút dưới đây để chọn mật khẩu mới.',
    ],
    cta: 'Đặt lại mật khẩu',
    href: P.reset,
    note: 'Nếu bạn không yêu cầu, hãy bỏ qua email này; mật khẩu hiện tại giữ nguyên. Liên kết có hiệu lực 30 phút.',
  },
};

/** E-01..E-04 Xem trước email hệ thống (khung 640). Bản demo không gửi email thật. */
export function EmailPreviewPage() {
  const { id = '' } = useParams();
  const m = MAILS[id];
  if (!m) return <NotFoundPage />;
  return (
    <div
      className="aq"
      style={{
        minHeight: '100vh',
        background: '#F3EFFA',
        backgroundImage: 'radial-gradient(#E6E3F0 2px, transparent 2px)',
        backgroundSize: '26px 26px',
        padding: '32px 16px',
        display: 'flex',
        justifyContent: 'center',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 640,
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
            padding: '0 4px 16px',
          }}
        >
          <span className="cap muted">Email · {m.tag}</span>
          <span className="sm">
            <span className="muted">Đến:</span> {m.to}
          </span>
          <span className="sm">
            <span className="muted">Tiêu đề:</span>{' '}
            <span className="md">{m.subject}</span>
          </span>
        </div>
        <div
          className="card"
          style={{
            padding: 32,
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <LogoMark />
            <span className="h3" style={{ fontSize: 22 }}>
              Aquora
            </span>
          </div>
          <h1 className="h2">{m.title}</h1>
          {m.body.map((t) => (
            <p key={t}>{t}</p>
          ))}
          <div style={{ padding: '4px 0' }}>
            <Button to={m.href}>{m.cta}</Button>
          </div>
          <p className="sm muted">{m.note}</p>
        </div>
        <p
          className="cap muted"
          style={{ padding: '16px 4px 0', textAlign: 'center' }}
        >
          Aquora · Quiz cho lớp học. Bạn nhận email này vì địa chỉ của bạn được
          dùng ở Aquora. Nếu không phải bạn, hãy bỏ qua email.
        </p>
        <p
          className="cap muted"
          style={{ padding: '8px 4px 0', textAlign: 'center' }}
        >
          Đây là bản xem trước trong demo; ứng dụng chưa gửi email thật.
        </p>
      </div>
    </div>
  );
}
