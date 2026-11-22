import type { Id, IsoDate, PageQuery } from './http';

// Trò chơi lớp học trình chiếu (BRD v1.0 BR-18, BR-TEA-16, BR-TEA-17, RB-83 đến RB-86). Chuẩn hoá đáp án, bố cục
// ô chữ và kiểm tra hợp lệ dùng chung cho web (báo lỗi tại chỗ, trình chiếu) và API (chặn khi lưu, RB-83 đến RB-85).

export const GAME_KINDS = ['KEYWORD', 'PICTURE'] as const;
/** KEYWORD: Ô chữ từ khoá (RB-84). PICTURE: Lật tranh (RB-85). */
export type GameKind = (typeof GAME_KINDS)[number];

export const GAME_KIND_LABELS: Record<GameKind, string> = {
  KEYWORD: 'Ô chữ từ khoá',
  PICTURE: 'Lật tranh',
};

/** Giới hạn theo BRD v1.0 RB-83 đến RB-86. */
export const GAME_LIMITS = {
  titleMaxLength: 120,
  questionMaxLength: 500,
  /** Đáp án trước chuẩn hoá (chữ có dấu, khoảng trắng). */
  answerRawMaxLength: 60,
  keyword: {
    /** Ô chữ: từ khoá chính sau chuẩn hoá. */
    min: 3,
    max: 15,
    hintMaxLength: 200,
  },
  /** Ô chữ: đáp án mỗi hàng sau chuẩn hoá. */
  answer: { min: 2, max: 20 },
  picture: {
    grid: { min: 2, max: 5 },
    keywordMaxLength: 60,
    alternatives: 5,
    imageMaxBytes: 5 * 1024 * 1024,
    imageTypes: ['image/jpeg', 'image/png'] as readonly string[],
  },
  teams: { min: 2, max: 8 },
  timerSeconds: { min: 10, max: 120 },
} as const;

/** Điểm mặc định khi chơi theo đội (RB-86, [Cần chốt]). */
export const GAME_SCORING = {
  correct: 10,
  keywordBase: 20,
  keywordPerHidden: 10,
} as const;

/** Điểm cho đội đoán đúng từ khoá khi còn `hidden` hàng hoặc ô chưa mở (RB-86). */
export const keywordPoints = (hidden: number) =>
  GAME_SCORING.keywordBase + GAME_SCORING.keywordPerHidden * hidden;

/**
 * Chuẩn hoá đáp án và từ khoá (RB-83): viết hoa, bỏ dấu tiếng Việt (Đ thành D), bỏ khoảng trắng và ký tự không phải
 * chữ hay số. "Hà Nội" thành "HANOI", "c++" thành "C".
 */
export function normalizeAnswer(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[đĐ]/g, 'D')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

/** Đáp án khớp khi chuẩn hoá bằng nhau với một trong các cách viết được chấp nhận. */
export function answerMatches(
  given: string,
  accepted: readonly string[],
): boolean {
  const g = normalizeAnswer(given);
  return g.length > 0 && accepted.some((a) => normalizeAnswer(a) === g);
}

// ---------- Nội dung ----------

export interface KeywordRow {
  question: string;
  /** Đáp án như giảng viên nhập (có dấu); so khớp và vẽ ô theo bản chuẩn hoá. */
  answer: string;
  /**
   * Vị trí (từ 0) của chữ từ khoá trong đáp án đã chuẩn hoá; null thì lấy lần xuất hiện đầu tiên (RB-84).
   */
  keyIndex: number | null;
}

export interface KeywordGameContent {
  kind: 'KEYWORD';
  keyword: string;
  hint: string;
  rows: KeywordRow[];
}

export interface PictureTile {
  question: string;
  answer: string;
}

export interface PictureGameContent {
  kind: 'PICTURE';
  keyword: string;
  /** Các cách viết khác của từ khoá được chấp nhận (tối đa 5). */
  alternatives: string[];
  rows: number;
  cols: number;
  /** Ô theo hàng từ trên xuống, trái qua phải; số ô bằng rows × cols. */
  tiles: PictureTile[];
}

export type GameContent = KeywordGameContent | PictureGameContent;

/** Một lỗi nội dung, chỉ tới trường để màn soạn báo tại chỗ. */
export interface GameIssue {
  /** Ví dụ "title", "keyword", "rows.2.answer", "tiles.4.question", "image". */
  path: string;
  message: string;
}

