'use client';

import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Ban,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  PAPER_LIMITS,
  PAPER_RECOGNITION,
  type PaperExamDetail,
  type PaperSheetDetail,
} from '@classail/contracts';
import { useNavigate, useParams } from '@classail/web-core/router';
import { errorMessage, fieldErrors } from '@classail/web-core/api';
import { useApiQuery } from '@classail/web-core/query';
import { common, tr, useT } from '@classail/web-core/i18n';
import {
  Badge,
  Button,
  Dialog,
  Notice,
  SelectField,
  SkelCards,
  TextField,
  toast,
} from '@classail/ui';
import { PageShell } from '../../shells';
import { P } from '../../routes';
import { fPaperScan } from '@/lib/i18n/messages/f-paper-scan';
import { Gate } from './Gate';
import {
  getPaperExam,
  getPaperExamResults,
  getPaperSheet,
  listPaperSheets,
  updatePaperSheet,
} from './paperApi';
import { SHEET_TONE, issueText, sheetSummary } from './paperSheetLabels';

const LETTERS = ['A', 'B', 'C', 'D', 'E'];
const ZOOMS = [1, 1.6, 2.4];
const ID_PATTERN = new RegExp(`^\\d{${PAPER_LIMITS.studentIdDigits}}$`);

const isFaint = (fill: number | undefined) =>
  fill !== undefined &&
  fill >= PAPER_RECOGNITION.ambiguousFill &&
  fill < PAPER_RECOGNITION.markedFill;

/** Câu ở vị trí in `p` cần nhìn kỹ: có ô tô mờ, hoặc câu một đáp án tô nhiều ô. */
function isFlagged(
  sheet: PaperSheetDetail,
  exam: PaperExamDetail,
  versionCode: string,
  marks: number[][],
  p: number,
): boolean {
  if (sheet.recognition.fill[p]?.some(isFaint)) return true;
  if (marks[p].length < 2) return false;
  const version = exam.versions.find((v) => v.code === versionCode);
  const question = version && exam.questions[version.questionOrder[p]];
  return !!question && question.type !== 'MULTIPLE_CHOICE';
}

/**
 * Xem lại một phiếu (F22, RB-50, RB-74): ảnh phiếu cạnh phần máy đọc được; sửa MSSV, mã đề, ô tô theo thứ tự in rồi xác
 * nhận hoặc loại. Xong một phiếu thì mở phiếu cần xem lại kế tiếp.
 */
