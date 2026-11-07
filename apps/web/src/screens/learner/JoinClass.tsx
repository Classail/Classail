'use client';

import { useState } from 'react';
import { useNavigate, useSearchParams } from '@/lib/router';
import { Button, Notice, TextField } from '../../ui';
import { LearnerShell } from '../../shells';
import { useMe, useStore } from '../../mock/store';
import { P } from '../../routes';

type Result =
  | null
  | { kind: 'invalid' }
  | { kind: 'archived' }
  | { kind: 'joined'; classId: string; already: boolean };

/** S-02 Vào lớp bằng mã (và "từ mã QR": link `?code=` điền sẵn mã). */
export function JoinClass() {
  const [params] = useSearchParams();
  const preset = (params.get('code') ?? '').toUpperCase();
  const [code, setCode] = useState(preset);
  const [res, setRes] = useState<Result>(null);
  const me = useMe();
  const join = useStore((s) => s.joinClassByCode);
  const classes = useStore((s) => s.classes);
  const accounts = useStore((s) => s.accounts);
  const nav = useNavigate();

  const submit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (res?.kind === 'joined') {
      nav(P.learnerHome);
      return;
    }
    const r = join(code);
    if (r.ok)
      setRes({ kind: 'joined', classId: r.classId, already: r.already });
    else setRes({ kind: r.reason });
  };

  const joined =
    res?.kind === 'joined'
      ? classes.find((c) => c.id === res.classId)
      : undefined;
  const teacher = joined
    ? accounts.find((a) => a.id === joined.ownerId)?.name
    : undefined;

  let hint = 'Giáo viên đưa mã này ở màn hình Chi tiết lớp.';
  if (preset && !res)
    hint = 'Mã được điền sẵn từ mã QR bạn vừa quét. Kiểm tra rồi bấm Vào lớp.';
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
        <Button full onClick={() => submit()} disabled={!code.trim() && !res}>
          {res?.kind === 'joined' ? 'Về trang chính' : 'Vào lớp'}
        </Button>
      }
    >
      <form
        onSubmit={submit}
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
        {res?.kind === 'joined' && joined && (
          <Notice
            tone="success"
            title={
              res.already
                ? `Bạn đã là thành viên lớp ${joined.name}`
                : `Đã vào lớp ${joined.name}`
            }
          >
            Giáo viên: {teacher ?? 'Giáo viên'} · {joined.members.length} người
            học. Bài giao mới sẽ hiện ở Trang chính.
          </Notice>
        )}
      </form>
    </LearnerShell>
  );
}
