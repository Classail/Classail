'use client';

import { ArchiveRestore, KeyRound, Lock, Play, Users } from 'lucide-react';
import { useState } from 'react';
import type { ClassDetail, MyClassView } from '@classail/contracts';
import {
  Button,
  EmptyState,
  ErrorState,
  Ic,
  IllCalculator,
  IllNoClasses,
  Notice,
  SkelCards,
  StatusBadge,
  Tabs,
  toast,
} from '@classail/ui';
import { api } from '@classail/web-core/api';
import { useParams, useSearchParams } from '@classail/web-core/router';
import { invalidateApiQueries, useApiQuery } from '@classail/web-core/query';
import { useMe } from '@classail/web-core/session';
import { common, useT } from '@classail/web-core/i18n';
import { PageShell, refreshTeacherClasses } from '../../shells';
import { GroupFlag } from '../../components/GroupFlag';
import { ProChip } from '../../components/ProChip';
import { refreshPlan, usePlan, usePlanDialog } from '../../lib/plan';
import { useSettingsDialog } from '../../lib/settingsDialog';
import { useIsMobile } from '../../lib/useIsMobile';
import { eClass } from '../../lib/i18n/messages/e-class';
import { eGroups } from '../../lib/i18n/messages/e-groups';
import { ePlan } from '../../lib/i18n/messages/e-plan';
import { P } from '../../routes';
import { classQueryKey } from '../teacher/classApi';
import { ClassGradebook } from '../teacher/ClassGradebook';
import { GroupMembers } from './GroupMembers';
import { RoleChip } from './GroupRow';
import { GroupSettings, type SettingsDraft } from './GroupSettings';
import { GroupWork } from './GroupWork';
import { MyGroupWork } from './MyGroupWork';
import { QuizPicker, type PickerMode } from './QuizPicker';
import { loadGroup } from './data';
import { useAction } from './useAction';
import { usePageName } from '@/lib/pageTitle';

/**
 * Trang một nhóm cho mọi vai trò (NH-09 đến NH-13, RB-149): Chủ nhóm có Bài tập, Thành viên, Bảng điểm, Cài đặt; Thành
 * viên có Bài và điểm. Máy chủ quyết vai trò: đọc được GET /classes/{id} là Chủ nhóm, có trong GET /me/classes là Thành
 * viên (RB-142).
 */
export default function Group() {
  const { classId = '' } = useParams();
  const me = useMe();
  const t = useT(eGroups);
  const q = useApiQuery(
    [...classQueryKey(classId), 'group', me?.id],
    () => loadGroup(classId),
    { enabled: !!me && !!classId },
  );
  const data = q.data;
  usePageName(data?.role === 'owner' ? data.cls.name : data?.group.name);

  if (data?.role === 'owner')
    return (
      <OwnerGroup
        key={data.cls.id}
        cls={data.cls}
        onChange={(next) =>
          q.setData((cur) =>
            cur?.role === 'owner'
              ? { ...cur, cls: { ...cur.cls, ...next } }
              : (cur ?? data),
          )
        }
        onFail={() => void invalidateApiQueries(classQueryKey(classId))}
      />
    );
  if (data?.role === 'member') return <MemberGroup group={data.group} />;

  return (
    <PageShell title={t('title')}>
      {q.state === 'loading' ? (
        <SkelCards n={3} />
      ) : q.state === 'error' ? (
        <ErrorState title={t('page.loadFailed')} onRetry={q.retry} />
      ) : (
        <EmptyState
          illustration={<IllNoClasses size={160} />}
          title={t('page.notFoundTitle')}
          text={t('page.notFound')}
          action={
            <span className="gtools">
              <Button to={P.joinClass()} icon={KeyRound}>
                {t('join')}
              </Button>
              <Button to={P.groups} variant="secondary">
                {t('page.back')}
              </Button>
            </span>
          }
        />
      )}
    </PageShell>
  );
}

/** Đầu trang nhóm (`ghead`): cờ, tên, Riêng tư, loại, số thành viên, vai trò của người xem. */
function GroupHeading({
  group,
  role,
}: {
  group: Pick<
    MyClassView,
    'id' | 'name' | 'kind' | 'memberCount' | 'archived'
  > & {
    teacherName?: string;
  };
  role: 'owner' | 'member';
}) {
  const t = useT(eGroups);
  const tk = useT(eClass);
  const phone = useIsMobile(768);
  return (
    <div className="ghead">
      <GroupFlag id={group.id} size={phone ? 60 : 72} />
      <div className="ghead-main">
        <h1 className="h1">{group.name}</h1>
        <div className="gmeta">
          <span>
            <Ic i={Lock} size={16} />
            {t('form.private')}
          </span>
          <span>{tk(`kind.${group.kind ?? 'CLASS'}`)}</span>
          <span>{t('members', { count: group.memberCount })}</span>
          {group.teacherName && (
            <span>{t('page.owner', { name: group.teacherName })}</span>
          )}
          <RoleChip role={role} />
          {group.archived && <StatusBadge kind="class-archived" />}
        </div>
      </div>
    </div>
  );
}

type OwnerTab = 'work' | 'members' | 'grades' | 'settings';

