import { scrubBreadcrumb, scrubEvent, scrubText, scrubUrl } from './scrub';

describe('scrub (F32)', () => {
  it('thay email, UUID, MSSV, token', () => {
    expect(
      scrubText(
        'Lỗi 22120001 của khoa.tm@hcmus.edu.vn ở bài 0f000000-0000-4000-8000-000000000001, Bearer abc.def',
      ),
    ).toBe('Lỗi <số> của <email> ở bài <id>, Bearer <ẩn>');
  });

  it('URL: bỏ truy vấn (URL ký) và tên tệp ảnh', () => {
    expect(
      scrubUrl(
        'https://x.supabase.co/storage/v1/object/sign/paper-sheets/0f000000-0000-4000-8000-000000000001/a1b2.jpg?token=xyz',
      ),
    ).toBe(
      'https://x.supabase.co/storage/v1/object/sign/paper-sheets/<id>/<ảnh>',
    );
  });

  it('sự kiện: bỏ user, request, extra; làm sạch message, exception, breadcrumb', () => {
    const e = scrubEvent({
      message: 'Không gửi được phiếu 22120001',
      user: { email: 'ha.nt@hcmus.edu.vn' },
      request: { url: 'x' },
      extra: { studentName: 'Trần Minh Khoa' },
      exception: { values: [{ type: 'ApiError', value: 'MSSV 22120001' }] },
      breadcrumbs: [
        {
          type: 'http',
          category: 'fetch',
          level: 'info',
          timestamp: 1,
          data: {
            url: 'https://api/essay-scripts/0f000000-0000-4000-8000-000000000001?x=1',
            method: 'PATCH',
            status_code: 422,
            body: '{"comment":"bài tốt"}',
          },
        },
      ],
    });
    expect(e).not.toHaveProperty('user');
    expect(e).not.toHaveProperty('request');
    expect(e).not.toHaveProperty('extra');
    expect(e.message).toBe('Không gửi được phiếu <số>');
    expect(JSON.stringify(e)).not.toMatch(/22120001|bài tốt|hcmus/);
    expect(e.breadcrumbs?.[0]).toEqual({
      type: 'http',
      category: 'fetch',
      level: 'info',
      timestamp: 1,
      data: {
        url: 'https://api/essay-scripts/<id>',
        method: 'PATCH',
        status_code: 422,
      },
    });
  });

  it('breadcrumb console giữ message đã làm sạch, bỏ data khác', () => {
    expect(
      scrubBreadcrumb({
        category: 'console',
        message: 'sv 22120001',
        data: { arguments: ['x'] },
      }),
    ).toEqual({
      type: undefined,
      category: 'console',
      level: undefined,
      timestamp: undefined,
      message: 'sv <số>',
      data: {},
    });
  });
});

describe('scrubEvent contexts (SCRUM-183)', () => {
  it('chỉ giữ ngữ cảnh kỹ thuật, bỏ tags và ngữ cảnh do màn hình đặt', () => {
    const e = scrubEvent({
      contexts: {
        os: { name: 'iOS' },
        device: { model: 'iPhone' },
        app: { app_version: '1.0.0' },
        screen: { studentName: 'Trần Minh Khoa', studentId: '22120001' },
      },
      tags: { student: 'Trần Minh Khoa' },
    });
    expect(e).not.toHaveProperty('tags');
    expect(Object.keys(e.contexts as object)).toEqual(['os', 'device', 'app']);
    expect(JSON.stringify(e)).not.toMatch(/Khoa|22120001/);
  });
});
