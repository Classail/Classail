'use client';

import { ArchiveRestore, EyeOff, KeyRound, Play, Users } from 'lucide-react';
import { useState } from 'react';
import type { ClassDetail, MyClassView } from '@classail/contracts';
import {
  Button,
  Dialog,
  EmptyState,
  ErrorState,
  IllCalculator,
  IllNoClasses,
  Notice,
  SkelCards,
  Tabs,
  toast,
} from '@classail/ui';
import { api } from '@classail/web-core/api';
import {
  Navigate,
  useNavigate,
  useParams,
  useSearchParams,
} from '@classail/web-core/router';
import { invalidateApiQueries, useApiQuery } from '@classail/web-core/query';
import { useMe } from '@classail/web-core/session';
import { common, useT } from '@classail/web-core/i18n';
import { PageShell } from '../../shells';
import { ProChip } from '../../components/ProChip';
import { feedbackChannel, openFeedback } from '../../lib/feedback';
import { refreshPlan, usePlan, usePlanDialog } from '../../lib/plan';
import { useSettingsDialog } from '../../lib/settingsDialog';
import { eClass } from '../../lib/i18n/messages/e-class';
import { eGroups } from '../../lib/i18n/messages/e-groups';
import { ePlan } from '../../lib/i18n/messages/e-plan';
import { P } from '../../routes';
import { classQueryKey, leaveClass } from '../teacher/classApi';
import { ClassGradebook } from '../teacher/ClassGradebook';
import { dmy } from '../teacher/format';
import { ManagerSide, MemberSide } from './FeedSide';
import { GroupFeed, hasFeed, useGroupFeed, type Feed } from './GroupFeed';
import { GroupHeading } from './GroupHeading';
import { GroupMembers } from './GroupMembers';
import { GroupSettings, type SettingsDraft } from './GroupSettings';
import { GroupWork } from './GroupWork';
import { MyGroupWork } from './MyGroupWork';
import { QuizPicker, type PickerMode } from './QuizPicker';
import { loadGroup, managerRole } from './data';
import { useAction } from './useAction';
import { usePageName } from '@/lib/pageTitle';

/**
 * Trang một nhóm cho mọi vai trò (NH-09 đến NH-13, RB-149): Chủ nhóm có Bảng tin, Bài tập, Thành viên, Bảng điểm, Cài
 * đặt; Admin như Chủ nhóm trừ Cài đặt; Thành viên có Bảng tin, Bài và điểm. Máy chủ quyết vai trò: đọc được GET /classes/{id} là Chủ nhóm
 * hoặc Admin (`myRole`), có trong GET /me/classes là Thành viên (RB-142); người ngoài sang trang giới thiệu nhóm.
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
  const feed = useGroupFeed(classId, !!me && !!classId);
  // Chờ bảng tin một lần để biết tab đầu là gì; sau đó tải lại bảng tin không che cả trang.
  const [opened, setOpened] = useState(false);
  if (!opened && data && feed.state !== 'loading') setOpened(true);
  usePageName(
    data?.role === 'manager'
      ? data.cls.name
      : data?.role === 'member'
        ? data.group.name
        : undefined,
  );

  if (opened && data?.role === 'manager')
    return (
      <ManagedGroup
        key={data.cls.id}
        cls={data.cls}
        feed={feed}
        onChange={(next) =>
          q.setData((cur) =>
            cur?.role === 'manager'
              ? { ...cur, cls: { ...cur.cls, ...next } }
              : (cur ?? data),
          )
        }
        onFail={() => void invalidateApiQueries(classQueryKey(classId))}
      />
    );
  if (opened && data?.role === 'member')
    return <MemberGroup group={data.group} feed={feed} />;
  if (data?.role === 'outsider')
    return <Navigate to={P.communityGroup(classId)} replace />;

  return (
    <PageShell title={t('title')}>
      {q.state === 'loading' || data ? (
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

/** Rời nhóm (RB-143): hỏi lại rồi mới gửi, xong thì về danh sách nhóm. */
function LeaveGroup({
  id,
  name,
  role,
  open = false,
}: {
  id: string;
  name: string;
  role: 'admin' | 'member';
  /** Nhóm Công khai: vào lại không cần mã. */
  open?: boolean;
}) {
  const t = useT(eGroups);
  const tc = useT(common);
  const nav = useNavigate();
  const [asking, setAsking] = useState(false);
  const { busy, run } = useAction();
  const leave = () =>
    void run(async () => {
      await leaveClass(id);
      toast(t('page.left'));
      nav(P.groups);
    }, t('page.leaveFailed'));
  return (
    <>
      <Button variant="ghost" onClick={() => setAsking(true)}>
        {t('page.leave')}
      </Button>
      {asking && (
        <Dialog
          title={t('page.leaveTitle', { name })}
          onClose={() => setAsking(false)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setAsking(false)}>
                {tc('action.cancel')}
              </Button>
              <Button variant="danger" disabled={busy} onClick={leave}>
                {t('page.leave')}
              </Button>
            </>
          }
        >
          {t(
            role === 'admin'
              ? 'page.leaveAdmin'
              : open
                ? 'page.leaveOpen'
                : 'page.leaveMember',
          )}
        </Dialog>
      )}
    </>
  );
}

