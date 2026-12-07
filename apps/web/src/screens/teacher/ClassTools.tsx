'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Dices, RotateCcw, Shuffle, UserCheck, UserX } from 'lucide-react';
import {
  GROUP_LIMITS,
  groupCount,
  pickNext,
  splitIntoGroups,
  type ClassMemberView,
  type GroupSplit,
} from '@aquora/contracts';
import { useParams } from '@aquora/web-core/router';
import { TeacherShell } from '../../shells';
import {
  Button,
  Card,
  EmptyState,
  IllDrawSticks,
  IllGroupDesks,
  SkelCards,
  Tabs,
  TextField,
  toast,
} from '@aquora/ui';
import { P } from '../../routes';
import { useApiQuery } from '@aquora/web-core/query';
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
import { tr, useT } from '@aquora/web-core/i18n';
import { gTools } from '@/lib/i18n/messages/g-tools';
import { useContractMessage } from '@/lib/i18n/messages/g-contract';

type Tab = 'pick' | 'groups';

/**
 * Chọn người trả lời và chia nhóm của một lớp (F49, BRD v1.0 BR-TEA-23, RB-94). Chạy trên máy giảng viên: lượt chọn
 * và các nhóm lưu ở localStorage theo lớp, không gửi lên máy chủ; các nhóm dùng làm đội cho trò chơi trình chiếu.
 */
export default function ClassTools() {
  const { classId = '' } = useParams<{ classId: string }>();
  const t = useT(gTools);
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
      active="classes"
      title={t('title')}
      sub={
        q.data
          ? t('subWithClass', {
              name: q.data.cls.name,
              count: q.data.members.length,
            })
          : t('sub')
      }
      actions={
        <Button variant="secondary" to={P.classDetail(classId)}>
          {t('backToClass')}
        </Button>
      }
    >
      <Gate
        state={q.state}
        retry={q.retry}
        apiError={q.error}
        loading={<SkelCards n={2} />}
        error={{ title: t('loadFailed') }}
        empty={<EmptyState title={t('emptyTitle')} text={t('emptyText')} />}
      >
        <div style={{ display: 'grid', gap: 16 }}>
          <Tabs
            label={t('tabsLabel')}
            value={tab}
            onChange={setTab}
            tabs={[
              { id: 'pick', label: t('tabPick') },
              { id: 'groups', label: t('tabGroups') },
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
  const t = useT(gTools);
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
      toast(tr(gTools, 'allPicked'));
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
          {t('leftOfTotal', { left, total: eligible.length })}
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
            <span
              className="muted"
              style={{
                fontSize: '0.5em',
                display: 'grid',
                justifyItems: 'center',
                gap: 8,
              }}
            >
              <IllDrawSticks size={104} />
              {t('pickPrompt')}
            </span>
          )}
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Button size="lg" icon={Dices} onClick={pick} disabled={left === 0}>
            {t('pick')}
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
            {t('newRound')}
          </Button>
        </div>
        {picked.length > 0 && (
          <div style={{ width: '100%', textAlign: 'left' }}>
            <h3 className="sm" style={{ fontWeight: 600 }}>
              {t('called', { count: picked.length })}
            </h3>
            <ol className="sm muted" style={{ paddingLeft: 20, margin: 0 }}>
              {picked.map((id) => (
                <li key={id}>{byId.get(id)?.name ?? t('notInClass')}</li>
              ))}
            </ol>
          </div>
        )}
      </Card>

      <Card style={{ padding: 16, display: 'grid', gap: 8 }}>
        <h2 className="h3">{t('presentToday')}</h2>
        <p className="sm muted">
          {t('absentHelp')}{' '}
          {state.absent.length > 0 &&
            t('absentCount', { count: state.absent.length })}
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
  const t = useT(gTools);
  const cm = useContractMessage();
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
        name: groups[i]?.name ?? t('defaultGroupName', { n: i + 1 }),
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
          label={t('splitLabel')}
          value={by}
          onChange={(v) => {
            setBy(v);
            setValue(v === 'count' ? '4' : '5');
          }}
          tabs={[
            { id: 'count', label: t('byCount') },
            { id: 'size', label: t('bySize') },
          ]}
        />
        <div style={{ width: 160 }}>
          <TextField
            label={by === 'count' ? t('groupCount') : t('groupSize')}
            type="number"
            min={GROUP_LIMITS.min}
            max={GROUP_LIMITS.max}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            error={cm(error)}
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
            {t('onlyPresent', { count: members.length - absent.length })}
          </label>
        )}
        <Button icon={Shuffle} onClick={run} disabled={Boolean(error)}>
          {groups.length ? t('resplit') : t('split')}
        </Button>
      </Card>

      {groups.length === 0 ? (
        <EmptyState
          illustration={<IllGroupDesks size={104} />}
          title={t('noGroupsTitle')}
          text={t('noGroupsText')}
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
                label={t('groupNameLabel', { n: i + 1 })}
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
              <p className="sm muted">
                {t(g.members.length === 1 ? 'membersOne' : 'members', {
                  count: g.members.length,
                })}
              </p>
              <ul className="sm" style={{ margin: 0, paddingLeft: 18 }}>
                {g.members.map((id) => (
                  <li key={id}>
                    {byId.get(id)
                      ? label(byId.get(id) as ClassMemberView)
                      : t('notInClass')}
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
