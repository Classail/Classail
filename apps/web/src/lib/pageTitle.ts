import { useEffect } from 'react';
import { create } from 'zustand';
import type { MessageKey } from '@classail/web-core/i18n';
import { pageTitles } from './i18n/messages/page-titles';

/** Tên trang theo địa chỉ, khoá là thư mục trang trong `app/` bỏ nhóm `(app)`, `(public)`. Thêm trang thì thêm dòng ở đây. */
export const ROUTE_TITLES: Record<string, MessageKey<typeof pageTitles.vi>> = {
  '/': 'site',
  '/activate/[token]': 'activate',
  '/auth/callback': 'signingIn',
  '/emails/[id]': 'email',
  '/explore': 'explore',
  '/explore/[classId]': 'group',
  '/explore/quizzes': 'publicQuizzes',
  '/forbidden': 'forbidden',
  '/forgot-password': 'forgotPassword',
  '/help': 'help',
  '/join': 'join',
  '/login': 'login',
  '/lti/deep-link': 'lmsPick',
  '/lti/launch': 'lms',
  '/org/new': 'orgNew',
  '/practice/[slug]': 'practice',
  '/privacy': 'privacy',
  '/register': 'register',
  '/reset-password': 'resetPassword',
  '/room-unavailable': 'roomUnavailable',
  '/room/[sid]': 'room',
  '/terms': 'terms',
  '/verify-email': 'verifyEmail',
  '/activities': 'activities',
  '/activities/[id]/report': 'report',
  '/groups': 'groups',
  '/groups/new': 'groupNew',
  '/groups/[classId]': 'group',
  '/groups/[classId]/essay-exams': 'essayExams',
  '/groups/[classId]/learners/[accountId]': 'groupLearner',
  '/groups/[classId]/paper-exams': 'paperExams',
  '/groups/[classId]/tools': 'groupTools',
  '/host/[sid]': 'host',
  '/invitations/[memberId]': 'invitation',
  '/learn': 'myAssignments',
  '/learn/assignments/[aid]': 'assignment',
  '/learn/assignments/[aid]/attempt': 'attempt',
  '/learn/assignments/[aid]/result': 'result',
  '/learn/essay-exams/[examId]': 'essayResult',
  '/learn/grades': 'grades',
  '/learn/join-class': 'joinGroup',
  '/learn/live': 'groupLive',
  '/notifications': 'notifications',
  '/org/invite': 'invite',
  '/org/members': 'members',
  '/play/[quizId]': 'play',
  '/quizzes': 'quizzes',
  '/quizzes/import-format': 'importFormat',
  '/quizzes/[quizId]': 'quizEdit',
  '/quizzes/[quizId]/host': 'quizHost',
  '/quizzes/[quizId]/publish': 'quizPublish',
  '/teacher/assignments/[id]': 'assignmentTracker',
  '/teacher/essay-exams/[examId]': 'essayExams',
  '/teacher/essay-exams/[examId]/review': 'essayReview',
  '/teacher/essay-scripts/[scriptId]': 'essayReview',
  '/teacher/exam-clock': 'examClock',
  '/teacher/exam-rooms': 'examRooms',
  '/teacher/exam-rooms/[roomId]': 'examRooms',
  '/teacher/exam-seatings/[seatingId]': 'examSeating',
  '/teacher/games': 'games',
  '/teacher/games/[gameId]': 'games',
  '/teacher/games/[gameId]/play': 'games',
  '/teacher/paper-exams/[examId]': 'paperExams',
  '/teacher/paper-exams/[examId]/scan': 'paperScan',
  '/teacher/paper-sheets/[sheetId]': 'paperReview',
  '/teacher/subjects': 'subjects',
  '/teacher/subjects/[subjectId]': 'subjects',
  '/tournaments': 'tournaments',
  '/tournaments/[id]': 'tournaments',
  '/tournaments/join': 'tournamentJoin',
  '/tournaments/new': 'tournamentNew',
};

const segments = (path: string) => path.split('/').filter(Boolean);
const isParam = (segment: string) => segment.startsWith('[');

/**
 * Mẫu đường dẫn của một địa chỉ, là một khoá của ROUTE_TITLES (`/groups/abc` là `/groups/[classId]`); địa chỉ lạ thì
 * null. Phần cố định thắng tham số (`/groups/new` không phải nhóm có id "new").
 */
export function routePattern(pathname: string): string | null {
  const parts = segments(pathname);
  let best: { route: string; params: number } | null = null;
  for (const route of Object.keys(ROUTE_TITLES)) {
    const pattern = segments(route);
    if (pattern.length !== parts.length) continue;
    if (!pattern.every((p, i) => isParam(p) || p === parts[i])) continue;
    const params = pattern.filter(isParam).length;
    if (!best || params < best.params) best = { route, params };
  }
  return best?.route ?? null;
}

/** Khoá tên trang của một địa chỉ. */
export function routeTitleKey(
  pathname: string,
): MessageKey<typeof pageTitles.vi> {
  const route = routePattern(pathname);
  return route === null ? 'site' : ROUTE_TITLES[route];
}

/**
 * Tiêu đề thẻ trình duyệt. `name` là tên quiz, nhóm, bài… đã tải; chưa có thì dùng tên trang. Khoảng trắng gộp lại vì
 * `document.title` trả về bản đã gộp, giữ nguyên thì so sánh trong DocumentTitle không bao giờ khớp.
 */
export function composeTitle(
  pathname: string,
  name: string | undefined,
  t: (key: MessageKey<typeof pageTitles.vi>) => string,
): string {
  const own = name?.replace(/\s+/g, ' ').trim();
  if (own) return `${own} · Classail`;
  const key = routeTitleKey(pathname);
  return key === 'site' ? t('site') : `${t(key)} · Classail`;
}

export const usePageNameStore = create<{ name: string | undefined }>()(() => ({
  name: undefined,
}));

/** Trang có tên riêng (quiz, nhóm, bài) gọi hook này; `undefined` khi chưa tải xong. Rời trang thì tự bỏ tên. */
export function usePageName(name: string | undefined) {
  useEffect(() => {
    usePageNameStore.setState({ name });
    return () => usePageNameStore.setState({ name: undefined });
  }, [name]);
}
