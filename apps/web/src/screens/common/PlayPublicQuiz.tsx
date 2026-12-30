'use client';

import { useEffect, useRef, useState } from 'react';
import { Play, Users } from 'lucide-react';
import { Button, Card, Dialog, ErrorState, toast } from '@classail/ui';
import { ApiError, errorMessage } from '@classail/web-core/api';
import { tr, useT } from '@classail/web-core/i18n';
import { useNavigate, useParams } from '@classail/web-core/router';
import { isAdminAccount, useSession } from '@classail/web-core/session';
import { bPublic } from '@/lib/i18n/messages/b-public';
import { P } from '../../routes';
import { PublicShell } from '../../shells';
import { liveApi } from '../live/api';
import { useIsMobile } from '../../lib/useIsMobile';

/** Kết quả bấm Chơi: vào sảnh, cần đăng nhập, tài khoản quản trị, quiz thôi công khai hay lỗi khác (câu báo). */
type OpenOutcome =
  | { kind: 'opened'; sessionId: string }
  | { kind: 'signIn' }
  | { kind: 'admin' }
  | { kind: 'gone' }
  | { kind: 'failed'; message: string };

/**
 * Mở phòng live mở từ quiz công khai (POST /live-sessions, kind OPEN; RB-128). Máy chủ trả lại phòng CHỜ cũ của cùng
 * quiz nếu có (RB-129), nên bấm lặp hay tải lại không tạo phòng mới. 429 dùng câu "thử lại sau N giây" của lib/api.
 */
async function openPublicRoom(quizId: string): Promise<OpenOutcome> {
  try {
    const room = await liveApi.create({ quizId, kind: 'OPEN' });
    return { kind: 'opened', sessionId: room.id };
  } catch (failure) {
    if (failure instanceof ApiError) {
      if (failure.status === 401) return { kind: 'signIn' };
      if (failure.code === 'REGULAR_ACCOUNT_ONLY') return { kind: 'admin' };
      if (failure.code === 'QUIZ_NOT_PUBLIC') return { kind: 'gone' };
    }
    return {
      kind: 'failed',
      message: errorMessage(failure, tr(bPublic, 'play.openFailed')),
    };
  }
}

/**
 * Popup khi chưa đăng nhập bấm Chơi (RB-129 b): Đăng nhập (nút chính), Đăng ký, Tiếp tục với tư cách khách. Đăng nhập
 * hay đăng ký xong thì về /play/<id> để mở phòng. Đóng bằng nút đóng, Esc hoặc bấm ra ngoài thì ở lại trang.
 */
function SignInPrompt({
  quizId,
  practice,
  onClose,
}: {
  quizId: string;
  practice: string;
  onClose: () => void;
}) {
  const t = useT(bPublic);
  const returnTo = P.playQuiz(quizId);
  return (
    <Dialog
      title={t('play.signInTitle')}
      onClose={onClose}
      closeOnBackdrop
      actions={
        <>
          <Button variant="quiet" to={practice}>
            {t('play.asGuest')}
          </Button>
          <Button variant="secondary" to={P.registerFor(returnTo)}>
            {t('play.signUp')}
          </Button>
          <Button to={P.login(returnTo)}>{t('play.signIn')}</Button>
        </>
      }
    >
      <p>{t('play.signInReason')}</p>
    </Dialog>
  );
}

/** Tài khoản quản trị tổ chức không mở phòng live (RB-43, RB-129 c): báo lý do, chỉ còn lối Tự chơi. */
function AdminNotice({
  practice,
  onClose,
}: {
  practice: string;
  onClose: () => void;
}) {
  const t = useT(bPublic);
  return (
    <Dialog
      title={t('play.adminTitle')}
      onClose={onClose}
      closeOnBackdrop
      actions={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('play.close')}
          </Button>
          <Button to={practice}>{t('play.solo')}</Button>
        </>
      }
    >
      <p>{t('play.adminText')}</p>
    </Dialog>
  );
}

/** Thiết bị có chuột (rê được): SSR coi là có, màn cảm ứng đổi sau khi gắn. */
function useCanHover() {
  const [canHover, setCanHover] = useState(true);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(hover: hover)');
    const sync = () => setCanHover(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);
  return canHover;
}

/**
 * Hai nút của thẻ quiz công khai (BR-42, RB-129): **Chơi** mở phòng live và vào sảnh chờ, **Tự chơi** tới trang tự
 * chơi. Máy có chuột: hai nút nằm trên lớp phủ, chỉ hiện khi rê chuột hoặc Tab vào thẻ (nút Chơi là nút chính vì mỗi
 * lúc chỉ một thẻ hiện lớp phủ). Màn cảm ứng không rê được nên hai nút nằm sẵn ở đáy thẻ, Chơi chỉ là nút phụ để trang
 * không có nhiều nút chính. Popup nằm ngoài lớp phủ để không mờ theo. Đang mở phòng thì nút Chơi khoá và đổi chữ, chặn bấm lặp. Quiz thôi
 * công khai thì báo rồi gọi `onGone` để nơi chứa thẻ tải lại danh sách.
 */
