'use client';

import { useState } from 'react';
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
  Send,
  Shuffle,
  Trash2,
  Users,
} from 'lucide-react';
import type { AnyQuestionSnapshot, PaperSheetLayout } from '@aquora/contracts';
import { useNavigate, useParams } from '@/lib/router';
import { TeacherShell } from '../../shells';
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
} from '../../ui';
import { P } from '../../routes';
import { errorMessage } from '../../lib/api';
import { useApiQuery } from '../../lib/query';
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
import { PAPER_EXAM_STATUS } from './PaperExams';

export default function PaperExamEditor() {
  const { examId = '' } = useParams<{ examId: string }>();
  const navigate = useNavigate();

  const [busy, setBusy] = useState(false);
  const [confirmLock, setConfirmLock] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmPublish, setConfirmPublish] = useState(false);

  // Active view section when SCANNING or PUBLISHED: 'results' | 'versions'
  const [activeSection, setActiveSection] = useState<'results' | 'versions'>(
    'results',
  );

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

  const isScanningOrPublished =
    exam?.status === 'SCANNING' || exam?.status === 'PUBLISHED';

  const qResults = useApiQuery(
    ['paper-exam-results', examId],
    () => getPaperExamResults(examId),
    { enabled: isScanningOrPublished },
  );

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
      toast('Đã lưu thay đổi bài kiểm tra.', 'success');
    } catch (e) {
      toast(errorMessage(e, 'Không lưu được bài kiểm tra.'), 'danger');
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
      toast('Đã trộn lại tất cả mã đề thành công.', 'success');
    } catch (e) {
      toast(errorMessage(e, 'Không thể trộn lại mã đề.'), 'danger');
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
      setActiveSection('results');
      toast(
        'Đã chốt đề thành công. Bây giờ có thể in và quét phiếu.',
        'success',
      );
    } catch (e) {
      toast(errorMessage(e, 'Không thể chốt đề.'), 'danger');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!exam || busy) return;
    setBusy(true);
    try {
      await deletePaperExam(exam.id);
      toast('Đã xoá bài kiểm tra giấy.', 'success');
      navigate(P.paperExams(exam.classId));
    } catch (e) {
      toast(errorMessage(e, 'Không thể xoá bài kiểm tra.'), 'danger');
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
        `Đã công bố điểm thành công! ${res.gradedCount} sinh viên đã được đưa vào bảng điểm lớp.`,
        'success',
      );
    } catch (e) {
      toast(errorMessage(e, 'Không thể công bố điểm.'), 'danger');
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadExam = async (code: string) => {
    if (!exam) return;
    try {
      await downloadPaperExamPdf(exam.id, code);
    } catch (e) {
      toast(errorMessage(e, `Không tải được đề thi mã ${code}.`), 'danger');
    }
  };

  const handleDownloadSheets = async (kind: 'sheet' | 'roster-sheets') => {
    if (!exam) return;
    try {
      await downloadPaperSheetsPdf(exam.id, kind);
    } catch (e) {
      toast(errorMessage(e, 'Không tải được phiếu trả lời.'), 'danger');
    }
  };

  const handleDownloadResultsExcel = async () => {
    if (!exam) return;
    try {
      await downloadPaperExamResultsExcel(exam.id);
    } catch (e) {
      toast(errorMessage(e, 'Không tải được file Excel kết quả.'), 'danger');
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
      toast('Đã sửa đáp án và tự động chấm lại toàn bộ bài làm.', 'success');
    } catch (e) {
      toast(errorMessage(e, 'Không thể cập nhật đáp án.'), 'danger');
    } finally {
      setBusy(false);
    }
  };

  const results = qResults.data;
  const hasDuplicates = results?.rows.some((r) => r.duplicate);

  return (
    <TeacherShell
      active="Lớp"
      title={exam?.title ?? 'Chi tiết bài kiểm tra giấy'}
      sub={
        exam
          ? `Lớp: ${exam.className} · Tạo ngày ${new Date(exam.createdAt).toLocaleDateString('vi-VN')}`
          : undefined
      }
      actions={
        exam ? (
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <Button
              variant="secondary"
              icon={ArrowLeft}
              to={P.paperExams(exam.classId)}
            >
              Về danh sách
            </Button>
            {isDraft && (
              <>
                {isModified && (
                  <Button onClick={() => void handleSave()} disabled={busy}>
                    Lưu thay đổi
                  </Button>
                )}
                <Button
                  variant="secondary"
                  icon={RefreshCw}
                  onClick={() => void handleRegenerateVersions()}
                  disabled={busy}
                >
                  Trộn lại mã đề
                </Button>
                <Button
                  icon={Lock}
                  onClick={() => setConfirmLock(true)}
                  disabled={busy}
                >
                  Chốt đề
                </Button>
                <Button
                  variant="danger"
                  icon={Trash2}
                  onClick={() => setConfirmDelete(true)}
                  disabled={busy}
                >
                  Xoá bài
                </Button>
              </>
            )}
            {!isDraft && (
              <>
                <Button
                  variant="secondary"
                  icon={FileSpreadsheet}
                  onClick={() => void handleDownloadResultsExcel()}
                  disabled={busy}
                >
                  Xuất Excel
                </Button>
                {exam.status === 'SCANNING' && (
                  <Button
                    icon={Send}
                    onClick={() => setConfirmPublish(true)}
                    disabled={busy}
                  >
                    Công bố điểm
                  </Button>
                )}
              </>
            )}
          </div>
        ) : undefined
      }
    >
      <Gate
        state={q.state}
        retry={q.retry}
        loading={
          <div style={{ display: 'grid', gap: 16 }}>
            <SkelCards n={2} />
          </div>
        }
        error={{ title: 'Không tải được thông tin bài kiểm tra giấy' }}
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
                      {PAPER_EXAM_STATUS[exam.status].label}
                    </Badge>
                  </div>
                  <p className="sm muted">
                    Bố cục {exam.layout} (chứa tối đa{' '}
                    {LAYOUT_CAPACITY[exam.layout]} câu) ·{' '}
                    {exam.questions.length} câu hỏi hợp lệ ·{' '}
                    {exam.versions.length} mã đề
                  </p>
                </div>

                {exam.status === 'SCANNING' && (
                  <div
                    className="sm info"
                    style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                  >
                    <CheckCircle2 size={16} />
                    <span>
                      Đề đã chốt. Sẵn sàng quét phiếu bằng app giảng viên.
                    </span>
                  </div>
                )}
                {exam.status === 'PUBLISHED' && (
                  <div
                    className="sm success"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      color: 'var(--success, #10B981)',
                    }}
                  >
                    <CheckCircle2 size={16} />
                    <span>
                      Đã công bố điểm vào bảng điểm lớp lúc{' '}
                      {exam.publishedAt
                        ? new Date(exam.publishedAt).toLocaleString('vi-VN')
                        : ''}
                      .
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
                    label="Tên bài kiểm tra"
                    value={curTitle}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                  <SelectField
                    label="Bố cục phiếu"
                    value={curLayout}
                    onChange={(e) =>
                      setLayout(e.target.value as PaperSheetLayout)
                    }
                    options={[
                      { value: 'Q20', label: 'Q20 (20 câu)' },
                      { value: 'Q40', label: 'Q40 (40 câu)' },
                      { value: 'Q60', label: 'Q60 (60 câu)' },
                    ]}
                  />
                  <SelectField
                    label="Số mã đề"
                    value={String(curVersionCount)}
                    onChange={(e) => setVersionCount(Number(e.target.value))}
                    options={[
                      { value: '1', label: '1 mã đề (101)' },
                      { value: '2', label: '2 mã đề (101, 102)' },
                      { value: '3', label: '3 mã đề (101 - 103)' },
                      { value: '4', label: '4 mã đề (101 - 104)' },
                    ]}
                  />
                </div>
              )}
            </Card>

            {/* Section tabs when in SCANNING or PUBLISHED */}
            {isScanningOrPublished && (
              <div
                style={{
                  display: 'flex',
                  gap: 8,
                  borderBottom: '1px solid var(--border)',
                  paddingBottom: 4,
                }}
              >
                <Button
                  variant={activeSection === 'results' ? 'primary' : 'ghost'}
                  icon={BarChart2}
                  onClick={() => setActiveSection('results')}
                >
                  Kết quả & Thống kê
                </Button>
                <Button
                  variant={activeSection === 'versions' ? 'primary' : 'ghost'}
                  icon={Shuffle}
                  onClick={() => setActiveSection('versions')}
                >
                  Mã đề & Đề thi
                </Button>
              </div>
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
                      label="Tổng số phiếu quét"
                      value={results?.sheetCount ?? 0}
                    />
                  </Card>
                  <Card style={{ padding: 16 }}>
                    <Stat
                      label="Phiếu đã xác nhận"
                      value={results?.confirmedCount ?? 0}
                      color="var(--success, #10B981)"
                    />
                  </Card>
                  <Card style={{ padding: 16 }}>
                    <Stat
                      label="Điểm trung bình (thang 10)"
                      value={results?.averageGrade10 ?? 0}
                    />
                  </Card>
                  <Card style={{ padding: 16 }}>
                    <Stat
                      label="Tỷ lệ đúng trung bình"
                      value={`${Math.round((results?.averageAccuracy ?? 0) * 100)}%`}
                    />
                  </Card>
                </div>

                {/* Duplicates warning */}
                {hasDuplicates && (
                  <Notice
                    tone="danger"
                    title="Phát hiện phiếu trùng MSSV / tài khoản sinh viên!"
                  >
                    Có phiếu trùng MSSV giữa các bài làm đã quét. Bạn cần kiểm
                    tra và loại bỏ phiếu thừa trước khi công bố điểm vào bảng
                    điểm lớp.
                  </Notice>
                )}

                {/* Missing students warning */}
                {results?.missingStudents &&
                  results.missingStudents.length > 0 && (
                    <Notice
                      tone="warning"
                      title={`Còn ${results.missingStudents.length} sinh viên trong danh sách lớp chưa có bài làm xác nhận:`}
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
                      <Users size={18} /> Danh sách bài làm đã xác nhận (
                      {results?.rows.length ?? 0} sinh viên)
                    </h3>
                    <Button
                      variant="secondary"
                      icon={Download}
                      onClick={() => void handleDownloadResultsExcel()}
                    >
                      Tải Excel kết quả
                    </Button>
                  </div>

                  {!results || results.rows.length === 0 ? (
                    <p className="sm muted">
                      Chưa có phiếu làm bài nào được xác nhận.
                    </p>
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
                            <th style={{ padding: '8px 12px' }}>MSSV</th>
                            <th style={{ padding: '8px 12px' }}>Họ tên</th>
                            <th style={{ padding: '8px 12px' }}>Mã đề</th>
                            <th style={{ padding: '8px 12px' }}>Trạng thái</th>
                            <th style={{ padding: '8px 12px' }}>Số câu đúng</th>
                            <th style={{ padding: '8px 12px' }}>
                              Điểm thang 10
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
                                  ? 'var(--danger-bg, #FEF2F2)'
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
                                    <Badge bg="#FEE2E2">
                                      <span
                                        style={{
                                          color: '#DC2626',
                                          display: 'flex',
                                          alignItems: 'center',
                                          gap: 2,
                                        }}
                                      >
                                        <AlertTriangle size={12} /> Trùng MSSV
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
                                  <Badge bg="#F1F5F9">
                                    Mã {row.versionCode}
                                  </Badge>
                                ) : (
                                  '—'
                                )}
                              </td>
                              <td style={{ padding: '10px 12px' }}>
                                <Badge bg="#EDFDF5">Đã xác nhận</Badge>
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
                                        ? 'var(--success, #10B981)'
                                        : 'var(--danger, #EF4444)',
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
                    <BarChart2 size={18} /> Thống kê từng câu hỏi (
                    {results?.questions.length ?? 0} câu)
                  </h3>

                  <div style={{ display: 'grid', gap: 16 }}>
                    {results?.questions.map((qStat) => (
                      <div
                        key={qStat.index}
                        style={{
                          padding: 16,
                          borderRadius: 8,
                          border: '1px solid var(--border)',
                          background: 'var(--surface-bg, #f9fafb)',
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
                              Câu {qStat.index + 1}: {qStat.text}
                            </strong>
                            <div className="sm muted" style={{ marginTop: 2 }}>
                              Đã trả lời: {qStat.answeredCount} phiếu · Đúng:{' '}
                              {qStat.correctCount} phiếu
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
                                  ? '#EDFDF5'
                                  : qStat.accuracy >= 0.4
                                    ? '#FEF3C7'
                                    : '#FEE2E2'
                              }
                            >
                              Tỷ lệ đúng: {Math.round(qStat.accuracy * 100)}%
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
                                  ? 'Đúng'
                                  : 'Sai'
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
                                    ? '#FEE2E2'
                                    : '#FFFFFF',
                                  border: isWrongMost
                                    ? '1px solid #FCA5A5'
                                    : '1px solid var(--border)',
                                  fontSize: 13,
                                }}
                              >
                                <strong>{label}:</strong> {cnt} lượt chọn
                                {isWrongMost && (
                                  <span
                                    style={{
                                      color: '#DC2626',
                                      marginLeft: 4,
                                      fontWeight: 500,
                                    }}
                                  >
                                    (Hay nhầm nhất)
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
                      <Download size={18} /> Xuất PDF đề thi theo mã đề
                    </h3>
                    <p className="sm muted" style={{ marginBottom: 16 }}>
                      Mỗi mã đề có thứ tự câu và lựa chọn riêng (không in đáp
                      án).
                    </p>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      {exam.versions.map((v) => (
                        <Button
                          key={v.code}
                          variant="secondary"
                          onClick={() => void handleDownloadExam(v.code)}
                        >
                          Đề mã {v.code} (PDF)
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
                      <Download size={18} /> Xuất PDF phiếu trả lời Aquora
                    </h3>
                    <p className="sm muted" style={{ marginBottom: 16 }}>
                      Mẫu A4 chuẩn gồm 4 mốc góc nhận dạng, vùng QR và lưới tô
                      MSSV, mã đề.
                    </p>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      <Button
                        variant="secondary"
                        onClick={() => void handleDownloadSheets('sheet')}
                      >
                        Phiếu trống (1 trang)
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={() =>
                          void handleDownloadSheets('roster-sheets')
                        }
                      >
                        Phiếu in sẵn cả lớp
                      </Button>
                    </div>
                  </Card>
                </div>

                {/* Cảnh báo câu hỏi bị loại */}
                {exam.excludedQuestions &&
                  exam.excludedQuestions.length > 0 && (
                    <Notice
                      tone="warning"
                      title={`${exam.excludedQuestions.length} câu hỏi bị loại vì không phù hợp để chấm trên giấy:`}
                    >
                      <ul style={{ margin: '8px 0 0 20px', padding: 0 }}>
                        {exam.excludedQuestions.map((ex, i) => (
                          <li key={i} className="sm">
                            Câu #{ex.quizIndex + 1} ({ex.type}): {ex.text}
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
                      <Shuffle size={18} /> Các mã đề thi (
                      {exam.versions.length} mã đề)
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
                        variant={activeVersionTab === idx ? 'primary' : 'ghost'}
                        onClick={() => setActiveVersionTab(idx)}
                      >
                        Mã đề {v.code}
                      </Button>
                    ))}
                  </div>

                  {exam.versions[activeVersionTab] && (
                    <div>
                      <p className="sm muted" style={{ marginBottom: 12 }}>
                        Thứ tự in{' '}
                        {exam.versions[activeVersionTab].questionOrder.length}{' '}
                        câu và thứ tự lựa chọn của mã{' '}
                        {exam.versions[activeVersionTab].code}:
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
                                  background: 'var(--surface-bg, #f9fafb)',
                                  borderRadius: 6,
                                  fontSize: 13,
                                }}
                              >
                                <strong>Câu {printIdx + 1}</strong>: Câu gốc #
                                {origQIdx + 1}
                                {optOrder && (
                                  <div className="sm muted">
                                    Thứ tự đáp án: [{optOrder.join(', ')}]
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
                    Nội dung câu hỏi ({exam.questions.length} câu)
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
                            Câu {idx + 1}: {qItem.text}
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
                                Sửa đáp án
                              </Button>
                            )}
                            <Badge bg="#EEF2F6">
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
                                      ? 'var(--success-bg, #EDFDF5)'
                                      : 'var(--surface-bg, #f9fafb)',
                                    border: isCorrect
                                      ? '1px solid var(--success-border, #A7F3D0)'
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
                              Đáp án đúng:{' '}
                              <strong>
                                {'correct' in qItem && qItem.correct
                                  ? 'Đúng'
                                  : 'Sai'}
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
          title={`Sửa đáp án đúng câu ${editingQuestion.index + 1}`}
          onClose={() => setEditingQuestion(null)}
          actions={
            <>
              <Button
                variant="ghost"
                onClick={() => setEditingQuestion(null)}
                disabled={busy}
              >
                Huỷ
              </Button>
              <Button
                onClick={() => void handleSaveAnswerKey()}
                disabled={busy}
              >
                Lưu & Chấm lại
              </Button>
            </>
          }
        >
          <div style={{ display: 'grid', gap: 16 }}>
            <Notice
              tone="info"
              title="Cập nhật đáp án sẽ tự động chấm lại toàn bộ bài làm:"
            >
              Hệ thống sẽ dùng đáp án mới để chấm lại mọi phiếu đã nhận dạng của
              bài kiểm tra này.
            </Notice>

            <div>
              <strong>Nội dung câu hỏi:</strong>
              <p style={{ marginTop: 4 }}>{editingQuestion.question.text}</p>
            </div>

            {/* SINGLE_CHOICE */}
            {(!editingQuestion.question.type ||
              editingQuestion.question.type === 'SINGLE_CHOICE') &&
              'options' in editingQuestion.question &&
              Array.isArray(editingQuestion.question.options) && (
                <div>
                  <label
                    className="sm"
                    style={{
                      fontWeight: 600,
                      display: 'block',
                      marginBottom: 8,
                    }}
                  >
                    Chọn đáp án đúng:
                  </label>
                  <div style={{ display: 'grid', gap: 8 }}>
                    {editingQuestion.question.options.map((opt, oIdx) => {
                      const isSelected = editSingle === oIdx;
                      return (
                        <div
                          key={oIdx}
                          onClick={() => setEditSingle(oIdx)}
                          style={{
                            padding: '10px 14px',
                            borderRadius: 6,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            background: isSelected
                              ? 'var(--primary-subtle, #EFF6FF)'
                              : 'var(--surface-bg, #F9FAFB)',
                            border: isSelected
                              ? '2px solid var(--primary, #2563EB)'
                              : '1px solid var(--border)',
                          }}
                        >
                          <span>
                            <strong>{String.fromCharCode(65 + oIdx)}.</strong>{' '}
                            {opt}
                          </span>
                          {isSelected && (
                            <Check size={18} color="var(--primary, #2563EB)" />
                          )}
                        </div>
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
                  <label
                    className="sm"
                    style={{
                      fontWeight: 600,
                      display: 'block',
                      marginBottom: 8,
                    }}
                  >
                    Chọn các đáp án đúng (ít nhất 1 đáp án):
                  </label>
                  <div style={{ display: 'grid', gap: 8 }}>
                    {editingQuestion.question.options.map((opt, oIdx) => {
                      const isSelected = editMulti.includes(oIdx);
                      return (
                        <div
                          key={oIdx}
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
                            padding: '10px 14px',
                            borderRadius: 6,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            background: isSelected
                              ? 'var(--primary-subtle, #EFF6FF)'
                              : 'var(--surface-bg, #F9FAFB)',
                            border: isSelected
                              ? '2px solid var(--primary, #2563EB)'
                              : '1px solid var(--border)',
                          }}
                        >
                          <span>
                            <strong>{String.fromCharCode(65 + oIdx)}.</strong>{' '}
                            {opt}
                          </span>
                          {isSelected && (
                            <Check size={18} color="var(--primary, #2563EB)" />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

            {/* TRUE_FALSE */}
            {editingQuestion.question.type === 'TRUE_FALSE' && (
              <div>
                <label
                  className="sm"
                  style={{ fontWeight: 600, display: 'block', marginBottom: 8 }}
                >
                  Chọn đáp án đúng:
                </label>
                <div style={{ display: 'flex', gap: 12 }}>
                  <Button
                    variant={editTf ? 'primary' : 'secondary'}
                    onClick={() => setEditTf(true)}
                  >
                    Đúng
                  </Button>
                  <Button
                    variant={!editTf ? 'primary' : 'secondary'}
                    onClick={() => setEditTf(false)}
                  >
                    Sai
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
          title="Công bố điểm bài kiểm tra giấy?"
          onClose={() => setConfirmPublish(false)}
          actions={
            <>
              <Button
                variant="ghost"
                onClick={() => setConfirmPublish(false)}
                disabled={busy}
              >
                Huỷ
              </Button>
              <Button onClick={() => void handlePublish()} disabled={busy}>
                Xác nhận công bố
              </Button>
            </>
          }
        >
          <div style={{ display: 'grid', gap: 12 }}>
            <p>
              Điểm số của các phiếu đã xác nhận sẽ được đưa vào{' '}
              <strong>bảng điểm lớp</strong> để giảng viên và sinh viên cùng
              theo dõi.
            </p>
            <p className="sm muted">
              Sau khi công bố, bài kiểm tra sẽ chuyển sang trạng thái{' '}
              <strong>Đã công bố</strong> và không thể tiếp tục sửa đáp án hoặc
              quét thêm phiếu.
            </p>
            {results && results.missingStudents.length > 0 && (
              <Notice
                tone="warning"
                title={`Còn ${results.missingStudents.length} sinh viên chưa có bài làm xác nhận.`}
              >
                Điểm của những sinh viên này sẽ để trống trong bảng điểm.
              </Notice>
            )}
          </div>
        </Dialog>
      )}

      {/* Confirmation lock dialog */}
      {confirmLock && (
        <Dialog
          title="Chốt đề kiểm tra giấy?"
          onClose={() => setConfirmLock(false)}
          actions={
            <>
              <Button
                variant="ghost"
                onClick={() => setConfirmLock(false)}
                disabled={busy}
              >
                Huỷ
              </Button>
              <Button onClick={() => void handleLock()} disabled={busy}>
                Xác nhận chốt đề
              </Button>
            </>
          }
        >
          <p>
            Sau khi chốt đề, trạng thái sẽ chuyển sang{' '}
            <strong>Đang nhận phiếu</strong>. Bạn sẽ không thể thay đổi bố cục,
            số mã đề hoặc trộn lại câu hỏi nữa, vì các đề thi và phiếu trả lời
            đã được in ấn theo các mã đề này.
          </p>
        </Dialog>
      )}

      {/* Confirmation delete dialog */}
      {confirmDelete && (
        <Dialog
          title="Xoá bài kiểm tra giấy?"
          onClose={() => setConfirmDelete(false)}
          actions={
            <>
              <Button
                variant="ghost"
                onClick={() => setConfirmDelete(false)}
                disabled={busy}
              >
                Huỷ
              </Button>
              <Button
                variant="danger"
                onClick={() => void handleDelete()}
                disabled={busy}
              >
                Xác nhận xoá
              </Button>
            </>
          }
        >
          <p>
            Bạn có chắc chắn muốn xoá bài kiểm tra này? Thao tác này không thể
            hoàn tác.
          </p>
        </Dialog>
      )}
    </TeacherShell>
  );
}
