'use client';

import { useEffect, useState } from 'react';
import type {
  AssignmentSummary,
  ClassDetail,
  ClassKind,
  ClassSummary,
  Paginated,
} from '@classail/contracts';
import { Link, useNavigate, useSearchParams } from '@classail/web-core/router';
import { LogIn, Plus } from 'lucide-react';
import { refreshTeacherClasses, TeacherShell } from '../../shells';
import {
  Badge,
  Button,
  Card,
  Dialog,
  EmptyState,
  ErrorState,
  IllNoClasses,
  Radio,
  SkelCards,
  StatusBadge,
  Tabs,
  TextField,
  toast,
} from '@classail/ui';
import { P } from '../../routes';
import {
  api,
  errorMessage,
  fieldErrors,
  isApiError,
} from '@classail/web-core/api';
import { useApiQuery } from '@classail/web-core/query';
import { useMe } from '@classail/web-core/session';
import { PLAN_OFFER, refreshPlan, usePlan } from '../../lib/plan';
import { useSettingsDialog } from '../../lib/settingsDialog';
import {
  fetchMyAssignments,
  fetchMyClasses,
  inClass,
  phaseOf,
} from '../learner/data';
import { Gate } from './Gate';
import { ts } from './classApi';
import { common, useT } from '@classail/web-core/i18n';
import { eClass } from '../../lib/i18n/messages/e-class';
import { ePlan } from '../../lib/i18n/messages/e-plan';

/** Khoá mục điều hướng của TeacherShell, không phải chữ hiển thị. */
const NAV = 'classes' as const;

type Tab = 'manage' | 'learn';

type ClassesData = {
  classes: ClassSummary[];
  /** Số bài đã giao theo id lớp (API chưa cho lọc phiên trực tiếp theo lớp). */
  acts: Record<string, number>;
};

/** Lớp tôi quản lý (gồm lớp lưu trữ, xếp sau lớp đang dùng) và số bài đã giao cho từng lớp. */
async function loadClasses(): Promise<ClassesData> {
  const [classes, assignments] = await Promise.all([
    api<Paginated<ClassSummary>>('/classes', { query: { pageSize: 100 } }),
    api<Paginated<AssignmentSummary>>('/assignments', {
      query: { pageSize: 100 },
    }),
  ]);
  const acts: Record<string, number> = {};
  for (const a of assignments.data)
    if (a.classId) acts[a.classId] = (acts[a.classId] ?? 0) + 1;
  return {
    classes: [...classes.data].sort(
      (a, b) =>
        Number(a.archived) - Number(b.archived) ||
        ts(b.createdAt) - ts(a.createdAt),
    ),
    acts,
  };
}

