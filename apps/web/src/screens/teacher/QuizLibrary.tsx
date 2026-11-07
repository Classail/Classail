'use client';

import { useMemo, useState } from 'react';
import { useNavigate } from '@/lib/router';
import { BookOpen, Copy, Plus, Search } from 'lucide-react';
import { TeacherShell } from '../../shells';
import {
  Button,
  Card,
  Dialog,
  EmptyState,
  Ic,
  SkelTable,
  StatusBadge,
  TextField,
  toast,
} from '../../ui';
import { P } from '../../routes';
import { useMe, useStore } from '../../mock/store';
import { useMockQuery } from '../../mock/demo';
import type { Quiz } from '../../mock/types';
import { Gate } from './Gate';
import { ago } from './format';

/** T-01 Thư viện quiz. */
export default function QuizLibrary() {
  const nav = useNavigate();
  const quizzes = useStore((s) => s.quizzes);
  const createQuiz = useStore((s) => s.createQuiz);
  const duplicateQuiz = useStore((s) => s.duplicateQuiz);
  const saveQuiz = useStore((s) => s.saveQuiz);
  const [term, setTerm] = useState('');
  const [dup, setDup] = useState<Quiz | null>(null);
  const [dupName, setDupName] = useState('');

  const me = useMe();
  // Chỉ quiz của mình; bản sửa nằm trong quiz gốc, không hiện như một quiz riêng.
  const list = useMemo(
    () => quizzes.filter((q) => q.ownerId === me?.id && !q.revisionOf),
    [quizzes, me],
  );
  const q = useMockQuery(list, { isEmpty: (d) => d.length === 0 });
  const shown = useMemo(
    () =>
      list.filter((x) =>
        x.title.toLowerCase().includes(term.trim().toLowerCase()),
      ),
    [list, term],
  );

  const create = () => {
    nav(P.quizEdit(createQuiz()));
  };
  const openDup = (quiz: Quiz) => {
    setDup(quiz);
    setDupName(`${quiz.title} (bản sao)`);
  };
  const confirmDup = () => {
    if (!dup) return;
    const id = duplicateQuiz(dup.id);
    const copy = useStore.getState().quizzes.find((x) => x.id === id);
    if (copy && dupName.trim()) saveQuiz({ ...copy, title: dupName.trim() });
    setDup(null);
    toast('Đã nhân bản quiz');
    nav(P.quizEdit(id));
  };

  return (
    <TeacherShell
      active="Quiz"
      title="Quiz của tôi"
      actions={
        <Button icon={Plus} onClick={create}>
          Tạo quiz
        </Button>
      }
    >
      <Gate
        state={q.state}
        retry={q.retry}
        error={{
          title: 'Không tải được danh sách quiz',
          text: 'Máy chủ không phản hồi. Kiểm tra mạng rồi bấm Thử lại; quiz của bạn không bị mất.',
        }}
        loading={
          <>
            <SearchRow term={term} setTerm={setTerm} />
            <SkelTable
              heads={['Tên quiz', 'Trạng thái', 'Số câu', 'Cập nhật', '']}
              rows={4}
            />
          </>
        }
        empty={
          <Card>
            <EmptyState
              icon={BookOpen}
              title="Chưa có quiz nào"
              text="Tạo quiz đầu tiên: đặt tên, thêm câu hỏi 4 lựa chọn rồi xuất bản để tổ chức."
              action={
                <Button icon={Plus} onClick={create}>
                  Tạo quiz
                </Button>
              }
            />
          </Card>
        }
      >
        <SearchRow term={term} setTerm={setTerm} count={shown.length} />
        <Card style={{ overflow: 'hidden' }}>
          <table className="table">
            <thead>
              <tr>
                <th>Tên quiz</th>
                <th>Trạng thái</th>
                <th>Số câu</th>
                <th>Cập nhật</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {shown.map((quiz) => {
                const hasRevision = quizzes.some(
                  (x) => x.revisionOf === quiz.id,
                );
                const published = quiz.status === 'published';
                return (
                  <tr key={quiz.id}>
                    <td>
                      <a
                        className="md"
                        href={P.quizEdit(quiz.id)}
                        onClick={(e) => {
                          e.preventDefault();
                          nav(P.quizEdit(quiz.id));
                        }}
                        style={{ color: 'var(--text)', textDecoration: 'none' }}
                      >
                        {quiz.title}
                      </a>
                    </td>
                    <td>
                      <span
                        style={{
                          display: 'inline-flex',
                          gap: 6,
                          flexWrap: 'wrap',
                        }}
                      >
                        <StatusBadge
                          kind={published ? 'quiz-published' : 'quiz-draft'}
                        />
                        {quiz.visibility === 'public' && (
                          <span
                            className="badge"
                            style={{
                              background: 'var(--info-bg)',
                              color: 'var(--ink)',
                            }}
                          >
                            Công khai
                          </span>
                        )}
                        {hasRevision && (
                          <span
                            className="badge"
                            style={{
                              background: 'var(--warning-bg)',
                              color: 'var(--ink)',
                            }}
                          >
                            Có bản sửa
                          </span>
                        )}
                      </span>
                    </td>
                    <td className="num">{quiz.questions.length} câu</td>
                    <td className="muted">{ago(quiz.updatedAt)}</td>
                    <td>
                      <div
                        style={{
                          display: 'flex',
                          gap: 8,
                          justifyContent: 'flex-end',
                        }}
                      >
                        <Button
                          size="sm"
                          to={P.quizHost(quiz.id)}
                          disabled={!published}
                        >
                          Tổ chức
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          to={P.quizEdit(quiz.id)}
                        >
                          Mở
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          iconOnly
                          icon={Copy}
                          aria-label={`Nhân bản quiz ${quiz.title}`}
                          onClick={() => openDup(quiz)}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
              {shown.length === 0 && (
                <tr>
                  <td
                    colSpan={5}
                    className="muted"
                    style={{ textAlign: 'center', height: 80 }}
                  >
                    Không có quiz nào khớp “{term}”.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </Card>
      </Gate>

      {dup && (
        <Dialog
          title={`Nhân bản quiz ${dup.title}`}
          onClose={() => setDup(null)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setDup(null)}>
                Huỷ
              </Button>
              <Button onClick={confirmDup}>Nhân bản</Button>
            </>
          }
        >
          <p className="sm" style={{ marginBottom: 12 }}>
            Tạo một bản nháp mới có đủ {dup.questions.length} câu để chỉnh sửa
            và dùng lại. Quiz gốc và các hoạt động đã mở không đổi.
          </p>
          <TextField
            label="Tên bản sao"
            value={dupName}
            onChange={(e) => setDupName(e.target.value)}
          />
        </Dialog>
      )}
    </TeacherShell>
  );
}

function SearchRow({
  term,
  setTerm,
  count,
}: {
  term: string;
  setTerm: (v: string) => void;
  count?: number;
}) {
  return (
    <div
      style={{
        display: 'flex',
        gap: 12,
        alignItems: 'center',
        flexWrap: 'wrap',
      }}
    >
      <label
        htmlFor="q"
        style={{ position: 'relative', flex: 1, maxWidth: 360 }}
      >
        <span
          style={{
            position: 'absolute',
            left: 12,
            top: 10,
            color: 'var(--muted-foreground)',
          }}
        >
          <Ic i={Search} size={18} />
        </span>
        <input
          id="q"
          className="input"
          type="text"
          placeholder="Tìm quiz"
          aria-label="Tìm quiz"
          style={{ paddingLeft: 36 }}
          value={term}
          onChange={(e) => setTerm(e.target.value)}
        />
      </label>
      {count !== undefined && (
        <span className="sm muted" style={{ marginLeft: 'auto' }}>
          {count} quiz
        </span>
      )}
    </div>
  );
}
