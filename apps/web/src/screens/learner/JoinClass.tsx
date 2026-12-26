'use client';

import { useEffect, useState } from 'react';
import type {
  ClassCodeLookup,
  EnrollResponse,
  MyClassView,
} from '@classail/contracts';
import { useNavigate, useSearchParams } from '@classail/web-core/router';
import { Button, Notice, TextField, toast } from '@classail/ui';
import { LearnerShell } from '../../shells';
import { api, errorMessage, isApiError } from '@classail/web-core/api';
import { useMe, useSession } from '@classail/web-core/session';
import { P } from '../../routes';
import { useT } from '@classail/web-core/i18n';
import { cLearner } from '../../lib/i18n/messages/c-learner';
import { fetchMyClasses } from './data';

type Result =
  | null
  | { kind: 'invalid' }
  | { kind: 'archived' }
  | {
      kind: 'joined';
      joined: EnrollResponse;
      /** Giáo viên và số người học lấy từ GET /me/classes sau khi vào lớp. */
      info: MyClassView | undefined;
    };

/** Lỗi mã lớp của API thành trạng thái của ô nhập; lỗi khác trả null. */
function codeError(e: unknown): Result {
  if (isApiError(e, 'CLASS_CODE_INVALID')) return { kind: 'invalid' };
  if (isApiError(e, 'CLASS_ARCHIVED')) return { kind: 'archived' };
  return null;
}

/** S-02 Vào lớp bằng mã (và "từ mã QR": link `?code=` điền sẵn mã). */
export function JoinClass() {
  const [params] = useSearchParams();
  const preset = (params.get('code') ?? '').toUpperCase();
  const [code, setCode] = useState(preset);
  const [res, setRes] = useState<Result>(null);
  const [busy, setBusy] = useState(false);
  const [lookup, setLookup] = useState<ClassCodeLookup | null>(null);
  const me = useMe();
  const reloadMe = useSession((s) => s.load);
  const nav = useNavigate();
  const t = useT(cLearner);

  // Mã từ QR: tra trước tên lớp (GET /class-enrollments/{code}) để báo sớm mã sai hay lớp đã lưu trữ.
  useEffect(() => {
    if (!preset) return;
    let alive = true;
    api<ClassCodeLookup>(`/class-enrollments/${encodeURIComponent(preset)}`, {
      auth: false,
    })
      .then((found) => alive && setLookup(found))
      .catch((e: unknown) => {
        const r = codeError(e);
        if (alive && r) setRes(r);
      });
    return () => {
      alive = false;
    };
  }, [preset]);

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (res?.kind === 'joined') {
      nav(P.joinedGroup(res.joined.classId));
      return;
    }
    if (busy || !code.trim()) return;
    setBusy(true);
    try {
      const joined = await api<EnrollResponse>('/class-enrollments', {
        method: 'POST',
        body: { code: code.trim() },
      });
      const info = await fetchMyClasses()
        .then((list) => list.find((c) => c.id === joined.classId))
        .catch(() => undefined);
      setRes({ kind: 'joined', joined, info });
      // Hồ sơ /me có thể đổi (thành viên lớp mới); tải lại để các màn khác thấy ngay.
      void reloadMe();
    } catch (err) {
      const r = codeError(err);
      if (r) setRes(r);
      // Tài khoản không phải Người học trong tổ chức của lớp: trang Không có quyền (AC-11, RB-46).
      else if (isApiError(err, 'ORG_ROLE_REQUIRED'))
        nav(P.forbiddenNeed('learner'), { replace: true });
      else toast(errorMessage(err, t('join.notJoined')), 'danger');
    } finally {
      setBusy(false);
    }
  };

  let hint = t('join.hint');
  if (preset && !res)
    hint =
      lookup && code === preset
        ? t('join.presetNamed', { name: lookup.name })
        : t('join.preset');
  const error =
    res?.kind === 'invalid'
      ? t('join.invalid')
      : res?.kind === 'archived'
        ? t('join.archived')
        : undefined;

  return (
    <LearnerShell
      title={t('join.title')}
      menu={false}
      noBell
      footer={
        <Button
          full
          onClick={() => void submit()}
          disabled={busy || (!code.trim() && !res)}
        >
          {res?.kind === 'joined' ? t('join.openGroup') : t('join.submit')}
        </Button>
      }
    >
      <form
        onSubmit={(e) => void submit(e)}
        style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
      >
        <h1 className="h3">{t('join.heading')}</h1>
        <TextField
          label={t('join.codeLabel')}
          value={code}
          onChange={(e) => {
            setCode(e.target.value.toUpperCase().slice(0, 6));
            if (res?.kind !== 'joined') setRes(null);
          }}
          placeholder={t('join.codePlaceholder')}
          hint={res?.kind === 'joined' ? undefined : hint}
          error={error}
          readOnly={res?.kind === 'joined'}
          autoCapitalize="characters"
          autoComplete="off"
          maxLength={6}
        />
        {preset && !res && me && (
          <Notice tone="info" title={t('join.signedInAs', { name: me.name })}>
            {t('join.signedInText')}
          </Notice>
        )}
        {res?.kind === 'joined' && (
          <Notice
            tone="success"
            title={
              res.joined.alreadyMember
                ? t('join.alreadyMember', { name: res.joined.className })
                : t('join.joined', { name: res.joined.className })
            }
          >
            {res.info
              ? t('join.joinedInfo', {
                  teacher: res.info.teacherName,
                  count: res.info.memberCount,
                })
              : ''}
            {t('join.joinedNext')}
          </Notice>
        )}
      </form>
    </LearnerShell>
  );
}
