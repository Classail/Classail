'use client';

import { useState } from 'react';
import { Navigate, useNavigate, useParams } from '@/lib/router';
import { CircleAlert, CircleCheck } from 'lucide-react';
import type { QuizDetail, QuizValidation } from '@aquora/contracts';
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
import { errorMessage, isApiError } from '../../lib/api';
import { useApiQuery } from '../../lib/query';
import { QUIZ_FORBIDDEN, isQuizForbidden, quizApi } from './quizApi';
import { questionTitle, QUESTION_LABELS, splitIssues } from './validate';

type PublishData = {
  quiz: QuizDetail;
  validation: QuizValidation;
  /** Quiz gốc khi đang xuất bản lại một bản sửa (lấy trạng thái công khai hiện tại). */
  original: QuizDetail | null;
};

async function loadPublish(quizId: string): Promise<PublishData> {
  const [quiz, validation] = await Promise.all([
    quizApi.get(quizId),
    quizApi.validation(quizId),
  ]);
  const original = quiz.revisionOfId
    ? await quizApi.get(quiz.revisionOfId)
    : null;
  return { quiz, validation, original };
}

/** T-03 Kiểm tra và xuất bản. Lỗi lấy từ GET /quizzes/{id}/validation; chặn xuất bản khi còn lỗi. */
export default function QuizPublish() {
  const { quizId = '' } = useParams();
  const q = useApiQuery(['quiz-publish', quizId], () => loadPublish(quizId), {
    enabled: !!quizId,
  });

  if (isQuizForbidden(q.error)) return <Navigate to={QUIZ_FORBIDDEN} replace />;
  const sub = q.data
    ? `${q.data.quiz.title} · ${q.data.quiz.questions.length} câu`
    : undefined;

  if (q.state === 'loading' || !q.data)
    return (
      <TeacherShell active="Quiz" title="Kiểm tra & xuất bản" sub={sub}>
        {q.state === 'error' ? (
          <ErrorState onRetry={q.retry} />
        ) : (
          <SkelCards n={2} />
        )}
      </TeacherShell>
    );

  return (
    <PublishBody
      key={q.data.quiz.id}
      data={q.data}
      sub={sub ?? ''}
      reload={q.reload}
    />
  );
}

function PublishBody({
  data,
  sub,
  reload,
}: {
  data: PublishData;
  sub: string;
  reload: () => Promise<void>;
}) {
  const nav = useNavigate();
  const { quiz, validation, original } = data;
  const [isPublic, setIsPublic] = useState(
    (original ?? quiz).visibility === 'PUBLIC',
  );
  const [busy, setBusy] = useState(false);

  const { global, perQuestion } = splitIssues(validation.issues);
  const total = validation.issues.length;
  const valid = validation.valid && total === 0;
  const isRevision = !!quiz.revisionOfId;

  const publish = async () => {
    if (!valid || busy) return;
    setBusy(true);
    const visibility = isPublic ? 'PUBLIC' : 'PRIVATE';
    const target = quiz.revisionOfId ?? quiz.id;
    try {
      if (quiz.revisionOfId) {
        // Bản sửa xuất bản qua quiz gốc; công khai là thuộc tính của quiz gốc nên đổi riêng nếu khác.
        const published = await quizApi.publishRevision(quiz.revisionOfId);
        if (published.visibility !== visibility)
          await quizApi.setVisibility(target, visibility);
      } else {
        await quizApi.publish(quiz.id, visibility);
      }
      toast(isPublic ? 'Đã xuất bản và công khai' : 'Đã xuất bản');
      nav(P.quizHost(target));
    } catch (e) {
      toast(errorMessage(e, 'Chưa xuất bản được quiz. Hãy thử lại.'), 'danger');
      // Quiz đổi ở nơi khác hoặc còn lỗi: tải lại kết quả kiểm tra để hiện đúng.
      if (
        isApiError(e, 'QUIZ_INVALID', 'VERSION_CONFLICT', 'QUIZ_NOT_PUBLISHED')
      )
        await reload();
      setBusy(false);
    }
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
            {quiz.questions.length} câu hợp lệ theo dạng đã chọn. Sau khi xuất
            bản bạn tổ chức live hoặc giao bài được ngay.
          </Notice>
        ) : (
          <Notice
            tone="danger"
            title={`${total} lỗi cần sửa trước khi xuất bản`}
          >
            Quiz chỉ xuất bản được khi mọi câu hợp lệ theo dạng đã chọn.
          </Notice>
        )}
        <ul aria-label="Kết quả kiểm tra">
          {global.map((it) => (
            <li key={`${it.field}-${it.message}`} style={rowStyle}>
              <span style={{ color: 'var(--danger)' }}>
                <Ic i={CircleAlert} size={20} />
              </span>
              <span style={{ flex: 1 }}>{it.message}</span>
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
                    <span className="cap muted" style={{ display: 'block' }}>
                      {QUESTION_LABELS[qn.type ?? 'SINGLE_CHOICE']}
                    </span>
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
            : perQuestion.map((it, k) => (
                <li key={`${it.questionIndex}-${k}`} style={rowStyle}>
                  <span style={{ color: 'var(--danger)' }}>
                    <Ic i={CircleAlert} size={20} />
                  </span>
                  <span className="md" style={{ width: 72 }}>
                    Câu {it.questionIndex + 1}
                  </span>
                  <span style={{ flex: 1 }}>{it.message}</span>
                  <Button
                    size="sm"
                    variant="ghost"
                    to={`${P.quizEdit(quiz.id)}?q=${it.questionIndex + 1}`}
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
          <Button disabled={!valid || busy} onClick={publish}>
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
