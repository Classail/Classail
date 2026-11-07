import { AppError } from './errors/app-error';
import {
  assertTransition,
  canTransition,
  type Transitions,
} from './state-machine';

type S = 'WAITING' | 'RUNNING' | 'ENDED';
const LIVE: Transitions<S> = {
  WAITING: ['RUNNING', 'ENDED'],
  RUNNING: ['ENDED'],
  ENDED: [],
};

describe('state-machine', () => {
  it('cho phép chuyển có trong bảng', () => {
    expect(canTransition(LIVE, 'WAITING', 'RUNNING')).toBe(true);
  });

  it('chặn quay ngược trạng thái (RB-05)', () => {
    expect(() =>
      assertTransition(LIVE, 'ENDED', 'RUNNING', 'LIVE_ENDED'),
    ).toThrow(AppError);
  });
});
