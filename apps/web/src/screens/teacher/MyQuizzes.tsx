'use client';

import { useMemo, useState } from 'react';
import { Link, useNavigate } from '@classail/web-core/router';
import {
  Copy,
  FileDown,
  Pencil,
  Play,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type { QuizSummary } from '@classail/contracts';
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
  IllNoQuizzes,
} from '@classail/ui';
import { P } from '../../routes';
import { errorMessage } from '@classail/web-core/api';
import { useApiQuery } from '@classail/web-core/query';
import { Gate } from './Gate';
import { ago } from './format';
import { ImportQuestionsDialog } from './ImportQuestionsDialog';
import { ExportQuestionsDialog } from './ExportQuestionsDialog';
import { quizApi } from './quizApi';
import { QuizCover } from '../common/QuizCover';
import { QuizRatingBadge } from '../common/QuizRating';
import { common, tr, useT } from '@classail/web-core/i18n';
import { dQuizLibrary } from '../../lib/i18n/messages/d-quiz-library';
import { moderation } from '../../lib/i18n/messages/moderation';
import { RejectedBadge, RejectedReason } from './ModerationNotice';

/** Tạo quiz trống (POST /quizzes rồi mở trình soạn) và hộp nhập quiz từ file. */
function useQuizCreate() {
  const nav = useNavigate();
  const [creating, setCreating] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const create = async () => {
    if (creating) return;
    setCreating(true);
    try {
      const quiz = await quizApi.create();
      nav(P.quizEdit(quiz.id));
    } catch (e) {
      toast(errorMessage(e, tr(dQuizLibrary, 'createFailed')), 'danger');
      setCreating(false);
    }
  };
  const importDialog = showImport && (
    <ImportQuestionsDialog
      onClose={() => setShowImport(false)}
      onImported={(quiz) => {
        setShowImport(false);
        nav(P.quizEdit(quiz.id));
      }}
    />
  );
  return {
    create,
    creating,
    openImport: () => setShowImport(true),
    importDialog,
  };
}

/** Nút Nhập từ file và Tạo quiz, đặt ở đầu trang T-01 (dải sóng) thay vì trên thanh tìm kiếm. */
export function QuizCreateActions() {
  const t = useT(dQuizLibrary);
  const c = useQuizCreate();
  return (
    <>
      <Button variant="secondary" onClick={c.openImport}>
        {t('importFromFile')}
      </Button>
      <Button icon={Plus} onClick={() => void c.create()} disabled={c.creating}>
        {t('createQuiz')}
      </Button>
      {c.importDialog}
    </>
  );
}

/**
 * Danh sách quiz của tôi: GET /quizzes, tạo, nhập từ file, nhân bản, xoá, mở, mở live. Dùng ở hai nơi:
 * thư viện quiz của giảng viên trong tổ chức (`table`) và trang chính của tài khoản soạn quiz ngoài tổ chức
 * (`cards`, có tiêu đề mục riêng). `createInHeader`: nút Nhập từ file, Tạo quiz đã nằm ở đầu trang
 * (`QuizCreateActions`) nên thanh tìm kiếm không vẽ lại.
 */
