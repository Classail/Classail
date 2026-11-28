// SCRUM-213: trang Khám phá tìm quiz công khai qua API (BR-GST-06, RB-45). `q` tìm trong tên quiz, mô tả và tên
// tác giả, không phân biệt hoa thường và dấu tiếng Việt; phân trang ổn định để nút Tải thêm không trùng, không sót.
// Dữ liệu: seed (apps/api/prisma/seed.ts). Quiz công khai "Cây AVL và cây đỏ-đen" của Hà, mô tả "Ôn tập cây tìm kiếm
// nhị phân cân bằng cho CSC10004."; quiz công khai của Phạm Quang Huy; "Ôn tập C++ cơ bản" của Hà là riêng tư.
import { QUIZZES } from '../support/data';
import { hasDatabase } from '../support/db';
import { anon, expectStatus } from '../support/http';

const describeDb = hasDatabase() ? describe : describe.skip;

interface Page {
  data: { id: string; title: string }[];
  meta: { page: number; pageSize: number; total: number };
}

async function search(
  query: Record<string, string | number>,
): Promise<Page | null> {
  const res = await anon().get('/public-quizzes', { params: query });
  return expectStatus(
    res,
    [200],
    `GET /public-quizzes ${JSON.stringify(query)}`,
  )
    ? (res.data as Page)
    : null;
}

const ids = (page: Page | null) => page?.data.map((q) => q.id) ?? [];

describeDb('Tìm quiz công khai (SCRUM-213)', () => {
  it('gõ không dấu vẫn tìm được tên có dấu', async () => {
    expect(ids(await search({ q: 'cay avl va cay do' }))).toContain(
      QUIZZES.avlPublic,
    );
  });

  it('không phân biệt hoa thường, bỏ khoảng trắng hai đầu', async () => {
    expect(ids(await search({ q: '  CÂY ĐỎ  ' }))).toContain(QUIZZES.avlPublic);
  });

  it('tìm trong mô tả quiz', async () => {
    expect(ids(await search({ q: 'nhi phan can bang' }))).toContain(
      QUIZZES.avlPublic,
    );
  });

  it('tìm theo tên tác giả, chỉ ra quiz của tác giả đó', async () => {
    const found = ids(await search({ q: 'pham quang huy' }));
    expect(found).toContain(QUIZZES.huyPublic);
    expect(found).not.toContain(QUIZZES.avlPublic);
  });

  it('không trả quiz riêng tư dù khớp từ khoá', async () => {
    expect(ids(await search({ q: 'C++' }))).not.toContain(QUIZZES.cppPrivate);
  });

  it('"%" và "_" là chữ thường, không phải ký tự đại diện', async () => {
    const page = await search({ q: '%' });
    expect(page?.meta.total).toBe(0);
    expect(page?.data).toEqual([]);
  });

  it('phân trang từng quiz một cho đúng danh sách đầy đủ, không trùng, không sót', async () => {
    const all = await search({ q: 'csc', pageSize: 100 });
    if (!all) return;
    expect(all.meta.total).toBeGreaterThanOrEqual(1);
    const paged: string[] = [];
    for (let page = 1; page <= all.meta.total; page++) {
      const one = await search({ q: 'csc', page, pageSize: 1 });
      if (!one) return;
      expect(one.meta).toEqual({ page, pageSize: 1, total: all.meta.total });
      paged.push(...ids(one));
    }
    expect(paged).toEqual(ids(all));
    expect(new Set(paged).size).toBe(paged.length);
  });

  it('trang vượt quá tổng thì rỗng nhưng vẫn báo đúng tổng', async () => {
    const all = await search({ pageSize: 100 });
    if (!all) return;
    const beyond = await search({ page: all.meta.total + 1, pageSize: 1 });
    expect(beyond?.data).toEqual([]);
    expect(beyond?.meta.total).toBe(all.meta.total);
  });
});
