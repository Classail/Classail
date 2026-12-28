import { quizPreviewMetadata } from './quizPreview';

const ID = '0c000000-0000-4000-8000-000000000001';
const SHARED = [{ url: 'https://classail.live/opengraph-image.png' }];
const quiz = {
  id: ID,
  title: 'CSC10004: cây AVL',
  questionCount: 4,
  coverImageUrl: null as string | null,
};
const fetchMock = jest.fn();
const reply = (status: number, body: unknown) =>
  fetchMock.mockResolvedValue({
    ok: status < 400,
    status,
    json: async () => body,
  });
const originalFetch = global.fetch;

beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock;
});
afterAll(() => {
  global.fetch = originalFetch;
});

describe('xem trước link quiz công khai (SCRUM-445)', () => {
  it('hiện tên quiz, số câu và ảnh bìa', async () => {
    const cover = 'https://anh.classail.live/bia.webp?sig=1';
    reply(200, { ...quiz, coverImageUrl: cover });
    const meta = await quizPreviewMetadata(ID, SHARED);
    expect(meta.title).toBe(quiz.title);
    expect(meta.description).toContain('4 câu');
    expect(meta.openGraph).toMatchObject({
      title: quiz.title,
      images: [{ url: cover, alt: quiz.title }],
    });
  });

  it('không có ảnh bìa thì dùng ảnh chung của Classail', async () => {
    reply(200, quiz);
    const meta = await quizPreviewMetadata(ID, SHARED);
    expect(meta.openGraph?.images).toBe(SHARED);
  });

  it('gọi API như khách: không token, không lưu đệm', async () => {
    reply(200, quiz);
    await quizPreviewMetadata(ID, SHARED);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(new RegExp(`/public-quizzes/${ID}$`));
    expect(init.headers).toBeUndefined();
    expect(init.cache).toBe('no-store');
  });

  it('quiz riêng tư, bị ẩn hay không tồn tại: chỉ thông tin chung, không lộ tên', async () => {
    reply(404, { code: 'QUIZ_NOT_PUBLIC', title: quiz.title });
    const meta = await quizPreviewMetadata(ID, SHARED);
    expect(meta).toEqual({ title: 'Tự chơi quiz' });
  });

  it('id sai dạng thì không gọi API', async () => {
    expect(await quizPreviewMetadata('../me', SHARED)).toEqual({
      title: 'Tự chơi quiz',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('API lỗi hoặc quá hạn chờ: vẫn trả thông tin chung', async () => {
    fetchMock.mockRejectedValue(new DOMException('hết giờ', 'TimeoutError'));
    expect(await quizPreviewMetadata(ID, SHARED)).toEqual({
      title: 'Tự chơi quiz',
    });
    expect(fetchMock.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
  });
});
