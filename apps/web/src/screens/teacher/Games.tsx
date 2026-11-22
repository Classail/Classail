'use client';

import { useState } from 'react';
import { Grid3x3, Plus, Rows3 } from 'lucide-react';
import { GAME_KIND_LABELS, type GameKind } from '@aquora/contracts';
import { useNavigate } from '@/lib/router';
import { TeacherShell } from '../../shells';
import { Badge, Button, Card, EmptyState, SkelTable, toast } from '../../ui';
import { P } from '../../routes';
import { errorMessage } from '../../lib/api';
import { useApiQuery } from '../../lib/query';
import { Gate } from './Gate';
import { createGame, listGames } from './gameApi';
import { dmy } from './format';

const KIND_ICON = { KEYWORD: Rows3, PICTURE: Grid3x3 } as const;

/** Trò chơi lớp học của giảng viên (F42, F43; BRD v1.0 BR-18): danh sách, tạo mới, mở soạn hay trình chiếu. */
export default function Games() {
  const navigate = useNavigate();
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
        title: kind === 'KEYWORD' ? 'Ô chữ mới' : 'Lật tranh mới',
      });
      navigate(P.gameEdit(game.id));
    } catch (e) {
      toast(errorMessage(e, 'Không tạo được trò chơi.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <TeacherShell
      active="Trò chơi"
      title="Trò chơi lớp học"
      sub="Soạn câu hỏi, chiếu bảng trò chơi lên màn hình lớp và cho các đội trả lời. Kết quả không vào bảng điểm."
      actions={
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Button
            icon={Plus}
            onClick={() => void create('KEYWORD')}
            disabled={busy}
          >
            Ô chữ từ khoá
          </Button>
          <Button
            variant="secondary"
            icon={Plus}
            onClick={() => void create('PICTURE')}
            disabled={busy}
          >
            Lật tranh
          </Button>
        </div>
      }
    >
      <Gate
        state={q.state}
        retry={q.retry}
        loading={<SkelTable heads={['Tên', 'Loại', 'Câu', '']} rows={3} />}
        error={{ title: 'Không tải được trò chơi' }}
        empty={
          <EmptyState
            title="Chưa có trò chơi"
            text="Ô chữ từ khoá: mỗi chữ cái của từ khoá là một hàng câu hỏi. Lật tranh: mỗi ô che ảnh là một câu hỏi, trả lời đúng thì lật ô."
          />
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
                      {GAME_KIND_LABELS[g.kind]} · {g.itemCount} câu · sửa{' '}
                      {dmy(Date.parse(g.updatedAt))}
                    </p>
                  </div>
                  <Badge bg={g.valid ? 'var(--success-bg)' : '#F3EFFA'}>
                    {g.valid ? 'Sẵn sàng' : 'Nháp'}
                  </Badge>
                  <Button variant="secondary" to={P.gameEdit(g.id)}>
                    Soạn
                  </Button>
                  <Button to={P.gamePlay(g.id)} disabled={!g.valid}>
                    Trình chiếu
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
