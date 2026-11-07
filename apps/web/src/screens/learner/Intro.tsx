'use client';

import { Navigate, useNavigate, useParams } from '@/lib/router';
import { Button, ErrorState, Notice, Skel, StatusBadge } from '../../ui';
import { LearnerShell } from '../../shells';
import { useMockQuery } from '../../mock/demo';
import { useMe, useStore } from '../../mock/store';
import { P } from '../../routes';
import { answered, hm } from './data';

/** S-03 Trước khi làm: Bắt đầu / Tiếp tục; không có quyền khi không thuộc danh sách được giao (RB-19). */
export function Intro() {
  const { aid = '' } = useParams();
  const me = useMe();
  const asg = useStore((s) => s.assignments.find((a) => a.id === aid));
  const owner = useStore((s) => s.accounts.find((x) => x.id === asg?.ownerId));
  const start = useStore((s) => s.startAttempt);
  const nav = useNavigate();
  const q = useMockQuery(asg);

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
  if (q.state === 'error')
    return shell(
      <ErrorState
        title="Không mở được bài"
        text="Chưa lấy được thông tin bài và lượt của bạn. Thử lại; tiến độ đã lưu không bị mất."
        onRetry={q.retry}
      />,
      home,
    );

  if (!asg || !me)
    return shell(
      <ErrorState
        title="Không tìm thấy bài"
        text="Bài này không còn hoặc đường dẫn chưa đúng. Về Trang chính để chọn bài khác."
      />,
      home,
    );

  const inRoster = asg.roster.some((r) => r.accountId === me.id);
  const att = asg.attempts[me.id];
  const n = asg.questions.length;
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
        <h1 className="h3">{asg.title}</h1>
        <StatusBadge
          kind={asg.status === 'open' ? 'assign-open' : 'assign-closed'}
        />
      </div>
      <p className="sm muted">
        {[asg.className, owner?.name].filter(Boolean).join(' · ') ||
          'Giao qua link'}
      </p>
      <div
        className="sm"
        style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 16px' }}
      >
        <span>
          <span className="md num">{n}</span> câu
        </span>
        <span>
          <span className="md">4</span> lựa chọn / câu
        </span>
        <span>Không giới hạn giờ</span>
      </div>
    </div>
  );

  if (!inRoster)
    return shell(
      <>
        {head}
        <Notice tone="warning" title="Bài này được giao cho lớp khác">
          Bạn không trong danh sách {asg.className ?? 'được giao'} lúc giao bài.
          Hỏi giáo viên để được thêm vào lớp.
        </Notice>
      </>,
      <Button to={P.learnerHome} full>
        Về trang chính
      </Button>,
    );

  if (
    asg.status === 'closed' ||
    att?.status === 'submitted' ||
    att?.status === 'auto_closed'
  )
    return <Navigate to={P.attemptResult(aid)} replace />;

  const doing = att?.status === 'in_progress';
  const go = () => {
    if (!doing) start(aid, me.id);
    nav(P.attemptDo(aid));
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
              {answered(att)} / {n}
            </span>{' '}
            câu{att?.savedAt ? ` · lưu lần cuối ${hm(att.savedAt)}.` : '.'}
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
    <Button full onClick={go}>
      {doing ? 'Tiếp tục làm bài' : 'Bắt đầu làm bài'}
    </Button>,
  );
}