export default function PaperSheetReview() {
  const { sheetId = '' } = useParams<{ sheetId: string }>();
  const navigate = useNavigate();
  const t = useT(fPaperScan);
  const tc = useT(common);
  const q = useApiQuery(['paper-sheet', sheetId], () => getPaperSheet(sheetId));
  const sheet = q.data;
  const examId = sheet?.examId ?? '';
  const [examKey, setExamKey] = useState('');
  useEffect(() => {
    if (examId) setExamKey(examId);
  }, [examId]);
  const enabled = !!examKey;
  const exam = useApiQuery(
    ['paper-exam', examKey],
    () => getPaperExam(examKey),
    { enabled },
  );
  const todo = useApiQuery(
    ['paper-sheets', examKey, 'NEEDS_REVIEW', 'queue'],
    () => listPaperSheets(examKey, { status: 'NEEDS_REVIEW', pageSize: 100 }),
    { enabled },
  );
  // Sinh viên chưa có phiếu: gợi ý khi máy không đọc được MSSV. Không tải được thì vẫn gõ tay được.
  const results = useApiQuery(
    ['paper-exam-results', examKey],
    () => getPaperExamResults(examKey),
    { enabled },
  );

  const [studentId, setStudentId] = useState('');
  const [versionCode, setVersionCode] = useState('');
  const [marks, setMarks] = useState<number[][]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [confirmReject, setConfirmReject] = useState(false);
  const [zoom, setZoom] = useState(0);
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    if (!sheet) return;
    setStudentId(sheet.studentId ?? '');
    setVersionCode(sheet.versionCode ?? '');
    setMarks(sheet.marks.map((row) => [...row]));
    setErrors({});
    setImageFailed(false);
    setZoom(0);
  }, [sheet]);

  const queue = todo.data?.data ?? [];
  const at = queue.findIndex((s) => s.id === sheetId);
  const next = [
    ...queue.slice(at + 1),
    ...queue.slice(0, Math.max(0, at)),
  ].find((s) => s.id !== sheetId);
  const left = todo.data?.meta.total ?? exam.data?.needsReviewCount ?? 0;

  const locked = exam.data?.status !== 'SCANNING';
  const wrongExam = !!sheet?.issues.includes('WRONG_EXAM');
  const flagged =
    sheet && exam.data
      ? marks.flatMap((_, p) =>
          isFlagged(sheet, exam.data as PaperExamDetail, versionCode, marks, p)
            ? [p]
            : [],
        )
      : [];

  const toggle = (p: number, j: number) =>
    setMarks((prev) =>
      prev.map((row, i) =>
        i !== p
          ? row
          : row.includes(j)
            ? row.filter((x) => x !== j)
            : [...row, j].sort((a, b) => a - b),
      ),
    );

  const save = async (status: 'CONFIRMED' | 'REJECTED') => {
    if (!sheet || busy) return;
    if (status === 'CONFIRMED') {
      const found: Record<string, string> = {};
      if (!ID_PATTERN.test(studentId))
        found.studentId = tr(fPaperScan, 'review.studentIdInvalid', {
          digits: PAPER_LIMITS.studentIdDigits,
        });
      if (!versionCode)
        found.versionCode = tr(fPaperScan, 'review.versionMissing');
      setErrors(found);
      if (Object.keys(found).length) return;
    }
    setBusy(true);
    try {
      const changed = JSON.stringify(marks) !== JSON.stringify(sheet.marks);
      await updatePaperSheet(
        sheet.id,
        status === 'REJECTED'
          ? { status }
          : {
              status,
              studentId,
              versionCode,
              // Chỉ gửi ô tô khi đã sửa: API coi có `marks` là giảng viên đã sửa tay từng ô.
              ...(changed ? { marks } : {}),
            },
      );
      setConfirmReject(false);
      // Phiếu kế tiếp hiện ra là đủ báo: thêm toast cho từng phiếu thì cả chồng phiếu che màn.
      if (next) {
        navigate(P.paperSheet(next.id), { replace: true });
      } else {
        toast(tr(fPaperScan, 'review.allDone'), 'success');
        navigate(P.paperExam(sheet.examId), { replace: true });
      }
    } catch (e) {
      setConfirmReject(false);
      setErrors(fieldErrors(e));
      toast(errorMessage(e, tr(fPaperScan, 'review.saveFailed')), 'danger');
    } finally {
      setBusy(false);
    }
  };

  return (
    <PageShell
      parent="groups"
      crumb={
        exam.data && { label: exam.data.title, to: P.paperExam(exam.data.id) }
      }
      title={t('review.title')}
      sub={exam.data && t('review.sub', { exam: exam.data.title, count: left })}
      actions={
        examKey && (
          <>
            <Button
              variant="secondary"
              icon={ArrowLeft}
              to={P.paperExam(examKey)}
            >
              {t('review.back')}
            </Button>
            {next && (
              <Button
                variant="secondary"
                icon={ArrowRight}
                to={P.paperSheet(next.id)}
                replace
              >
                {t('review.skip')}
              </Button>
            )}
          </>
        )
      }
    >
      <Gate
        state={exam.state === 'error' ? 'error' : q.state}
        retry={() => {
          q.retry();
          if (exam.state === 'error') exam.retry();
        }}
        apiError={q.error ?? exam.error}
        loading={<SkelCards n={2} />}
        error={{ title: t('review.loadFailed') }}
      >
        {sheet && exam.data && marks.length > 0 && (
          <div className="sheet-review">
            <div className="sheet-photo">
              {sheet.imageUrl && !imageFailed ? (
                <>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={ZoomOut}
                      disabled={zoom === 0}
                      onClick={() => setZoom((z) => z - 1)}
                    >
                      {t('review.zoomOut')}
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={ZoomIn}
                      disabled={zoom === ZOOMS.length - 1}
                      onClick={() => setZoom((z) => z + 1)}
                    >
                      {t('review.zoomIn')}
                    </Button>
                  </div>
                  {/* Khung cuộn nhận focus để người dùng bàn phím cuộn được ảnh đã phóng to. */}
                  <div
                    className="sheet-photo-view"
                    tabIndex={0}
                    role="group"
                    aria-label={t('review.imageAlt')}
                  >
                    <img
                      src={sheet.imageUrl}
                      alt={t('review.imageAlt')}
                      style={{ width: `${ZOOMS[zoom] * 100}%` }}
                      onError={() => setImageFailed(true)}
                    />
                  </div>
                </>
              ) : (
                <Notice
                  tone={imageFailed ? 'warning' : 'info'}
                  title={t(
                    imageFailed ? 'review.imageFailed' : 'review.noImage',
                  )}
                />
              )}
            </div>

            <div style={{ display: 'grid', gap: 16, minWidth: 0 }}>
              <div style={{ display: 'grid', gap: 6, justifyItems: 'start' }}>
                <Badge tone={SHEET_TONE[sheet.status]}>
                  {t(`status.${sheet.status}`)}
                </Badge>
                <h2 className="h3">{sheetSummary(sheet)}</h2>
              </div>
              {locked ? (
                <Notice tone="info" title={t('review.lockedTitle')}>
                  {t('review.lockedText')}
                </Notice>
              ) : wrongExam ? (
                <Notice tone="danger" title={t('review.wrongExamTitle')}>
                  {t('review.wrongExamText')}
                </Notice>
              ) : sheet.status === 'REJECTED' ? (
                <Notice tone="info" title={t('review.rejectedTitle')}>
                  {t('review.rejectedText')}
                </Notice>
              ) : (
                sheet.status === 'NEEDS_REVIEW' &&
                sheet.issues.length > 0 && (
                  <Notice tone="warning" title={issueText(sheet)} />
                )
              )}

              <div
                style={{
                  display: 'grid',
                  gap: 16,
                  gridTemplateColumns:
                    'repeat(auto-fit, minmax(min(100%, 200px), 1fr))',
                }}
              >
                <TextField
                  label={t('review.studentId')}
                  hint={locked ? undefined : t('review.studentIdHint')}
                  error={errors.studentId}
                  value={studentId}
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={PAPER_LIMITS.studentIdDigits}
                  list="sheet-students"
                  disabled={locked}
                  onChange={(e) =>
                    setStudentId(e.target.value.replace(/\D/g, ''))
                  }
                />
                <datalist id="sheet-students">
                  {results.data?.missingStudents.map(
                    (s) =>
                      s.studentId && (
                        <option key={s.accountId} value={s.studentId}>
                          {s.name}
                        </option>
                      ),
                  )}
                </datalist>
                <SelectField
                  label={t('review.version')}
                  error={errors.versionCode}
                  value={versionCode}
                  disabled={locked}
                  onChange={(e) => setVersionCode(e.target.value)}
                  options={[
                    ...(sheet.versionCode
                      ? []
                      : [{ value: '', label: t('review.versionNone') }]),
                    ...exam.data.versions.map((v) => ({
                      value: v.code,
                      label: v.code,
                    })),
                  ]}
                />
              </div>

              <section style={{ display: 'grid', gap: 8 }}>
                <h3 className="h4">{t('review.marks')}</h3>
                {flagged.length > 0 && (
                  <p className="sm" style={{ color: 'var(--warning)' }}>
                    {t('review.marksFlagged', {
                      list: flagged.map((p) => p + 1).join(', '),
                    })}
                  </p>
                )}
                {sheet.recognition.fill.some((row) => row.some(isFaint)) && (
                  <p className="sm muted">{t('review.faint')}</p>
                )}
                <div className="sheet-marks">
                  {marks.map((row, p) => (
                    <div
                      key={p}
                      className={`sheet-mark-row ${flagged.includes(p) ? 'is-flagged' : ''}`}
                    >
                      <span
                        className="num sm md"
                        style={{ width: 24, textAlign: 'right' }}
                      >
                        {p + 1}
                      </span>
                      {LETTERS.map((letter, j) => (
                        <button
                          key={letter}
                          type="button"
                          className={`sheet-bubble ${isFaint(sheet.recognition.fill[p]?.[j]) ? 'is-faint' : ''}`}
                          aria-pressed={row.includes(j)}
                          aria-label={t('review.markAria', {
                            n: p + 1,
                            letter,
                          })}
                          disabled={locked}
                          onClick={() => toggle(p, j)}
                        >
                          {letter}
                        </button>
                      ))}
                    </div>
                  ))}
                </div>
              </section>

              {!locked && (
                <div className="sheet-review-actions">
                  {sheet.status !== 'REJECTED' && (
                    <Button
                      variant="danger-flat"
                      icon={Ban}
                      disabled={busy}
                      onClick={() => setConfirmReject(true)}
                    >
                      {t('review.reject')}
                    </Button>
                  )}
                  {!wrongExam && (
                    <Button
                      icon={CheckCircle2}
                      disabled={busy}
                      onClick={() => void save('CONFIRMED')}
                    >
                      {t('review.confirm')}
                    </Button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </Gate>
      {confirmReject && (
        <Dialog
          title={t('review.rejectTitle')}
          onClose={() => setConfirmReject(false)}
          actions={
            <>
              <Button
                variant="secondary"
                onClick={() => setConfirmReject(false)}
              >
                {tc('action.cancel')}
              </Button>
              <Button
                variant="danger"
                disabled={busy}
                onClick={() => void save('REJECTED')}
              >
                {t('review.reject')}
              </Button>
            </>
          }
        >
          {t('review.rejectText')}
        </Dialog>
      )}
    </PageShell>
  );
}
