'use client';

import { useState } from 'react';
import { Grid3x3, Plus, Rows3 } from 'lucide-react';
import type { GameKind } from '@classail/contracts';
import { useNavigate } from '@classail/web-core/router';
import { TeacherShell } from '../../shells';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  SkelTable,
  toast,
} from '@classail/ui';
import { P } from '../../routes';
import { errorMessage } from '@classail/web-core/api';
import { useApiQuery } from '@classail/web-core/query';
import { Gate } from './Gate';
import { createGame, listGames } from './gameApi';
import { dmy } from './format';
import { tr, useT } from '@classail/web-core/i18n';
import { gGames } from '@/lib/i18n/messages/g-games';

const KIND_ICON = { KEYWORD: Rows3, PICTURE: Grid3x3 } as const;

/** Trò chơi lớp học của giảng viên (F42, F43; BRD v1.0 BR-18): danh sách, tạo mới, mở soạn hay trình chiếu. */
export default function Games() {
  const navigate = useNavigate();
  const t = useT(gGames);
  const [busy, setBusy] = useState(false);
  const q = useApiQuery(['games'], () => listGames(), {
    isEmpty: (d) => d.data.length === 0,
  });

  const create = async (kind: GameKind) => {
    if (busy) return;
    setBusy(true);
    try {
      const game = await createGame({
        kind,
        title: tr(
          gGames,
          kind === 'KEYWORD' ? 'list.newKeyword' : 'list.newPicture',
        ),
      });
      navigate(P.gameEdit(game.id));
    } catch (e) {
      toast(errorMessage(e, tr(gGames, 'list.createFailed')));
    } finally {
      setBusy(false);
    }
  };

  return (
    <TeacherShell
      active="games"
      title={t('list.title')}
      sub={t('list.sub')}
      actions={
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Button
            icon={Plus}
            onClick={() => void create('KEYWORD')}
            disabled={busy}
          >
            {t('kind.KEYWORD')}
          </Button>
          <Button
            variant="secondary"
            icon={Plus}
            onClick={() => void create('PICTURE')}
            disabled={busy}
          >
            {t('kind.PICTURE')}
          </Button>
        </div>
      }
    >
      <Gate
        state={q.state}
        retry={q.retry}
        apiError={q.error}
        loading={
          <SkelTable
            heads={[
              t('list.headName'),
              t('list.headKind'),
              t('list.headItems'),
              '',
            ]}
            rows={3}
          />
        }
        error={{ title: t('list.loadFailed') }}
        empty={
          <EmptyState title={t('list.emptyTitle')} text={t('list.emptyText')} />
        }
      >
        <div style={{ display: 'grid', gap: 12 }}>
          {q.data?.data.map((g) => {
            const Icon = KIND_ICON[g.kind];
            return (
              <Card key={g.id} style={{ padding: 16 }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    flexWrap: 'wrap',
                  }}
                >
                  <Icon size={20} aria-hidden />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <h2 className="h3">{g.title}</h2>
                    <p className="sm muted">
                      {t(`kind.${g.kind}`)} ·{' '}
                      {t(g.itemCount === 1 ? 'itemsOne' : 'items', {
                        count: g.itemCount,
                      })}{' '}
                      ·{' '}
                      {t('list.edited', {
                        date: dmy(Date.parse(g.updatedAt)),
                      })}
                    </p>
                  </div>
                  <Badge
                    bg={g.valid ? 'var(--success-bg)' : 'var(--neutral-bg)'}
                  >
                    {g.valid ? t('list.ready') : t('list.draft')}
                  </Badge>
                  <Button variant="secondary" to={P.gameEdit(g.id)}>
                    {t('list.edit')}
                  </Button>
                  <Button
                    variant="secondary"
                    to={P.gamePlay(g.id)}
                    disabled={!g.valid}
                  >
                    {t('list.present')}
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      </Gate>
    </TeacherShell>
  );
}
