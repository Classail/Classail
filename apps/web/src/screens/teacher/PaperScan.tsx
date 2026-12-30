'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  CircleCheck,
  FileUp,
  Loader2,
  RefreshCw,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import { PAPER_LIMITS, type PaperSheetView } from '@classail/contracts';
import { useParams } from '@classail/web-core/router';
import { ApiError, errorMessage } from '@classail/web-core/api';
import { invalidateApiQueries, useApiQuery } from '@classail/web-core/query';
import { common, tr, useT } from '@classail/web-core/i18n';
import {
  Badge,
  Button,
  Card,
  Dialog,
  Ic,
  Notice,
  SkelCards,
} from '@classail/ui';
import { PageShell } from '../../shells';
import { P } from '../../routes';
import { fPaperScan } from '@/lib/i18n/messages/f-paper-scan';
import {
  UnsupportedImageError,
  isPdf,
  prepareImage,
  type ReadyImage,
} from '@/lib/paperScan/image';
import { paperScanQueue, usePaperScanQueue } from '@/lib/paperScan/uploads';
import { Gate } from './Gate';
import PaperScanCamera from './PaperScanCamera';
import { getPaperExam, uploadPaperPdf } from './paperApi';
import { SHEET_TONE, issueText, sheetSummary } from './paperSheetLabels';

/** Một phiếu (hoặc tệp hỏng) đã có kết quả trong lần mở màn này, mới nhất trước. */
interface Row {
  key: string;
  label: string;
  thumb?: string;
  sheet?: PaperSheetView;
  error?: string;
}

/** Lỗi của một tệp thành câu nói rõ phải làm gì tiếp. */
function fileError(e: unknown): string {
  if (e instanceof UnsupportedImageError)
    return tr(fPaperScan, 'scan.unsupported');
  if (e instanceof ApiError && e.status === 413)
    return tr(fPaperScan, 'scan.tooLarge');
  if (e instanceof ApiError && e.code === 'PAPER_SHEET_UNREADABLE')
    return tr(fPaperScan, 'scan.unreadable');
  return errorMessage(e);
}

/**
 * API đọc xong cả tệp mới trả lời, còn Cloudflare ngắt yêu cầu sau khoảng 100 giây: đứt giữa chừng không có nghĩa là
 * chưa lưu gì, nên nói rõ để giảng viên không chụp lại cả chồng phiếu.
 */
const pdfError = (e: unknown) =>
  e instanceof ApiError && (e.status === 0 || e.status > 500)
    ? tr(fPaperScan, 'scan.pdfInterrupted')
    : fileError(e);

/**
 * Quét phiếu trả lời trên web (F27, RB-71 đến RB-73): chụp liên tục bằng camera, hoặc tải nhiều ảnh, PDF từ máy scan. Ảnh
 * đi qua hàng đợi trong trình duyệt nên mất mạng vẫn chụp tiếp được; kết quả từng phiếu hiện ngay khi API đọc xong.
 */
