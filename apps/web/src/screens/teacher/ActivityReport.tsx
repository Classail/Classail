'use client';

import { useState } from 'react';
import { useParams } from '@/lib/router';
import { FileText } from 'lucide-react';
import type {
  ActivityReport as ActivityReportView,
  ActivityType,
  CompletionStatus,
} from '@aquora/contracts';
import { TeacherShell } from '../../shells';
import {
  Button,
  Card,
  EmptyState,
  ProgressBar,
  SkelTable,
  Stat,
  StatusBadge,
  Tabs,
  toast,
  type BadgeKind,
} from '../../ui';
import { P } from '../../routes';
import { api, downloadFile, errorMessage, isApiError } from '../../lib/api';
import { useApiQuery } from '../../lib/query';
import { Forbidden, Gate } from './Gate';
import { downloadCsv, hhmm, liveModeLabel } from './format';

const fmtPct = (v: number) =>
  `${(Math.round(v * 100) / 100).toLocaleString('vi-VN')}%`;

const ATTEMPT_BADGE: Partial<Record<CompletionStatus, BadgeKind>> = {
  SUBMITTED: 'attempt-submitted',
  AUTO_CLOSED: 'attempt-auto-closed',
};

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

async function fetchReport(raw: string) {
  const { id, type } = parseId(raw);
  const get = (t: ActivityType) =>
    api<ActivityReportView>(`${BASE[t]}/${id}/report`);
  if (type) return { type, report: await get(type) };
  try {
    return { type: 'LIVE' as const, report: await get('LIVE') };
  } catch (e) {
    if (!isApiError(e, 'LIVE_NOT_FOUND')) throw e;
    return { type: 'ASSIGNMENT' as const, report: await get('ASSIGNMENT') };
  }
}

