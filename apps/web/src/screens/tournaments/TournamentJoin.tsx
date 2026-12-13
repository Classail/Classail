'use client';

import { useState } from 'react';
import { Info } from 'lucide-react';
import { TOURNAMENT_CODE_LENGTH } from '@aquora/contracts';
import { Button, Card, TextField, toast } from '@aquora/ui';
import { useSearchParams } from '@aquora/web-core/router';
import { tr, useT } from '@aquora/web-core/i18n';
import { common } from '@aquora/web-core/i18n/messages/common';
import { P } from '../../routes';
import { gTournaments } from '../../lib/i18n/messages/g-tournaments';
import { TournamentFrame } from './common';
import s from './tournaments.module.css';

/** Tên hiển thị trong giải tối đa 16 ký tự (RB-40). */
const NAME_MAX = 16;
const CODE_RE = new RegExp(`^[A-Z0-9]{${TOURNAMENT_CODE_LENGTH}}$`);

/**
 * Vào giải bằng mã (F61, RB-111): chỉ thành viên của tổ chức hoặc lớp tổ chức giải vào được, khi giải còn nhận người.
 * Thành viên cũng vào được bằng nút Vào giải ở danh sách. KHUNG: chưa gọi API, mã đúng dạng thì báo "Tính năng đang
 * được phát triển"; máy chủ sẽ trả TOURNAMENT_CODE_INVALID, TOURNAMENT_REGISTRATION_CLOSED hay lỗi ngoài phạm vi.
 */
export default function TournamentJoin() {
  const t = useT(gTournaments);
  const [params] = useSearchParams();
  const [code, setCode] = useState((params.get('code') ?? '').toUpperCase());
  const [name, setName] = useState('');
  const [error, setError] = useState<string>();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!CODE_RE.test(code.trim())) {
      setError(t('join.codeInvalid'));
      return;
    }
    setError(undefined);
    toast(tr(common, 'inDevelopment'), 'info');
  };

  return (
    <TournamentFrame title={t('join.title')}>
      <Card as="section" className={s.join}>
        <p className="muted">{t('join.sub')}</p>
        <form onSubmit={submit} noValidate style={{ display: 'grid', gap: 16 }}>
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
          <p className={s.note}>
            <Info size={16} aria-hidden />
            {t('join.scopeNote')}
          </p>
          <Button type="submit" full>
            {t('join.submit')}
          </Button>
        </form>
        <div>
          <Button variant="ghost" to={P.tournaments()}>
            {t('join.back')}
          </Button>
        </div>
      </Card>
    </TournamentFrame>
  );
}