function OwnerGroup({
  cls,
  onChange,
  onFail,
}: {
  cls: ClassDetail;
  onChange: (next: Partial<ClassDetail>) => void;
  onFail: () => void;
}) {
  const t = useT(eGroups);
  const tk = useT(eClass);
  const tp = useT(ePlan);
  const [params, setParams] = useSearchParams();
  const [picker, setPicker] = useState<PickerMode | null>(null);
  const [draft, setDraft] = useState<SettingsDraft>({});
  const { busy, run } = useAction(onFail);
  const { plan, allows, readOnly } = usePlan();
  const introduce = usePlanDialog((s) => s.open);
  const openSettings = useSettingsDialog((s) => s.open);
  const canGrade = allows('GRADEBOOK', cls);
  const gradesReadOnly = readOnly('GRADEBOOK', cls);
  const showGrades = canGrade || gradesReadOnly;
  // Lớp cũ của tổ chức tính theo hạn mức của tổ chức (RB-135), không theo gói cá nhân.
  const learnersFull =
    !cls.orgName &&
    !cls.archived &&
    !!plan &&
    plan.used.learners >= plan.limits.maxLearners;

  // Nhóm đã lưu trữ không còn gì để đặt: nút Mở lại nằm ở đầu trang.
  const tabs: { id: OwnerTab; label: React.ReactNode }[] = [
    { id: 'work', label: t('page.tab.work') },
    { id: 'members', label: t('page.tab.members') },
    {
      id: 'grades',
      label: (
        <>
          {t('page.tab.grades')}
          {!showGrades && <ProChip />}
        </>
      ),
    },
    ...(cls.archived
      ? []
      : [{ id: 'settings' as const, label: t('page.tab.settings') }]),
  ];
  const tab = tabs.find((x) => x.id === params.get('tab'))?.id ?? tabs[0].id;

  /** Mở lại nhóm đã lưu trữ: nhận thành viên và hoạt động mới như trước (RB-24). */
  const unarchive = () =>
    void run(async () => {
      onChange(
        await api<ClassDetail>(`/classes/${cls.id}/unarchive`, {
          method: 'POST',
        }),
      );
      refreshTeacherClasses();
      void refreshPlan();
      toast(tk('detail.unarchive.done'));
    }, tk('detail.unarchive.failed'));

  return (
    <PageShell
      title={cls.name}
      crumb={{ label: t('title'), to: P.groups }}
      onClasses
      heading={<GroupHeading group={cls} role="owner" />}
      actions={
        <div className="group-actions gtools">
          {cls.archived ? (
            <Button
              variant="secondary"
              icon={ArchiveRestore}
              disabled={busy}
              onClick={unarchive}
            >
              {tk('detail.unarchive.button')}
            </Button>
          ) : (
            <>
              <Button
                variant="secondary"
                icon={Play}
                onClick={() => setPicker('live')}
              >
                {t('page.openLive')}
              </Button>
              <Button onClick={() => setPicker('assign')}>
                {t('page.assign')}
              </Button>
            </>
          )}
        </div>
      }
    >
      {cls.archived && (
        <Notice tone="info" title={tk('detail.unarchive.note')} />
      )}
      {learnersFull && plan && (
        <Notice
          tone="warning"
          icon={Users}
          title={tp('limit.full', {
            max: plan.limits.maxLearners,
            plan: plan.name,
          })}
        >
          {tp('limit.fullText')}{' '}
          <button
            type="button"
            className="link-button"
            onClick={() => openSettings('plan')}
          >
            {tp('see')}
          </button>
        </Notice>
      )}
      <Tabs<OwnerTab>
        variant="line"
        label={t('page.tabs')}
        tabs={tabs}
        value={tab}
        onChange={(next) =>
          setParams(next === 'work' ? {} : { tab: next }, { replace: true })
        }
        gap={24}
      >
        {tab === 'work' && (
          <GroupWork cls={cls} onAssign={() => setPicker('assign')} />
        )}
        {tab === 'members' && (
          <GroupMembers cls={cls} onChange={onChange} onFail={onFail} />
        )}
        {tab === 'grades' &&
          (showGrades ? (
            <ClassGradebook classId={cls.id} readOnly={gradesReadOnly} />
          ) : (
            <EmptyState
              illustration={<IllCalculator size={104} />}
              title={t('page.gradesPro')}
              text={tk('pro.GRADEBOOK.text')}
              action={
                <Button
                  variant="secondary"
                  onClick={() => introduce('GRADEBOOK')}
                >
                  {tp('see')}
                </Button>
              }
            />
          ))}
        {tab === 'settings' && (
          <GroupSettings
            cls={cls}
            onChange={onChange}
            onFail={onFail}
            draft={draft}
            onDraft={setDraft}
          />
        )}
      </Tabs>
      {picker && (
        <QuizPicker
          classId={cls.id}
          mode={picker}
          onClose={() => setPicker(null)}
        />
      )}
    </PageShell>
  );
}

function MemberGroup({ group }: { group: MyClassView }) {
  const t = useT(eGroups);
  const tc = useT(common);
  return (
    <PageShell
      title={group.name}
      crumb={{ label: t('title'), to: P.groups }}
      heading={<GroupHeading group={group} role="member" />}
      actions={
        <Button variant="ghost" onClick={() => toast(tc('inDevelopment'))}>
          {t('page.leave')}
        </Button>
      }
    >
      {group.archived && <Notice tone="info" title={t('page.archived')} />}
      <Tabs
        variant="line"
        label={t('page.tabs')}
        tabs={[{ id: 'mine', label: t('page.tab.mine') }]}
        value="mine"
        onChange={() => undefined}
        gap={24}
      >
        <MyGroupWork group={group} />
      </Tabs>
    </PageShell>
  );
}