export function MyQuizzes({
  layout,
  createInHeader = false,
}: {
  layout: 'table' | 'cards';
  createInHeader?: boolean;
}) {
  const nav = useNavigate();
  const [term, setTerm] = useState('');
  const [dup, setDup] = useState<QuizSummary | null>(null);
  const [dupName, setDupName] = useState('');
  const [del, setDel] = useState<QuizSummary | null>(null);
  /** Quiz đang mở hộp xuất tệp; hộp tự đọc câu hỏi qua GET /quizzes/{id}. */
  const [exporting, setExporting] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const t = useT(dQuizLibrary);
  const tc = useT(common);
  const { create, creating, openImport, importDialog } = useQuizCreate();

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

  const openDup = (quiz: QuizSummary) => {
    setDup(quiz);
    setDupName(t('copyName', { title: quiz.title }));
  };
  const confirmDup = async () => {
    if (!dup || busy) return;
    setBusy(true);
    try {
      const copy = await quizApi.duplicate(dup.id, {
        title: dupName.trim() || undefined,
      });
      setDup(null);
      toast(tr(dQuizLibrary, 'duplicated'));
      nav(P.quizEdit(copy.id));
    } catch (e) {
      toast(errorMessage(e, tr(dQuizLibrary, 'duplicateFailed')), 'danger');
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
      toast(tr(dQuizLibrary, 'deleted'));
    } catch (e) {
      toast(errorMessage(e, tr(dQuizLibrary, 'deleteFailed')), 'danger');
    } finally {
      setDel(null);
      setBusy(false);
    }
  };

  const toolbar = (count?: number) => (
    <div
      style={{
        display: 'flex',
        gap: 12,
        alignItems: 'center',
        flexWrap: 'wrap',
      }}
    >
      {layout === 'cards' && (
        <h2 className="h2" style={{ marginRight: 8 }}>
          {t('title')}
        </h2>
      )}
      <SearchBox term={term} setTerm={setTerm} />
      {count !== undefined && (
        <span className="sm muted">{t('quizCount', { count })}</span>
      )}
      {!createInHeader && (
        <>
          <span style={{ flex: 1 }} />
          <Button variant="secondary" onClick={openImport}>
            {t('importFromFile')}
          </Button>
          {/* Ở trang chủ (cards), nút nổi duy nhất là Tham gia của ô nhập PIN. */}
          <Button
            variant={layout === 'cards' ? 'secondary' : 'primary'}
            icon={Plus}
            onClick={() => void create()}
            disabled={creating}
          >
            {t('createQuiz')}
          </Button>
        </>
      )}
    </div>
  );

  /** Nút chính: Mở live, Mở. */
  const mainActions = (quiz: QuizSummary) => {
    const published = quiz.status === 'PUBLISHED';
    return (
      <>
        <Button
          size="sm"
          variant="secondary"
          icon={layout === 'cards' ? Play : undefined}
          to={P.quizHost(quiz.id)}
          disabled={!published}
        >
          {t('host')}
        </Button>
        <Button
          size="sm"
          variant="secondary"
          icon={layout === 'cards' ? Pencil : undefined}
          to={P.quizEdit(quiz.id)}
        >
          {tc('action.open')}
        </Button>
      </>
    );
  };

  /** Nút phụ chỉ có biểu tượng: Sao chép, Xoá. */
  const extraActions = (quiz: QuizSummary) => (
    <>
      <Button
        size="sm"
        variant="ghost"
        iconOnly
        icon={Copy}
        aria-label={t('duplicateAria', { title: quiz.title })}
        onClick={() => openDup(quiz)}
      />
      <Button
        size="sm"
        variant="ghost"
        iconOnly
        icon={FileDown}
        aria-label={t('exportAria', { title: quiz.title })}
        disabled={!quiz.questionCount}
        onClick={() => setExporting(quiz.id)}
      />
      <Button
        size="sm"
        variant="ghost"
        iconOnly
        icon={Trash2}
        aria-label={t('deleteAria', { title: quiz.title })}
        style={{ color: 'var(--danger)' }}
        onClick={() => setDel(quiz)}
      />
    </>
  );

  const actions = (quiz: QuizSummary) => (
    <>
      {mainActions(quiz)}
      {extraActions(quiz)}
    </>
  );

  return (
    <section
      id="my-quizzes"
      style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
      aria-label={t('title')}
    >
      <Gate
        state={q.state}
        retry={q.retry}
        apiError={q.error}
        error={{
          title: t('loadFailed.title'),
          text: t('loadFailed.text'),
        }}
        loading={
          <>
            {toolbar()}
            {layout === 'table' ? (
              <SkelTable
                heads={[
                  t('col.name'),
                  t('col.status'),
                  t('col.questions'),
                  t('col.updated'),
                  '',
                ]}
                rows={4}
              />
            ) : (
              <div style={GRID} aria-busy="true">
                {[0, 1, 2].map((i) => (
                  <span
                    key={i}
                    className="skel skel-pulse"
                    style={{ height: 168, borderRadius: 'var(--radius-xl)' }}
                  />
                ))}
              </div>
            )}
          </>
        }
        empty={
          <>
            {layout === 'cards' && <h2 className="h2">{t('title')}</h2>}
            <Card>
              <EmptyState
                illustration={<IllNoQuizzes />}
                title={t('empty.title')}
                text={t('empty.text')}
                action={
                  <span style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                    <Button
                      variant={createInHeader ? 'secondary' : 'primary'}
                      icon={Plus}
                      onClick={() => void create()}
                      disabled={creating}
                    >
                      {t('createQuiz')}
                    </Button>
                    <Button variant="secondary" onClick={openImport}>
                      {t('importFromFile')}
                    </Button>
                  </span>
                }
              />
            </Card>
          </>
        }
      >
        {toolbar(shown.length)}
        {layout === 'table' ? (
          <Card style={{ overflowX: 'auto' }}>
            <table className="table">
              <thead>
                <tr>
                  <th>{t('col.name')}</th>
                  <th>{t('col.status')}</th>
                  <th>{t('col.questions')}</th>
                  <th>{t('col.updated')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {shown.map((quiz) => (
                  <tr key={quiz.id}>
                    <td style={{ minWidth: 200 }}>
                      <span
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 12,
                        }}
                      >
                        <QuizCover
                          id={quiz.id}
                          title={quiz.title}
                          url={quiz.coverImageUrl}
                          className="quiz-cover-thumb"
                          decorative
                        />
                        <Link
                          className="md"
                          to={P.quizEdit(quiz.id)}
                          style={{
                            color: 'var(--text)',
                            textDecoration: 'none',
                          }}
                        >
                          {quiz.title}
                        </Link>
                      </span>
                    </td>
                    <td style={{ maxWidth: 280 }}>
                      <span
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 4,
                        }}
                      >
                        <QuizBadges quiz={quiz} />
                        <RejectedReason quiz={quiz} />
                      </span>
                    </td>
                    <td className="num" style={{ whiteSpace: 'nowrap' }}>
                      {quiz.questionCount === 1
                        ? t('questionOne')
                        : t('questionCount', { n: quiz.questionCount })}
                    </td>
                    <td className="muted" style={{ whiteSpace: 'nowrap' }}>
                      {ago(Date.parse(quiz.updatedAt))}
                    </td>
                    <td>
                      <div
                        style={{
                          display: 'flex',
                          gap: 8,
                          justifyContent: 'flex-end',
                        }}
                      >
                        {actions(quiz)}
                      </div>
                    </td>
                  </tr>
                ))}
                {shown.length === 0 && (
                  <tr>
                    <td
                      colSpan={5}
                      className="muted"
                      style={{ textAlign: 'center', height: 80 }}
                    >
                      {t('noMatch', { term })}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </Card>
        ) : (
          <ul style={GRID}>
            <li style={{ display: 'flex' }}>
              <button
                type="button"
                onClick={() => void create()}
                disabled={creating}
                className="card"
                style={{
                  flex: 1,
                  minHeight: 168,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 10,
                  cursor: 'pointer',
                  border: '2px dashed var(--border)',
                  background: 'transparent',
                  boxShadow: 'none',
                  color: 'var(--ink)',
                }}
              >
                <span
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 999,
                    background: 'var(--c-primary)',
                    color: 'var(--on-primary)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: 'var(--face-light), var(--face-dark)',
                  }}
                >
                  <Ic i={Plus} size={24} />
                </span>
                <span className="md">{t('createQuiz')}</span>
              </button>
            </li>
            {shown.map((quiz) => (
              <li key={quiz.id} style={{ display: 'flex' }}>
                <Card
                  style={{
                    flex: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    minWidth: 0,
                    overflow: 'hidden',
                  }}
                >
                  <QuizCover
                    id={quiz.id}
                    title={quiz.title}
                    url={quiz.coverImageUrl}
                  />
                  <div
                    style={{
                      flex: 1,
                      padding: 18,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 10,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: 4,
                      }}
                    >
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <QuizBadges quiz={quiz} />
                      </span>
                      {extraActions(quiz)}
                    </div>
                    <Link
                      to={P.quizEdit(quiz.id)}
                      className="h3"
                      style={{
                        color: 'var(--ink)',
                        textDecoration: 'none',
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                      }}
                    >
                      {quiz.title}
                    </Link>
                    <span className="sm muted">
                      {quiz.questionCount === 1
                        ? t('questionOne')
                        : t('questionCount', { n: quiz.questionCount })}{' '}
                      · {ago(Date.parse(quiz.updatedAt))}
                    </span>
                    <RejectedReason quiz={quiz} />
                    {/* Đánh giá chỉ có ở quiz từng công khai (RB-102); quiz riêng tư chưa có lượt nào thì không hiện. */}
                    {(quiz.visibility === 'PUBLIC' || quiz.ratingCount > 0) && (
                      <QuizRatingBadge
                        average={quiz.ratingAverage}
                        count={quiz.ratingCount}
                      />
                    )}
                    <span style={{ flex: 1 }} />
                    <div
                      style={{
                        display: 'flex',
                        gap: 6,
                        flexWrap: 'wrap',
                        alignItems: 'center',
                      }}
                    >
                      {mainActions(quiz)}
                    </div>
                  </div>
                </Card>
              </li>
            ))}
            {shown.length === 0 && (
              <li className="muted" style={{ alignSelf: 'center' }}>
                {t('noMatch', { term })}
              </li>
            )}
          </ul>
        )}
      </Gate>

      {dup && (
        <Dialog
          title={t('dupDialog.title', { title: dup.title })}
          onClose={() => setDup(null)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setDup(null)}>
                {tc('action.cancel')}
              </Button>
              <Button onClick={confirmDup} disabled={busy}>
                {t('dupDialog.confirm')}
              </Button>
            </>
          }
        >
          <p className="sm" style={{ marginBottom: 12 }}>
            {t('dupDialog.text', { count: dup.questionCount })}
          </p>
          <TextField
            label={t('dupDialog.nameLabel')}
            value={dupName}
            maxLength={120}
            onChange={(e) => setDupName(e.target.value)}
          />
        </Dialog>
      )}
      {del && (
        <Dialog
          title={t('delDialog.title', { title: del.title })}
          onClose={() => setDel(null)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setDel(null)}>
                {tc('action.cancel')}
              </Button>
              <Button variant="danger" onClick={confirmDel} disabled={busy}>
                {t('delDialog.confirm')}
              </Button>
            </>
          }
        >
          {del.runs > 0 ? t('delDialog.hasRuns') : t('delDialog.noRuns')}
        </Dialog>
      )}
      {importDialog}
      {exporting && (
        <ExportQuestionsDialog
          quizId={exporting}
          onClose={() => setExporting(null)}
        />
      )}
    </section>
  );
}