export default function PaperScan() {
  const { examId = '' } = useParams<{ examId: string }>();
  const t = useT(fPaperScan);
  const tc = useT(common);
  const q = useApiQuery(['paper-exam', examId], () => getPaperExam(examId));
  const exam = q.data;
  const pending = usePaperScanQueue(examId);
  const queue = paperScanQueue();

  const [camera, setCamera] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);
  const [pdfs, setPdfs] = useState<{ id: string; name: string }[]>([]);
  const [over, setOver] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const filePicker = useRef<HTMLInputElement>(null);
  const nativeCamera = useRef<HTMLInputElement>(null);

  const push = useCallback(
    (more: Row[]) => setRows((prev) => [...more, ...prev]),
    [],
  );

  useEffect(
    () =>
      queue.onOutcome((o) => {
        if (o.item.examId !== examId) return;
        push([
          {
            key: o.item.id,
            label: o.item.name || tr(fPaperScan, 'scan.photo'),
            thumb: o.item.thumb,
            ...(o.kind === 'uploaded'
              ? { sheet: o.sheet }
              : {
                  error:
                    o.kind === 'dropped'
                      ? fileError(o.error)
                      : tr(fPaperScan, 'scan.expired'),
                }),
          },
        ]);
      }),
    [queue, examId, push],
  );

  // Số phiếu cần xem lại lấy từ API, cập nhật khi đã gửi hết.
  const settled = rows.length > 0 && pending.length === 0 && pdfs.length === 0;
  useEffect(() => {
    if (settled) void invalidateApiQueries(['paper-exam', examId]);
  }, [settled, rows.length, examId]);

  // Trình duyệt không cho cất ảnh thì đóng trang là mất: hỏi lại trước khi rời.
  const fragile = pdfs.length > 0 || (pending.length > 0 && !queue.persistent);
  useEffect(() => {
    if (!fragile) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [fragile]);

  const enqueue = useCallback(
    (image: ReadyImage, source: 'CAMERA' | 'UPLOAD', name = '') =>
      queue.add({ id: crypto.randomUUID(), examId, source, name, ...image }),
    [queue, examId],
  );

  const sendPdf = async (file: File) => {
    const id = crypto.randomUUID();
    setPdfs((p) => [...p, { id, name: file.name }]);
    try {
      const pages = await uploadPaperPdf(examId, file);
      push(
        pages.map((r) => ({
          key: `${id}-${r.page}`,
          label: tr(fPaperScan, 'scan.page', { file: file.name, page: r.page }),
          ...(r.sheet
            ? { sheet: r.sheet }
            : { error: r.error?.message ?? tr(common, 'error.generic') }),
        })),
      );
    } catch (e) {
      push([{ key: id, label: file.name, error: pdfError(e) }]);
    } finally {
      setPdfs((p) => p.filter((x) => x.id !== id));
    }
  };

  const addFiles = async (
    list: FileList | null,
    source: 'CAMERA' | 'UPLOAD',
  ) => {
    // Lần lượt từng tệp: ảnh điện thoại to, mở cùng lúc hàng chục ảnh dễ hết bộ nhớ.
    for (const file of Array.from(list ?? [])) {
      if (isPdf(file)) {
        await sendPdf(file);
        continue;
      }
      try {
        const name = source === 'UPLOAD' ? file.name : '';
        await enqueue(await prepareImage(file), source, name);
      } catch (e) {
        push([
          { key: crypto.randomUUID(), label: file.name, error: fileError(e) },
        ]);
      }
    }
  };

  const received = rows.filter((r) => r.sheet).length;
  const failed = rows.filter((r) => r.error).length;
  const firstToCheck = rows.findLast(
    (r) => r.sheet?.status === 'NEEDS_REVIEW',
  )?.sheet;
  const needsReview = exam?.needsReviewCount ?? 0;
  const latest = rows[0];
  const open = exam?.status === 'SCANNING';

  return (
    <PageShell
      parent="groups"
      crumb={exam && { label: exam.title, to: P.paperExam(examId) }}
      title={t('scan.title')}
      sub={
        exam && t('scan.sub', { exam: exam.title, className: exam.className })
      }
      actions={
        <Button variant="secondary" icon={ArrowLeft} to={P.paperExam(examId)}>
          {t('scan.back')}
        </Button>
      }
    >
      <Gate
        state={q.state}
        retry={q.retry}
        apiError={q.error}
        loading={<SkelCards n={2} />}
        error={{ title: t('scan.loadFailed') }}
      >
        {exam && !open && (
          <Notice
            tone="info"
            title={t(
              exam.status === 'DRAFT'
                ? 'scan.draftTitle'
                : 'scan.publishedTitle',
            )}
          >
            {t(
              exam.status === 'DRAFT' ? 'scan.draftText' : 'scan.publishedText',
            )}
          </Notice>
        )}
        {exam && open && (
          <div style={{ display: 'grid', gap: 24 }}>
            <div
              style={{
                display: 'grid',
                gap: 16,
                gridTemplateColumns:
                  'repeat(auto-fit, minmax(min(100%, 300px), 1fr))',
              }}
            >
              <Card
                as="section"
                style={{
                  padding: 20,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'flex-start',
                  gap: 12,
                }}
              >
                <h2 className="h3">{t('scan.cameraTitle')}</h2>
                <p className="muted">{t('scan.cameraText')}</p>
                <span style={{ flex: 1 }} />
                <Button icon={Camera} onClick={() => setCamera(true)}>
                  {t('scan.cameraOpen')}
                </Button>
              </Card>
              <Card
                as="section"
                style={{ padding: 20, display: 'grid', gap: 12 }}
              >
                <h2 className="h3">{t('scan.filesTitle')}</h2>
                <p className="muted">
                  {t('scan.filesText', { pages: PAPER_LIMITS.maxPdfPages })}
                </p>
                <div
                  className={`scan-drop ${over ? 'is-over' : ''}`}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setOver(true);
                  }}
                  onDragLeave={() => setOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setOver(false);
                    void addFiles(e.dataTransfer.files, 'UPLOAD');
                  }}
                >
                  <span className="sm muted scan-drop-text">
                    {t('scan.filesDrop')}
                  </span>
                  <Button
                    variant="secondary"
                    icon={FileUp}
                    onClick={() => filePicker.current?.click()}
                  >
                    {t('scan.filesPick')}
                  </Button>
                </div>
              </Card>
            </div>
            {/* Hai ô chọn tệp ẩn: nút ở trên mở, nên không cần tới được bằng bàn phím. */}
            <input
              ref={filePicker}
              type="file"
              multiple
              hidden
              accept="image/*,application/pdf"
              data-testid="scan-files"
              onChange={(e) => {
                void addFiles(e.target.files, 'UPLOAD');
                e.target.value = '';
              }}
            />
            <input
              ref={nativeCamera}
              type="file"
              hidden
              accept="image/*"
              capture="environment"
              onChange={(e) => {
                void addFiles(e.target.files, 'CAMERA');
                e.target.value = '';
              }}
            />

            {pending.length > 0 && (
              <Notice
                tone="warning"
                title={t('scan.pendingTitle', { count: pending.length })}
              >
                <p>
                  {t(
                    queue.persistent
                      ? 'scan.pendingText'
                      : 'scan.pendingMemory',
                  )}
                </p>
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 8,
                    marginTop: 8,
                  }}
                >
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={RefreshCw}
                    onClick={() => void queue.kick(true)}
                  >
                    {t('scan.sendNow')}
                  </Button>
                  <Button
                    size="sm"
                    variant="danger-flat"
                    icon={Trash2}
                    onClick={() => setConfirmDiscard(true)}
                  >
                    {t('scan.discard')}
                  </Button>
                </div>
              </Notice>
            )}

            <section style={{ display: 'grid', gap: 12 }}>
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 12,
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <div>
                  <h2 className="h3">{t('scan.resultsTitle')}</h2>
                  <p className="sm muted" role="status">
                    {rows.length > 0 &&
                      [
                        t('scan.received', { count: received }),
                        failed > 0 && t('scan.failed', { count: failed }),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                  </p>
                </div>
                {firstToCheck && needsReview > 0 && (
                  <Button
                    variant="secondary"
                    to={P.paperSheet(firstToCheck.id)}
                  >
                    {t('scan.review', { count: needsReview })}
                  </Button>
                )}
              </div>
              {rows.length + pending.length + pdfs.length === 0 ? (
                <p className="muted">{t('scan.resultsEmpty')}</p>
              ) : (
                <ul className="rows">
                  {pdfs.map((p) => (
                    <ScanRow
                      key={p.id}
                      title={p.name}
                      text={t('scan.sendingPdf')}
                      state="busy"
                    />
                  ))}
                  {pending.map((i) => (
                    <ScanRow
                      key={i.id}
                      thumb={i.thumb}
                      title={i.name || t('scan.photo')}
                      text={t('scan.waiting')}
                      state="busy"
                    />
                  ))}
                  {rows.map((r) =>
                    r.sheet ? (
                      <ScanRow
                        key={r.key}
                        thumb={r.thumb}
                        title={sheetSummary(r.sheet)}
                        text={issueText(r.sheet) || r.label}
                        state="ok"
                        end={
                          <>
                            <Badge tone={SHEET_TONE[r.sheet.status]}>
                              {t(`status.${r.sheet.status}`)}
                            </Badge>
                            <Button
                              size="sm"
                              variant="secondary"
                              to={P.paperSheet(r.sheet.id)}
                            >
                              {r.sheet.status === 'NEEDS_REVIEW'
                                ? t('scan.reviewOne')
                                : t('list.open')}
                            </Button>
                          </>
                        }
                      />
                    ) : (
                      <ScanRow
                        key={r.key}
                        thumb={r.thumb}
                        title={r.label}
                        text={r.error}
                        state="error"
                      />
                    ),
                  )}
                </ul>
              )}
            </section>
          </div>
        )}
      </Gate>

      {camera && exam && (
        <PaperScanCamera
          layout={exam.layout}
          waiting={pending.length}
          last={
            latest && {
              ok: latest.sheet?.status === 'CONFIRMED',
              text: latest.sheet
                ? [sheetSummary(latest.sheet), issueText(latest.sheet)]
                    .filter(Boolean)
                    .join('. ')
                : (latest.error ?? ''),
            }
          }
          onCapture={(image) => void enqueue(image, 'CAMERA')}
          onNative={() => {
            setCamera(false);
            nativeCamera.current?.click();
          }}
          onClose={() => setCamera(false)}
        />
      )}
      {confirmDiscard && (
        <Dialog
          title={t('scan.discardTitle', { count: pending.length })}
          onClose={() => setConfirmDiscard(false)}
          actions={
            <>
              <Button
                variant="secondary"
                onClick={() => setConfirmDiscard(false)}
              >
                {tc('action.cancel')}
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  setConfirmDiscard(false);
                  pending.forEach((i) => void queue.discard(i.id));
                }}
              >
                {tc('action.delete')}
              </Button>
            </>
          }
        >
          {t('scan.discardText')}
        </Dialog>
      )}
    </PageShell>
  );
}