/** T-09 Báo cáo hoạt động (live hoặc bài giao). Điểm, hạng, độ chính xác lấy từ API (RB-17, RB-18, RB-28, RB-30). */
export default function ActivityReport() {
  const { id: rawId = '' } = useParams();
  const [tab, setTab] = useState<'people' | 'questions'>('people');

  const q = useApiQuery(['activity-report', rawId], () => fetchReport(rawId), {
    // denominator = 0: chưa có lượt chốt, không diễn giải tỷ lệ 0 là tỷ lệ đúng.
    isEmpty: (d) => d.report.denominator === 0,
  });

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
    return <Forbidden />;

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
  const expected = report?.recipientCount ?? denominator;

  const title = report?.title ?? '';
  const type = q.data?.type;
  const endedAt = report?.endedAt ? Date.parse(report.endedAt) : null;
  const sub = !report
    ? undefined
    : live
      ? `Trực tiếp · ${report.className ?? 'Mở bằng PIN'} · Chế độ: ${liveModeLabel(
          report.advanceMode === 'AUTO' ? 'auto' : 'teacher',
        )}${endedAt ? ` · Kết thúc ${hhmm(endedAt)}` : ' · Chưa kết thúc'}`
      : `Giao bài · ${report.className ?? 'Link mở'} · ${
          endedAt ? `Đã đóng ${hhmm(endedAt)}` : 'Đang mở'
        }`;

  const sum = rows.reduce(
    (a, r) => ({
      correct: a.correct + r.correctCount,
      blank: a.blank + r.blankCount,
    }),
    { correct: 0, blank: 0 },
  );
  const answerSlots = denominator * n;
  const stats = report?.questions ?? [];

  const exportCsv = async () => {
    if (!report || !type) return;
    if (tab === 'people') {
      // CSV theo người do máy chủ tạo (RB-29: không có email).
      try {
        await downloadFile(
          `${BASE[type]}/${id}/report.csv`,
          `bao-cao-${id}.csv`,
        );
      } catch (e) {
        toast(errorMessage(e, 'Không tải được tệp CSV.'), 'danger');
      }
      return;
    }
    // API chưa có CSV theo câu: ghép từ số liệu từng câu của báo cáo.
    downloadCsv(`bao-cao-theo-cau-${id}.csv`, [
      ['Câu', 'Nội dung', 'Đúng', 'Tổng lượt', 'Tỷ lệ đúng (%)'],
      ...stats.map((s) => [
        s.index + 1,
        s.text,
        s.correctCount,
        denominator,
        s.accuracy,
      ]),
    ]);
  };

  return (
    <TeacherShell
      active="Hoạt động"
      title={report ? `Báo cáo · ${title}` : 'Báo cáo'}
      sub={sub}
      actions={
        q.state === 'ready' ? (
          <>
            {live && rows.some((row) => row.studentLink) && (
              <Button variant="secondary" to={P.host(id)}>
                Ghép kết quả với danh sách lớp
              </Button>
            )}
            <Button
              variant="secondary"
              icon={FileText}
              onClick={() => void exportCsv()}
            >
              Xuất CSV
            </Button>
          </>
        ) : undefined
      }
    >
      <Gate
        state={gateState}
        retry={q.retry}
        error={{ title: 'Không tải được báo cáo' }}
        loading={
          <SkelTable
            heads={['Người tham gia', 'Lượt làm', 'Điểm', 'Đúng · sai · trống']}
            rows={4}
          />
        }
        empty={
          <Card>
            <EmptyState
              icon={FileText}
              title={
                liveNotEnded
                  ? 'Phiên chưa kết thúc'
                  : assignmentOpen
                    ? 'Bài giao chưa đóng'
                    : 'Chưa có lượt nào được chốt'
              }
              text={
                liveNotEnded
                  ? 'Báo cáo xuất hiện khi phiên trực tiếp kết thúc.'
                  : assignmentOpen
                    ? 'Báo cáo xuất hiện khi bài được đóng. Trong lúc bài mở, xem tiến độ ở trang theo dõi.'
                    : 'Báo cáo xuất hiện khi có ít nhất một lượt đã nộp hoặc bài được đóng.'
              }
              action={
                assignmentOpen ? (
                  <Button variant="secondary" to={P.assignment(id)}>
                    Xem tiến độ
                  </Button>
                ) : (
                  <Button variant="secondary" to={P.activities}>
                    Về Hoạt động
                  </Button>
                )
              }
            />
          </Card>
        }
      >
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
          <Stat
            label="Điểm trung bình"
            value={Math.round(report?.averageScore ?? 0)}
            sub={`trên thang ${gradedN * 100} điểm`}
          />
          <Stat
            label="Độ chính xác"
            value={fmtPct(report?.averageAccuracy ?? 0)}
            sub={`${sum.correct} / ${answerSlots} câu đúng`}
          />
          <Stat
            label={live ? 'Người tham gia' : 'Lượt đã chốt'}
            value={denominator}
            sub={live ? 'có mặt khi kết thúc' : `trên ${expected} người học`}
          />
          {live ? (
            <Stat
              label="Câu chưa trả lời"
              value={sum.blank}
              sub="tính là chưa trả lời"
            />
          ) : (
            <Stat
              label="Chưa có lượt"
              value={Math.max(0, expected - denominator)}
              sub="không tính vào mẫu số"
            />
          )}
        </div>
        <Tabs
          label="Chế độ xem báo cáo"
          value={tab}
          onChange={setTab}
          tabs={[
            { id: 'people', label: 'Theo người tham gia' },
            { id: 'questions', label: 'Theo câu' },
          ]}
        />
        {tab === 'people' ? (
          <Card style={{ overflow: 'hidden' }}>
            <table className="table">
              <thead>
                <tr>
                  <th>Người tham gia</th>
                  <th>{live ? 'Hạng' : 'Lượt làm'}</th>
                  <th>Điểm</th>
                  <th>Đúng · sai · trống</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const badge = r.status ? ATTEMPT_BADGE[r.status] : undefined;
                  return (
                    <tr key={r.id}>
                      <td className="md">
                        {r.name}
                        {r.studentLink && (
                          <div className="sm muted">
                            {r.studentLink.status === 'MATCHED'
                              ? `MSSV ${r.studentLink.studentId}`
                              : r.studentLink.status === 'IGNORED'
                                ? 'Đã bỏ qua'
                                : 'Ngoài danh sách'}
                          </div>
                        )}
                      </td>
                      <td className={live ? 'num' : undefined}>
                        {badge ? <StatusBadge kind={badge} /> : r.rank}
                      </td>
                      <td className="num md">{r.score}</td>
                      <td className="num muted">
                        {r.correctCount} · {r.wrongCount} · {r.blankCount}
                      </td>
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
              Mẫu số là lượt đã chốt ({denominator}). Câu dưới 60% đúng tô màu
              cảnh báo kèm số.
            </div>
            <ul>
              {stats.map((s) => {
                const low = s.accuracy < 60;
                return (
                  <li
                    key={s.index}
                    style={{
                      display: 'grid',
                      gridTemplateColumns:
                        '56px minmax(120px,1fr) minmax(120px,220px) 130px',
                      gap: 16,
                      alignItems: 'center',
                      padding: '12px 16px',
                      borderBottom: '1px solid var(--border)',
                    }}
                  >
                    <span className="num muted">Câu {s.index + 1}</span>
                    <span className="sm md">{s.text}</span>
                    <span aria-hidden="true">
                      <ProgressBar value={s.accuracy} />
                    </span>
                    <span
                      className="sm num"
                      style={{ color: low ? 'var(--warning)' : undefined }}
                    >
                      <span className="md">{fmtPct(s.accuracy)}</span>
                      <br />
                      <span className="muted">
                        đúng · {s.correctCount}/{denominator}
                      </span>
                    </span>
                    {((s.answerDistribution?.length ?? 0) > 0 ||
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
                          : `Câu trả lời mở: ${s.openEndedAnswers?.join(' · ')}`}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </Card>
        )}
      </Gate>
    </TeacherShell>
  );
}
