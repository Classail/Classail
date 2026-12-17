'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Link,
  Navigate,
  useNavigate,
  useSearchParams,
} from '@classail/web-core/router';
import { Dices, Rocket } from 'lucide-react';
import { GuestShell } from '../../shells';
import {
  Button,
  Notice,
  StatusBadge,
  TextField,
  randomAvatar,
  toast,
  type AvatarConfig,
} from '@classail/ui';
import { P } from '../../routes';
import { AvatarPicker, setPid } from './common';
import {
  liveApi,
  liveErrorText,
  getParticipantToken,
  clearParticipantToken,
  saveParticipantToken,
  saveRoomInfo,
} from './api';
import { isApiError } from '@classail/web-core/api';
import type { LiveRoomLookup, LiveFormAnswers } from '@classail/contracts';
import { validateLiveFormAnswers } from '@classail/contracts';
import { getSupabase } from '@classail/web-core/supabase';
import { tr, useLocale, useT } from '@classail/web-core/i18n';
import { bLivePlayer } from '@/lib/i18n/messages/b-live-player';
import { gPrivacy } from '@/lib/i18n/messages/g-privacy';
import { useSoundPlayer } from '@/lib/sound/useSound';
import { SoundControl } from './SoundControl';
import { LIVE_NAME_MAX_LENGTH, randomLiveName } from './randomName';

const fmt = (digits: string) =>
  digits.length > 3 ? `${digits.slice(0, 3)} ${digits.slice(3)}` : digits;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** G-01 Nhập PIN + tên + chọn nhân vật. Khách không cần tài khoản (BR-GST-01). */
