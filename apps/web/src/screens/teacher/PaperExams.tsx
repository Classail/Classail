'use client';

import { useState } from 'react';
import { Plus } from 'lucide-react';
import type {
  PaperExamStatus,
  PaperSheetLayout,
  QuizSummary,
} from '@aquora/contracts';
import { useNavigate, useParams } from '@/lib/router';
import { TeacherShell } from '../../shells';
import {
  Badge,
  Button,
  Card,
  Dialog,
  EmptyState,
  SelectField,
  SkelTable,
  Switch,
  TextField,
  toast,
} from '../../ui';
import { P } from '../../routes';
import { errorMessage } from '../../lib/api';
import { useApiQuery } from '../../lib/query';
import { Gate } from './Gate';
import { quizApi } from './quizApi';
import { createPaperExam, LAYOUT_CAPACITY, listPaperExams } from './paperApi';

export const PAPER_EXAM_STATUS: Record<
  PaperExamStatus,
  { label: string; bg: string }
> = {
  DRAFT: { label: 'Nháp', bg: '#F3EFFA' },
  SCANNING: { label: 'Đang nhận phiếu', bg: 'var(--info-bg)' },
  PUBLISHED: { label: 'Đã công bố', bg: 'var(--success-bg)' },
};

/**
 * Danh sách bài kiểm tra giấy của một lớp (F21, BR-TEA-10, RB-47, RB-48).
 * Giảng viên tạo bài từ quiz, chọn bố cục phiếu (20, 40 hoặc 60 câu), 1 đến 4 mã đề.
 */
