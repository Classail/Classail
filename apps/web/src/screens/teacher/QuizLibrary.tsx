'use client';

import { useMemo, useState } from 'react';
import { useNavigate } from '@/lib/router';
import { BookOpen, Copy, Plus, Search, Trash2 } from 'lucide-react';
import type { QuizSummary } from '@aquora/contracts';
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
import { errorMessage } from '../../lib/api';
import { useApiQuery } from '../../lib/query';
import { Gate } from './Gate';
import { ago } from './format';
import { ImportQuestionsDialog } from './ImportQuestionsDialog';
import { quizApi } from './quizApi';

/** T-01 Thư viện quiz: GET /quizzes, tạo, nhân bản, xoá, mở. */
export default function QuizLibrary() {
  const nav = useNavigate();
  const [term, setTerm] = useState('');
  const [dup, setDup] = useState<QuizSummary | null>(null);
  const [dupName, setDupName] = useState('');
  const [del, setDel] = useState<QuizSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [showImport, setShowImport] = useState(false);

  // API chỉ trả quiz của mình; bản sửa nằm trong quiz gốc (hasRevision), không hiện như một quiz riêng.
  const q = useApiQuery(['quizzes'], quizApi.list, {
    isEmpty: (d) => d.length === 0,
  });
  const shown = useMemo(
    () =>
      (q.data ?? []).filter((x) =>
        x.title.toLowerCase().includes(term.trim().toLowerCase()),
      ),
    [q.data, term],
  );

  const create = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const quiz = await quizApi.create();
      nav(P.quizEdit(quiz.id));
    } catch (e) {
      toast(errorMessage(e, 'Chưa tạo được quiz. Hãy thử lại.'), 'danger');
      setBusy(false);
    }
  };
  const openDup = (quiz: QuizSummary) => {
    setDup(quiz);
    setDupName(`${quiz.title} (bản sao)`);
  };
  const confirmDup = async () => {
    if (!dup || busy) return;
    setBusy(true);
    try {
      const copy = await quizApi.duplicate(dup.id, {
        title: dupName.trim() || undefined,
      });
      setDup(null);
      toast('Đã nhân bản quiz');
      nav(P.quizEdit(copy.id));
    } catch (e) {
      toast(errorMessage(e, 'Chưa nhân bản được quiz. Hãy thử lại.'), 'danger');
      setBusy(false);
    }
  };
  const confirmDel = async () => {
    if (!del || busy) return;
    const target = del;
    setBusy(true);
    try {
      await quizApi.remove(target.id);
      q.setData((cur) => (cur ?? []).filter((x) => x.id !== target.id));
      toast('Đã xoá quiz');
    } catch (e) {
      toast(errorMessage(e, 'Chưa xoá được quiz. Hãy thử lại.'), 'danger');
    } finally {
      setDel(null);
      setBusy(false);
    }
  };

  return (
    <TeacherShell
      active="Quiz"
      title="Quiz của tôi"
      actions={
        <>
          <Button variant="secondary" onClick={() => setShowImport(true)}>
            Nhập từ file
          </Button>
          <Button icon={Plus} onClick={create} disabled={busy}>
            Tạo quiz
          </Button>
        </>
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
                <Button icon={Plus} onClick={create} disabled={busy}>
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
                const published = quiz.status === 'PUBLISHED';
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
                        {quiz.visibility === 'PUBLIC' && (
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
                        {quiz.hasRevision && (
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
                    <td className="num">{quiz.questionCount} câu</td>
                    <td className="muted">{ago(Date.parse(quiz.updatedAt))}</td>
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
                        <Button
                          size="sm"
                          variant="ghost"
                          iconOnly
                          icon={Trash2}
                          aria-label={`Xoá quiz ${quiz.title}`}
                          style={{ color: 'var(--danger)' }}
                          onClick={() => setDel(quiz)}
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
              <Button onClick={confirmDup} disabled={busy}>
                Nhân bản
              </Button>
            </>
          }
        >
          <p className="sm" style={{ marginBottom: 12 }}>
            Tạo một bản nháp mới có đủ {dup.questionCount} câu để chỉnh sửa và
            dùng lại. Quiz gốc và các hoạt động đã mở không đổi.
          </p>
          <TextField
            label="Tên bản sao"
            value={dupName}
            maxLength={120}
            onChange={(e) => setDupName(e.target.value)}
          />
        </Dialog>
      )}
      {del && (
        <Dialog
          title={`Xoá quiz ${del.title}?`}
          onClose={() => setDel(null)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setDel(null)}>
                Huỷ
              </Button>
              <Button variant="danger" onClick={confirmDel} disabled={busy}>
                Xoá quiz
              </Button>
            </>
          }
        >
          {del.runs > 0
            ? 'Quiz này đã có hoạt động (live hoặc bài giao), máy chủ sẽ không cho xoá để giữ báo cáo. Bạn vẫn nhân bản hoặc tạo bản sửa được.'
            : 'Quiz và mọi câu hỏi trong đó sẽ bị xoá, không khôi phục được.'}
        </Dialog>
      )}
      {showImport && (
        <ImportQuestionsDialog
          onClose={() => setShowImport(false)}
          onImported={(quiz) => {
            setShowImport(false);
            nav(P.quizEdit(quiz.id));
          }}
        />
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
