'use client';

import { useMemo, useState } from 'react';
import { Save, Trash2 } from 'lucide-react';
import {
  ROOM_CELL_TYPES,
  ROOM_LIMITS,
  resizeRoomLayout,
  seatLabels,
  usableSeatCount,
  validateRoom,
  type ExamRoomView,
  type RoomCellType,
  type RoomLayout,
} from '@classail/contracts';
import { useNavigate, useParams } from '@classail/web-core/router';
import { TeacherShell } from '../../shells';
import {
  Button,
  Card,
  Notice,
  SelectField,
  SkelCards,
  Segmented,
  TextField,
  toast,
} from '@classail/ui';
import { P } from '../../routes';
import { errorMessage } from '@classail/web-core/api';
import { useApiQuery } from '@classail/web-core/query';
import { Gate } from './Gate';
import { deleteExamRoom, getExamRoom, updateExamRoom } from './examRoomApi';
import { common, tr, useT } from '@classail/web-core/i18n';
import { gExamRoom } from '@/lib/i18n/messages/g-exam-room';
import { useContractMessage } from '@/lib/i18n/messages/g-contract';

export const CELL_STYLE: Record<RoomCellType, React.CSSProperties> = {
  SEAT: { background: 'var(--surface)', border: '2px solid var(--text-muted)' },
  AISLE: { background: 'transparent', border: '2px dashed var(--text-muted)' },
  EMPTY: { background: 'transparent', border: '2px solid transparent' },
  DISABLED: {
    background:
      'repeating-linear-gradient(45deg, var(--border), var(--border) 4px, var(--muted) 4px, var(--muted) 8px)',
    border: '2px solid var(--text-muted)',
  },
};

const SIZE_OPTIONS = (max: number) =>
  Array.from({ length: max }, (_, i) => ({
    value: String(i + 1),
    label: String(i + 1),
  }));

/**
 * Vẽ sơ đồ phòng thi (F45, BRD v1.0 RB-87): chọn loại ô rồi bấm hay kéo trên lưới; đổi nhãn ghế; hướng bảng. Buổi
 * thi đã tạo giữ bản sao cũ của sơ đồ.
 */
export default function ExamRoomEditor() {
  const { roomId = '' } = useParams<{ roomId: string }>();
  const q = useApiQuery(['exam-room', roomId], () => getExamRoom(roomId));
  const t = useT(gExamRoom);
  return (
    <Gate
      state={q.state}
      retry={q.retry}
      apiError={q.error}
      loading={
        <TeacherShell active="examRooms" title={t('editor.loadingTitle')}>
          <SkelCards n={2} />
        </TeacherShell>
      }
      error={{ title: t('editor.loadFailed') }}
    >
      {q.data && <Editor initial={q.data} />}
    </Gate>
  );
}