function ScanRow({
  thumb,
  title,
  text,
  state,
  end,
}: {
  thumb?: string;
  title: string;
  text?: string;
  state: 'busy' | 'ok' | 'error';
  end?: React.ReactNode;
}) {
  return (
    <li className="row" style={{ flexWrap: 'wrap', gap: 12 }}>
      {thumb ? (
        <img
          src={thumb}
          alt=""
          style={{
            width: 34,
            height: 48,
            objectFit: 'cover',
            borderRadius: 6,
            border: '1px solid var(--border)',
          }}
        />
      ) : (
        <span
          style={{
            width: 34,
            display: 'inline-flex',
            justifyContent: 'center',
            color: 'var(--text-muted)',
          }}
        >
          <Ic
            i={
              state === 'busy'
                ? Loader2
                : state === 'error'
                  ? TriangleAlert
                  : CircleCheck
            }
            size={20}
            className={state === 'busy' ? 'animate-spin' : undefined}
          />
        </span>
      )}
      <span className="row-text" style={{ minWidth: 180 }}>
        <span className="row-title">{title}</span>
        <span
          className="sm"
          style={{
            color: state === 'error' ? 'var(--danger)' : 'var(--text-muted)',
          }}
        >
          {text}
        </span>
      </span>
      {end && (
        <span style={{ display: 'inline-flex', gap: 10, alignItems: 'center' }}>
          {end}
        </span>
      )}
    </li>
  );
}