/** Nhóm bị quản trị nền tảng ẩn (NH-29, RB-148): lý do, phần còn dùng được và lối gửi góp ý để được mở lại. */
function HiddenNotice({
  cls,
  hiddenAt,
}: {
  cls: ClassDetail;
  hiddenAt: string;
}) {
  const t = useT(eGroups);
  return (
    <Notice
      tone="warning"
      icon={EyeOff}
      title={t('hidden.title', { date: dmy(Date.parse(hiddenAt)) })}
    >
      {cls.hiddenReason && (
        <p className="user-text">
          {t('hidden.reason', { reason: cls.hiddenReason })}
        </p>
      )}
      <p>{t('hidden.text')}</p>
      {feedbackChannel() && (
        <button
          type="button"
          className="link-button tap-link"
          onClick={() => openFeedback({ kind: 'idea', group: cls.name })}
        >
          {t('hidden.feedback')}
        </button>
      )}
    </Notice>
  );
}

type ManagerTab = 'feed' | 'work' | 'members' | 'grades' | 'settings';

function ManagedGroup({
  cls,
  feed,
  onChange,
  onFail,
}: {
  cls: ClassDetail;
  feed: Feed;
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
  const role = managerRole(cls);
  const canGrade = allows('GRADEBOOK', cls);
  const gradesReadOnly = readOnly('GRADEBOOK', cls);
  const showGrades = canGrade || gradesReadOnly;
  // Lớp cũ của tổ chức tính theo hạn mức của tổ chức (RB-135), không theo gói cá nhân.
  const learnersFull =
    role === 'owner' &&
    !cls.orgName &&
    !cls.archived &&
    !!plan &&
    plan.used.learners >= plan.limits.maxLearners;

  const pending = cls.archived ? 0 : (cls.pendingRequestCount ?? 0);

  // Cài đặt chỉ của Chủ nhóm; nhóm đã lưu trữ không còn gì để đặt, nút Mở lại nằm ở đầu trang.
  const tabs: { id: ManagerTab; label: React.ReactNode }[] = [
    ...(hasFeed(feed)
      ? [{ id: 'feed' as const, label: t('page.tab.feed') }]
      : []),
    { id: 'work', label: t('page.tab.work') },
    {
      id: 'members',
      label: (
        <>
          {t('page.tab.members')}
          {pending > 0 && (
            <span className="badge tone-warning num">
              {pending}
              <span className="sr-only"> {t('requests.waiting')}</span>
            </span>
          )}
        </>
      ),
    },
    {
      id: 'grades',
      label: (
        <>
          {t('page.tab.grades')}
          {!showGrades && <ProChip />}
        </>
      ),
    },
    ...(cls.archived || role === 'admin'
      ? []
      : [{ id: 'settings' as const, label: t('page.tab.settings') }]),
  ];
  const tab = tabs.find((x) => x.id === params.get('tab'))?.id ?? tabs[0].id;
  const openTab = (next: ManagerTab) =>
    setParams(next === tabs[0].id ? {} : { tab: next }, { replace: true });

  /** Mở lại nhóm đã lưu trữ: nhận thành viên và hoạt động mới như trước (RB-24). */
  const unarchive = () =>
    void run(async () => {
      onChange(
        await api<ClassDetail>(`/classes/${cls.id}/unarchive`, {
          method: 'POST',
        }),
      );
      void refreshPlan();
      toast(tk('detail.unarchive.done'));
    }, tk('detail.unarchive.failed'));

  return (
    <PageShell
      title={cls.name}
      crumb={{ label: t('title'), to: P.groups }}
      onClasses
      heading={<GroupHeading group={cls} role={role} />}
      actions={
        <div className="group-actions gtools">
          {role === 'admin' && (
            <LeaveGroup id={cls.id} name={cls.name} role="admin" />
          )}
          {cls.archived ? (
            role === 'owner' && (
              <Button
                variant="secondary"
                icon={ArchiveRestore}
                disabled={busy}
                onClick={unarchive}
              >
                {tk('detail.unarchive.button')}
              </Button>
            )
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
      {cls.hiddenAt && <HiddenNotice cls={cls} hiddenAt={cls.hiddenAt} />}
      {cls.archived && (
        <Notice
          tone="info"
          title={
            role === 'owner' ? tk('detail.unarchive.note') : t('page.archived')
          }
        />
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
      <Tabs<ManagerTab>
        variant="line"
        label={t('page.tabs')}
        tabs={tabs}
        value={tab}
        onChange={openTab}
        gap={24}
      >
        {tab === 'feed' && (
          <GroupFeed
            group={cls}
            feed={feed}
            manager
            side={
              <ManagerSide
                cls={cls}
                onChange={onChange}
                onFail={onFail}
                onRequests={() => openTab('members')}
              />
            }
          />
        )}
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
              text={
                role === 'owner'
                  ? tk('pro.GRADEBOOK.text')
                  : t('page.ownerPlan')
              }
              action={
                role === 'owner' ? (
                  <Button
                    variant="secondary"
                    onClick={() => introduce('GRADEBOOK')}
                  >
                    {tp('see')}
                  </Button>
                ) : undefined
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

function MemberGroup({ group, feed }: { group: MyClassView; feed: Feed }) {
  const t = useT(eGroups);
  const tc = useT(common);
  const [params, setParams] = useSearchParams();
  const mine = { id: 'mine' as const, label: t('page.tab.mine') };
  const tabs = hasFeed(feed)
    ? [{ id: 'feed' as const, label: t('page.tab.feed') }, mine]
    : [mine];
  const tab = tabs.find((x) => x.id === params.get('tab'))?.id ?? tabs[0].id;
  return (
    <PageShell
      title={group.name}
      crumb={{ label: t('title'), to: P.groups }}
      heading={<GroupHeading group={group} role="member" />}
      actions={
        // Máy chủ trả `staff` từ khi có vai trò Admin và rời nhóm; bản cũ chưa rời được.
        group.staff ? (
          <LeaveGroup
            id={group.id}
            name={group.name}
            role="member"
            open={group.privacy === 'PUBLIC'}
          />
        ) : (
          <Button variant="ghost" onClick={() => toast(tc('inDevelopment'))}>
            {t('page.leave')}
          </Button>
        )
      }
    >
      {group.archived && <Notice tone="info" title={t('page.archived')} />}
      <Tabs
        variant="line"
        label={t('page.tabs')}
        tabs={tabs}
        value={tab}
        onChange={(next) =>
          setParams(next === tabs[0].id ? {} : { tab: next }, { replace: true })
        }
        gap={24}
      >
        {tab === 'feed' ? (
          <GroupFeed
            group={group}
            feed={feed}
            side={<MemberSide group={group} />}
          />
        ) : (
          <MyGroupWork group={group} />
        )}
      </Tabs>
    </PageShell>
  );
}