export function PlayQuizActions({
  quizId,
  slug,
  title,
  onGone,
}: {
  quizId: string;
  /** Địa chỉ trang tự chơi (RB-152); chưa có thì dùng id. */
  slug: string | null;
  title: string;
  onGone?: () => void;
}) {
  const t = useT(bPublic);
  const nav = useNavigate();
  const practice = P.practice(slug ?? quizId);
  const status = useSession((s) => s.status);
  const me = useSession((s) => s.me);
  const [dialog, setDialog] = useState<'signIn' | 'admin' | null>(null);
  const [opening, setOpening] = useState(false);
  const openingRef = useRef(false);

  const play = async () => {
    if (openingRef.current) return;
    if (status === 'anonymous') return setDialog('signIn');
    if (isAdminAccount(me)) return setDialog('admin');
    openingRef.current = true;
    setOpening(true);
    const outcome = await openPublicRoom(quizId);
    if (outcome.kind === 'opened') {
      // Giữ nút khoá tới khi trang sảnh thay trang này.
      nav(P.host(outcome.sessionId));
      return;
    }
    openingRef.current = false;
    setOpening(false);
    if (outcome.kind === 'signIn' || outcome.kind === 'admin')
      setDialog(outcome.kind);
    else if (outcome.kind === 'gone') {
      toast(tr(bPublic, 'play.gone'), 'danger');
      onGone?.();
    } else toast(outcome.message, 'danger');
  };

  const canHover = useCanHover();
  // Điện thoại (dưới 768px, chốt 16/12/2026): hai nút phụ chia đều hàng, Chơi có biểu tượng nhóm người, Tự chơi có
  // biểu tượng phát; nút luôn nằm ở đáy thẻ (`.quiz-card-actions` trong app.css), kể cả khi có chuột.
  const phone = useIsMobile(768);
  return (
    <>
      <div className="quiz-card-actions">
        <Button
          variant={canHover && !phone ? 'primary' : 'secondary'}
          icon={phone ? Users : Play}
          disabled={opening}
          aria-busy={opening || undefined}
          aria-label={opening ? undefined : t('play.playLabel', { title })}
          onClick={() => void play()}
        >
          {opening ? t('play.opening') : t('play.play')}
        </Button>
        <Button
          variant={canHover || phone ? 'secondary' : 'ghost'}
          icon={phone ? Play : undefined}
          to={practice}
          aria-label={t('play.soloLabel', { title })}
        >
          {t('play.solo')}
        </Button>
      </div>
      {dialog === 'signIn' && (
        <SignInPrompt
          quizId={quizId}
          practice={practice}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'admin' && (
        <AdminNotice practice={practice} onClose={() => setDialog(null)} />
      )}
    </>
  );
}

/**
 * /play/<quizId>: đích quay về sau Đăng nhập, Đăng ký từ popup nút Chơi (RB-129). Nằm trong nhóm (app) nên đã đăng
 * nhập; mở phòng rồi thay trang này bằng sảnh chờ (Back không quay lại đây). Tài khoản quản trị tổ chức thấy thông
 * báo kèm lối Tự chơi; lỗi khác hiện câu báo, Thử lại và Tự chơi.
 */
export function PlayPublicQuizPage() {
  const { quizId = '' } = useParams();
  const t = useT(bPublic);
  const nav = useNavigate();
  const me = useSession((s) => s.me);
  const admin = isAdminAccount(me);
  const [outcome, setOutcome] = useState<OpenOutcome | null>(null);
  const [attempt, setAttempt] = useState(0);
  const started = useRef(-1);

  useEffect(() => {
    // StrictMode chạy effect hai lần: mỗi lần thử chỉ gọi API một lần.
    if (admin || !quizId || started.current === attempt) return;
    started.current = attempt;
    setOutcome(null);
    void openPublicRoom(quizId).then((next) => {
      if (next.kind === 'opened')
        nav(P.host(next.sessionId), { replace: true });
      // Phiên đăng nhập vừa hết: đăng nhập lại rồi về đây.
      else if (next.kind === 'signIn')
        nav(P.login(P.playQuiz(quizId)), { replace: true });
      else setOutcome(next);
    });
  }, [admin, quizId, attempt, nav]);

  const shown: OpenOutcome | null = admin ? { kind: 'admin' } : outcome;
  const waiting = !shown || shown.kind === 'opened' || shown.kind === 'signIn';
  return (
    <PublicShell width={520}>
      {waiting ? (
        <p role="status" aria-busy="true" className="muted">
          {t('play.opening')}
        </p>
      ) : shown.kind === 'failed' ? (
        <ErrorState
          title={t('play.failedTitle')}
          text={shown.message}
          onRetry={() => setAttempt((n) => n + 1)}
        />
      ) : (
        <Card
          style={{
            padding: 24,
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
          }}
        >
          <h1 className="h2">
            {shown.kind === 'admin'
              ? t('play.adminTitle')
              : t('practice.notPublicTitle')}
          </h1>
          <p>
            {shown.kind === 'admin'
              ? t('play.adminText')
              : t('practice.notPublicText')}
          </p>
          <div>
            {shown.kind === 'admin' ? (
              <Button to={P.practice(quizId)}>{t('play.solo')}</Button>
            ) : (
              <Button to={P.publicQuizzes()}>{t('practice.browse')}</Button>
            )}
          </div>
        </Card>
      )}
    </PublicShell>
  );
}

export default PlayPublicQuizPage;
