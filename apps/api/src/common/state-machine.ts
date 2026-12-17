import type { ErrorCode } from '@classail/contracts';
import { AppError } from './errors/app-error';

/** Bảng chuyển trạng thái: từ mỗi trạng thái được sang những trạng thái nào. */
export type Transitions<S extends string> = Readonly<Record<S, readonly S[]>>;

export function canTransition<S extends string>(
  table: Transitions<S>,
  from: S,
  to: S,
): boolean {
  return table[from].includes(to);
}

/**
 * Chặn chuyển trạng thái không có trong bảng. Mỗi mô-đun khai báo bảng của mình trong service, ví dụ
 * phiên live: WAITING → RUNNING → ENDED, WAITING → ENDED (RB-05).
 */
export function assertTransition<S extends string>(
  table: Transitions<S>,
  from: S,
  to: S,
  code: ErrorCode,
): void {
  if (!canTransition(table, from, to))
    throw new AppError(code, `Không chuyển được từ ${from} sang ${to}.`);
}