const GRID: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))',
  gap: 16,
};

function QuizBadges({ quiz }: { quiz: QuizSummary }) {
  const t = useT(dQuizLibrary);
  const tm = useT(moderation);
  return (
    <span style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>
      <StatusBadge
        kind={quiz.status === 'PUBLISHED' ? 'quiz-published' : 'quiz-draft'}
      />
      {quiz.visibility === 'PENDING_REVIEW' && (
        <span className="badge tone-warning">{tm('pendingBadge')}</span>
      )}
      <RejectedBadge quiz={quiz} />
      {quiz.visibility === 'PUBLIC' && (
        <span
          className="badge"
          style={{ background: 'var(--info-bg)', color: 'var(--ink)' }}
        >
          {t('public')}
        </span>
      )}
      {quiz.hasRevision && (
        <span
          className="badge"
          style={{ background: 'var(--warning-bg)', color: 'var(--ink)' }}
        >
          {t('hasRevision')}
        </span>
      )}
    </span>
  );
}

function SearchBox({
  term,
  setTerm,
}: {
  term: string;
  setTerm: (v: string) => void;
}) {
  const t = useT(dQuizLibrary);
  return (
    <label
      htmlFor="q"
      style={{ position: 'relative', flex: '1 1 220px', maxWidth: 360 }}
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
        placeholder={t('search')}
        aria-label={t('search')}
        style={{ paddingLeft: 36 }}
        value={term}
        onChange={(e) => setTerm(e.target.value)}
      />
    </label>
  );
}