export default function PaperExams() {
  const { classId = '' } = useParams<{ classId: string }>();
  const navigate = useNavigate();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  // Form state
  const [quizzes, setQuizzes] = useState<QuizSummary[]>([]);
  const [quizzesLoading, setQuizzesLoading] = useState(false);
  const [selectedQuizId, setSelectedQuizId] = useState('');
  const [title, setTitle] = useState('');
  const [layout, setLayout] = useState<PaperSheetLayout>('Q20');
  const [versionCount, setVersionCount] = useState(1);
  const [shuffleQuestions, setShuffleQuestions] = useState(true);
  const [shuffleOptions, setShuffleOptions] = useState(true);

  const q = useApiQuery(
    ['paper-exams', classId],
    () => listPaperExams(classId),
    {
      isEmpty: (d) => d.data.length === 0,
    },
  );

  const openCreateDialog = async () => {
    setDialogOpen(true);
    setQuizzesLoading(true);
    try {
      const list = await quizApi.list();
      const published = list.filter((x) => x.status === 'PUBLISHED');
      setQuizzes(published);
      if (published.length > 0) {
        setSelectedQuizId(published[0].id);
        setTitle(published[0].title);
      }
    } catch (e) {
      toast(errorMessage(e, 'Không tải được danh sách quiz.'), 'danger');
    } finally {
      setQuizzesLoading(false);
    }
  };

  const onSelectQuiz = (quizId: string) => {
    setSelectedQuizId(quizId);
    const found = quizzes.find((x) => x.id === quizId);
    if (found) {
      setTitle(found.title);
    }
  };

  const handleCreate = async () => {
    if (!selectedQuizId || busy) return;
    setBusy(true);
    try {
      const exam = await createPaperExam({
        classId,
        quizId: selectedQuizId,
        title: title.trim() || undefined,
        layout,
        versionCount,
        shuffleQuestions,
        shuffleOptions,
      });
      toast('Đã tạo bài kiểm tra giấy thành công.', 'success');
      setDialogOpen(false);
      navigate(P.paperExam(exam.id));
    } catch (e) {
      toast(errorMessage(e, 'Không tạo được bài kiểm tra giấy.'), 'danger');
    } finally {
      setBusy(false);
    }
  };

  return (
    <TeacherShell
      active="Lớp"
      title="Bài kiểm tra trên giấy"
      sub="Tạo bài từ quiz, xuất đề in theo mã đề và in phiếu trả lời cho sinh viên tô."
      actions={
        <Button
          icon={Plus}
          onClick={() => void openCreateDialog()}
          disabled={busy}
        >
          Tạo bài kiểm tra giấy
        </Button>
      }
    >
      <Gate
        state={q.state}
        retry={q.retry}
        loading={
          <SkelTable
            heads={['Tên bài', 'Trạng thái', 'Số câu', 'Mã đề', 'Phiếu']}
            rows={3}
          />
        }
        error={{ title: 'Không tải được danh sách bài kiểm tra giấy' }}
        empty={
          <EmptyState
            title="Lớp chưa có bài kiểm tra giấy"
            text="Tạo bài từ quiz có sẵn, chọn số mã đề và in phiếu trả lời A4."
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
                    Bố cục {e.layout} ({LAYOUT_CAPACITY[e.layout]} câu) ·{' '}
                    {e.questionCount} câu hỏi · {e.versionCount} mã đề
                    {e.sheetCount > 0 ? ` · ${e.sheetCount} phiếu đã nộp` : ''}
                    {e.needsReviewCount > 0
                      ? ` · ${e.needsReviewCount} phiếu cần xem lại`
                      : ''}
                  </p>
                </div>
                <Badge bg={PAPER_EXAM_STATUS[e.status].bg}>
                  {PAPER_EXAM_STATUS[e.status].label}
                </Badge>
                <Button variant="secondary" to={P.paperExam(e.id)}>
                  Mở
                </Button>
              </div>
            </Card>
          ))}
        </div>
      </Gate>

      {dialogOpen && (
        <Dialog
          title="Tạo bài kiểm tra giấy mới"
          width={560}
          onClose={() => setDialogOpen(false)}
          actions={
            <>
              <Button
                variant="ghost"
                onClick={() => setDialogOpen(false)}
                disabled={busy}
              >
                Huỷ
              </Button>
              <Button
                onClick={() => void handleCreate()}
                disabled={busy || quizzesLoading || quizzes.length === 0}
              >
                Tạo bài
              </Button>
            </>
          }
        >
          {quizzesLoading ? (
            <p className="muted">Đang tải danh sách quiz...</p>
          ) : quizzes.length === 0 ? (
            <div style={{ display: 'grid', gap: 12 }}>
              <p>
                Bạn chưa có quiz nào đã xuất bản. Bài kiểm tra giấy chỉ tạo được
                từ quiz đã xuất bản.
              </p>
              <Button to={P.quizzes} variant="secondary">
                Đến thư viện quiz để xuất bản
              </Button>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: 16 }}>
              <SelectField
                label="Chọn quiz của môn"
                value={selectedQuizId}
                onChange={(e) => onSelectQuiz(e.target.value)}
                options={quizzes.map((qz) => ({
                  value: qz.id,
                  label: `${qz.title} (${qz.questionCount} câu)`,
                }))}
              />

              <TextField
                label="Tên bài kiểm tra (bỏ trống lấy tên quiz)"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ví dụ: Kiểm tra Giữa kỳ Mạng máy tính"
              />

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: 12,
                }}
              >
                <SelectField
                  label="Bố cục phiếu trả lời"
                  value={layout}
                  onChange={(e) =>
                    setLayout(e.target.value as PaperSheetLayout)
                  }
                  options={[
                    { value: 'Q20', label: 'Q20 — Tối đa 20 câu' },
                    { value: 'Q40', label: 'Q40 — Tối đa 40 câu' },
                    { value: 'Q60', label: 'Q60 — Tối đa 60 câu' },
                  ]}
                />

                <SelectField
                  label="Số mã đề (1 đến 4)"
                  value={String(versionCount)}
                  onChange={(e) => setVersionCount(Number(e.target.value))}
                  options={[
                    { value: '1', label: '1 mã đề (101)' },
                    { value: '2', label: '2 mã đề (101, 102)' },
                    { value: '3', label: '3 mã đề (101 - 103)' },
                    { value: '4', label: '4 mã đề (101 - 104)' },
                  ]}
                />
              </div>

              <div style={{ display: 'grid', gap: 8 }}>
                <Switch
                  checked={shuffleQuestions}
                  onChange={setShuffleQuestions}
                  label="Trộn thứ tự câu hỏi giữa các mã đề"
                />
                <Switch
                  checked={shuffleOptions}
                  onChange={setShuffleOptions}
                  label="Trộn thứ tự lựa chọn A, B, C, D (Đúng/Sai giữ nguyên)"
                />
              </div>

              <p className="sm muted">
                Lưu ý: Chỉ nhận câu trắc nghiệm một đáp án, nhiều đáp án và
                Đúng/Sai. Câu dạng khác của quiz sẽ tự động bị loại ra.
              </p>
            </div>
          )}
        </Dialog>
      )}
    </TeacherShell>
  );
}
