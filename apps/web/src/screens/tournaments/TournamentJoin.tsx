'use client';

import { useState } from 'react';
import { Info } from 'lucide-react';
import {
  TOURNAMENT_CODE_LENGTH,
  type JoinTournamentResponse,
} from '@classail/contracts';
import { Button, Card, Notice, TextField, toast } from '@classail/ui';
import { api, errorMessage } from '@classail/web-core/api';
import { useT } from '@classail/web-core/i18n';
import { useNavigate, useSearchParams } from '@classail/web-core/router';
import { P } from '../../routes';
import { gTournaments } from '../../lib/i18n/messages/g-tournaments';
import { useIsMobile } from '../../lib/useIsMobile';
import { TournamentFrame } from './common';
import s from './tournaments.module.css';

/** Tên hiển thị trong giải tối đa 16 ký tự (RB-40). */
const NAME_MAX = 16;
const CODE_RE = new RegExp(`^[A-Z0-9]{${TOURNAMENT_CODE_LENGTH}}$`);

/**
 * Vào giải bằng mã (F61, RB-111): chỉ thành viên của tổ chức hoặc lớp tổ chức giải vào được, khi giải còn nhận người.
 * Điện thoại (dưới 768px): ô mã cao 52, lỗi ngay dưới ô, lưu ý phạm vi trong khung thông báo, các nút trải ngang.
 */
export default function TournamentJoin() {
  const t = useT(gTournaments);
  const mobile = useIsMobile(768);
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [code, setCode] = useState((params.get('code') ?? '').toUpperCase());
  const [name, setName] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const normalized = code.trim().toUpperCase();
    if (!CODE_RE.test(normalized)) {
      setError(t('join.codeInvalid'));
      return;
    }
    setError(undefined);
    setBusy(true);
    try {
      const res = await api<JoinTournamentResponse>('/tournaments/join', {
        method: 'POST',
        body: {
          code: normalized,
          ...(name.trim() ? { name: name.trim() } : {}),
        },
      });
      toast(t('join.done'));
      nav(P.tournament(res.tournamentId));
    } catch (err) {
      setError(errorMessage(err, t('join.failed')));
    } finally {
      setBusy(false);
    }
  };

  return (
    <TournamentFrame title={t('join.title')}>
      <Card as="section" className={s.join}>
        <p className={mobile ? undefined : 'muted'}>{t('join.sub')}</p>
        <form
          onSubmit={(e) => void submit(e)}
          noValidate
          style={{ display: 'grid', gap: 16 }}
        >
          <div className={s.codeInput}>
            <TextField
              label={t('join.code')}
              value={code}
              error={error}
              maxLength={TOURNAMENT_CODE_LENGTH}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
            />
          </div>
          <TextField
            label={t('join.name')}
            hint={t('join.nameHint')}
            value={name}
            maxLength={NAME_MAX}
            onChange={(e) => setName(e.target.value)}
          />
          {mobile ? (
            <Notice tone="info" title={t('join.scopeNote')} />
          ) : (
            <p className={s.note}>
              <Info size={16} aria-hidden />
              {t('join.scopeNote')}
            </p>
          )}
          <Button type="submit" full disabled={busy}>
            {busy ? t('join.submitting') : t('join.submit')}
          </Button>
        </form>
        <div>
          <Button variant="ghost" full={mobile} to={P.tournaments()}>
            {t('join.back')}
          </Button>
        </div>
      </Card>
    </TournamentFrame>
  );
}
