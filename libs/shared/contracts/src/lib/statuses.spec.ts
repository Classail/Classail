import {
  ASSIGNMENT_STATUSES,
  LIVE_SESSION_STATUSES,
  ORG_ROLES,
  POINTS_PER_CORRECT,
} from './statuses.js';
import { ERROR_CODES } from './errors.js';

describe('statuses', () => {
  it('keeps live session lifecycle order (RB-05)', () => {
    expect(LIVE_SESSION_STATUSES).toEqual(['WAITING', 'RUNNING', 'ENDED']);
  });

  it('keeps assignment lifecycle order (RB-12)', () => {
    expect(ASSIGNMENT_STATUSES).toEqual(['OPEN', 'CLOSED']);
  });

  it('has the three organization roles (RB-31)', () => {
    expect(ORG_ROLES).toEqual(['ADMIN', 'TEACHER', 'LEARNER']);
  });

  it('scores 100 points per correct answer (RB-17)', () => {
    expect(POINTS_PER_CORRECT).toBe(100);
  });
});

describe('error codes', () => {
  it('has no duplicates', () => {
    expect(new Set(ERROR_CODES).size).toBe(ERROR_CODES.length);
  });
});
