// Làm sạch báo cáo lỗi trước khi gửi đi (F32, BRD v0.9 RB-53, RB-80): app xử lý ảnh phiếu, MSSV, họ tên sinh viên nên
// báo cáo crash chỉ được mang thông tin kỹ thuật. Thuần, không phụ thuộc thư viện theo dõi lỗi để test được.

const PATTERNS: [RegExp, string][] = [
  [/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '<email>'],
  [
    /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi,
    '<id>',
  ],
  // MSSV và dãy số dài (số điện thoại, mã): 6 chữ số trở lên.
  [/\b\d{6,}\b/g, '<số>'],
  [/(access_token|refresh_token|apikey|authorization)=[^&\s]+/gi, '$1=<ẩn>'],
  [/Bearer\s+[\w.-]+/g, 'Bearer <ẩn>'],
];

/** Thay email, mã UUID, MSSV, token trong một chuỗi. */
export function scrubText(text: string): string {
  return PATTERNS.reduce((s, [re, to]) => s.replace(re, to), text);
}

/** Đường dẫn ảnh, URL ký có hạn: bỏ phần truy vấn và tên tệp, giữ đường dẫn đã làm sạch. */
export function scrubUrl(url: string): string {
  const noQuery = url.split('?')[0];
  return scrubText(noQuery.replace(/[^/]+\.(jpe?g|png|heic)$/i, '<ảnh>'));
}

interface Frameish {
  [key: string]: unknown;
}

/** Ngữ cảnh kỹ thuật được giữ trong báo cáo lỗi; mọi ngữ cảnh khác (có thể do màn hình đặt) bị bỏ. */
const KEPT_CONTEXTS = ['os', 'device', 'app', 'runtime'];

/**
 * Làm sạch một sự kiện kiểu Sentry: bỏ user, request, extra, tags; chỉ giữ ngữ cảnh os, device, app, runtime; làm sạch
 * message, giá trị exception và breadcrumb (chỉ giữ loại, mức, thời điểm, message đã làm sạch, URL đã làm sạch).
 */
export function scrubEvent<T extends object>(event: T): T {
  const e = { ...event } as Frameish;
  delete e.user;
  delete e.request;
  delete e.extra;
  delete e.tags;
  if (e.contexts && typeof e.contexts === 'object') {
    const contexts = e.contexts as Frameish;
    e.contexts = Object.fromEntries(
      Object.entries(contexts).filter(([k]) => KEPT_CONTEXTS.includes(k)),
    );
  }
  if (typeof e.message === 'string') e.message = scrubText(e.message);
  const exception = e.exception as { values?: Frameish[] } | undefined;
  if (exception?.values)
    e.exception = {
      ...exception,
      values: exception.values.map((v) => ({
        ...v,
        value: typeof v.value === 'string' ? scrubText(v.value) : v.value,
      })),
    };
  if (Array.isArray(e.breadcrumbs))
    e.breadcrumbs = (e.breadcrumbs as Frameish[]).map(scrubBreadcrumb);
  return e as unknown as T;
}

export function scrubBreadcrumb<T extends object>(input: T): T {
  const crumb = input as Frameish;
  const data = crumb.data as Frameish | undefined;
  const out: Frameish = {
    type: crumb.type,
    category: crumb.category,
    level: crumb.level,
    timestamp: crumb.timestamp,
  };
  if (typeof crumb.message === 'string') out.message = scrubText(crumb.message);
  if (data) {
    const kept: Frameish = {};
    if (typeof data.url === 'string') kept.url = scrubUrl(data.url);
    if (typeof data.method === 'string') kept.method = data.method;
    if (typeof data.status_code === 'number')
      kept.status_code = data.status_code;
    out.data = kept;
  }
  return out as unknown as T;
}
