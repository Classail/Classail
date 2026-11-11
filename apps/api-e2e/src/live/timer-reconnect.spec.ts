// SCRUM-55 (phần tự động): máy chủ chặn đúng hạn bất kể giờ máy khách, kết nối lại không tạo người trùng
// hay đặt lại timer, gửi lặp không cộng điểm, bấm chuyển lặp không bỏ câu (NFR-04, NFR-09, AC-03, AC-13).
// Mất mạng thật 30 giây và lệch đồng hồ trên trình duyệt: biên bản thủ công ở docs/testing/network-and-clock.md.
import { LIVE, PARTICIPANTS } from '../support/data';
import { count, hasDatabase, withDb } from '../support/db';
import { as, expectStatus, participant } from '../support/http';

const describeDb = hasDatabase() ? describe : describe.skip;

/** Header Date lệch 5 phút: máy chủ không được dùng giờ máy khách (NFR-09). */
const skewed = (minutes: number) => ({
  headers: { Date: new Date(Date.now() + minutes * 60_000).toUTCString() },
});

async function dbNow(): Promise<number> {
  return withDb(async (db) => {
    const r = await db.query<{ now: Date }>('select now() as now');
    return new Date(r.rows[0]?.now ?? Date.now()).getTime();
  });
}

describeDb('Timer và kết nối lại (SCRUM-55)', () => {
  describe('Chặn đúng hạn theo giờ máy chủ (RB-26, NFR-09, AC-13)', () => {
    const url = `/live-sessions/${LIVE.expired.id}/participants/me/answers/0`;
    const guest = () => participant(PARTICIPANTS.expiredGuest.token);

    it('gửi đáp án sau mốc hết giờ bị chặn', async () => {
      const res = await guest().put(url, { choice: 0 });
      if (!expectStatus(res, [409], 'khách trả lời câu đã hết giờ')) return;
      expect(res.data.code).toBe('ANSWER_LOCKED');
    });

    it('máy khách lùi đồng hồ 5 phút vẫn bị chặn', async () => {
      const res = await guest().put(url, { choice: 0 }, skewed(-5));
      if (!expectStatus(res, [409], 'khách lùi giờ 5 phút rồi trả lời')) return;
      expect(res.data.code).toBe('ANSWER_LOCKED');
      expect(
        await count(`live_answers where participant_id = $1`, [
          PARTICIPANTS.expiredGuest.id,
        ]),
      ).toBe(0);
    });

    it('hết giờ chỉ khoá nhận, không tự chuyển câu ở chế độ giáo viên chuyển', async () => {
      const res = await as('ha').get(`/live-sessions/${LIVE.expired.id}`);
      if (!expectStatus(res, [200], 'Hà xem phiên đã hết giờ câu 0')) return;
      expect(JSON.stringify(res.data)).toMatch(/"currentIndex":0/);
    });
  });

  describe('Gửi lặp không cộng điểm (RB-09, RB-10, AC-03)', () => {
    const url = `/live-sessions/${LIVE.running.id}/participants/me/answers/0`;
    const guest = () => participant(PARTICIPANTS.runningGuest.token);

    it('lần đầu ghi nhận, lần sau trả lại đáp án đầu tiên', async () => {
      const first = await guest().put(url, { choice: 0 });
      if (!expectStatus(first, [200], 'khách trả lời câu 0')) return;
      expect(first.data).toMatchObject({ outcome: 'ACCEPTED', choice: 0 });

      const repeat = await guest().put(url, { choice: 0 });
      if (expectStatus(repeat, [200], 'khách gửi lặp cùng đáp án'))
        expect(repeat.data).toMatchObject({ outcome: 'DUPLICATE', choice: 0 });

      const change = await guest().put(url, { choice: 2 });
      if (expectStatus(change, [200], 'khách đổi đáp án sau khi đã gửi'))
        expect(change.data).toMatchObject({ outcome: 'DUPLICATE', choice: 0 });

      const rows = await withDb(async (db) =>
        db.query<{ choice: number; points: number }>(
          `select choice, points from live_answers where participant_id = $1 and question_index = 0`,
          [PARTICIPANTS.runningGuest.id],
        ),
      );
      expect(rows.rows).toEqual([{ choice: 0, points: 100 }]);
    });
  });

  describe('Kết nối lại (NFR-04)', () => {
    const url = `/live-sessions/${LIVE.running.id}/participants/me`;
    const guest = () => participant(PARTICIPANTS.runningGuest2.token);

    it('đọc lại trạng thái nhiều lần: cùng người, cùng mốc hết giờ, không thêm người', async () => {
      const before = await count(`live_participants where session_id = $1`, [
        LIVE.running.id,
      ]);
      const a = await guest().get(url);
      if (!expectStatus(a, [200], 'khách đọc trạng thái lần 1')) return;
      const b = await guest().get(url, skewed(+5));
      if (
        !expectStatus(
          b,
          [200],
          'khách đọc trạng thái lần 2, đồng hồ nhanh 5 phút',
        )
      )
        return;

      expect(b.data.participant.id).toBe(PARTICIPANTS.runningGuest2.id);
      expect(b.data.participant.id).toBe(a.data.participant.id);
      expect(b.data.questionEndsAt).toBe(a.data.questionEndsAt);
      expect(
        await count(`live_participants where session_id = $1`, [
          LIVE.running.id,
        ]),
      ).toBe(before);

      // Mốc hết giờ tính từ mốc mở câu của máy chủ cộng thời lượng, không từ giờ máy khách.
      const started = await withDb(async (db) => {
        const r = await db.query<{ t: Date }>(
          `select question_started_at as t from live_sessions where id = $1`,
          [LIVE.running.id],
        );
        return new Date(r.rows[0]?.t ?? 0).getTime();
      });
      expect(
        Math.abs(
          new Date(b.data.questionEndsAt).getTime() - (started + 300_000),
        ),
      ).toBeLessThan(1000);

      // serverTime là giờ máy chủ để frontend tính thời gian còn lại.
      expect(
        Math.abs(new Date(b.data.serverTime).getTime() - (await dbNow())),
      ).toBeLessThan(5000);
    });
  });

  describe('Bấm chuyển câu lặp không bỏ câu (AC-03)', () => {
    const url = `/live-sessions/${LIVE.running.id}/next-question`;

    // fromIndex khác câu đang mở (bấm lặp, gửi lại) trả trạng thái hiện tại, không chuyển
    // (JSDoc LiveService.nextQuestion, AC-03); không phải lỗi 409.
    it('chỉ chuyển khi fromIndex khớp câu đang mở', async () => {
      const wrong = await as('ha').post(url, { fromIndex: 1 });
      if (!expectStatus(wrong, [200], 'Hà chuyển câu với fromIndex sai'))
        return;
      expect(wrong.data.currentIndex).toBe(0);

      const ok = await as('ha').post(url, { fromIndex: 0 });
      if (!expectStatus(ok, [200], 'Hà chuyển từ câu 0')) return;
      expect(ok.data.currentIndex).toBe(1);

      const repeat = await as('ha').post(url, { fromIndex: 0 });
      if (expectStatus(repeat, [200], 'Hà bấm chuyển lặp từ câu 0'))
        expect(repeat.data.currentIndex).toBe(1);

      expect(
        await count(`live_sessions where id = $1 and current_index = 1`, [
          LIVE.running.id,
        ]),
      ).toBe(1);
    });
  });
});
