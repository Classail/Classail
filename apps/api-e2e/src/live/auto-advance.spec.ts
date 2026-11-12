import { QUIZZES } from '../support/data';
import { hasDatabase } from '../support/db';
import { anon, as, expectStatus, participant } from '../support/http';

const describeDb = hasDatabase() ? describe : describe.skip;

describeDb('AUTO: tiến độ độc lập và kết thúc cả phòng', () => {
  it('người nhanh hoàn tất trước, không đẩy câu của người chậm; retry không nhảy thêm câu', async () => {
    const created = await as('ha').post('/live-sessions', {
      quizId: QUIZZES.cppPrivate,
      kind: 'OPEN',
      advanceMode: 'AUTO',
      questionDuration: 120,
    });
    if (!expectStatus(created, [201], 'tạo phòng AUTO')) return;
    const url = `/live-sessions/${created.data.id}`;
    const a = await anon().post(`${url}/participants`, { name: 'Minh Anh' });
    if (!expectStatus(a, [201], 'A vào AUTO')) return;
    const b = await anon().post(`${url}/participants`, { name: 'Minh An' });
    if (!expectStatus(b, [201], 'B vào AUTO')) return;
    if (
      !expectStatus(await as('ha').post(`${url}/start`), [200], 'bắt đầu AUTO')
    )
      return;
    const pa = participant(a.data.participantToken),
      pb = participant(b.data.participantToken);
    if (
      !expectStatus(
        await pa.put(`${url}/participants/me/answers/0`, { choice: 1 }),
        [200],
        'A trả lời câu đầu',
      )
    )
      return;
    const nextA = await pa.get(`${url}/participants/me`);
    if (!expectStatus(nextA, [200], 'A tự sang câu kế')) return;
    expect(nextA.data.question.index).toBe(1);
    expect(JSON.stringify(nextA.data)).not.toMatch(
      /"(?:correctIndex|correct|points|score)"/,
    );
    const again = await pa.get(`${url}/participants/me`);
    if (!expectStatus(again, [200], 'A kết nối lại không reset timer')) return;
    expect(again.data.questionEndsAt).toBe(nextA.data.questionEndsAt);
    const slow = await pb.get(`${url}/participants/me`);
    if (!expectStatus(slow, [200], 'B vẫn ở câu đầu')) return;
    expect(slow.data.question.index).toBe(0);
    const duplicate = await pa.put(`${url}/participants/me/answers/0`, {
      choice: 2,
    });
    if (!expectStatus(duplicate, [200], 'A retry câu trước')) return;
    expect(duplicate.data).toMatchObject({ outcome: 'DUPLICATE', choice: 1 });
    for (let i = 1; i < 4; i++)
      if (
        !expectStatus(
          await pa.put(`${url}/participants/me/answers/${i}`, { choice: 0 }),
          [200],
          `A làm câu ${i + 1}`,
        )
      )
        return;
    const finished = await pa.get(`${url}/participants/me`);
    if (!expectStatus(finished, [200], 'A hoàn tất chờ B')) return;
    expect(finished.data).toMatchObject({
      status: 'RUNNING',
      question: null,
      participant: { finished: true },
    });
    for (let i = 0; i < 4; i++)
      if (
        !expectStatus(
          await pb.put(`${url}/participants/me/answers/${i}`, { choice: 0 }),
          [200],
          `B làm câu ${i + 1}`,
        )
      )
        return;
    const ended = await as('ha').get(url);
    if (!expectStatus(ended, [200], 'cả phòng hoàn tất')) return;
    expect(ended.data.status).toBe('ENDED');
  });
});
