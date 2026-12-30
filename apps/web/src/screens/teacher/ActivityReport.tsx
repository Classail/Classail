'use client';

import { useState } from 'react';
import { useParams } from '@classail/web-core/router';
import { FileText } from 'lucide-react';
import {
  isGradedType,
  type ActivityReport as ActivityReportView,
  type ActivityType,
  type AssignmentDetail,
  type CompletionStatus,
  type QuestionStat,
} from '@classail/contracts';
import { PageShell } from '../../shells';
import {
  Button,
  Card,
  EmptyState,
  ProgressBar,
  RankMark,
  SkelTable,
  Stat,
  StatusBadge,
  Tabs,
  toast,
  type BadgeKind,
} from '@classail/ui';
import { P } from '../../routes';
import {
  api,
  downloadFile,
  errorMessage,
  isApiError,
} from '@classail/web-core/api';
import { useApiQuery } from '@classail/web-core/query';
import { Forbidden, Gate } from './Gate';
import { downloadCsv, hhmm, liveModeLabel } from './format';
import { common, localeTag, tr, useT } from '@classail/web-core/i18n';
import { eReport } from '../../lib/i18n/messages/e-report';
import { AcceptedAnswersPanel } from './AcceptedAnswersPanel';
import { isFillInStat } from './acceptedAnswers';
import { dViolations } from '../../lib/i18n/messages/d-violations';
import {
  autoSubmittedForViolations,
  columnCount,
  showCount,
  showCounted,
  violationColumns,
  violationReportCsv,
} from './violations';
import { usePageName } from '@/lib/pageTitle';
import {
  QuestionImageSurroundings,
  QuestionThumb,
} from '@/components/QuestionImage';
import { eQuestionImage } from '../../lib/i18n/messages/e-question-image';

const fmtPct = (v: number) =>
  `${(Math.round(v * 100) / 100).toLocaleString(localeTag())}%`;

const ATTEMPT_BADGE: Partial<Record<CompletionStatus, BadgeKind>> = {
  SUBMITTED: 'attempt-submitted',
  AUTO_CLOSED: 'attempt-auto-closed',
};

/** Câu POLL, OPEN_ENDED không chấm: không có tỷ lệ đúng, không tô cảnh báo (RB-17a). Thiếu `type` là SINGLE_CHOICE. */
const isGradedStat = (s: QuestionStat) => !s.type || isGradedType(s.type);

const BASE: Record<ActivityType, string> = {
  LIVE: '/live-sessions',
  ASSIGNMENT: '/assignments',
};

/**
 * Id trên URL là UUID của phiên live hoặc bài giao (như GET /activities trả về). Có thể kèm tiền tố
 * `live_`/`asg_` để chỉ rõ loại; không có thì thử báo cáo live trước, không thấy phiên thì sang bài giao.
 */
function parseId(raw: string): { id: string; type: ActivityType | null } {
  if (raw.startsWith('live_')) return { id: raw.slice(5), type: 'LIVE' };
  if (raw.startsWith('asg_')) return { id: raw.slice(4), type: 'ASSIGNMENT' };
  return { id: raw, type: null };
}

/**
 * Bài giao: báo cáo chưa có cài đặt chống gian lận và số vi phạm, nên đọc thêm GET /assignments/{id}
 * (`antiCheat`, `recipients[].violations`, RB-107, RB-108) rồi ghép theo accountId. Lỗi ở lần đọc thêm không chặn
 * báo cáo: coi như không có cột vi phạm.
 */
const fetchTracking = (id: string) =>
  api<AssignmentDetail>(`/assignments/${id}`).catch(() => null);

