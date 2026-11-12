'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { QuizSummary } from '@aquora/contracts';
import { TeacherShell } from '../../shells';
import { Button, Card, Notice, TextField } from '../../ui';
import { P } from '../../routes';
import { liveApi } from '../live/api';

/** Thư viện quiz dùng bản ghi thật của giáo viên để tổ chức live (T-01, T-04). */
export default function QuizLibrary() {
  const [quizzes, setQuizzes] = useState<QuizSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [term, setTerm] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const page = await liveApi.quizzes();
      setQuizzes(page.data);
      setError('');
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Chưa tải được danh sách quiz. Hãy thử lại.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);
  const shown = useMemo(
    () =>
      quizzes.filter((quiz) =>
        quiz.title.toLowerCase().includes(term.trim().toLowerCase()),
      ),
    [quizzes, term],
  );

  return (
    <TeacherShell active="Quiz" title="Quiz của tôi">
      <div
        style={{
          maxWidth: 880,
          display: 'flex',
          flexDirection: 'column',
          gap: 18,
        }}
      >
        <TextField
          label="Tìm quiz"
          value={term}
          onChange={(event) => setTerm(event.target.value)}
        />
        {error && (
          <Notice tone="warning" title="Không tải được danh sách quiz">
            {error}{' '}
            <Button size="sm" to={P.login(P.quizzes)}>
              Đăng nhập
            </Button>{' '}
            <Button size="sm" onClick={() => void refresh()}>
              Thử lại
            </Button>
          </Notice>
        )}
        {loading && <p>Đang tải quiz…</p>}
        {!loading && !error && shown.length === 0 && (
          <Card style={{ padding: 24 }}>
            Không có quiz đã xuất bản phù hợp với tìm kiếm.
          </Card>
        )}
        {!loading &&
          shown.map((quiz) => (
            <Card
              key={quiz.id}
              style={{
                padding: 20,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 16,
              }}
            >
              <div>
                <h2 className="h3">{quiz.title}</h2>
                <p className="sm muted">
                  {quiz.questionCount} câu · Đã xuất bản · {quiz.runs} hoạt động
                </p>
              </div>
              <Button to={P.quizHost(quiz.id)}>Tổ chức live</Button>
            </Card>
          ))}
      </div>
    </TeacherShell>
  );
}
