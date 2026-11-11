'use client';

import { useCallback, useEffect, useState } from 'react';
import type { ClassSummary, QuizDetail } from '@aquora/contracts';
import { useNavigate, useParams } from '@/lib/router';
import { TeacherShell } from '../../shells';
import { Button, Card, Notice, Radio, TextField } from '../../ui';
import { P } from '../../routes';
import { liveApi } from '../live/api';

/** T-04: chọn quiz và lớp từ database, sau đó tạo phiên live qua API. */
export default function QuizHost() {
  const { quizId = '' } = useParams();
  const nav = useNavigate();
  const [quiz, setQuiz] = useState<QuizDetail | null>(null);
  const [classes, setClasses] = useState<ClassSummary[]>([]);
  const [audience, setAudience] = useState('open');
  const [advance, setAdvance] = useState<'TEACHER' | 'AUTO'>('TEACHER');
  const [duration, setDuration] = useState('30');
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const [classError, setClassError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setQuiz(await liveApi.quiz(quizId));
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không tải được quiz.');
    } finally {
      setLoading(false);
    }
  }, [quizId]);
  useEffect(() => {
    void load();
    liveApi.classes().then(
      (page) => {
        setClasses(page.data);
        setClassError('');
      },
      () =>
        setClassError('Chưa tải được lớp từ API. Bạn vẫn có thể tạo phòng mở.'),
    );
  }, [load]);

  const seconds = Number(duration);
  const validDuration =
    /^\d+$/.test(duration.trim()) && seconds >= 10 && seconds <= 300;
  const create = async () => {
    if (!quiz || !validDuration || creating) return;
    setCreating(true);
    setError('');
    try {
      const session = await liveApi.create({
        quizId: quiz.id,
        kind: audience === 'open' ? 'OPEN' : 'CLASS',
        ...(audience === 'open' ? {} : { classId: audience }),
        advanceMode: advance,
        questionDuration: seconds,
      });
      nav(P.host(session.id));
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Không tạo được phiên.',
      );
    } finally {
      setCreating(false);
    }
  };

  return (
    <TeacherShell active="Quiz" title="Tổ chức quiz" sub={quiz?.title}>
      <div
        style={{
          maxWidth: 820,
          display: 'flex',
          flexDirection: 'column',
          gap: 20,
        }}
      >
        {loading && <p>Đang tải quiz từ API…</p>}
        {error && (
          <Notice tone="warning" title="Chưa thực hiện được">
            {error}{' '}
            <Button size="sm" onClick={() => void load()}>
              Thử lại
            </Button>
          </Notice>
        )}
        {!loading && quiz && (
          <Card
            style={{
              padding: 24,
              display: 'flex',
              flexDirection: 'column',
              gap: 22,
            }}
          >
            <div>
              <h2 className="h3">{quiz.title}</h2>
              <p className="sm muted">
                {quiz.questions.length} câu ·{' '}
                {quiz.status === 'PUBLISHED' ? 'Đã xuất bản' : 'Bản nháp'}
              </p>
            </div>
            {quiz.status !== 'PUBLISHED' ? (
              <Notice tone="warning" title="Quiz chưa xuất bản">
                Chỉ quiz đã xuất bản mới tạo được phiên live.
              </Notice>
            ) : (
              <>
                <fieldset className="field" style={{ border: 0, padding: 0 }}>
                  <legend className="label">Đối tượng</legend>
                  <Radio
                    name="aud"
                    label="Mở bằng mã PIN"
                    sub="Ai có PIN cũng vào được, không cần tài khoản."
                    checked={audience === 'open'}
                    onChange={() => setAudience('open')}
                  />
                  {classes.map((item) => (
                    <Radio
                      key={item.id}
                      name="aud"
                      label={`Lớp ${item.name}`}
                      sub={`${item.memberCount} người học`}
                      checked={audience === item.id}
                      onChange={() => setAudience(item.id)}
                    />
                  ))}
                  {classError && (
                    <p className="sm muted" role="status">
                      {classError}
                    </p>
                  )}
                </fieldset>
                <fieldset className="field" style={{ border: 0, padding: 0 }}>
                  <legend className="label">Cách chuyển câu</legend>
                  <Radio
                    name="adv"
                    label="Giáo viên chuyển câu"
                    sub="Cả phòng cùng làm một câu; giáo viên bấm chuyển."
                    checked={advance === 'TEACHER'}
                    onChange={() => setAdvance('TEACHER')}
                  />
                  <Radio
                    name="adv"
                    label="Tự động theo người tham gia"
                    sub="Mỗi người tự chuyển sau khi trả lời hoặc hết giờ."
                    checked={advance === 'AUTO'}
                    onChange={() => setAdvance('AUTO')}
                  />
                </fieldset>
                <div style={{ maxWidth: 320 }}>
                  <TextField
                    label="Thời gian mỗi câu (giây)"
                    inputMode="numeric"
                    value={duration}
                    onChange={(event) => setDuration(event.target.value)}
                    error={
                      validDuration ? undefined : 'Nhập số từ 10 đến 300 giây.'
                    }
                  />
                </div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'flex-end',
                    gap: 12,
                  }}
                >
                  <Button variant="ghost" to={P.quizzes}>
                    Huỷ
                  </Button>
                  <Button
                    disabled={!validDuration || creating}
                    onClick={() => void create()}
                  >
                    Tạo phiên
                  </Button>
                </div>
              </>
            )}
          </Card>
        )}
      </div>
    </TeacherShell>
  );
}
