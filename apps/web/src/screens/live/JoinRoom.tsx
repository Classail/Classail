'use client';

import { useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from '@/lib/router';
import { Rocket } from 'lucide-react';
import { GuestShell } from '../../shells';
import {
  Button,
  Notice,
  StatusBadge,
  TextField,
  randomAvatar,
  type AvatarConfig,
} from '../../ui';
import { P } from '../../routes';
import { AvatarPicker, setPid } from './common';
import {
  LiveApiError,
  liveApi,
  getParticipantToken,
  clearParticipantToken,
  saveParticipantToken,
  saveRoomInfo,
} from './api';
import type { LiveRoomLookup, LiveFormAnswers } from '@aquora/contracts';
import { validateLiveFormAnswers } from '@aquora/contracts';
import { getSupabase } from '@/lib/supabase';

const fmt = (digits: string) =>
  digits.length > 3 ? `${digits.slice(0, 3)} ${digits.slice(3)}` : digits;

/** G-01 Nhập PIN + tên + chọn nhân vật. Khách không cần tài khoản (BR-GST-01). */
export default function JoinRoom() {
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const initial = (sp.get('pin') ?? '').replace(/\D/g, '').slice(0, 6);
  const prefilled = initial.length === 6;
  const [pin, setPin] = useState(initial);
  const [name, setName] = useState('');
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
    document.title = 'Vào phòng · Aquora';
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
          setLookupError('Chưa tìm được phòng. Kiểm tra mã PIN và thử lại.');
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
      title={live ? live.title : 'Vào phòng'}
      right={
        live?.status === 'WAITING' ? (
          <StatusBadge kind="live-waiting" />
        ) : undefined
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
      saveParticipantToken(live.sessionId, result.participantToken);
      saveRoomInfo(live.sessionId, pin, live.title);
      setPid(live.sessionId, result.participant.id);
      nav(P.room(live.sessionId), { state: { joined: true } });
    } catch (error) {
      if (error instanceof LiveApiError && error.fieldErrors.length) {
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
      if (
        error instanceof LiveApiError &&
        error.code === 'PARTICIPANT_NOT_FOUND'
      )
        clearParticipantToken(live.sessionId);
      if (
        error instanceof LiveApiError &&
        ['LIVE_ENDED', 'LIVE_ALREADY_STARTED'].includes(error.code)
      ) {
        nav(P.roomClosed(error.code === 'LIVE_ENDED' ? 'ended' : 'started'));
        return;
      }
      setLookupError(
        error instanceof Error ? error.message : 'Không vào được live của lớp.',
      );
    } finally {
      joiningRef.current = false;
      setJoining(false);
    }
  };

  if (live?.kind === 'CLASS') {
    return shell(
      <>
        <h1 className="h3">Phòng của lớp</h1>
        <Notice tone="info" title="Đây là live của lớp">
          Điền thông tin để tham gia, không cần tài khoản. MSSV dùng để gắn điểm
          vào danh sách lớp.
          {accountEmail && <p>Đang dùng: {accountEmail}</p>}
        </Notice>
        {!live.form?.fields.some((field) => field.displayName) && (
          <TextField
            label="Tên hiển thị"
            value={name}
            maxLength={16}
            onChange={(event) => setName(event.target.value)}
            placeholder="Nhập họ tên"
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
                <option value="">Chọn…</option>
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
          <Notice tone="warning" title="Phiên đang chạy">
            Chỉ người đã tham gia phiên này mới có thể kết nối lại.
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
                ? 'Đang vào phòng…'
                : live.status === 'RUNNING'
                  ? 'Kết nối lại phiên'
                  : 'Vào live của lớp'}
            </Button>
            <Button
              full
              variant="ghost"
              disabled={joining}
              onClick={async () => {
                const result = await getSupabase()?.auth.signOut();
                if (result?.error) {
                  setLookupError('Chưa đăng xuất được. Hãy thử lại.');
                  return;
                }
                nav(P.login(P.joinRoom(pin)));
              }}
            >
              Đổi tài khoản
            </Button>
          </>
        ) : (
          <Button full disabled={!authReady} to={P.login(P.joinRoom(pin))}>
            Đăng nhập để điền sẵn thông tin
          </Button>
        )}
        {!accountEmail && (
          <Button
            full
            disabled={joining || !authReady}
            onClick={() => void joinClass()}
          >
            {joining
              ? 'Đang vào phòng…'
              : live.status === 'RUNNING'
                ? 'Kết nối lại phiên'
                : 'Vào live của lớp'}
          </Button>
        )}
        <Button full variant="ghost" to={P.joinRoom()}>
          Nhập PIN khác
        </Button>
        <Button full variant="ghost" to={P.enter}>
          Về trang đầu
        </Button>
      </>,
    );
  }

  const submit = async () => {
    if (joiningRef.current) return;
    const e: { pin?: string; name?: string } = {};
    if (pin.length !== 6) e.pin = 'Nhập mã PIN gồm 6 số.';
    const t = name.trim();
    if (!t) e.name = 'Nhập tên hiển thị để vào phòng.';
    else if (t.length > 16) e.name = 'Tên tối đa 16 ký tự.';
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
      const result = await liveApi.join(room.sessionId, { name: t, avatar });
      saveParticipantToken(room.sessionId, result.participantToken);
      saveRoomInfo(room.sessionId, pin, room.title);
      setPid(room.sessionId, result.participant.id);
      nav(P.room(room.sessionId), { state: { joined: true } });
    } catch (error) {
      if (error instanceof LiveApiError && error.code === 'NAME_INVALID') {
        setErrors({ name: error.message });
        nameRef.current?.focus();
        return;
      }
      setLookupError(
        error instanceof Error ? error.message : 'Không vào được phòng.',
      );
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
        <h1 className="h3">Vào phòng</h1>
        <p className="sm muted">
          {prefilled
            ? 'Mã PIN đã điền sẵn từ link của giáo viên.'
            : 'Nhập mã PIN giáo viên đưa cho bạn.'}
        </p>
      </div>
      <TextField
        ref={pinRef}
        label="Mã PIN"
        inputMode="numeric"
        autoComplete="off"
        value={fmt(pin)}
        readOnly={prefilled}
        placeholder="000 000"
        error={errors.pin}
        onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
      />
      {lookupError && <Notice tone="warning" title={lookupError} />}
      {lookingUp && <p role="status">Đang tìm phòng…</p>}
      <TextField
        ref={nameRef}
        label="Tên hiển thị"
        placeholder="Tên hiện trên bảng xếp hạng"
        value={name}
        autoComplete="nickname"
        hint="Bắt buộc, tối đa 16 ký tự. Tên trùng trong phòng sẽ được đánh số."
        error={errors.name}
        onChange={(e) => setName(e.target.value)}
      />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <span className="label">
          Nhân vật <span className="cap muted">không bắt buộc</span>
        </span>
        <AvatarPicker value={avatar} onChange={setAvatar} />
      </div>
      <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
    </form>,
    <>
      <Button
        full
        variant="success"
        icon={Rocket}
        disabled={joining || lookingUp}
        onClick={submit}
      >
        {joining ? 'Đang vào phòng…' : 'Vào phòng'}
      </Button>
      <p className="cap muted" style={{ textAlign: 'center' }}>
        Không cần tài khoản.
      </p>
      <Button full variant="ghost" to={prefilled ? P.joinRoom() : P.enter}>
        {prefilled ? 'Nhập PIN khác' : 'Về trang đầu'}
      </Button>
    </>,
  );
}
