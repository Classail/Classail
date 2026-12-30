'use client';

import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart2,
  Check,
  CheckCircle2,
  Download,
  Edit3,
  FileSpreadsheet,
  Lock,
  RefreshCw,
  ScanLine,
  ScanText,
  Send,
  Shuffle,
  Trash2,
  Users,
} from 'lucide-react';
import type {
  AnyQuestionSnapshot,
  PaperSheetLayout,
} from '@classail/contracts';
import { useNavigate, useParams } from '@classail/web-core/router';
import { PageShell } from '../../shells';
import {
  Badge,
  Button,
  Card,
  Dialog,
  Notice,
  SelectField,
  SkelCards,
  Stat,
  TextField,
  toast,
} from '@classail/ui';
import { P } from '../../routes';
import { errorMessage } from '@classail/web-core/api';
import { invalidateApiQueries, useApiQuery } from '@classail/web-core/query';
import { Gate } from './Gate';
import {
  deletePaperExam,
  downloadPaperExamPdf,
  downloadPaperExamResultsExcel,
  downloadPaperSheetsPdf,
  getPaperExam,
  getPaperExamResults,
  LAYOUT_CAPACITY,
  lockPaperExam,
  publishPaperExam,
  regeneratePaperVersions,
  updatePaperAnswerKey,
  updatePaperExam,
} from './paperApi';
import { PAPER_EXAM_STATUS, VERSION_OPTIONS } from './PaperExams';
import { common, tr, useLocaleTag, useT } from '@classail/web-core/i18n';
import { fPaper } from '@/lib/i18n/messages/f-paper';
import { fPaperScan } from '@/lib/i18n/messages/f-paper-scan';
import { paperScanQueue, usePaperScanQueue } from '@/lib/paperScan/uploads';
import { PaperSheets } from './PaperSheets';

/** Gộp nhiều phiếu vừa gửi xong vào một lần tải lại. */
const REFRESH_MS = 4_000;

/** Bỏ kiểu mặc định của <button> để ô đáp án trông như thẻ chọn mà vẫn bấm được bằng bàn phím. */
const OPTION_BUTTON_RESET: React.CSSProperties = {
  width: '100%',
  font: 'inherit',
  color: 'inherit',
  textAlign: 'left',
};

