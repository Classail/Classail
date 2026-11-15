'use client';

import { useState } from 'react';
import type { AttemptView } from '@aquora/contracts';
import { Navigate, useNavigate, useParams } from '@/lib/router';
import { Button, ErrorState, Notice, Skel, StatusBadge, toast } from '../../ui';
import { LearnerShell } from '../../shells';
import { useApiQuery } from '../../lib/query';
import { api, errorMessage, isApiError } from '../../lib/api';
import { useMe } from '../../lib/session';
import { P } from '../../routes';
import { findMyAssignment } from './data';

/**
 * S-03 Trước khi làm: Bắt đầu / Tiếp tục; không có quyền khi không thuộc danh sách được giao (RB-19, RB-22).
 * Thông tin bài lấy từ GET /me/assignments (GET /assignments/{id} chỉ dành cho người giao bài). Bài giao bằng link
 * chưa bắt đầu chưa có trong danh sách: chỉ biết được bài khi bấm Bắt đầu (POST /assignments/{id}/attempts).
 */
export function Intro() {
  const { aid = '' } = useParams();
  const me = useMe();
  const nav = useNavigate();
  const q = useApiQuery(
    ['my-assignment', aid, me?.id],
    () => findMyAssignment(aid),
    { enabled: !!me && !!aid },
  );
  const [starting, setStarting] = useState(false);
  /** Kết quả bấm Bắt đầu khi bài không có trong danh sách của tôi. */
  const [blocked, setBlocked] = useState<null | 'not-recipient' | 'not-found'>(
    null,
  );
  const asg = q.data;

  const home = (
    <Button to={P.learnerHome} variant="secondary" full>
      Về trang chính
    </Button>
  );
  const shell = (children: React.ReactNode, footer?: React.ReactNode) => (
    <LearnerShell
      title={asg?.title ?? 'Bài được giao'}
      tabs={false}
      noBell
      footer={footer}
    >
      {children}
    </LearnerShell>
  );

  if (q.state === 'loading')
    return shell(
      <>
        {[0, 1].map((i) => (
          <div
            key={i}
            className="card"
            style={{
              padding: 16,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <Skel w={170} />
            <Skel w="90%" />
            <Skel w="45%" />
          </div>
        ))}
      </>,
    );
  // GET /me/assignments trả 403 khi tài khoản không phải Người học trong tổ chức nào (RB-46).
  if (q.state === 'error' && q.error?.status === 403)
    return <Navigate to={P.forbiddenOrg} replace />;
  if (q.state === 'error')
    return shell(
      <ErrorState
        title="Không mở được bài"
        text="Chưa lấy được thông tin bài và lượt của bạn. Thử lại; tiến độ đã lưu không bị mất."
        onRetry={q.retry}
      />,
      home,
    );

  if (blocked === 'not-found')
    return shell(
      <ErrorState
        title="Không tìm thấy bài"
        text="Bài này không còn hoặc đường dẫn chưa đúng. Về Trang chính để chọn bài khác."
      />,
      home,
    );

  const n = asg?.questionCount;
  const head = (
    <div
      className="card"
      style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 8 }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          gap: 8,
          alignItems: 'flex-start',
        }}
      >
        <h1 className="h3">{asg?.title ?? 'Bài được giao'}</h1>
        {asg && (
          <StatusBadge
            kind={asg.status === 'OPEN' ? 'assign-open' : 'assign-closed'}
          />
        )}
      </div>
      <p className="sm muted">{asg?.className ?? 'Giao qua link'}</p>
      <div
        className="sm"
        style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 16px' }}
      >
        {n !== undefined && (
          <span>
            <span className="md num">{n}</span> câu
          </span>
        )}
        <span>
          <span className="md">4</span> lựa chọn / câu
        </span>
        <span>Không giới hạn giờ</span>
      </div>
    </div>
  );

  if (blocked === 'not-recipient')
    return shell(
      <>
        {head}
        <Notice tone="warning" title="Bài này được giao cho lớp khác">
          Bạn không trong danh sách {asg?.className ?? 'được giao'} lúc giao
          bài. Hỏi giáo viên để được thêm vào lớp.
        </Notice>
      </>,
      <Button to={P.learnerHome} full>
        Về trang chính
      </Button>,
    );

  if (
    asg &&
    (asg.status === 'CLOSED' ||
      asg.attemptStatus === 'SUBMITTED' ||
      asg.attemptStatus === 'AUTO_CLOSED')
  )
    return <Navigate to={P.attemptResult(aid)} replace />;

  const doing = asg?.attemptStatus === 'IN_PROGRESS';
  const go = async () => {
    if (doing) {
      nav(P.attemptDo(aid));
      return;
    }
    if (starting) return;
    setStarting(true);
    try {
      // Đã có lượt thì API trả lượt cũ, không tạo thêm (RB-11).
      await api<AttemptView>(`/assignments/${aid}/attempts`, {
        method: 'POST',
      });
      nav(P.attemptDo(aid));
    } catch (e) {
      if (isApiError(e, 'NOT_A_RECIPIENT')) setBlocked('not-recipient');
      // Id trên URL sai định dạng (400) cũng là không tìm thấy bài.
      else if (
        isApiError(e) &&
        (e.code === 'ASSIGNMENT_NOT_FOUND' || e.status === 400)
      )
        setBlocked('not-found');
      else if (isApiError(e, 'ORG_ROLE_REQUIRED'))
        nav(P.forbiddenOrg, { replace: true });
      else toast(errorMessage(e, 'Chưa bắt đầu được bài. Thử lại.'), 'danger');
    } finally {
      setStarting(false);
    }
  };
  return shell(
    <>
      {head}
      <div
        className="card"
        style={{
          padding: 16,
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            gap: 8,
            alignItems: 'center',
          }}
        >
          <span className="label">Lượt của bạn</span>
          <StatusBadge
            kind={doing ? 'attempt-in-progress' : 'attempt-not-started'}
          />
        </div>
        {doing ? (
          <span className="sm">
            Đã trả lời{' '}
            <span className="md num">
              {asg?.answeredCount ?? 0} / {n}
            </span>{' '}
            câu.
          </span>
        ) : (
          <span className="sm muted">
            Bấm Bắt đầu để tạo lượt. Có thể dừng và tiếp tục sau.
          </span>
        )}
      </div>
      <Notice tone="info" title="Mỗi tài khoản một lượt">
        {doing
          ? 'Bạn tiếp tục đúng chỗ đã dừng, trên bất kỳ thiết bị nào. Câu đã chọn được lưu ngay.'
          : 'Nộp xong không sửa được. Chưa nộp thì bài vẫn mở đến khi giáo viên đóng.'}
      </Notice>
    </>,
    <Button full onClick={() => void go()} disabled={starting}>
      {doing ? 'Tiếp tục làm bài' : 'Bắt đầu làm bài'}
    </Button>,
  );
}