/** Nội dung mới khi tạo trò chơi: ô chữ 5 hàng hay lưới 3×3 trống. */
export function blankGameContent(kind: GameKind): GameContent {
  if (kind === 'KEYWORD')
    return {
      kind,
      keyword: '',
      hint: '',
      rows: Array.from({ length: 5 }, () => ({
        question: '',
        answer: '',
        keyIndex: null,
      })),
    };
  return {
    kind,
    keyword: '',
    alternatives: [],
    rows: 3,
    cols: 3,
    tiles: Array.from({ length: 9 }, () => ({ question: '', answer: '' })),
  };
}

/** Các vị trí của chữ `letter` trong đáp án đã chuẩn hoá. */
export function letterPositions(answer: string, letter: string): number[] {
  const a = normalizeAnswer(answer);
  const out: number[] = [];
  for (let i = 0; i < a.length; i++) if (a[i] === letter) out.push(i);
  return out;
}

/**
 * Vị trí chữ từ khoá thật sự dùng cho một hàng: keyIndex nếu đúng chữ, không thì lần xuất hiện đầu; null khi đáp án
 * không chứa chữ đó.
 */
export function resolveKeyIndex(
  row: KeywordRow,
  letter: string,
): number | null {
  const positions = letterPositions(row.answer, letter);
  if (!positions.length) return null;
  return row.keyIndex !== null && positions.includes(row.keyIndex)
    ? row.keyIndex
    : positions[0];
}

export interface KeywordLayoutRow {
  /** Chữ cái của đáp án đã chuẩn hoá. */
  letters: string[];
  /** Cột bắt đầu của hàng trong lưới. */
  offset: number;
  /** Vị trí chữ từ khoá trong hàng. */
  keyIndex: number;
}

/**
 * Bố cục bảng ô chữ (RB-84): mọi hàng căn để chữ từ khoá nằm cùng một cột. Chỉ gọi khi nội dung hợp lệ
 * (validateGame không có lỗi); ném lỗi nếu một hàng không chứa chữ cần có.
 */
export function keywordLayout(content: KeywordGameContent): {
  columns: number;
  keyColumn: number;
  rows: KeywordLayoutRow[];
} {
  const key = normalizeAnswer(content.keyword);
  const rows = content.rows.map((row, i) => {
    const k = resolveKeyIndex(row, key[i]);
    if (k === null) throw new Error(`Hàng ${i + 1} không chứa chữ ${key[i]}.`);
    return { letters: [...normalizeAnswer(row.answer)], keyIndex: k };
  });
  const keyColumn = Math.max(...rows.map((r) => r.keyIndex));
  const out = rows.map((r) => ({ ...r, offset: keyColumn - r.keyIndex }));
  const columns = Math.max(...out.map((r) => r.offset + r.letters.length));
  return { columns, keyColumn, rows: out };
}

/** Số câu của trò chơi (hàng ô chữ hoặc ô lật tranh). */
export const gameItemCount = (content: GameContent) =>
  content.kind === 'KEYWORD' ? content.rows.length : content.tiles.length;

/**
 * Kiểm tra nội dung theo RB-83 đến RB-85; rỗng là hợp lệ để trình chiếu (RB-86). `hasImage` cho Lật tranh: đã tải
 * ảnh hay chưa. Bản nháp lưu được khi còn lỗi; chỉ trình chiếu khi hợp lệ.
 */