export default function PaperExamEditor() {
  const { examId = '' } = useParams<{ examId: string }>();
  const navigate = useNavigate();
  const t = useT(fPaper);
  const ts = useT(fPaperScan);
  const tc = useT(common);
  const localeTag = useLocaleTag();

  const [busy, setBusy] = useState(false);
  const [confirmLock, setConfirmLock] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmPublish, setConfirmPublish] = useState(false);

  // Khu đang mở khi bài nhận phiếu hoặc đã công bố; null là khu mặc định theo trạng thái bài.
  const [section, setActiveSection] = useState<
    'sheets' | 'results' | 'versions' | null
  >(null);

  // Form edit states for DRAFT
  const [title, setTitle] = useState<string | null>(null);
  const [layout, setLayout] = useState<PaperSheetLayout | null>(null);
  const [versionCount, setVersionCount] = useState<number | null>(null);

  const [activeVersionTab, setActiveVersionTab] = useState(0);

  // Edit answer key modal state
  const [editingQuestion, setEditingQuestion] = useState<{
    index: number;
    question: AnyQuestionSnapshot;
  } | null>(null);
  const [editSingle, setEditSingle] = useState<number>(0);
  const [editMulti, setEditMulti] = useState<number[]>([]);
  const [editTf, setEditTf] = useState<boolean>(true);

  const q = useApiQuery(['paper-exam', examId], () => getPaperExam(examId));
  const exam = q.data;

  const activeSection =
    section ?? (exam?.status === 'PUBLISHED' ? 'results' : 'sheets');

  const isScanningOrPublished =
    exam?.status === 'SCANNING' || exam?.status === 'PUBLISHED';

  const qResults = useApiQuery(
    ['paper-exam-results', examId],
    () => getPaperExamResults(examId),
    { enabled: isScanningOrPublished },
  );

  // Ảnh phiếu còn trong trình duyệt: công bố lúc này thì API không nhận nữa và các phiếu đó mất hẳn (RB-48).
  const unsent = usePaperScanQueue(examId).length;

  // Rời màn quét thì ảnh vẫn gửi tiếp ở nền: có phiếu mới thì tải lại số phiếu, danh sách và kết quả.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const off = paperScanQueue().onOutcome((o) => {
      if (o.kind !== 'uploaded' || o.item.examId !== examId || timer) return;
      timer = setTimeout(() => {
        timer = undefined;
        for (const key of ['paper-exam', 'paper-sheets', 'paper-exam-results'])
          void invalidateApiQueries([key, examId]);
      }, REFRESH_MS);
    });
    return () => {
      off();
      clearTimeout(timer);
    };
  }, [examId]);

  // Initialize or synchronize local editable state with loaded exam data
  const curTitle = title ?? exam?.title ?? '';
  const curLayout = layout ?? exam?.layout ?? 'Q20';
  const curVersionCount = versionCount ?? exam?.versionCount ?? 1;

  const isDraft = exam?.status === 'DRAFT';
  const isModified =
    exam &&
    (curTitle !== exam.title ||
      curLayout !== exam.layout ||
      curVersionCount !== exam.versionCount);

  const handleSave = async () => {
    if (!exam || busy) return;
    setBusy(true);
    try {
      const updated = await updatePaperExam(exam.id, {
        title: curTitle,
        layout: curLayout,
        versionCount: curVersionCount,
      });
      q.setData(updated);
      toast(tr(fPaper, 'editor.saved'), 'success');
    } catch (e) {
      toast(errorMessage(e, tr(fPaper, 'editor.saveFailed')), 'danger');
    } finally {
      setBusy(false);
    }
  };

  const handleRegenerateVersions = async () => {
    if (!exam || busy) return;
    setBusy(true);
    try {
      const updated = await regeneratePaperVersions(exam.id);
      q.setData(updated);
      toast(tr(fPaper, 'editor.reshuffled'), 'success');
    } catch (e) {
      toast(errorMessage(e, tr(fPaper, 'editor.reshuffleFailed')), 'danger');
    } finally {
      setBusy(false);
    }
  };

  const handleLock = async () => {
    if (!exam || busy) return;
    setBusy(true);
    try {
      const locked = await lockPaperExam(exam.id);
      q.setData(locked);
      setConfirmLock(false);
      setActiveSection('versions');
      toast(tr(fPaper, 'editor.locked'), 'success');
    } catch (e) {
      toast(errorMessage(e, tr(fPaper, 'editor.lockFailed')), 'danger');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!exam || busy) return;
    setBusy(true);
    try {
      await deletePaperExam(exam.id);
      toast(tr(fPaper, 'editor.deleted'), 'success');
      navigate(P.paperExams(exam.classId));
    } catch (e) {
      toast(errorMessage(e, tr(fPaper, 'editor.deleteFailed')), 'danger');
    } finally {
      setBusy(false);
    }
  };

  const handlePublish = async () => {
    if (!exam || busy) return;
    setBusy(true);
    try {
      const res = await publishPaperExam(exam.id);
      await q.reload();
      await qResults.reload();
      setConfirmPublish(false);
      toast(
        tr(fPaper, 'editor.published', { count: res.gradedCount }),
        'success',
      );
    } catch (e) {
      toast(errorMessage(e, tr(fPaper, 'editor.publishFailed')), 'danger');
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadExam = async (code: string) => {
    if (!exam) return;
    try {
      await downloadPaperExamPdf(exam.id, code);
    } catch (e) {
      toast(
        errorMessage(e, tr(fPaper, 'editor.examDownloadFailed', { code })),
        'danger',
      );
    }
  };

  const handleDownloadSheets = async (kind: 'sheet' | 'roster-sheets') => {
    if (!exam) return;
    try {
      await downloadPaperSheetsPdf(exam.id, kind);
    } catch (e) {
      toast(
        errorMessage(e, tr(fPaper, 'editor.sheetsDownloadFailed')),
        'danger',
      );
    }
  };

  const handleDownloadResultsExcel = async () => {
    if (!exam) return;
    try {
      await downloadPaperExamResultsExcel(exam.id);
    } catch (e) {
      toast(
        errorMessage(e, tr(fPaper, 'editor.excelDownloadFailed')),
        'danger',
      );
    }
  };

  const openEditAnswer = (idx: number, qItem: AnyQuestionSnapshot) => {
    setEditingQuestion({ index: idx, question: qItem });
    const type = qItem.type ?? 'SINGLE_CHOICE';
    if (type === 'SINGLE_CHOICE') {
      setEditSingle('correctIndex' in qItem ? qItem.correctIndex : 0);
    } else if (type === 'MULTIPLE_CHOICE') {
      setEditMulti(
        'correctIndexes' in qItem && Array.isArray(qItem.correctIndexes)
          ? [...qItem.correctIndexes]
          : [0],
      );
    } else if (type === 'TRUE_FALSE') {
      setEditTf('correct' in qItem ? Boolean(qItem.correct) : true);
    }
  };

  const handleSaveAnswerKey = async () => {
    if (!exam || !editingQuestion || busy) return;
    setBusy(true);
    try {
      const type = editingQuestion.question.type ?? 'SINGLE_CHOICE';
      let body: Parameters<typeof updatePaperAnswerKey>[2] = {};
      if (type === 'SINGLE_CHOICE') {
        body = { correctIndex: editSingle };
      } else if (type === 'MULTIPLE_CHOICE') {
        body = { correctIndexes: editMulti };
      } else if (type === 'TRUE_FALSE') {
        body = { correct: editTf };
      }
      const updated = await updatePaperAnswerKey(
        exam.id,
        editingQuestion.index,
        body,
      );
      q.setData(updated);
      await qResults.reload();
      setEditingQuestion(null);
      toast(tr(fPaper, 'editor.answerSaved'), 'success');
    } catch (e) {
      toast(errorMessage(e, tr(fPaper, 'editor.answerFailed')), 'danger');
    } finally {
      setBusy(false);
    }
  };

  const results = qResults.data;
  const hasDuplicates = results?.rows.some((r) => r.duplicate);

  const backToList = exam && (
    <Button
      variant="secondary"
      icon={ArrowLeft}
      to={P.paperExams(exam.classId)}
    >
      {t('editor.backToList')}
    </Button>
  );

  return (
    <PageShell
      parent="groups"
      title={t('editor.titleFallback')}
      name={exam?.title}
      sub={
        exam
          ? t('editor.sub', {
              className: exam.className,
              date: new Date(exam.createdAt).toLocaleDateString(localeTag),
            })
          : undefined
      }
      actions={
        exam && isDraft ? (
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 8,
              alignItems: 'center',
            }}
          >
            {backToList}
            {isModified && (
              <Button onClick={() => void handleSave()} disabled={busy}>
                {tc('action.saveChanges')}
              </Button>
            )}
            <Button
              variant="secondary"
              icon={RefreshCw}
              onClick={() => void handleRegenerateVersions()}
              disabled={busy}
            >
              {t('editor.reshuffle')}
            </Button>
            {/* Một nút nổi: Lưu thay đổi khi đang sửa, không thì Chốt đề. */}
            <Button
              variant={isModified ? 'secondary' : 'primary'}
              icon={Lock}
              onClick={() => setConfirmLock(true)}
              disabled={busy}
            >
              {t('editor.lock')}
            </Button>
            <Button
              variant="danger-flat"
              icon={Trash2}
              onClick={() => setConfirmDelete(true)}
              disabled={busy}
            >
              {t('editor.delete')}
            </Button>
          </div>
        ) : exam ? (
          <>
            {backToList}
            <Button
              variant="secondary"
              icon={FileSpreadsheet}
              onClick={() => void handleDownloadResultsExcel()}
              disabled={busy}
            >
              {t('editor.exportExcel')}
            </Button>
            {exam.status === 'SCANNING' && (
              <>
                <Button
                  variant="secondary"
                  icon={Send}
                  onClick={() => setConfirmPublish(true)}
                  disabled={busy}
                >
                  {t('editor.publish')}
                </Button>
                <Button icon={ScanLine} to={P.paperScan(exam.id)}>
                  {ts('scan.open')}
                </Button>
              </>
            )}
          </>
        ) : undefined
      }
    >
      <Gate
        state={q.state}
        retry={q.retry}
        apiError={q.error}
        loading={
          <div style={{ display: 'grid', gap: 16 }}>
            <SkelCards n={2} />
          </div>
        }
        error={{ title: t('editor.loadFailed') }}
      >
        {exam && (
          <div style={{ display: 'grid', gap: 24 }}>
            {/* Status overview card */}
            <Card style={{ padding: 20 }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 12,
                }}
              >
                <div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      marginBottom: 4,
                    }}
                  >
                    <span className="h3">{exam.title}</span>
                    <Badge bg={PAPER_EXAM_STATUS[exam.status].bg}>
                      {t(`status.${exam.status}`)}
                    </Badge>
                  </div>
                  <p className="sm muted">
                    {t('editor.overview', {
                      layout: exam.layout,
                      capacity: LAYOUT_CAPACITY[exam.layout],
                      questions: exam.questions.length,
                      versions: exam.versions.length,
                    })}
                  </p>
                </div>

                {exam.status === 'SCANNING' && (
                  <div
                    className="sm info"
                    style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                  >
                    <CheckCircle2 size={16} style={{ flexShrink: 0 }} />
                    <span>{t('editor.scanningInfo')}</span>
                  </div>
                )}
                {exam.status === 'PUBLISHED' && (
                  <div
                    className="sm success"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      color: 'var(--success)',
                    }}
                  >
                    <CheckCircle2 size={16} />
                    <span>
                      {t('editor.publishedAt', {
                        time: exam.publishedAt
                          ? new Date(exam.publishedAt).toLocaleString(localeTag)
                          : '',
                      })}
                    </span>
                  </div>
                )}
              </div>

              {isDraft && (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                    gap: 16,
                    marginTop: 16,
                    paddingTop: 16,
                    borderTop: '1px solid var(--border)',
                  }}
                >
                  <TextField
                    label={t('editor.name')}
                    value={curTitle}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                  <SelectField
                    label={t('editor.layout')}
                    value={curLayout}
                    onChange={(e) =>
                      setLayout(e.target.value as PaperSheetLayout)
                    }
                    options={(['Q20', 'Q40', 'Q60'] as const).map((v) => ({
                      value: v,
                      label: t('editor.layoutOption', {
                        layout: v,
                        count: LAYOUT_CAPACITY[v],
                      }),
                    }))}
                  />
                  <SelectField
                    label={t('editor.versions')}
                    value={String(curVersionCount)}
                    onChange={(e) => setVersionCount(Number(e.target.value))}
                    options={VERSION_OPTIONS.map((o) => ({
                      value: o.value,
                      label: t(o.label),
                    }))}
                  />
                </div>
              )}
            </Card>

            {/* Section tabs when in SCANNING or PUBLISHED */}
            {isScanningOrPublished && (
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 8,
                  borderBottom: '1px solid var(--border)',
                  paddingBottom: 4,
                }}
              >
                <Button
                  variant="soft"
                  aria-pressed={activeSection === 'sheets'}
                  icon={ScanText}
                  onClick={() => setActiveSection('sheets')}
                >
                  {exam.needsReviewCount > 0
                    ? ts('list.tabCount', { count: exam.needsReviewCount })
                    : ts('list.tab')}
                </Button>
                <Button
                  variant="soft"
                  aria-pressed={activeSection === 'results'}
                  icon={BarChart2}
                  onClick={() => setActiveSection('results')}
                >
                  {t('editor.tabResults')}
                </Button>
                <Button
                  variant="soft"
                  aria-pressed={activeSection === 'versions'}
                  icon={Shuffle}
                  onClick={() => setActiveSection('versions')}
                >
                  {t('editor.tabVersions')}
                </Button>
              </div>
            )}

            {isScanningOrPublished && activeSection === 'sheets' && (
              <PaperSheets exam={exam} />
            )}

            {/* RESULTS VIEW */}
            {isScanningOrPublished && activeSection === 'results' && (
              <div style={{ display: 'grid', gap: 20 }}>
                {/* Stats summary */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                    gap: 16,
                  }}
                >
                  <Card style={{ padding: 16 }}>
                    <Stat
                      label={t('results.sheetCount')}
                      value={results?.sheetCount ?? 0}
                    />
                  </Card>
                  <Card style={{ padding: 16 }}>
                    <Stat
                      label={t('results.confirmedCount')}
                      value={results?.confirmedCount ?? 0}
                      color="var(--success)"
                    />
                  </Card>
                  <Card style={{ padding: 16 }}>
                    <Stat
                      label={t('results.average')}
                      value={results?.averageGrade10 ?? 0}
                    />
                  </Card>
                  <Card style={{ padding: 16 }}>
                    <Stat
                      label={t('results.accuracy')}
                      value={`${Math.round(results?.averageAccuracy ?? 0)}%`}
                    />
                  </Card>
                </div>

                {/* Duplicates warning */}
                {hasDuplicates && (
                  <Notice tone="danger" title={t('results.duplicateTitle')}>
                    {t('results.duplicateText')}
                  </Notice>
                )}

                {/* Missing students warning */}
                {results?.missingStudents &&
                  results.missingStudents.length > 0 && (
                    <Notice
                      tone="warning"
                      title={t('results.missingTitle', {
                        count: results.missingStudents.length,
                      })}
                    >
                      <div className="sm" style={{ marginTop: 4 }}>
                        {results.missingStudents
                          .map(
                            (s) =>
                              `${s.name}${s.studentId ? ` (${s.studentId})` : ''}`,
                          )
                          .join(', ')}
                      </div>
                    </Notice>
                  )}

                {/* Results table */}
                <Card style={{ padding: 20 }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: 16,
                      flexWrap: 'wrap',
                      gap: 8,
                    }}
                  >
                    <h3
                      className="h4"
                      style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                    >
                      <Users size={18} />{' '}
                      {t('results.rowsTitle', {
                        count: results?.rows.length ?? 0,
                      })}
                    </h3>
                    <Button
                      variant="secondary"
                      icon={Download}
                      onClick={() => void handleDownloadResultsExcel()}
                    >
                      {t('results.downloadExcel')}
                    </Button>
                  </div>

                  {!results || results.rows.length === 0 ? (
                    <p className="sm muted">{t('results.noRows')}</p>
                  ) : (
                    <div style={{ overflowX: 'auto' }}>
                      <table
                        style={{
                          width: '100%',
                          borderCollapse: 'collapse',
                          fontSize: 14,
                        }}
                      >
                        <thead>
                          <tr
                            style={{
                              borderBottom: '1px solid var(--border)',
                              textAlign: 'left',
                            }}
                          >
                            <th style={{ padding: '8px 12px' }}>
                              {t('results.headStudentId')}
                            </th>
                            <th style={{ padding: '8px 12px' }}>
                              {t('results.headName')}
                            </th>
                            <th style={{ padding: '8px 12px' }}>
                              {t('results.headVersion')}
                            </th>
                            <th style={{ padding: '8px 12px' }}>
                              {t('results.headStatus')}
                            </th>
                            <th style={{ padding: '8px 12px' }}>
                              {t('results.headCorrect')}
                            </th>
                            <th style={{ padding: '8px 12px' }}>
                              {t('results.headGrade')}
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {results.rows.map((row) => (
                            <tr
                              key={row.sheetId}
                              style={{
                                borderBottom: '1px solid var(--border)',
                                background: row.duplicate
                                  ? 'var(--danger-bg)'
                                  : undefined,
                              }}
                            >
                              <td style={{ padding: '10px 12px' }}>
                                <div
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 6,
                                  }}
                                >
                                  <strong>{row.studentId || '—'}</strong>
                                  {row.duplicate && (
                                    <Badge tone="danger">
                                      <span
                                        style={{
                                          color: 'var(--danger)',
                                          display: 'flex',
                                          alignItems: 'center',
                                          gap: 2,
                                        }}
                                      >
                                        <AlertTriangle size={12} />{' '}
                                        {t('results.duplicate')}
                                      </span>
                                    </Badge>
                                  )}
                                </div>
                              </td>
                              <td style={{ padding: '10px 12px' }}>
                                {row.name || '—'}
                              </td>
                              <td style={{ padding: '10px 12px' }}>
                                {row.versionCode ? (
                                  <Badge tone="neutral">
                                    {t('results.versionBadge', {
                                      code: row.versionCode,
                                    })}
                                  </Badge>
                                ) : (
                                  '—'
                                )}
                              </td>
                              <td style={{ padding: '10px 12px' }}>
                                <Badge tone="success">
                                  {t('results.confirmed')}
                                </Badge>
                              </td>
                              <td style={{ padding: '10px 12px' }}>
                                <strong>{row.result?.correctCount ?? 0}</strong>{' '}
                                / {exam.questions.length}
                              </td>
                              <td style={{ padding: '10px 12px' }}>
                                <strong
                                  style={{
                                    fontSize: 16,
                                    color:
                                      (row.result?.grade10 ?? 0) >= 5
                                        ? 'var(--success)'
                                        : 'var(--danger)',
                                  }}
                                >
                                  {row.result?.grade10?.toFixed(2) ?? '0.00'}
                                </strong>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </Card>

                {/* Question Statistics */}
                <Card style={{ padding: 20 }}>
                  <h3
                    className="h4"
                    style={{
                      marginBottom: 16,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                    }}
                  >
                    <BarChart2 size={18} />{' '}
                    {t('results.statsTitle', {
                      count: results?.questions.length ?? 0,
                    })}
                  </h3>

                  <div style={{ display: 'grid', gap: 16 }}>
                    {results?.questions.map((qStat) => (
                      <div
                        key={qStat.index}
                        style={{
                          padding: 16,
                          borderRadius: 8,
                          border: '1px solid var(--border)',
                          background: 'var(--muted)',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'flex-start',
                            flexWrap: 'wrap',
                            gap: 8,
                            marginBottom: 8,
                          }}
                        >
                          <div>
                            <strong>
                              {t('results.questionLine', {
                                n: qStat.index + 1,
                                text: qStat.text,
                              })}
                            </strong>
                            <div className="sm muted" style={{ marginTop: 2 }}>
                              {t('results.answered', {
                                answered: qStat.answeredCount,
                                correct: qStat.correctCount,
                              })}
                            </div>
                          </div>
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 8,
                            }}
                          >
                            <Badge
                              bg={
                                qStat.accuracy >= 0.7
                                  ? 'var(--success-bg)'
                                  : qStat.accuracy >= 0.4
                                    ? 'var(--warning-bg)'
                                    : 'var(--danger-bg)'
                              }
                            >
                              {t('results.accuracyBadge', {
                                percent: Math.round(qStat.accuracy * 100),
                              })}
                            </Badge>
                          </div>
                        </div>

                        {/* Breakdown per option */}
                        <div
                          style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            gap: 8,
                            marginTop: 10,
                          }}
                        >
                          {qStat.optionCounts.map((cnt, optIdx) => {
                            const label =
                              qStat.type === 'TRUE_FALSE'
                                ? optIdx === 0
                                  ? t('answer.true')
                                  : t('answer.false')
                                : String.fromCharCode(65 + optIdx);
                            const isWrongMost =
                              qStat.mostChosenWrong === optIdx;
                            return (
                              <div
                                key={optIdx}
                                style={{
                                  padding: '4px 10px',
                                  borderRadius: 4,
                                  background: isWrongMost
                                    ? 'var(--danger-bg)'
                                    : 'var(--surface)',
                                  border: isWrongMost
                                    ? '1px solid var(--danger)'
                                    : '1px solid var(--border)',
                                  fontSize: 13,
                                }}
                              >
                                <strong>{label}:</strong>{' '}
                                {t('results.optionCount', { count: cnt })}
                                {isWrongMost && (
                                  <span
                                    style={{
                                      color: 'var(--danger)',
                                      marginLeft: 4,
                                      fontWeight: 500,
                                    }}
                                  >
                                    {t('results.mostWrong')}
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </Card>
              </div>
            )}

            {/* VERSIONS & QUESTIONS VIEW */}
            {(isDraft || activeSection === 'versions') && (
              <div style={{ display: 'grid', gap: 24 }}>
                {/* In ấn & Tải PDF */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
                    gap: 16,
                  }}
                >
                  {/* Xuất đề thi */}
                  <Card style={{ padding: 20 }}>
                    <h3
                      className="h4"
                      style={{
                        marginBottom: 8,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                      }}
                    >
                      <Download size={18} /> {t('versions.examTitle')}
                    </h3>
                    <p className="sm muted" style={{ marginBottom: 16 }}>
                      {t('versions.examText')}
                    </p>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      {exam.versions.map((v) => (
                        <Button
                          key={v.code}
                          variant="secondary"
                          onClick={() => void handleDownloadExam(v.code)}
                        >
                          {t('versions.examButton', { code: v.code })}
                        </Button>
                      ))}
                    </div>
                  </Card>

                  {/* Xuất phiếu trả lời */}
                  <Card style={{ padding: 20 }}>
                    <h3
                      className="h4"
                      style={{
                        marginBottom: 8,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                      }}
                    >
                      <Download size={18} /> {t('versions.sheetTitle')}
                    </h3>
                    <p className="sm muted" style={{ marginBottom: 16 }}>
                      {t('versions.sheetText')}
                    </p>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      <Button
                        variant="secondary"
                        onClick={() => void handleDownloadSheets('sheet')}
                      >
                        {t('versions.blankSheet')}
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={() =>
                          void handleDownloadSheets('roster-sheets')
                        }
                      >
                        {t('versions.rosterSheet')}
                      </Button>
                    </div>
                  </Card>
                </div>

                {/* Cảnh báo câu hỏi bị loại */}
                {exam.excludedQuestions &&
                  exam.excludedQuestions.length > 0 && (
                    <Notice
                      tone="warning"
                      title={t('versions.excludedTitle', {
                        count: exam.excludedQuestions.length,
                      })}
                    >
                      <ul style={{ margin: '8px 0 0 20px', padding: 0 }}>
                        {exam.excludedQuestions.map((ex, i) => (
                          <li key={i} className="sm">
                            {t('versions.excludedItem', {
                              n: ex.quizIndex + 1,
                              type: ex.type,
                              text: ex.text,
                            })}
                          </li>
                        ))}
                      </ul>
                    </Notice>
                  )}

                {/* Chi tiết các mã đề */}
                <Card style={{ padding: 20 }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: 16,
                    }}
                  >
                    <h3
                      className="h4"
                      style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                    >
                      <Shuffle size={18} />{' '}
                      {t('versions.listTitle', { count: exam.versions.length })}
                    </h3>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      gap: 8,
                      marginBottom: 16,
                      borderBottom: '1px solid var(--border)',
                      paddingBottom: 8,
                    }}
                  >
                    {exam.versions.map((v, idx) => (
                      <Button
                        key={v.code}
                        variant="soft"
                        aria-pressed={activeVersionTab === idx}
                        onClick={() => setActiveVersionTab(idx)}
                      >
                        {t('versions.tab', { code: v.code })}
                      </Button>
                    ))}
                  </div>

                  {exam.versions[activeVersionTab] && (
                    <div>
                      <p className="sm muted" style={{ marginBottom: 12 }}>
                        {t('versions.orderIntro', {
                          count:
                            exam.versions[activeVersionTab].questionOrder
                              .length,
                          code: exam.versions[activeVersionTab].code,
                        })}
                      </p>
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns:
                            'repeat(auto-fill, minmax(180px, 1fr))',
                          gap: 8,
                        }}
                      >
                        {exam.versions[activeVersionTab].questionOrder.map(
                          (origQIdx, printIdx) => {
                            const optOrder =
                              exam.versions[activeVersionTab].optionOrders[
                                printIdx
                              ];
                            return (
                              <div
                                key={printIdx}
                                style={{
                                  padding: '8px 12px',
                                  background: 'var(--muted)',
                                  borderRadius: 6,
                                  fontSize: 13,
                                }}
                              >
                                <strong>
                                  {t('versions.printedQuestion', {
                                    n: printIdx + 1,
                                  })}
                                </strong>
                                :{' '}
                                {t('versions.originalQuestion', {
                                  n: origQIdx + 1,
                                })}
                                {optOrder && (
                                  <div className="sm muted">
                                    {t('versions.optionOrder', {
                                      order: optOrder.join(', '),
                                    })}
                                  </div>
                                )}
                              </div>
                            );
                          },
                        )}
                      </div>
                    </div>
                  )}
                </Card>

                {/* Danh sách câu hỏi */}
                <Card style={{ padding: 20 }}>
                  <h3 className="h4" style={{ marginBottom: 16 }}>
                    {t('versions.contentTitle', {
                      count: exam.questions.length,
                    })}
                  </h3>
                  <div style={{ display: 'grid', gap: 16 }}>
                    {exam.questions.map((qItem, idx) => (
                      <div
                        key={idx}
                        style={{
                          padding: 16,
                          borderRadius: 8,
                          border: '1px solid var(--border)',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            marginBottom: 8,
                          }}
                        >
                          <strong>
                            {t('results.questionLine', {
                              n: idx + 1,
                              text: qItem.text,
                            })}
                          </strong>
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 8,
                            }}
                          >
                            {exam.status === 'SCANNING' && (
                              <Button
                                variant="secondary"
                                icon={Edit3}
                                onClick={() => openEditAnswer(idx, qItem)}
                              >
                                {t('versions.editAnswer')}
                              </Button>
                            )}
                            <Badge tone="neutral">
                              {qItem.type ?? 'SINGLE_CHOICE'}
                            </Badge>
                          </div>
                        </div>

                        {'options' in qItem && Array.isArray(qItem.options) && (
                          <div
                            style={{
                              display: 'grid',
                              gridTemplateColumns:
                                'repeat(auto-fit, minmax(200px, 1fr))',
                              gap: 8,
                              marginTop: 8,
                            }}
                          >
                            {qItem.options.map((opt, oIdx) => {
                              const letter = String.fromCharCode(65 + oIdx);
                              const isCorrect =
                                'correctIndex' in qItem
                                  ? qItem.correctIndex === oIdx
                                  : 'correctIndexes' in qItem &&
                                      Array.isArray(qItem.correctIndexes)
                                    ? qItem.correctIndexes.includes(oIdx)
                                    : false;
                              return (
                                <div
                                  key={oIdx}
                                  style={{
                                    padding: '6px 10px',
                                    borderRadius: 4,
                                    background: isCorrect
                                      ? 'var(--success-bg)'
                                      : 'var(--muted)',
                                    border: isCorrect
                                      ? '1px solid var(--success)'
                                      : '1px solid transparent',
                                    fontSize: 13,
                                  }}
                                >
                                  <strong>{letter}.</strong> {opt}{' '}
                                  {isCorrect && '✓'}
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {qItem.type === 'TRUE_FALSE' && (
                          <div
                            style={{ display: 'flex', gap: 12, marginTop: 8 }}
                          >
                            <span className="sm">
                              {t('versions.correctAnswer')}{' '}
                              <strong>
                                {'correct' in qItem && qItem.correct
                                  ? t('answer.true')
                                  : t('answer.false')}
                              </strong>
                            </span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </Card>
              </div>
            )}
          </div>
        )}
      </Gate>

      {/* Dialog Sửa đáp án câu hỏi */}
      {editingQuestion && (
        <Dialog
          title={t('editAnswer.title', { n: editingQuestion.index + 1 })}
          onClose={() => setEditingQuestion(null)}
          actions={
            <>
              <Button
                variant="ghost"
                onClick={() => setEditingQuestion(null)}
                disabled={busy}
              >
                {tc('action.cancel')}
              </Button>
              <Button
                onClick={() => void handleSaveAnswerKey()}
                disabled={busy}
              >
                {t('editAnswer.submit')}
              </Button>
            </>
          }
        >
          <div style={{ display: 'grid', gap: 16 }}>
            <Notice tone="info" title={t('editAnswer.noticeTitle')}>
              {t('editAnswer.noticeText')}
            </Notice>

            <div>
              <strong>{t('editAnswer.question')}</strong>
              <p style={{ marginTop: 4 }}>{editingQuestion.question.text}</p>
            </div>

            {/* SINGLE_CHOICE */}
            {(!editingQuestion.question.type ||
              editingQuestion.question.type === 'SINGLE_CHOICE') &&
              'options' in editingQuestion.question &&
              Array.isArray(editingQuestion.question.options) && (
                <div>
                  <p
                    id="paper-edit-one"
                    className="sm"
                    style={{
                      fontWeight: 600,
                      display: 'block',
                      marginBottom: 8,
                    }}
                  >
                    {t('editAnswer.chooseOne')}
                  </p>
                  <div
                    role="group"
                    aria-labelledby="paper-edit-one"
                    style={{ display: 'grid', gap: 8 }}
                  >
                    {editingQuestion.question.options.map((opt, oIdx) => {
                      const isSelected = editSingle === oIdx;
                      return (
                        <button
                          type="button"
                          key={oIdx}
                          aria-pressed={isSelected}
                          onClick={() => setEditSingle(oIdx)}
                          style={{
                            ...OPTION_BUTTON_RESET,
                            padding: '10px 14px',
                            borderRadius: 6,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            background: isSelected
                              ? 'var(--info-bg)'
                              : 'var(--muted)',
                            border: isSelected
                              ? '2px solid var(--primary)'
                              : '1px solid var(--border)',
                          }}
                        >
                          <span>
                            <strong>{String.fromCharCode(65 + oIdx)}.</strong>{' '}
                            {opt}
                          </span>
                          {isSelected && (
                            <Check size={18} color="var(--primary)" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

            {/* MULTIPLE_CHOICE */}
            {editingQuestion.question.type === 'MULTIPLE_CHOICE' &&
              'options' in editingQuestion.question &&
              Array.isArray(editingQuestion.question.options) && (
                <div>
                  <p
                    id="paper-edit-many"
                    className="sm"
                    style={{
                      fontWeight: 600,
                      display: 'block',
                      marginBottom: 8,
                    }}
                  >
                    {t('editAnswer.chooseMany')}
                  </p>
                  <div
                    role="group"
                    aria-labelledby="paper-edit-many"
                    style={{ display: 'grid', gap: 8 }}
                  >
                    {editingQuestion.question.options.map((opt, oIdx) => {
                      const isSelected = editMulti.includes(oIdx);
                      return (
                        <button
                          type="button"
                          key={oIdx}
                          aria-pressed={isSelected}
                          onClick={() => {
                            if (isSelected) {
                              if (editMulti.length > 1) {
                                setEditMulti(
                                  editMulti.filter((k) => k !== oIdx),
                                );
                              }
                            } else {
                              setEditMulti(
                                [...editMulti, oIdx].sort((a, b) => a - b),
                              );
                            }
                          }}
                          style={{
                            ...OPTION_BUTTON_RESET,
                            padding: '10px 14px',
                            borderRadius: 6,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            background: isSelected
                              ? 'var(--info-bg)'
                              : 'var(--muted)',
                            border: isSelected
                              ? '2px solid var(--primary)'
                              : '1px solid var(--border)',
                          }}
                        >
                          <span>
                            <strong>{String.fromCharCode(65 + oIdx)}.</strong>{' '}
                            {opt}
                          </span>
                          {isSelected && (
                            <Check size={18} color="var(--primary)" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

            {/* TRUE_FALSE */}
            {editingQuestion.question.type === 'TRUE_FALSE' && (
              <div>
                <p
                  id="paper-edit-tf"
                  className="sm"
                  style={{ fontWeight: 600, display: 'block', marginBottom: 8 }}
                >
                  {t('editAnswer.chooseOne')}
                </p>
                <div
                  role="group"
                  aria-labelledby="paper-edit-tf"
                  style={{ display: 'flex', gap: 12 }}
                >
                  <Button
                    variant="soft"
                    aria-pressed={editTf}
                    onClick={() => setEditTf(true)}
                  >
                    {t('answer.true')}
                  </Button>
                  <Button
                    variant="soft"
                    aria-pressed={!editTf}
                    onClick={() => setEditTf(false)}
                  >
                    {t('answer.false')}
                  </Button>
                </div>
              </div>
            )}
          </div>
        </Dialog>
      )}

      {/* Confirmation publish dialog */}
      {confirmPublish && (
        <Dialog
          title={t('publish.title')}
          onClose={() => setConfirmPublish(false)}
          actions={
            <>
              <Button
                variant="ghost"
                onClick={() => setConfirmPublish(false)}
                disabled={busy}
              >
                {tc('action.cancel')}
              </Button>
              <Button
                variant="deep"
                onClick={() => void handlePublish()}
                disabled={busy || unsent > 0}
              >
                {t('publish.confirm')}
              </Button>
            </>
          }
        >
          <div style={{ display: 'grid', gap: 12 }}>
            <p>
              {t('publish.gradebookBefore')}{' '}
              <strong>{t('publish.gradebook')}</strong>{' '}
              {t('publish.gradebookAfter')}
            </p>
            <p className="sm muted">
              {t('publish.statusBefore')}{' '}
              <strong>{t('status.PUBLISHED')}</strong>{' '}
              {t('publish.statusAfter')}
            </p>
            {unsent > 0 && (
              <Notice
                tone="warning"
                title={ts('scan.pendingTitle', { count: unsent })}
              >
                {ts('scan.pendingPublish')}
              </Notice>
            )}
            {results && results.missingStudents.length > 0 && (
              <Notice
                tone="warning"
                title={t('publish.missingTitle', {
                  count: results.missingStudents.length,
                })}
              >
                {t('publish.missingText')}
              </Notice>
            )}
          </div>
        </Dialog>
      )}

      {/* Confirmation lock dialog */}
      {confirmLock && (
        <Dialog
          title={t('lock.title')}
          onClose={() => setConfirmLock(false)}
          actions={
            <>
              <Button
                variant="ghost"
                onClick={() => setConfirmLock(false)}
                disabled={busy}
              >
                {tc('action.cancel')}
              </Button>
              <Button onClick={() => void handleLock()} disabled={busy}>
                {t('lock.confirm')}
              </Button>
            </>
          }
        >
          <p>
            {t('lock.before')} <strong>{t('status.SCANNING')}</strong>
            {t('lock.after')}
          </p>
        </Dialog>
      )}

      {/* Confirmation delete dialog */}
      {confirmDelete && (
        <Dialog
          title={t('remove.title')}
          onClose={() => setConfirmDelete(false)}
          actions={
            <>
              <Button
                variant="ghost"
                onClick={() => setConfirmDelete(false)}
                disabled={busy}
              >
                {tc('action.cancel')}
              </Button>
              <Button
                variant="danger"
                onClick={() => void handleDelete()}
                disabled={busy}
              >
                {t('remove.confirm')}
              </Button>
            </>
          }
        >
          <p>{t('remove.text')}</p>
        </Dialog>
      )}
    </PageShell>
  );
}
