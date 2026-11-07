'use client';

import { useState } from 'react';
import { Navigate, useNavigate, useParams } from '@/lib/router';
import { CircleAlert, CircleCheck } from 'lucide-react';
import { TeacherShell } from '../../shells';
import {
  Button,
  Card,
  ErrorState,
  Ic,
  Notice,
  SkelCards,
  Switch,
  toast,
} from '../../ui';
import { P } from '../../routes';
import { useStore } from '../../mock/store';
import { useMockQuery } from '../../mock/demo';
import { questionTitle, validateQuiz } from './validate';

/** T-03 Kiểm tra và xuất bản. Chặn xuất bản khi còn lỗi. */
export default function QuizPublish() {
  const { quizId = '' } = useParams();
  const nav = useNavigate();
  const quiz = useStore((s) => s.quizzes.find((x) => x.id === quizId));
  const publishQuiz = useStore((s) => s.publishQuiz);
  const publishRevision = useStore((s) => s.publishRevision);
  const setVisibility = useStore((s) => s.setQuizVisibility);
  const original = useStore((s) =>
    s.quizzes.find((x) => x.id === (quiz?.revisionOf ?? quiz?.id)),
  );
  const [isPublic, setIsPublic] = useState(original?.visibility === 'public');
  const q = useMockQuery(quiz);

  if (!quiz) return <Navigate to={P.forbidden} replace />;
  const sub = `${quiz.title} · ${quiz.questions.length} câu`;

  if (q.state === 'loading')
    return (
      <TeacherShell active="Quiz" title="Kiểm tra & xuất bản" sub={sub}>
        <SkelCards n={2} />
      </TeacherShell>
    );
  if (q.state === 'error')
    return (
      <TeacherShell active="Quiz" title="Kiểm tra & xuất bản" sub={sub}>
        <ErrorState onRetry={q.retry} />
      </TeacherShell>
    );

  const { issues, global } = validateQuiz(quiz);
  const total = issues.length + global.length;
  const valid = total === 0;
  const isRevision = !!quiz.revisionOf;

  const publish = () => {
    if (!valid) return;
    const target = quiz.revisionOf ?? quiz.id;
    if (isRevision) publishRevision(quiz.id);
    else publishQuiz(quiz.id);
    setVisibility(target, isPublic ? 'public' : 'private');
    toast(isPublic ? 'Đã xuất bản và công khai' : 'Đã xuất bản');
    nav(P.quizHost(target));
  };

  return (
    <TeacherShell
      active="Quiz"
      title={isRevision ? 'Kiểm tra & xuất bản lại' : 'Kiểm tra & xuất bản'}
      sub={sub}
    >
      <Card
        style={{
          maxWidth: 760,
          padding: 24,
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
        }}
      >
        {valid ? (
          <Notice tone="success" title="Quiz hợp lệ">
            {quiz.questions.length} câu, mỗi câu 4 lựa chọn và đúng một đáp án.
            Sau khi xuất bản bạn tổ chức live hoặc giao bài được ngay.
          </Notice>
        ) : (
          <Notice
            tone="danger"
            title={`${total} lỗi cần sửa trước khi xuất bản`}
          >
            Quiz chỉ xuất bản được khi mọi câu có nội dung, đủ 4 lựa chọn và
            đúng một đáp án.
          </Notice>
        )}
        <ul aria-label="Kết quả kiểm tra">
          {global.map((m) => (
            <li key={m} style={rowStyle}>
              <span style={{ color: 'var(--danger)' }}>
                <Ic i={CircleAlert} size={20} />
              </span>
              <span style={{ flex: 1 }}>{m}</span>
              <Button size="sm" variant="ghost" to={P.quizEdit(quiz.id)}>
                Sửa
              </Button>
            </li>
          ))}
          {valid
            ? quiz.questions.map((qn, i) => (
                <li key={qn.id} style={rowStyle}>
                  <span className="num muted" style={{ width: 56 }}>
                    Câu {i + 1}
                  </span>
                  <span style={{ flex: 1 }}>
                    {questionTitle(qn, i).split(' · ').slice(1).join(' · ')}
                  </span>
                  <span
                    className="sm"
                    style={{
                      color: 'var(--success)',
                      display: 'inline-flex',
                      gap: 4,
                      alignItems: 'center',
                    }}
                  >
                    <Ic i={CircleCheck} size={16} />
                    Hợp lệ
                  </span>
                </li>
              ))
            : issues.map((it, k) => (
                <li key={`${it.index}-${k}`} style={rowStyle}>
                  <span style={{ color: 'var(--danger)' }}>
                    <Ic i={CircleAlert} size={20} />
                  </span>
                  <span className="md" style={{ width: 72 }}>
                    Câu {it.index + 1}
                  </span>
                  <span style={{ flex: 1 }}>{it.message}</span>
                  <Button
                    size="sm"
                    variant="ghost"
                    to={`${P.quizEdit(quiz.id)}?q=${it.index + 1}`}
                  >
                    Sửa
                  </Button>
                </li>
              ))}
        </ul>
        <div
          style={{
            display: 'flex',
            gap: 14,
            alignItems: 'center',
            padding: '14px 16px',
            borderRadius: 'var(--radius-md)',
            background: 'var(--muted)',
          }}
        >
          <Switch
            checked={isPublic}
            onChange={setIsPublic}
            label="Công khai trên trang chủ"
          />
          <span style={{ flex: 1 }}>
            <span className="md" style={{ display: 'block' }}>
              Công khai trên trang chủ
            </span>
            <span className="sm muted">
              Mọi người xem và tự chơi được, kể cả khách không có tài khoản;
              người soạn quiz khác nhân bản được về thư viện của họ. Đáp án đúng
              hiện sau mỗi câu khi tự chơi. Tắt bất cứ lúc nào bằng cách xuất
              bản lại.
            </span>
          </span>
        </div>
        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: 12,
            paddingTop: 8,
            flexWrap: 'wrap',
          }}
        >
          <Button variant="ghost" to={P.quizEdit(quiz.id)}>
            Quay lại soạn
          </Button>
          <Button disabled={!valid} onClick={publish}>
            {isRevision ? 'Xuất bản lại' : 'Xuất bản'}
          </Button>
        </div>
      </Card>
    </TeacherShell>
  );
}

const rowStyle: React.CSSProperties = {
  display: 'flex',
  gap: 12,
  alignItems: 'center',
  padding: '10px 0',
  borderBottom: '1px solid var(--border)',
};
