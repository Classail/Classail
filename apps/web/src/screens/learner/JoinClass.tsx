'use client';

import { useEffect, useState } from 'react';
import type {
  ClassCodeLookup,
  EnrollResponse,
  MyClassView,
} from '@aquora/contracts';
import { useNavigate, useSearchParams } from '@/lib/router';
import { Button, Notice, TextField, toast } from '../../ui';
import { LearnerShell } from '../../shells';
import { api, errorMessage, isApiError } from '../../lib/api';
import { useMe, useSession } from '../../lib/session';
import { P } from '../../routes';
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
      nav(P.learnerHome);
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
        nav(P.forbiddenOrg, { replace: true });
      else toast(errorMessage(err, 'Chưa vào được lớp. Thử lại.'), 'danger');
    } finally {
      setBusy(false);
    }
  };

  let hint = 'Giáo viên đưa mã này ở màn hình Chi tiết lớp.';
  if (preset && !res)
    hint =
      lookup && code === preset
        ? `Mã được điền sẵn từ mã QR bạn vừa quét (lớp ${lookup.name}). Kiểm tra rồi bấm Vào lớp.`
        : 'Mã được điền sẵn từ mã QR bạn vừa quét. Kiểm tra rồi bấm Vào lớp.';
  const error =
    res?.kind === 'invalid'
      ? 'Mã không hợp lệ hoặc lớp đã lưu trữ. Hỏi giáo viên mã mới.'
      : res?.kind === 'archived'
        ? 'Lớp này đã lưu trữ và không nhận thành viên mới. Hỏi giáo viên.'
        : undefined;

  return (
    <LearnerShell
      title="Vào lớp"
      tabs={false}
      noBell
      footer={
        <Button
          full
          onClick={() => void submit()}
          disabled={busy || (!code.trim() && !res)}
        >
          {res?.kind === 'joined' ? 'Về trang chính' : 'Vào lớp'}
        </Button>
      }
    >
      <form
        onSubmit={(e) => void submit(e)}
        style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
      >
        <h1 className="h3">Vào lớp bằng mã</h1>
        <TextField
          label="Mã lớp"
          value={code}
          onChange={(e) => {
            setCode(e.target.value.toUpperCase().slice(0, 6));
            if (res?.kind !== 'joined') setRes(null);
          }}
          placeholder="6 ký tự, ví dụ K7P2QX"
          hint={res?.kind === 'joined' ? undefined : hint}
          error={error}
          readOnly={res?.kind === 'joined'}
          autoCapitalize="characters"
          autoComplete="off"
          maxLength={6}
        />
        {preset && !res && me && (
          <Notice tone="info" title={`Bạn đã đăng nhập là ${me.name}`}>
            Vào lớp bằng tài khoản này. Mỗi người chỉ có một lần tham gia mỗi
            lớp.
          </Notice>
        )}
        {res?.kind === 'joined' && (
          <Notice
            tone="success"
            title={
              res.joined.alreadyMember
                ? `Bạn đã là thành viên lớp ${res.joined.className}`
                : `Đã vào lớp ${res.joined.className}`
            }
          >
            {res.info
              ? `Giáo viên: ${res.info.teacherName} · ${res.info.memberCount} người học. `
              : ''}
            Bài giao mới sẽ hiện ở Trang chính.
          </Notice>
        )}
      </form>
    </LearnerShell>
  );
}
