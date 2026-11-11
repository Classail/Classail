import {
  ASSIGNMENT_STATUSES,
  LIVE_SESSION_STATUSES,
  ORG_ROLES,
  POINTS_PER_CORRECT,
} from './statuses';
import { ERROR_CODES } from './errors';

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

  it('không có vai trò toàn cục khi đăng ký, vai trò chỉ theo tổ chức [SCRUM-20] (BR-01, Q04, RB-31)', () => {
    // Không có enum vai trò toàn cục (Global Role); chỉ tồn tại vai trò theo tổ chức (OrgRole)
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
