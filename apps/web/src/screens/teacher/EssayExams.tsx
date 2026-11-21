'use client';

import { useState } from 'react';
import { Plus } from 'lucide-react';
import type { EssayExamStatus } from '@aquora/contracts';
import { useNavigate, useParams } from '@/lib/router';
import { TeacherShell } from '../../shells';
import { Badge, Button, Card, EmptyState, SkelTable, toast } from '../../ui';
import { P } from '../../routes';
import { errorMessage } from '../../lib/api';
import { useApiQuery } from '../../lib/query';
import { Gate } from './Gate';
import {
  blankQuestion,
  createEssayExam,
  formatPoints,
  listEssayExams,
} from './essayApi';

export const ESSAY_STATUS: Record<
  EssayExamStatus,
  { label: string; bg: string }
> = {
  DRAFT: { label: 'Nháp', bg: '#F3EFFA' },
  COLLECTING: { label: 'Đang nhận bài', bg: 'var(--info-bg)' },
  PUBLISHED: { label: 'Đã công bố', bg: 'var(--success-bg)' },
};

/** Bài tự luận trên giấy của một lớp (F28, BR-TEA-15): danh sách và tạo bài mới. */
export default function EssayExams() {
  const { classId = '' } = useParams<{ classId: string }>();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const q = useApiQuery(
    ['essay-exams', classId],
    () => listEssayExams(classId),
    {
      isEmpty: (d) => d.data.length === 0,
    },
  );

  const create = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const exam = await createEssayExam({
        classId,
        title: 'Bài tự luận mới',
        questions: [
          {
            ...blankQuestion(),
            text: 'Câu 1',
            rubric: [{ description: 'Trả lời đúng ý chính', points: 1 }],
          },
        ],
      });
      navigate(P.essayExam(exam.id));
    } catch (e) {
      toast(errorMessage(e, 'Không tạo được bài tự luận.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <TeacherShell
      active="Lớp"
      title="Bài tự luận trên giấy"
      sub="Soạn câu và rubric, in phiếu, chụp bài làm bằng app giảng viên; AI chỉ gợi ý điểm, bạn duyệt rồi mới công bố."
      actions={
        <Button icon={Plus} onClick={() => void create()} disabled={busy}>
          Tạo bài tự luận
        </Button>
      }
    >
      <Gate
        state={q.state}
        retry={q.retry}
        loading={
          <SkelTable
            heads={['Tên bài', 'Trạng thái', 'Câu', 'Trang']}
            rows={3}
          />
        }
        error={{ title: 'Không tải được bài tự luận' }}
        empty={
          <EmptyState
            title="Lớp chưa có bài tự luận"
            text="Tạo bài, thêm câu và rubric chấm, rồi in phiếu cho sinh viên làm trên giấy."
          />
        }
      >
        <div style={{ display: 'grid', gap: 12 }}>
          {q.data?.data.map((e) => (
            <Card key={e.id} style={{ padding: 16 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <h2 className="h3">{e.title}</h2>
                  <p className="sm muted">
                    {e.questionCount} câu · {formatPoints(e.totalPoints)} điểm ·{' '}
                    {e.pageCount} trang mỗi bộ phiếu
                    {e.scriptCount ? ` · ${e.scriptCount} bài làm` : ''}
                  </p>
                </div>
                <Badge bg={ESSAY_STATUS[e.status].bg}>
                  {ESSAY_STATUS[e.status].label}
                </Badge>
                <Button variant="secondary" to={P.essayExam(e.id)}>
                  Mở
                </Button>
              </div>
            </Card>
          ))}
        </div>
      </Gate>
    </TeacherShell>
  );
}
