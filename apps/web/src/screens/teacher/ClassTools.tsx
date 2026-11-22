'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Dices, RotateCcw, Shuffle, UserCheck, UserX } from 'lucide-react';
import {
  GROUP_LIMITS,
  defaultGroupName,
  groupCount,
  pickNext,
  splitIntoGroups,
  type ClassMemberView,
  type GroupSplit,
} from '@aquora/contracts';
import { useParams } from '@/lib/router';
import { TeacherShell } from '../../shells';
import {
  Button,
  Card,
  EmptyState,
  SkelCards,
  Tabs,
  TextField,
  toast,
} from '../../ui';
import { P } from '../../routes';
import { useApiQuery } from '../../lib/query';
import {
  loadGroups,
  loadPicker,
  saveGroups,
  savePicker,
  type PickerState,
  type SavedGroup,
} from '../../lib/classGroups';
import { Gate } from './Gate';
import { getClass, getClassMembers } from './classApi';

type Tab = 'pick' | 'groups';

/**
 * Chọn người trả lời và chia nhóm của một lớp (F49, BRD v1.0 BR-TEA-23, RB-94). Chạy trên máy giảng viên: lượt chọn
 * và các nhóm lưu ở localStorage theo lớp, không gửi lên máy chủ; các nhóm dùng làm đội cho trò chơi trình chiếu.
 */
export default function ClassTools() {
  const { classId = '' } = useParams<{ classId: string }>();
  const [tab, setTab] = useState<Tab>('pick');
  const q = useApiQuery(
    ['class-tools', classId],
    async () => {
      const [cls, members] = await Promise.all([
        getClass(classId),
        getClassMembers(classId),
      ]);
      return { cls, members };
    },
    { isEmpty: (d) => d.members.length === 0 },
  );

  return (
    <TeacherShell
      active="Lớp"
      title="Chọn người, chia nhóm"
      sub={
        q.data
          ? `${q.data.cls.name} · ${q.data.members.length} sinh viên · chạy trên máy này, không lưu lên máy chủ`
          : 'Chạy trên máy này, không lưu lên máy chủ'
      }
      actions={
        <Button variant="secondary" to={P.classDetail(classId)}>
          Về lớp
        </Button>
      }
    >
      <Gate
        state={q.state}
        retry={q.retry}
        loading={<SkelCards n={2} />}
        error={{ title: 'Không tải được danh sách lớp' }}
        empty={
          <EmptyState
            title="Lớp chưa có sinh viên"
            text="Nhập danh sách sinh viên hoặc chia sẻ mã lớp trước khi chọn người hay chia nhóm."
          />
        }
      >
        <div style={{ display: 'grid', gap: 16 }}>
          <Tabs
            label="Công cụ trên lớp"
            value={tab}
            onChange={setTab}
            tabs={[
              { id: 'pick', label: 'Chọn người trả lời' },
              { id: 'groups', label: 'Chia nhóm' },
            ]}
          />
          {q.data &&
            (tab === 'pick' ? (
              <Picker classId={classId} members={q.data.members} />
            ) : (
              <Groups classId={classId} members={q.data.members} />
            ))}
        </div>
      </Gate>
    </TeacherShell>
  );
}

const label = (m: ClassMemberView) =>
  m.studentId ? `${m.name} · ${m.studentId}` : m.name;