function Editor({ initial }: { initial: ExamRoomView }) {
  const navigate = useNavigate();
  const t = useT(gExamRoom);
  const tc = useT(common);
  const cm = useContractMessage();
  const [name, setName] = useState(initial.name);
  const [layout, setLayout] = useState<RoomLayout>(initial.layout);
  const [tool, setTool] = useState<RoomCellType | 'LABEL'>('AISLE');
  const [painting, setPainting] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const issues = useMemo(() => validateRoom(name, layout), [name, layout]);
  const labels = useMemo(() => seatLabels(layout), [layout]);

  const change = (next: RoomLayout) => {
    setLayout(next);
    setDirty(true);
  };

  const paint = (i: number) => {
    if (tool === 'LABEL') {
      if (layout.cells[i] !== 'SEAT' && layout.cells[i] !== 'DISABLED') return;
      const value = window.prompt(
        tr(gExamRoom, 'editor.labelPrompt', {
          max: ROOM_LIMITS.labelMaxLength,
        }),
        layout.labels[i] ?? labels[i] ?? '',
      );
      if (value === null) return;
      change({
        ...layout,
        labels: layout.labels.map((l, k) =>
          k === i
            ? value.trim().slice(0, ROOM_LIMITS.labelMaxLength) || null
            : l,
        ),
      });
      return;
    }
    if (layout.cells[i] === tool) return;
    change({
      ...layout,
      cells: layout.cells.map((c, k) => (k === i ? tool : c)),
    });
  };

  const save = async () => {
    setBusy(true);
    try {
      const saved = await updateExamRoom(initial.id, { name, layout });
      setLayout(saved.layout);
      setDirty(false);
      toast(tr(gExamRoom, 'editor.saved'));
    } catch (e) {
      toast(errorMessage(e, tr(gExamRoom, 'editor.saveFailed')));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (
      !window.confirm(
        tr(gExamRoom, 'editor.deleteConfirm', { name: initial.name }),
      )
    )
      return;
    try {
      await deleteExamRoom(initial.id);
      navigate(P.examRooms);
    } catch (e) {
      toast(errorMessage(e, tr(gExamRoom, 'editor.deleteFailed')));
    }
  };

  const cellSize = layout.cols > 16 ? 30 : 40;
  const boardBar = (
    <div
      style={{
        textAlign: 'center',
        padding: 6,
        borderRadius: 8,
        background: 'var(--ink)',
        color: 'var(--surface)',
        fontWeight: 600,
        fontSize: 13,
      }}
    >
      {t('board')}
    </div>
  );

  return (
    <TeacherShell
      active="examRooms"
      title={t('roomName', { name: name || '…' })}
      sub={`${t('editor.sub', { rows: layout.rows, cols: layout.cols, seats: usableSeatCount(layout) })}${dirty ? ` · ${t('unsaved')}` : ''}`}
      actions={
        <div style={{ display: 'flex', gap: 8 }}>
          <Button
            variant="ghost"
            icon={Trash2}
            iconOnly
            aria-label={t('editor.deleteLabel')}
            onClick={() => void remove()}
          />
          <Button
            icon={Save}
            onClick={() => void save()}
            disabled={busy || !dirty || issues.length > 0}
          >
            {tc('action.save')}
          </Button>
        </div>
      }
    >
      <div style={{ display: 'grid', gap: 16 }}>
        <Card
          style={{
            padding: 16,
            display: 'flex',
            gap: 12,
            flexWrap: 'wrap',
            alignItems: 'end',
          }}
        >
          <div style={{ width: 180 }}>
            <TextField
              label={t('editor.roomNameLabel')}
              value={name}
              maxLength={ROOM_LIMITS.nameMaxLength}
              onChange={(e) => {
                setName(e.target.value);
                setDirty(true);
              }}
              error={cm(issues.find((i) => i.path === 'name')?.message)}
            />
          </div>
          <SelectField
            label={t('editor.rows')}
            value={String(layout.rows)}
            options={SIZE_OPTIONS(ROOM_LIMITS.rows.max)}
            onChange={(e) =>
              change(
                resizeRoomLayout(layout, Number(e.target.value), layout.cols),
              )
            }
          />
          <SelectField
            label={t('editor.cols')}
            value={String(layout.cols)}
            options={SIZE_OPTIONS(ROOM_LIMITS.cols.max)}
            onChange={(e) =>
              change(
                resizeRoomLayout(layout, layout.rows, Number(e.target.value)),
              )
            }
          />
          <SelectField
            label={t('editor.boardAt')}
            value={layout.board}
            options={[
              { value: 'TOP', label: t('editor.top') },
              { value: 'BOTTOM', label: t('editor.bottom') },
            ]}
            onChange={(e) =>
              change({
                ...layout,
                board: e.target.value as RoomLayout['board'],
              })
            }
          />
        </Card>

        <Card style={{ padding: 16, display: 'grid', gap: 12 }}>
          <Segmented
            label={t('editor.tools')}
            value={tool}
            onChange={setTool}
            options={[
              ...ROOM_CELL_TYPES.map((type) => ({
                id: type,
                label: t(`cell.${type}`),
              })),
              { id: 'LABEL' as const, label: t('editor.relabel') },
            ]}
          />
          <p className="sm muted">
            {tool === 'LABEL'
              ? t('editor.relabelHelp')
              : t('editor.paintHelp', { cell: t(`cell.${tool}`) })}
          </p>
          <div style={{ overflowX: 'auto' }}>
            <div
              style={{ display: 'grid', gap: 8, width: 'max-content' }}
              onMouseLeave={() => setPainting(false)}
              onMouseUp={() => setPainting(false)}
            >
              {layout.board === 'TOP' && boardBar}
              <div
                role="grid"
                aria-label={t('editor.gridAria')}
                style={{
                  display: 'grid',
                  gridTemplateColumns: `repeat(${layout.cols}, ${cellSize}px)`,
                  gap: 4,
                  userSelect: 'none',
                }}
              >
                {layout.cells.map((c, i) => (
                  <button
                    key={i}
                    type="button"
                    aria-label={`${t(`cell.${c}`)}${labels[i] ? ` ${labels[i]}` : ''}`}
                    onMouseDown={() => {
                      setPainting(true);
                      paint(i);
                    }}
                    onMouseEnter={() =>
                      painting && tool !== 'LABEL' && paint(i)
                    }
                    style={{
                      ...CELL_STYLE[c],
                      height: cellSize,
                      borderRadius: 6,
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: 'pointer',
                      color: 'var(--ink)',
                      padding: 0,
                    }}
                  >
                    {labels[i] ?? ''}
                  </button>
                ))}
              </div>
              {layout.board === 'BOTTOM' && boardBar}
            </div>
          </div>
          {issues.filter((i) => i.path !== 'name').length > 0 && (
            <Notice tone="warning" title={t('editor.invalidTitle')}>
              {issues
                .filter((i) => i.path !== 'name')
                .map((i) => cm(i.message))
                .join(' ')}
            </Notice>
          )}
        </Card>
      </div>
    </TeacherShell>
  );
}