export function validateGame(
  title: string,
  content: GameContent,
  opts: { hasImage?: boolean } = {},
): GameIssue[] {
  const L = GAME_LIMITS;
  const issues: GameIssue[] = [];
  const add = (path: string, message: string) => issues.push({ path, message });

  const t = title.trim();
  if (!t || t.length > L.titleMaxLength)
    add('title', `Tên trò chơi từ 1 đến ${L.titleMaxLength} ký tự.`);

  const checkQuestion = (path: string, q: string) => {
    const s = q.trim();
    if (!s) add(path, 'Nhập câu hỏi.');
    else if (s.length > L.questionMaxLength)
      add(path, `Câu hỏi tối đa ${L.questionMaxLength} ký tự.`);
  };

  if (content.kind === 'KEYWORD') {
    const key = normalizeAnswer(content.keyword);
    if (key.length < L.keyword.min || key.length > L.keyword.max)
      add(
        'keyword',
        `Từ khoá từ ${L.keyword.min} đến ${L.keyword.max} chữ cái hoặc chữ số (không tính dấu và khoảng trắng).`,
      );
    if (content.hint.trim().length > L.keyword.hintMaxLength)
      add('hint', `Gợi ý tối đa ${L.keyword.hintMaxLength} ký tự.`);
    if (key.length >= L.keyword.min && content.rows.length !== key.length)
      add(
        'rows',
        `Từ khoá "${key}" có ${key.length} chữ nên cần đúng ${key.length} hàng (đang có ${content.rows.length}).`,
      );
    content.rows.forEach((row, i) => {
      checkQuestion(`rows.${i}.question`, row.question);
      const a = normalizeAnswer(row.answer);
      if (row.answer.length > L.answerRawMaxLength)
        add(
          `rows.${i}.answer`,
          `Đáp án tối đa ${L.answerRawMaxLength} ký tự khi nhập.`,
        );
      else if (a.length < L.answer.min || a.length > L.answer.max)
        add(
          `rows.${i}.answer`,
          `Đáp án từ ${L.answer.min} đến ${L.answer.max} chữ cái hoặc chữ số.`,
        );
      else if (key[i] && resolveKeyIndex(row, key[i]) === null)
        add(
          `rows.${i}.answer`,
          `Đáp án hàng ${i + 1} phải chứa chữ "${key[i]}" của từ khoá.`,
        );
    });
    return issues;
  }

  const P = L.picture;
  const key = normalizeAnswer(content.keyword);
  if (!key || content.keyword.trim().length > P.keywordMaxLength)
    add(
      'keyword',
      `Từ khoá của bức tranh từ 1 đến ${P.keywordMaxLength} ký tự.`,
    );
  if (content.alternatives.length > P.alternatives)
    add('alternatives', `Tối đa ${P.alternatives} cách viết khác.`);
  content.alternatives.forEach((alt, i) => {
    if (!normalizeAnswer(alt) || alt.trim().length > P.keywordMaxLength)
      add(
        `alternatives.${i}`,
        `Cách viết khác từ 1 đến ${P.keywordMaxLength} ký tự.`,
      );
  });
  const okGrid = (n: number) =>
    Number.isInteger(n) && n >= P.grid.min && n <= P.grid.max;
  if (!okGrid(content.rows) || !okGrid(content.cols))
    add(
      'grid',
      `Lưới từ ${P.grid.min}×${P.grid.min} đến ${P.grid.max}×${P.grid.max} ô.`,
    );
  else if (content.tiles.length !== content.rows * content.cols)
    add(
      'tiles',
      `Lưới ${content.rows}×${content.cols} cần đúng ${content.rows * content.cols} câu.`,
    );
  content.tiles.forEach((tile, i) => {
    checkQuestion(`tiles.${i}.question`, tile.question);
    const a = normalizeAnswer(tile.answer);
    if (!a || tile.answer.length > L.answerRawMaxLength)
      add(
        `tiles.${i}.answer`,
        `Đáp án từ 1 đến ${L.answerRawMaxLength} ký tự.`,
      );
  });
  if (opts.hasImage === false) add('image', 'Tải ảnh cho bức tranh.');
  return issues;
}

// ---------- REST ----------

/** GET /games */
export interface GameQuery extends PageQuery {
  kind?: GameKind;
  q?: string;
}

/** POST /games: tạo trò chơi với nội dung trống theo loại. */
export interface CreateGameRequest {
  kind: GameKind;
  title: string;
}

/** PATCH /games/{id}: đổi tên hay thay toàn bộ nội dung (cùng loại). */
export interface UpdateGameRequest {
  title?: string;
  content?: GameContent;
}

export interface GameSummary {
  id: Id;
  kind: GameKind;
  title: string;
  itemCount: number;
  /** Không còn lỗi nội dung: trình chiếu được (RB-86). */
  valid: boolean;
  createdAt: IsoDate;
  updatedAt: IsoDate;
}

export interface GameDetail extends GameSummary {
  content: GameContent;
  issues: GameIssue[];
  /** Lật tranh: URL có hạn của ảnh, chỉ chủ trò chơi nhận (RB-85); null khi chưa tải ảnh hay là Ô chữ. */
  imageUrl: string | null;
  imageUrlExpiresAt: IsoDate | null;
}