/** T-11 Lớp: tab Tôi quản lý (hạn mức theo gói, tạo lớp hoặc nhóm) và tab Tôi học (RB-46, RB-125, RB-127). */
export default function Classes() {
  const nav = useNavigate();
  const me = useMe();
  const { plan, allows } = usePlan();
  const openSettings = useSettingsDialog((s) => s.open);
  const [tab, setTab] = useState<Tab>('manage');
  const [dialog, setDialog] = useState<'create' | 'limit' | null>(null);
  const [name, setName] = useState('');
  // Như mặc định của API (RB-127): gói Miễn phí là Nhóm học, gói có live lớp là Lớp học.
  const teaches = allows('CLASS_LIVE');
  const [kind, setKind] = useState<ClassKind>('GROUP');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const t = useT(eClass);
  const tp = useT(ePlan);
  const tc = useT(common);

  const q = useApiQuery('teacher-classes', loadClasses);
  const mine = q.data?.classes ?? [];
  const active = mine.filter((c) => !c.archived);
  const learning = useApiQuery(
    ['my-classes', me?.id],
    async () => {
      const [myClasses, rows] = await Promise.all([
        fetchMyClasses(),
        fetchMyAssignments(),
      ]);
      return { myClasses, rows };
    },
    { enabled: !!me },
  );
  const learned = learning.data?.myClasses ?? [];
  // Lớp cũ của tổ chức không tính vào gói cá nhân (RB-135). Đếm từ danh sách để đúng ngay cả khi hồ sơ chưa tải lại.
  const usedClasses = q.data
    ? active.filter((c) => !c.orgName).length
    : (plan?.used.classes ?? 0);
  const full = !!plan && usedClasses >= plan.limits.maxClasses;
  const over = !!plan && usedClasses > plan.limits.maxClasses;

  const openDialog = () => {
    // Đủ số lớp của gói (RB-125): nói cách gỡ ngay, không để điền xong mới báo lỗi.
    if (full) {
      setDialog('limit');
      return;
    }
    setErr('');
    setName('');
    setKind(teaches ? 'CLASS' : 'GROUP');
    setDialog('create');
  };
  const submit = async () => {
    if (busy) return;
    if (!name.trim()) {
      setErr(t('list.nameRequired'));
      return;
    }
    setBusy(true);
    try {
      const created = await api<ClassDetail>('/classes', {
        method: 'POST',
        body: { name: name.trim(), kind },
      });
      setDialog(null);
      setName('');
      toast(t(kind === 'GROUP' ? 'list.createdGroup' : 'list.created'));
      refreshTeacherClasses();
      void refreshPlan();
      nav(P.classDetail(created.id));
    } catch (e) {
      const fe = fieldErrors(e);
      if (fe.name) setErr(fe.name);
      else if (isApiError(e, 'PLAN_LIMIT_REACHED')) setDialog('limit');
      else toast(errorMessage(e, t('list.createFailed')), 'danger');
    } finally {
      setBusy(false);
    }
  };
  // Mục "Tạo lớp" ở thanh bên dẫn tới `?new=1`: mở hộp tạo lớp rồi bỏ tham số để tải lại trang không mở lần nữa. Chờ
  // danh sách tải xong để biết gói còn chỗ hay không.
  const [params, setParams] = useSearchParams();
  const wantsNew = params.get('new') === '1' && q.state !== 'loading';
  useEffect(() => {
    if (!wantsNew) return;
    setTab('manage');
    openDialog();
    setParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantsNew]);

  const createLabel = t(teaches ? 'list.create' : 'list.createAny');
  const createButton = (variant?: 'secondary') => (
    <Button icon={Plus} variant={variant} onClick={openDialog}>
      {createLabel}
    </Button>
  );
  const joinButton = (
    <Button variant="secondary" icon={LogIn} to={P.joinClass()}>
      {t('list.join')}
    </Button>
  );

  const managed = (
    <Gate
      state={q.state}
      retry={q.retry}
      apiError={q.error}
      error={{ title: t('list.loadFailed') }}
      loading={<SkelCards n={3} />}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {plan && (
          <p className="sm muted">
            {t('list.quotaPlan', { plan: plan.name })}
            {' · '}
            <strong className="num">
              {usedClasses}/{plan.limits.maxClasses}
            </strong>{' '}
            {t('list.quotaClasses')}
            {' · '}
            <strong className="num">
              {plan.used.learners}/{plan.limits.maxLearners}
            </strong>{' '}
            {t('learnerMany')}
            {' · '}
            <button
              type="button"
              className="link-button"
              onClick={() => openSettings('plan')}
            >
              {tp('see')}
            </button>
          </p>
        )}
        {mine.length === 0 ? (
          <Card>
            <EmptyState
              illustration={<IllNoClasses />}
              title={t('list.emptyTitle')}
              text={t('list.emptyText')}
              action={createButton('secondary')}
            />
          </Card>
        ) : (
          <div className="class-grid">
            {mine.map((c) => {
              const acts = q.data?.acts[c.id] ?? 0;
              return (
                <Link
                  key={c.id}
                  to={P.classDetail(c.id)}
                  className="card class-card"
                >
                  <span className="h3">{c.name}</span>
                  <span className="class-card-tags">
                    <Badge tone="neutral">
                      {t(`kind.${c.kind ?? 'CLASS'}`)}
                    </Badge>
                    {c.archived && <StatusBadge kind="class-archived" />}
                  </span>
                  {!c.archived && (
                    <span className="sm muted">
                      {t('list.joinCode')}{' '}
                      <span className="num md" style={{ color: 'var(--text)' }}>
                        {c.code}
                      </span>
                    </span>
                  )}
                  <span className="sm muted">
                    {t('list.counts', { learners: c.memberCount, acts })}
                  </span>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </Gate>
  );

  const learnedClasses =
    learning.state === 'loading' ? (
      <SkelCards n={3} />
    ) : learning.state === 'error' ? (
      <ErrorState
        title={t('list.loadFailed')}
        text={learning.error ? errorMessage(learning.error) : undefined}
        onRetry={learning.retry}
      />
    ) : learned.length === 0 ? (
      <Card>
        <EmptyState
          illustration={<IllNoClasses />}
          title={t('list.learnEmptyTitle')}
          text={t('list.learnEmptyText')}
          action={joinButton}
        />
      </Card>
    ) : (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="class-grid">
          {learned.map((c) => {
            const open = (learning.data?.rows ?? []).filter(
              (r) => inClass(r, c) && ['todo', 'doing'].includes(phaseOf(r)),
            ).length;
            return (
              <Link key={c.id} to={P.myClasses} className="card class-card">
                <span className="h3">{c.name}</span>
                <span className="class-card-tags">
                  <Badge tone="neutral">{t(`kind.${c.kind ?? 'CLASS'}`)}</Badge>
                  {c.archived && <StatusBadge kind="class-archived" />}
                </span>
                <span className="sm muted">
                  {t(`list.ownerLine.${c.kind ?? 'CLASS'}`, {
                    name: c.teacherName,
                    count: c.memberCount,
                  })}
                </span>
                {!c.archived && (
                  <span className="sm md">
                    {open > 0
                      ? t('list.openCount', { count: open })
                      : t('list.openNone')}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
        <p className="sm muted">{t('list.learnPrivacy')}</p>
      </div>
    );

  return (
    <TeacherShell
      active={NAV}
      title={t('list.title')}
      sub={t('list.lead')}
      actions={
        <>
          {tab === 'learn' && learned.length > 0 && joinButton}
          {createButton()}
        </>
      }
    >
      <Tabs<Tab>
        label={t('list.tabsLabel')}
        value={tab}
        onChange={setTab}
        tabs={[
          {
            id: 'manage',
            label: q.data
              ? t('list.tabManageCount', { count: active.length })
              : t('list.tabManage'),
          },
          {
            id: 'learn',
            label: learning.data
              ? t('list.tabLearnCount', {
                  count: learned.filter((c) => !c.archived).length,
                })
              : t('list.tabLearn'),
          },
        ]}
      >
        {tab === 'manage' ? managed : learnedClasses}
      </Tabs>

      {dialog === 'create' && (
        <Dialog
          title={createLabel}
          onClose={() => setDialog(null)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setDialog(null)}>
                {tc('action.cancel')}
              </Button>
              <Button onClick={() => void submit()} disabled={busy}>
                {t(kind === 'GROUP' ? 'list.createGroup' : 'list.create')}
              </Button>
            </>
          }
        >
          <KindField value={kind} onChange={setKind} />
          <TextField
            label={t('list.nameLabel')}
            value={name}
            placeholder={t('list.namePlaceholder')}
            error={err || undefined}
            hint={t('list.nameHint')}
            maxLength={80}
            onChange={(e) => {
              setName(e.target.value);
              setErr('');
            }}
            onKeyDown={(e) => e.key === 'Enter' && void submit()}
          />
        </Dialog>
      )}
      {dialog === 'limit' && plan && (
        <Dialog
          title={tp(over ? 'limit.overTitle' : 'limit.title', {
            used: usedClasses,
            max: plan.limits.maxClasses,
            plan: plan.name,
          })}
          width={500}
          onClose={() => setDialog(null)}
          actions={
            <>
              <Button
                variant={teaches ? 'primary' : 'ghost'}
                onClick={() => {
                  setDialog(null);
                  setTab('manage');
                }}
              >
                {tp('limit.choose')}
              </Button>
              {!teaches && (
                <Button
                  onClick={() => {
                    setDialog(null);
                    openSettings('plan');
                  }}
                >
                  {tp('seePro')}
                </Button>
              )}
            </>
          }
        >
          <p>
            {teaches
              ? tp('limit.textPro')
              : tp(over ? 'limit.overText' : 'limit.text', {
                  max: plan.limits.maxClasses,
                  pro: PLAN_OFFER.pro.classes,
                })}
          </p>
        </Dialog>
      )}
    </TeacherShell>
  );
}

/** Chọn tên gọi Lớp học hay Nhóm học; chỉ đổi chữ trên giao diện (RB-127). Dùng ở hộp tạo và hộp đổi tên. */
export function KindField({
  value,
  onChange,
}: {
  value: ClassKind;
  onChange: (kind: ClassKind) => void;
}) {
  const t = useT(eClass);
  return (
    <fieldset className="kind-field">
      <legend className="label">{t('kind.legend')}</legend>
      {(['GROUP', 'CLASS'] as const).map((kind) => (
        <Radio
          key={kind}
          name="class-kind"
          label={t(`kind.${kind}`)}
          sub={t(`kind.${kind}Hint`)}
          checked={value === kind}
          onChange={() => onChange(kind)}
        />
      ))}
      <p className="sm muted">{t('kind.hint')}</p>
    </fieldset>
  );
}