function Picker({
  classId,
  members,
}: {
  classId: string;
  members: ClassMemberView[];
}) {
  const [state, setState] = useState<PickerState>(() => loadPicker(classId));
  const [current, setCurrent] = useState<string | null>(null);
  const byId = useMemo(
    () => new Map(members.map((m) => [m.accountId, m])),
    [members],
  );
  const eligible = useMemo(
    () =>
      members
        .map((m) => m.accountId)
        .filter((id) => !state.absent.includes(id)),
    [members, state.absent],
  );
  const picked = state.picked.filter((id) => eligible.includes(id));
  const left = eligible.length - picked.length;

  const update = useCallback(
    (next: PickerState) => {
      setState(next);
      savePicker(classId, next);
    },
    [classId],
  );

  const pick = useCallback(() => {
    const next = pickNext(eligible, picked);
    if (!next) {
      toast('Đã chọn hết lượt. Bấm "Lượt mới" để chọn lại từ đầu.');
      return;
    }
    setCurrent(next);
    update({ ...state, picked: [...state.picked, next] });
  }, [eligible, picked, state, update]);

  // Phím cách hoặc Enter để chọn tiếp khi chiếu lên màn hình lớp.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON') return;
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        pick();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pick]);

  const toggleAbsent = (id: string) =>
    update({
      ...state,
      absent: state.absent.includes(id)
        ? state.absent.filter((x) => x !== id)
        : [...state.absent, id],
    });

  const chosen = current ? byId.get(current) : undefined;

  return (
    <div
      style={{
        display: 'grid',
        gap: 16,
        gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
        alignItems: 'start',
      }}
    >
      <Card
        style={{
          padding: 24,
          display: 'grid',
          gap: 16,
          justifyItems: 'center',
          textAlign: 'center',
        }}
      >
        <p className="sm muted">
          Còn {left}/{eligible.length} người chưa được gọi trong lượt này
        </p>
        <div
          aria-live="polite"
          style={{
            minHeight: 120,
            display: 'grid',
            placeItems: 'center',
            fontSize: 'clamp(32px, 5vw, 56px)',
            fontWeight: 600,
            lineHeight: 1.15,
          }}
        >
          {chosen ? (
            <span>
              {chosen.name}
              {chosen.studentId && (
                <span
                  className="muted"
                  style={{ display: 'block', fontSize: '0.45em' }}
                >
                  {chosen.studentId}
                </span>
              )}
            </span>
          ) : (
            <span className="muted" style={{ fontSize: '0.5em' }}>
              Bấm Chọn hoặc phím cách
            </span>
          )}
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Button size="lg" icon={Dices} onClick={pick} disabled={left === 0}>
            Chọn
          </Button>
          <Button
            size="lg"
            variant="secondary"
            icon={RotateCcw}
            onClick={() => {
              setCurrent(null);
              update({ ...state, picked: [] });
            }}
            disabled={state.picked.length === 0}
          >
            Lượt mới
          </Button>
        </div>
        {picked.length > 0 && (
          <div style={{ width: '100%', textAlign: 'left' }}>
            <h3 className="sm" style={{ fontWeight: 600 }}>
              Đã gọi ({picked.length})
            </h3>
            <ol className="sm muted" style={{ paddingLeft: 20, margin: 0 }}>
              {picked.map((id) => (
                <li key={id}>{byId.get(id)?.name ?? 'Không còn trong lớp'}</li>
              ))}
            </ol>
          </div>
        )}
      </Card>

      <Card style={{ padding: 16, display: 'grid', gap: 8 }}>
        <h2 className="h3">Có mặt hôm nay</h2>
        <p className="sm muted">
          Bỏ đánh dấu người vắng để không gọi tới họ.{' '}
          {state.absent.length > 0 && `${state.absent.length} người vắng.`}
        </p>
        <ul
          style={{
            listStyle: 'none',
            margin: 0,
            padding: 0,
            display: 'grid',
            gap: 4,
            maxHeight: 480,
            overflow: 'auto',
          }}
        >
          {members.map((m) => {
            const absent = state.absent.includes(m.accountId);
            return (
              <li key={m.accountId}>
                <label
                  className="sm"
                  style={{
                    display: 'flex',
                    gap: 8,
                    alignItems: 'center',
                    opacity: absent ? 0.55 : 1,
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={!absent}
                    onChange={() => toggleAbsent(m.accountId)}
                  />
                  {absent ? (
                    <UserX size={14} aria-hidden />
                  ) : (
                    <UserCheck size={14} aria-hidden />
                  )}
                  {label(m)}
                </label>
              </li>
            );
          })}
        </ul>
      </Card>
    </div>
  );
}

function Groups({
  classId,
  members,
}: {
  classId: string;
  members: ClassMemberView[];
}) {
  const [by, setBy] = useState<GroupSplit['by']>('count');
  const [value, setValue] = useState('4');
  const [groups, setGroups] = useState<SavedGroup[]>(() => loadGroups(classId));
  const absent = useMemo(() => loadPicker(classId).absent, [classId]);
  const [onlyPresent, setOnlyPresent] = useState(absent.length > 0);
  const byId = useMemo(
    () => new Map(members.map((m) => [m.accountId, m])),
    [members],
  );
  const pool = members
    .map((m) => m.accountId)
    .filter((id) => !onlyPresent || !absent.includes(id));

  const split: GroupSplit =
    by === 'count'
      ? { by, groups: Number(value) }
      : { by, size: Number(value) };
  const check = groupCount(pool.length, split);
  const error = 'error' in check ? check.error : undefined;

  const store = (next: SavedGroup[]) => {
    setGroups(next);
    saveGroups(classId, next);
  };

  const run = () => {
    if (error) return;
    const parts = splitIntoGroups(pool, split);
    store(
      parts.map((members, i) => ({
        name: groups[i]?.name ?? defaultGroupName(i),
        members,
      })),
    );
  };

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <Card
        style={{
          padding: 16,
          display: 'flex',
          gap: 16,
          alignItems: 'end',
          flexWrap: 'wrap',
        }}
      >
        <Tabs
          label="Cách chia"
          value={by}
          onChange={(v) => {
            setBy(v);
            setValue(v === 'count' ? '4' : '5');
          }}
          tabs={[
            { id: 'count', label: 'Theo số nhóm' },
            { id: 'size', label: 'Theo số người mỗi nhóm' },
          ]}
        />
        <div style={{ width: 160 }}>
          <TextField
            label={by === 'count' ? 'Số nhóm' : 'Số người mỗi nhóm'}
            type="number"
            min={GROUP_LIMITS.min}
            max={GROUP_LIMITS.max}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            error={error}
          />
        </div>
        {absent.length > 0 && (
          <label
            className="sm"
            style={{ display: 'flex', gap: 8, alignItems: 'center' }}
          >
            <input
              type="checkbox"
              checked={onlyPresent}
              onChange={(e) => setOnlyPresent(e.target.checked)}
            />
            Chỉ người có mặt ({members.length - absent.length})
          </label>
        )}
        <Button icon={Shuffle} onClick={run} disabled={Boolean(error)}>
          {groups.length ? 'Chia lại' : 'Chia nhóm'}
        </Button>
      </Card>

      {groups.length === 0 ? (
        <EmptyState
          title="Chưa chia nhóm"
          text="Chọn cách chia rồi bấm Chia nhóm. Số người giữa các nhóm chênh nhau tối đa 1; các nhóm dùng làm đội trong trò chơi trình chiếu."
        />
      ) : (
        <div
          style={{
            display: 'grid',
            gap: 12,
            gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
          }}
        >
          {groups.map((g, i) => (
            <Card key={i} style={{ padding: 16, display: 'grid', gap: 8 }}>
              <TextField
                label={`Tên nhóm ${i + 1}`}
                value={g.name}
                maxLength={40}
                onChange={(e) =>
                  store(
                    groups.map((x, k) =>
                      k === i ? { ...x, name: e.target.value } : x,
                    ),
                  )
                }
              />
              <p className="sm muted">{g.members.length} người</p>
              <ul className="sm" style={{ margin: 0, paddingLeft: 18 }}>
                {g.members.map((id) => (
                  <li key={id}>
                    {byId.get(id)
                      ? label(byId.get(id) as ClassMemberView)
                      : 'Không còn trong lớp'}
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