async function fetchReport(raw: string): Promise<{
  type: ActivityType;
  report: ActivityReportView;
  tracking: AssignmentDetail | null;
}> {
  const { id, type } = parseId(raw);
  const get = (t: ActivityType) =>
    api<ActivityReportView>(`${BASE[t]}/${id}/report`);
  const assignment = async () => {
    const [report, tracking] = await Promise.all([
      get('ASSIGNMENT'),
      fetchTracking(id),
    ]);
    return { type: 'ASSIGNMENT' as const, report, tracking };
  };
  if (type === 'ASSIGNMENT') return assignment();
  if (type === 'LIVE')
    return { type: 'LIVE', report: await get('LIVE'), tracking: null };
  try {
    return { type: 'LIVE', report: await get('LIVE'), tracking: null };
  } catch (e) {
    if (!isApiError(e, 'LIVE_NOT_FOUND')) throw e;
    return assignment();
  }
}

/** T-09 Báo cáo hoạt động (live hoặc bài giao). Điểm, hạng, độ chính xác lấy từ API (RB-17, RB-18, RB-28, RB-30). */
export default function ActivityReport() {
  const { id: rawId = '' } = useParams();
  const [tab, setTab] = useState<'people' | 'questions'>('people');
  const t = useT(eReport);
  const ti = useT(eQuestionImage);
  const tv = useT(dViolations);
  const tc = useT(common);

  const q = useApiQuery(['activity-report', rawId], () => fetchReport(rawId), {
    // denominator = 0: chưa có lượt chốt, không diễn giải tỷ lệ 0 là tỷ lệ đúng.
    isEmpty: (d) => d.report.denominator === 0,
  });
  usePageName(q.data?.report.title);

  // Không có hoạt động, id sai dạng hoặc không phải chủ (RB-19): trang Không có quyền.
  if (
    q.state === 'error' &&
    isApiError(
      q.error,
      'NOT_OWNER',
      'LIVE_NOT_FOUND',
      'ASSIGNMENT_NOT_FOUND',
      'VALIDATION_FAILED',
    )
  )
    return <Forbidden error={q.error} />;

  // Báo cáo chỉ có sau khi phiên kết thúc hoặc bài đóng (BR-TEA-08): hiện như trạng thái rỗng.
  const liveNotEnded =
    q.state === 'error' && isApiError(q.error, 'LIVE_NOT_ENDED');
  const assignmentOpen =
    q.state === 'error' && isApiError(q.error, 'RESULT_NOT_PUBLISHED');
  const gateState = liveNotEnded || assignmentOpen ? 'empty' : q.state;

  const report = q.data?.report;
  const live = q.data?.type === 'LIVE';
  const { id } = parseId(rawId);
  const rows = report?.participants ?? [];
  const n = report?.questionCount ?? 0;
  const gradedN = report?.gradedQuestionCount ?? n;
  const denominator = report?.denominator ?? 0;
  // Admin xem báo cáo của người khác: không chấm lại, không ghép danh sách (RB-143).
  const canManage = report?.canManage !== false;
  const expected = report?.recipientCount ?? denominator;

  const title = report?.title ?? '';
  const type = q.data?.type;
  const endedAt = report?.endedAt ? Date.parse(report.endedAt) : null;
  const sub = !report
    ? undefined
    : live
      ? t('sub.live', {
          className: report.className ?? t('sub.pinOpen'),
          mode: liveModeLabel(
            report.advanceMode === 'AUTO' ? 'auto' : 'teacher',
          ),
          end: endedAt
            ? t('sub.ended', { time: hhmm(endedAt) })
            : t('sub.notEnded'),
        })
      : t('sub.assignment', {
          className: report.className ?? t('sub.openLink'),
          state: endedAt
            ? t('sub.closedAt', { time: hhmm(endedAt) })
            : t('sub.open'),
        });

  const sum = rows.reduce(
    (a, r) => ({
      correct: a.correct + r.correctCount,
      blank: a.blank + r.blankCount,
    }),
    { correct: 0, blank: 0 },
  );
  // Mẫu số độ chính xác chỉ gồm câu chấm điểm (RB-17a), khớp averageAccuracy của API.
  const answerSlots = denominator * gradedN;
  const stats = report?.questions ?? [];
  // Chống gian lận chỉ có ở bài giao (RB-107); live và bài không bật thì không có cột vi phạm.
  const tracking = q.data?.tracking ?? null;
  const antiCheat = (!live && tracking?.antiCheat) || null;
  const vCols = violationColumns(antiCheat);
  const progress = new Map(
    (tracking?.recipients ?? []).map((r) => [r.accountId, r]),
  );
  // Dòng thời gian sự kiện của từng người chưa có trong hợp đồng: nút báo đang phát triển.
  const violationDetails = () => toast(tc('inDevelopment'), 'info');

  const exportCsv = async () => {
    if (!report || !type) return;
    if (tab === 'people' && antiCheat && tracking) {
      // Bài bật chống gian lận: report.csv của máy chủ chưa có cột vi phạm, nên ghép CSV ở web từ báo cáo và số vi
      // phạm của trang theo dõi (cùng cột với máy chủ, thêm cột vi phạm; không có email, RB-29).
      downloadCsv(
        `bao-cao-${id}.csv`,
        violationReportCsv(rows, tracking.recipients, antiCheat),
      );
      return;
    }
    if (tab === 'people') {
      // CSV theo người do máy chủ tạo (RB-29: không có email).
      try {
        await downloadFile(
          `${BASE[type]}/${id}/report.csv`,
          `bao-cao-${id}.csv`,
        );
      } catch (e) {
        toast(errorMessage(e, tr(eReport, 'downloadFailed')), 'danger');
      }
      return;
    }
    // API chưa có CSV theo câu: ghép từ số liệu từng câu của báo cáo.
    downloadCsv(`bao-cao-theo-cau-${id}.csv`, [
      [
        tr(eReport, 'csv.question'),
        tr(eReport, 'csv.text'),
        tr(eReport, 'csv.correct'),
        tr(eReport, 'csv.total'),
        tr(eReport, 'csv.rate'),
      ],
      ...stats.map((s) =>
        isGradedStat(s)
          ? [s.index + 1, s.text, s.correctCount, denominator, s.accuracy]
          : [s.index + 1, s.text, '', '', tr(eReport, 'notGraded')],
      ),
    ]);
  };

  return (
    <PageShell
      parent="activities"
      title={t('title')}
      name={report ? t('titleWith', { title }) : undefined}
      sub={sub}
      actions={
        q.state === 'ready' ? (
          <>
            {live && canManage && rows.some((row) => row.studentLink) && (
              <Button variant="secondary" to={P.host(id)}>
                {t('matchRoster')}
              </Button>
            )}
            <Button
              variant="secondary"
              icon={FileText}
              onClick={() => void exportCsv()}
            >
              {t('exportCsv')}
            </Button>
          </>
        ) : undefined
      }
    >
      <Gate
        state={gateState}
        retry={q.retry}
        apiError={q.error}
        error={{ title: t('loadFailed') }}
        loading={
          <SkelTable
            heads={[
              t('col.participant'),
              t('col.attempt'),
              t('col.score'),
              t('col.breakdown'),
            ]}
            rows={4}
          />
        }
        empty={
          <Card>
            <EmptyState
              icon={FileText}
              title={
                liveNotEnded
                  ? t('empty.liveNotEndedTitle')
                  : assignmentOpen
                    ? t('empty.assignmentOpenTitle')
                    : t('empty.noneTitle')
              }
              text={
                liveNotEnded
                  ? t('empty.liveNotEndedText')
                  : assignmentOpen
                    ? t('empty.assignmentOpenText')
                    : t('empty.noneText')
              }
              action={
                assignmentOpen ? (
                  <Button variant="secondary" to={P.assignment(id)}>
                    {t('empty.viewProgress')}
                  </Button>
                ) : (
                  <Button variant="secondary" to={P.activities}>
                    {t('empty.backToActivities')}
                  </Button>
                )
              }
            />
          </Card>
        }
      >
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
          <Stat
            label={t('stat.avgScore')}
            value={Math.round(report?.averageScore ?? 0)}
            sub={t('stat.avgScoreSub', { max: gradedN * 100 })}
          />
          <Stat
            label={t('stat.accuracy')}
            value={fmtPct(report?.averageAccuracy ?? 0)}
            sub={t('stat.accuracySub', {
              correct: sum.correct,
              total: answerSlots,
            })}
          />
          <Stat
            label={live ? t('stat.participants') : t('stat.finalized')}
            value={denominator}
            sub={
              live
                ? t('stat.presentAtEnd')
                : t('stat.ofLearners', { count: expected })
            }
          />
          {live ? (
            <Stat
              label={t('stat.unanswered')}
              value={sum.blank}
              sub={t('stat.unansweredSub')}
            />
          ) : (
            <Stat
              label={t('stat.noAttempt')}
              value={Math.max(0, expected - denominator)}
              sub={t('stat.noAttemptSub')}
            />
          )}
        </div>
        <Tabs
          label={t('tabs.label')}
          value={tab}
          onChange={setTab}
          gap={22}
          tabs={[
            { id: 'people', label: t('tabs.people') },
            { id: 'questions', label: t('tabs.questions') },
          ]}
        >
          {tab === 'people' ? (
            <Card style={{ overflowX: 'auto' }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>{t('col.participant')}</th>
                    <th>{live ? t('col.rank') : t('col.attempt')}</th>
                    <th>{t('col.score')}</th>
                    <th>{t('col.breakdown')}</th>
                    {vCols.map((c) => (
                      <th
                        key={c}
                        title={
                          c === 'copyPaste'
                            ? tv('col.copyPasteHint')
                            : undefined
                        }
                      >
                        {tv(`col.${c}`)}
                      </th>
                    ))}
                    {antiCheat && (
                      <th title={tv('col.countedHint')}>{tv('col.counted')}</th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const badge = r.status
                      ? ATTEMPT_BADGE[r.status]
                      : undefined;
                    // Bài giao: id của dòng là accountId, tra số vi phạm ở trang theo dõi.
                    const v = antiCheat ? progress.get(r.id) : undefined;
                    return (
                      <tr key={r.id}>
                        <td className="md">
                          {r.name}
                          {r.studentLink && (
                            <div className="sm muted">
                              {r.studentLink.status === 'MATCHED'
                                ? t('studentId', {
                                    id: String(r.studentLink.studentId),
                                  })
                                : r.studentLink.status === 'IGNORED'
                                  ? t('ignored')
                                  : t('notInRoster')}
                            </div>
                          )}
                        </td>
                        <td className={live ? 'num' : undefined}>
                          {badge ? (
                            <StatusBadge kind={badge} />
                          ) : live && typeof r.rank === 'number' ? (
                            <RankMark rank={r.rank} />
                          ) : (
                            r.rank
                          )}
                          {v && autoSubmittedForViolations(v) && (
                            <div
                              className="cap"
                              style={{ color: 'var(--warning)' }}
                            >
                              {tv('autoSubmitted')}
                            </div>
                          )}
                        </td>
                        <td className="num md">{r.score}</td>
                        <td className="num muted">
                          {r.correctCount} · {r.wrongCount} · {r.blankCount}
                        </td>
                        {vCols.map((c) => (
                          <td key={c} className="num">
                            {v ? showCount(columnCount(v, c)) : '—'}
                          </td>
                        ))}
                        {antiCheat && (
                          <td className="num md">
                            {v ? showCounted(v, antiCheat) : '—'}
                            <Button
                              size="sm"
                              variant="ghost"
                              aria-label={tv('detailsFor', { name: r.name })}
                              onClick={violationDetails}
                              style={{ marginLeft: 8 }}
                            >
                              {tv('details')}
                            </Button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </Card>
          ) : (
            <Card>
              <div
                className="cap muted"
                style={{
                  padding: '12px 16px',
                  borderBottom: '1px solid var(--border)',
                }}
              >
                {t('questionsNote', { count: denominator })}
              </div>
              <QuestionImageSurroundings value={{ reload: q.reload }}>
                <ul>
                  {stats.map((s) => {
                    const graded = isGradedStat(s);
                    const low = graded && s.accuracy < 60;
                    return (
                      <li
                        key={s.index}
                        className={`report-qrow ${s.image ? 'report-qrow-image' : ''}`}
                      >
                        <span className="num muted">
                          {t('questionN', { n: s.index + 1 })}
                        </span>
                        {s.image && (
                          <span className="report-qimg">
                            <QuestionThumb
                              image={s.image}
                              title={ti('questionTitle', { n: s.index + 1 })}
                              label={ti('zoomQuestion')}
                              width={108}
                              height={72}
                            />
                          </span>
                        )}
                        <span className="sm md report-qtext">{s.text}</span>
                        <span aria-hidden="true" className="report-qbar">
                          {graded && <ProgressBar value={s.accuracy} />}
                        </span>
                        {graded ? (
                          <span
                            className="sm num"
                            style={{
                              color: low ? 'var(--warning)' : undefined,
                            }}
                          >
                            <span className="md">{fmtPct(s.accuracy)}</span>
                            <br />
                            <span className="muted">
                              {t('correctOf', {
                                correct: s.correctCount,
                                total: denominator,
                              })}
                            </span>
                          </span>
                        ) : (
                          <span className="sm muted">{t('notGraded')}</span>
                        )}
                        {/* Câu điền: câu trả lời khác nhau hiện trong khung đáp án chấp nhận bên dưới. */}
                        {s.optionImages?.some(Boolean) && (
                          <PictureCounts stat={s} />
                        )}
                        {!isFillInStat(s) &&
                          !s.optionImages?.some(Boolean) &&
                          ((s.answerDistribution?.length ?? 0) > 0 ||
                            (s.openEndedAnswers?.length ?? 0) > 0) && (
                            <span
                              className="cap muted"
                              style={{ gridColumn: '2 / -1' }}
                            >
                              {s.answerDistribution?.length
                                ? s.answerDistribution
                                    .map(
                                      (choice) =>
                                        `${choice.label}: ${choice.count} (${fmtPct(choice.percentage)})`,
                                    )
                                    .join(' · ')
                                : t('openAnswers', {
                                    answers:
                                      s.openEndedAnswers?.join(' · ') ?? '',
                                  })}
                            </span>
                          )}
                        {s.explanation && (
                          <span
                            className="cap"
                            style={{
                              gridColumn: '2 / -1',
                              color: 'var(--primary)',
                            }}
                          >
                            {t('explanation', { text: s.explanation })}
                          </span>
                        )}
                        {/* Thêm đáp án chấp nhận rồi chấm lại (BR-25, RB-104): bài giao, hoặc live đã kết thúc
                          (báo cáo live chỉ có sau ENDED). Báo cáo chỉ chủ hoạt động mở được (RB-19). */}
                        {type && canManage && isFillInStat(s) && (
                          <AcceptedAnswersPanel
                            type={type}
                            activityId={id}
                            stat={s}
                            onRegraded={q.reload}
                          />
                        )}
                      </li>
                    );
                  })}
                </ul>
              </QuestionImageSurroundings>
            </Card>
          )}
        </Tabs>
      </Gate>
    </PageShell>
  );
}

/** Số người chọn từng lựa chọn của câu có ảnh lựa chọn (HA-15): chữ cái, ảnh nhỏ, chữ nếu có, số người. */
function PictureCounts({ stat }: { stat: QuestionStat }) {
  const t = useT(eQuestionImage);
  return (
    <ul className="report-qpictures">
      {(stat.optionImages ?? []).map((image, i) => {
        const letter = String.fromCharCode(65 + i);
        const count =
          stat.answerDistribution?.[i]?.count ?? stat.choiceCounts[i] ?? 0;
        const share = stat.answeredCount
          ? (count / stat.answeredCount) * 100
          : 0;
        return (
          <li key={i} className="sm">
            <b>{letter}</b>
            {image && (
              <QuestionThumb
                image={image}
                title={t('optionTitle', { letter, n: stat.index + 1 })}
                label={t('zoomOption', { letter })}
                width={72}
                height={50}
              />
            )}
            <span className="num muted">
              {stat.answerDistribution?.[i]?.label
                ? `${stat.answerDistribution[i].label}: `
                : ''}
              {count} ({fmtPct(share)})
            </span>
          </li>
        );
      })}
    </ul>
  );
}
