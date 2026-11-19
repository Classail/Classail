import { CLASSES, QUIZZES } from '../support/data';
import { hasDatabase } from '../support/db';
import { anon, as, expectStatus, participant } from '../support/http';

const describeDb = hasDatabase() ? describe : describe.skip;

describeDb('Live lớp: PIN, quyền thành viên và kết nối lại', () => {
  it('biểu mẫu ba trường chặn câu trả lời sai qua HTTP và nhận câu trả lời hợp lệ', async () => {
    const form = {
      fields: [
        {
          id: 'mssv',
          type: 'NUMBER',
          label: 'MSSV',
          required: true,
          minLength: 8,
          maxLength: 8,
          identifier: true,
        },
        {
          id: 'name',
          type: 'LETTERS',
          label: 'Họ tên',
          required: true,
          displayName: true,
        },
        { id: 'email', type: 'EMAIL', label: 'Email', required: true },
      ],
    };
    const created = await as('ha').post('/live-sessions', {
      quizId: QUIZZES.cppPrivate,
      kind: 'CLASS',
      classId: CLASSES.haClass,
      advanceMode: 'TEACHER',
      questionDuration: 120,
      form,
    });
    if (!expectStatus(created, [201], 'tạo live lớp với biểu mẫu ba trường'))
      return;
    const url = `/live-sessions/${created.data.id}/participants`;
    const lookup = await anon().get(`/live-rooms/${created.data.pin}`);
    if (!expectStatus(lookup, [200], 'đọc biểu mẫu ba trường qua PIN')) return;
    expect(lookup.data.form).toEqual(form);

    for (const [answers, field] of [
      [
        {
          mssv: '12A45678',
          name: 'Trần Minh',
          email: 'minh.tran@hcmus.edu.vn',
        },
        'mssv',
      ],
      [
        { mssv: '00123456', name: 'Minh 2', email: 'minh.tran@hcmus.edu.vn' },
        'name',
      ],
      [{ mssv: '00123456', name: 'Trần Minh', email: 'sai-email' }, 'email'],
    ] as const) {
      const rejected = await as('minh').post(url, { formAnswers: answers });
      if (
        !expectStatus(rejected, [400], `chặn ${field} sai định dạng qua HTTP`)
      )
        return;
      expect(rejected.data.code).toBe('VALIDATION_FAILED');
    }

    const formAnswers = {
      mssv: '00123456',
      name: 'Trần Minh',
      email: 'minh.tran@hcmus.edu.vn',
    };
    const joined = await as('minh').post(url, { formAnswers });
    if (!expectStatus(joined, [201], 'nhận biểu mẫu ba trường hợp lệ')) return;
    expect(joined.data.participant.name).toBe('Trần Minh');
    const participants = await as('ha').get(url);
    if (
      !expectStatus(participants, [200], 'giáo viên đọc câu trả lời biểu mẫu')
    )
      return;
    expect(participants.data).toEqual(
      expect.arrayContaining([expect.objectContaining({ formAnswers })]),
    );
  });

  it('dùng tên tài khoản, chỉ người đã vào được kết nối lại khi chạy và không vào sau kết thúc', async () => {
    const created = await as('ha').post('/live-sessions', {
      quizId: QUIZZES.cppPrivate,
      kind: 'CLASS',
      classId: CLASSES.haClass,
      advanceMode: 'TEACHER',
      questionDuration: 120,
    });
    if (!expectStatus(created, [201], 'tạo live lớp')) return;
    const url = `/live-sessions/${created.data.id}`;
    const found = await anon().get(`/live-rooms/${created.data.pin}`);
    if (!expectStatus(found, [200], 'tìm live lớp bằng PIN từ link')) return;
    expect(found.data).toMatchObject({
      kind: 'CLASS',
      sessionId: created.data.id,
    });
    if (
      !expectStatus(
        await anon().post(`${url}/participants`, {}),
        [401],
        'khách phải đăng nhập live lớp',
      )
    )
      return;
    const outsider = await as('dat').post(`${url}/participants`, {});
    if (!expectStatus(outsider, [403], 'ngoài lớp biết PIN vẫn bị chặn'))
      return;
    expect(outsider.data.code).toBe('NOT_IN_CLASS_ROSTER');
    const joined = await as('chi').post(`${url}/participants`, {});
    if (!expectStatus(joined, [201], 'Chi vào không gửi tên')) return;
    expect(joined.data.participant.name).toBe('Hoàng Lan Chi');
    if (
      !expectStatus(
        await as('ha').post(`${url}/start`),
        [200],
        'bắt đầu live lớp',
      )
    )
      return;
    const restored = await as('chi').post(`${url}/participants`, {});
    if (!expectStatus(restored, [201], 'Chi kết nối lại khi đang chạy')) return;
    expect(restored.data.participant.id).toBe(joined.data.participant.id);
    expect(restored.data.participantToken).not.toBe(
      joined.data.participantToken,
    );
    const state = await participant(restored.data.participantToken).get(
      `${url}/participants/me`,
    );
    if (!expectStatus(state, [200], 'vé mới đọc đúng người và câu')) return;
    expect(state.data.participant.id).toBe(joined.data.participant.id);
    expect(state.data.question.index).toBe(0);
    const late = await as('minh').post(`${url}/participants`, {});
    if (
      !expectStatus(
        late,
        [409],
        'thành viên lớp chưa tham gia bị chặn khi đã chạy',
      )
    )
      return;
    expect(late.data.code).toBe('LIVE_ALREADY_STARTED');
    if (
      !expectStatus(
        await as('ha').post(`${url}/end`),
        [200],
        'kết thúc live lớp',
      )
    )
      return;
    const closed = await as('chi').post(`${url}/participants`, {});
    if (!expectStatus(closed, [409], 'không vào lại sau kết thúc')) return;
    expect(closed.data.code).toBe('LIVE_ENDED');
  });
});