export default function JoinRoom() {
  const [sp] = useSearchParams();
  const rawTid = sp.get('tournamentId');
  const tournamentId = rawTid && UUID_RE.test(rawTid) ? rawTid : undefined;
  const nav = useNavigate();
  const t = useT(bLivePlayer);
  const tp = useT(gPrivacy);
  const locale = useLocale((s) => s.locale);
  const initial = (sp.get('pin') ?? '').replace(/\D/g, '').slice(0, 6);
  const prefilled = initial.length === 6;
  const [pin, setPin] = useState(initial);
  // Chủ phòng bấm "Tham gia trên thiết bị này" (RB-130): tên điền sẵn tên tài khoản, sửa được.
  const [name, setName] = useState(() =>
    (sp.get('name') ?? '').trim().slice(0, LIVE_NAME_MAX_LENGTH),
  );
  /** Câu báo cho trình đọc màn hình sau khi bấm "Tên ngẫu nhiên" (ô tên không nhận focus nên cần báo). */
  const [randomNameNote, setRandomNameNote] = useState('');
  const [formAnswers, setFormAnswers] = useState<LiveFormAnswers>({});
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [avatar, setAvatar] = useState<AvatarConfig>(() => randomAvatar());
  const [errors, setErrors] = useState<{ pin?: string; name?: string }>({});
  const [live, setLive] = useState<LiveRoomLookup | null>(null);
  const [lookedUpPin, setLookedUpPin] = useState('');
  const [lookupError, setLookupError] = useState('');
  const [joining, setJoining] = useState(false);
  const joiningRef = useRef(false);
  const [lookingUp, setLookingUp] = useState(false);
  const [accountEmail, setAccountEmail] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const pinRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  // Bật âm thanh trước khi vào phòng; mặc định tắt (SCRUM-344). Màn này không phát tiếng nào.
  const sound = useSoundPlayer('player');

  useEffect(() => {
    if (!live || live.kind !== 'CLASS' || !accountEmail) return;
    let active = true;
    void liveApi
      .joinProfile(live.sessionId)
      .then((profile) => {
        if (!active) return;
        setFormAnswers((previous) => {
          const next = { ...previous };
          for (const field of live.form?.fields ?? []) {
            const value = field.identifier
              ? profile.studentId
              : field.displayName
                ? profile.name
                : field.type === 'EMAIL'
                  ? profile.email
                  : null;
            if (value && !next[field.id]) next[field.id] = value;
          }
          return next;
        });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [live, accountEmail]);

  useEffect(() => {
    setPin(initial);
    setLive(null);
    setErrors({});
    setFormAnswers({});
    setFormErrors({});
    setLookupError('');
  }, [initial]);

  useEffect(() => {
    document.title = tr(bLivePlayer, 'join.docTitle');
    const auth = getSupabase()?.auth;
    if (!auth) {
      setAuthReady(true);
      return;
    }
    let active = true;
    const { data: subscription } = auth.onAuthStateChange((_event, session) => {
      if (active) {
        setAccountEmail(session?.user.email ?? null);
        setAuthReady(true);
      }
    });
    void auth
      .getSession()
      .then(({ data, error }) => {
        if (active) {
          if (!error) setAccountEmail(data.session?.user.email ?? null);
          setAuthReady(true);
        }
      })
      .catch(() => {
        if (active) setAuthReady(true);
      });
    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    setLive(null);
    setFormAnswers({});
    setFormErrors({});
    if (pin.length !== 6) {
      setLookingUp(false);
      setLive(null);
      setLookupError('');
      return;
    }
    let active = true;
    setLookingUp(true);
    liveApi.lookup(pin).then(
      (room) => {
        if (active) {
          setLive(room);
          setLookedUpPin(pin);
          setLookingUp(false);
          setLookupError('');
        }
      },
      () => {
        if (active) {
          setLive(null);
          setLookingUp(false);
          setLookupError(tr(bLivePlayer, 'join.lookupFailed'));
        }
      },
    );
    return () => {
      active = false;
    };
  }, [pin]);

  if (
    live &&
    (live.status === 'ENDED' ||
      (live.status === 'RUNNING' && live.kind !== 'CLASS'))
  )
    return (
      <Navigate
        to={P.roomClosed(live.status === 'RUNNING' ? 'started' : 'ended')}
        replace
      />
    );

  const shell = (children: React.ReactNode, footer?: React.ReactNode) => (
    <GuestShell
      role={live?.kind === 'CLASS' ? 'learner' : 'guest'}
      title={live ? live.title : t('join.title')}
      right={
        <>
          {live?.status === 'WAITING' && <StatusBadge kind="live-waiting" />}
          <SoundControl player={sound.player} state={sound.state} compact />
        </>
      }
      footer={footer}
    >
      {children}
    </GuestShell>
  );

  const joinClass = async () => {
    if (!live || joiningRef.current) return;
    const savedToken = getParticipantToken(live.sessionId);
    if (live.form && !savedToken) {
      const issues = validateLiveFormAnswers(live.form, formAnswers);
      if (issues.length) {
        setFormErrors(
          Object.fromEntries(
            issues.map((issue) => [
              issue.field.replace('formAnswers.', ''),
              issue.message,
            ]),
          ),
        );
        return;
      }
    }
    joiningRef.current = true;
    setJoining(true);
    setLookupError('');
    try {
      const result = await liveApi.join(
        live.sessionId,
        {
          avatar,
          name: name.trim() || undefined,
          ...(live.form ? { formAnswers } : {}),
          ...(savedToken ? { participantToken: savedToken } : {}),
        },
        !!accountEmail,
      );
      // Đã vào phòng trên máy chủ: trình duyệt chặn lưu trữ thì vẫn vào, chỉ báo để biết tải lại có thể phải vào lại
      // (không báo lỗi rồi vào lại thành người trùng).
      if (!saveParticipantToken(live.sessionId, result.participantToken))
        toast(tr(bLivePlayer, 'join.ticketNotSaved'), 'danger');
      saveRoomInfo(live.sessionId, pin, live.title);
      setPid(live.sessionId, result.participant.id);
      nav(P.room(live.sessionId, tournamentId), { state: { joined: true } });
    } catch (error) {
      if (isApiError(error) && error.fieldErrors.length) {
        setFormErrors(
          Object.fromEntries(
            error.fieldErrors
              .filter((issue) => issue.field.startsWith('formAnswers.'))
              .map((issue) => [
                issue.field.replace('formAnswers.', ''),
                issue.message,
              ]),
          ),
        );
      }
      if (isApiError(error, 'PARTICIPANT_NOT_FOUND', 'PARTICIPANT_KICKED'))
        clearParticipantToken(live.sessionId);
      if (isApiError(error, 'LIVE_ENDED', 'LIVE_ALREADY_STARTED')) {
        nav(P.roomClosed(error.code === 'LIVE_ENDED' ? 'ended' : 'started'));
        return;
      }
      setLookupError(
        liveErrorText(error, tr(bLivePlayer, 'join.classJoinFailed')),
      );
    } finally {
      joiningRef.current = false;
      setJoining(false);
    }
  };

  if (live?.kind === 'CLASS') {
    return shell(
      <>
        <h1 className="h3">{t('join.classTitle')}</h1>
        <Notice tone="info" title={t('join.classNoticeTitle')}>
          {t('join.classNotice')}
          {accountEmail && (
            <p>{t('join.usingAccount', { email: accountEmail })}</p>
          )}
        </Notice>
        {!live.form?.fields.some((field) => field.displayName) && (
          <TextField
            label={t('join.displayName')}
            value={name}
            maxLength={16}
            onChange={(event) => setName(event.target.value)}
            placeholder={t('join.fullNamePlaceholder')}
          />
        )}
        {live.form?.fields.map((field) => (
          <div key={field.id} className="field">
            <label htmlFor={`live-form-${field.id}`} className="label">
              {field.label}
              {field.required ? ' *' : ''}
            </label>
            {field.type === 'SELECT' ? (
              <select
                id={`live-form-${field.id}`}
                value={formAnswers[field.id] ?? ''}
                onChange={(e) => {
                  setFormAnswers((answers) => ({
                    ...answers,
                    [field.id]: e.target.value,
                  }));
                  setFormErrors((errors) => ({ ...errors, [field.id]: '' }));
                }}
              >
                <option value="">{t('join.choose')}</option>
                {field.options?.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            ) : (
              <input
                id={`live-form-${field.id}`}
                type={field.type === 'EMAIL' ? 'email' : 'text'}
                inputMode={field.type === 'NUMBER' ? 'numeric' : undefined}
                placeholder={field.placeholder}
                maxLength={field.displayName ? 16 : field.maxLength}
                value={formAnswers[field.id] ?? ''}
                onChange={(e) => {
                  setFormAnswers((answers) => ({
                    ...answers,
                    [field.id]: e.target.value,
                  }));
                  setFormErrors((errors) => ({ ...errors, [field.id]: '' }));
                }}
              />
            )}
            {formErrors[field.id] && (
              <span role="alert" style={{ color: 'var(--danger)' }}>
                {formErrors[field.id]}
              </span>
            )}
          </div>
        ))}
        {live.status === 'RUNNING' && (
          <Notice tone="warning" title={t('join.runningTitle')}>
            {t('join.runningText')}
          </Notice>
        )}
        <AvatarPicker value={avatar} onChange={setAvatar} />
        {lookupError && <Notice tone="warning" title={lookupError} />}
      </>,
      <>
        {accountEmail ? (
          <>
            <Button
              full
              disabled={joining || !authReady}
              onClick={() => void joinClass()}
            >
              {joining
                ? t('join.joining')
                : live.status === 'RUNNING'
                  ? t('join.reconnectSession')
                  : t('join.joinClass')}
            </Button>
            <Button
              full
              variant="ghost"
              disabled={joining}
              onClick={async () => {
                const result = await getSupabase()?.auth.signOut({
                  scope: 'local',
                });
                if (result?.error) {
                  setLookupError(tr(bLivePlayer, 'join.signOutFailed'));
                  return;
                }
                nav(P.login(P.joinRoom(pin)));
              }}
            >
              {t('join.switchAccount')}
            </Button>
          </>
        ) : (
          <Button
            full
            variant="secondary"
            disabled={!authReady}
            to={P.login(P.joinRoom(pin))}
          >
            {t('join.signInPrefill')}
          </Button>
        )}
        {!accountEmail && (
          <Button
            full
            disabled={joining || !authReady}
            onClick={() => void joinClass()}
          >
            {joining
              ? t('join.joining')
              : live.status === 'RUNNING'
                ? t('join.reconnectSession')
                : t('join.joinClass')}
          </Button>
        )}
        <Button full variant="ghost" to={P.joinRoom()}>
          {t('otherPin')}
        </Button>
        <Button full variant="ghost" to={P.enter}>
          {t('home')}
        </Button>
      </>,
    );
  }

  const submit = async () => {
    if (joiningRef.current) return;
    const e: { pin?: string; name?: string } = {};
    if (pin.length !== 6) e.pin = tr(bLivePlayer, 'join.pinRequired');
    const trimmed = name.trim();
    if (!trimmed) e.name = tr(bLivePlayer, 'join.nameRequired');
    else if (trimmed.length > LIVE_NAME_MAX_LENGTH)
      e.name = tr(bLivePlayer, 'join.nameTooLong');
    setErrors(e);
    if (e.pin) return pinRef.current?.focus();
    if (e.name) return nameRef.current?.focus();
    joiningRef.current = true;
    setLookupError('');
    setJoining(true);
    try {
      // API vào phòng vẫn kiểm tra quyền và trạng thái; không tìm lại PIN vừa lấy được.
      const room =
        live && lookedUpPin === pin ? live : await liveApi.lookup(pin);
      if (room.kind === 'CLASS') {
        setLive(room);
        return;
      }
      if (room.status !== 'WAITING') {
        nav(P.roomClosed(room.status === 'RUNNING' ? 'started' : 'ended'));
        return;
      }
      const result = await liveApi.join(
        room.sessionId,
        {
          name: trimmed,
          avatar,
        },
        !!accountEmail,
      );
      if (!saveParticipantToken(room.sessionId, result.participantToken))
        toast(tr(bLivePlayer, 'join.ticketNotSaved'), 'danger');
      saveRoomInfo(room.sessionId, pin, room.title);
      setPid(room.sessionId, result.participant.id);
      nav(P.room(room.sessionId, tournamentId), { state: { joined: true } });
    } catch (error) {
      if (isApiError(error, 'NAME_INVALID')) {
        setErrors({ name: liveErrorText(error, error.message) });
        nameRef.current?.focus();
        return;
      }
      setLookupError(liveErrorText(error, tr(bLivePlayer, 'join.joinFailed')));
    } finally {
      joiningRef.current = false;
      setJoining(false);
    }
  };

  return shell(
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      noValidate
      style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
    >
      <div>
        <h1 className="h3">{t('join.title')}</h1>
        <p className="sm muted">
          {prefilled ? t('join.prefilled') : t('join.enterPin')}
        </p>
      </div>
      <TextField
        ref={pinRef}
        label={t('join.pin')}
        inputMode="numeric"
        autoComplete="off"
        value={fmt(pin)}
        readOnly={prefilled}
        placeholder="000 000"
        error={errors.pin}
        onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
      />
      {lookupError && <Notice tone="warning" title={lookupError} />}
      {lookingUp && <p role="status">{t('join.lookingUp')}</p>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <TextField
          ref={nameRef}
          label={t('join.displayName')}
          placeholder={t('join.namePlaceholder')}
          value={name}
          autoComplete="nickname"
          hint={t('join.nameHint')}
          error={errors.name}
          onChange={(e) => {
            setName(e.target.value);
            setRandomNameNote('');
          }}
        />
        <div>
          <Button
            type="button"
            variant="soft"
            icon={Dices}
            aria-label={t('join.randomNameLabel')}
            onClick={() => {
              const next = randomLiveName(locale, name);
              setName(next);
              setErrors((current) => ({ ...current, name: undefined }));
              setRandomNameNote(t('join.randomNameFilled', { name: next }));
            }}
          >
            {t('join.randomName')}
          </Button>
        </div>
        <p role="status" className="sr-only">
          {randomNameNote}
        </p>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <span className="label">
          {t('join.character')}{' '}
          <span className="cap muted">{t('join.optional')}</span>
        </span>
        <AvatarPicker value={avatar} onChange={setAvatar} />
      </div>
      <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      <p className="cap muted" style={{ textAlign: 'center' }}>
        <Link to="/terms">{tp('live.terms')}</Link> ·{' '}
        <Link to="/privacy">{tp('live.privacy')}</Link>
      </p>
    </form>,
    <>
      <Button
        full
        icon={Rocket}
        disabled={joining || lookingUp || !authReady}
        onClick={submit}
      >
        {joining ? t('join.joining') : t('join.title')}
      </Button>
      <p className="cap muted" style={{ textAlign: 'center' }}>
        {t('join.noAccount')}
      </p>
      <Button full variant="ghost" to={prefilled ? P.joinRoom() : P.enter}>
        {prefilled ? t('otherPin') : t('home')}
      </Button>
    </>,
  );
}
