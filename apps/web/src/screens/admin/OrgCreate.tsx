'use client';

import { useState } from 'react';
import { useNavigate, useSearchParams } from '@classail/web-core/router';
import { ArrowLeft, Check, Minus } from 'lucide-react';
import { PublicShell } from '../../shells';
import type {
  CreateOrganizationRequest,
  OrganizationView,
} from '@classail/contracts';
import {
  api,
  errorMessage,
  fieldErrors,
  isApiError,
} from '@classail/web-core/api';
import { hasRole, useMe, useSession } from '@classail/web-core/session';
import { Button, Card, Ic, Notice, TextField, toast } from '@classail/ui';
import { P } from '../../routes';
import { common, useT } from '@classail/web-core/i18n';
import { cAdmin } from '@/lib/i18n/messages/c-admin';

const DOMAIN_RE = /^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i;

type PlanId = 'free' | 'standard' | 'enterprise';
type FeatureKey =
  | 'members30'
  | 'members100'
  | 'members200'
  | 'teachers3'
  | 'teachersUnlimited'
  | 'classes'
  | 'paper'
  | 'mobileApp'
  | 'essayAi'
  | 'support';
type Feature = { key: FeatureKey; included: boolean };

/**
 * Gói mẫu (bản demo): giá và giới hạn chỉ để trình bày, máy chủ chưa áp dụng và chưa có thanh toán. Gói nào cũng
 * tạo cùng một tổ chức đủ tính năng (POST /organizations không nhận gói).
 */
const PLANS: {
  id: PlanId;
  featured?: boolean;
  features: Feature[];
}[] = [
  {
    id: 'free',
    features: [
      { key: 'members30', included: true },
      { key: 'teachers3', included: true },
      { key: 'classes', included: true },
      { key: 'paper', included: false },
      { key: 'essayAi', included: false },
      { key: 'mobileApp', included: false },
    ],
  },
  {
    id: 'standard',
    features: [
      { key: 'members100', included: true },
      { key: 'teachersUnlimited', included: true },
      { key: 'classes', included: true },
      { key: 'paper', included: true },
      { key: 'mobileApp', included: true },
      { key: 'essayAi', included: false },
    ],
  },
  {
    id: 'enterprise',
    featured: true,
    features: [
      { key: 'members200', included: true },
      { key: 'teachersUnlimited', included: true },
      { key: 'classes', included: true },
      { key: 'paper', included: true },
      { key: 'mobileApp', included: true },
      { key: 'essayAi', included: true },
      { key: 'support', included: true },
    ],
  },
];

/** Chữ chỉ cho trình đọc màn hình (gói không có tính năng này). */
const VISUALLY_HIDDEN: React.CSSProperties = {
  position: 'absolute',
  width: 1,
  height: 1,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
};

const isPlan = (v: string | null): v is PlanId => PLANS.some((p) => p.id === v);

/**
 * A-01 Đăng ký tổ chức: bước 1 chọn gói (trang công khai), bước 2 điền thông tin tổ chức (cần đăng nhập). Gói chọn
 * nằm trên URL (`?plan=`) để quay lại sau đăng nhập vẫn đúng bước.
 */
export function OrgCreatePage() {
  const me = useMe();
  const status = useSession((s) => s.status);
  const nav = useNavigate();
  const [sp, setSp] = useSearchParams();
  const t = useT(cAdmin);
  const raw = sp.get('plan');
  const plan = me && isPlan(raw) ? raw : null;
  // RB-44: tài khoản đã dạy hoặc học không thành tài khoản quản trị. /me chỉ cho biết vai trò Giảng viên, Người học;
  // tài khoản đã soạn quiz hay làm bài thì API trả ACCOUNT_IN_USE khi bấm tạo.
  const [inUse, setInUse] = useState(false);
  const blocked = inUse || hasRole(me, 'TEACHER') || hasRole(me, 'LEARNER');

  const choose = (id: PlanId) => {
    if (me) setSp({ plan: id });
    else nav(P.login(`${P.orgCreate}?plan=${id}`));
  };

  return (
    <PublicShell width={plan ? 640 : 1080} className="role-admin">
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
          textAlign: plan ? 'left' : 'center',
        }}
      >
        <h1 className="h1">{t('orgCreate.title')}</h1>
        <p className="muted" style={{ fontWeight: 600 }}>
          {plan ? t('orgCreate.formSub') : t('orgCreate.sub')}
        </p>
      </div>
      {blocked && (
        <Notice tone="warning" title={t('orgCreate.blockedTitle')}>
          {t('orgCreate.blockedText')}
        </Notice>
      )}
      {plan ? (
        <OrgForm
          plan={plan}
          blocked={blocked}
          onInUse={() => setInUse(true)}
          onBack={() => setSp({})}
        />
      ) : (
        <PlanPicker
          disabled={status === 'loading'}
          signedIn={!!me}
          onChoose={choose}
        />
      )}
    </PublicShell>
  );
}

function PlanPicker({
  disabled,
  signedIn,
  onChoose,
}: {
  disabled: boolean;
  signedIn: boolean;
  onChoose: (id: PlanId) => void;
}) {
  const t = useT(cAdmin);
  return (
    <>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
          gap: 20,
          alignItems: 'stretch',
          marginTop: 8,
        }}
      >
        {PLANS.map((p) => (
          <Card
            key={p.id}
            as="section"
            aria-labelledby={`plan-${p.id}`}
            style={{
              padding: 24,
              display: 'flex',
              flexDirection: 'column',
              gap: 16,
              boxShadow: p.featured
                ? 'inset 0 0 0 2px var(--c-primary), var(--shadow-card)'
                : undefined,
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
                minHeight: 28,
              }}
            >
              <h2 id={`plan-${p.id}`} className="h3">
                {t(`orgCreate.plan.${p.id}.name`)}
              </h2>
              {p.featured && (
                <span className="badge role-badge">
                  {t('orgCreate.recommended')}
                </span>
              )}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span
                style={{
                  display: 'flex',
                  alignItems: 'baseline',
                  gap: 6,
                  flexWrap: 'wrap',
                }}
              >
                <span
                  className="display num"
                  style={{
                    fontSize: 26,
                    lineHeight: '34px',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {t(`orgCreate.plan.${p.id}.price`)}
                </span>
                <span className="sm muted md">
                  {t(`orgCreate.plan.${p.id}.period`)}
                </span>
              </span>
              <span className="sm muted">
                {t(`orgCreate.plan.${p.id}.tagline`)}
              </span>
            </div>
            <ul
              className="sm"
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                flex: 1,
              }}
            >
              {p.features.map((f) => (
                <li
                  key={f.key}
                  style={{
                    display: 'flex',
                    gap: 8,
                    color: f.included ? undefined : 'var(--text-muted)',
                  }}
                >
                  <span
                    aria-hidden="true"
                    style={{
                      color: f.included
                        ? 'var(--success)'
                        : 'var(--on-disabled)',
                      display: 'inline-flex',
                      marginTop: 2,
                    }}
                  >
                    <Ic i={f.included ? Check : Minus} size={16} />
                  </span>
                  <span>
                    {f.included ? null : (
                      <span style={VISUALLY_HIDDEN}>
                        {t('orgCreate.notIncluded')}{' '}
                      </span>
                    )}
                    {t(`orgCreate.feature.${f.key}`)}
                  </span>
                </li>
              ))}
            </ul>
            <Button
              full
              variant={p.featured ? 'primary' : 'secondary'}
              disabled={disabled}
              onClick={() => onChoose(p.id)}
            >
              {t(`orgCreate.plan.${p.id}.choose`)}
            </Button>
          </Card>
        ))}
      </div>
      <p className="sm muted" style={{ textAlign: 'center' }}>
        {t('orgCreate.demoNote')}
        {signedIn ? '' : ` ${t('orgCreate.signInNote')}`}
      </p>
    </>
  );
}

function OrgForm({
  plan,
  blocked,
  onInUse,
  onBack,
}: {
  plan: PlanId;
  blocked: boolean;
  onInUse: () => void;
  onBack: () => void;
}) {
  const me = useMe();
  const nav = useNavigate();
  const t = useT(cAdmin);
  const tc = useT(common);
  const load = useSession((s) => s.load);
  const setMode = useSession((s) => s.setMode);
  const [name, setName] = useState('');
  const [domain, setDomain] = useState('');
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<{ name?: string; domain?: string }>({});

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || blocked) return;
    const next: typeof errors = {};
    if (!name.trim()) next.name = t('orgCreate.nameRequired');
    if (domain.trim() && !DOMAIN_RE.test(domain.trim()))
      next.domain = t('orgCreate.domainInvalid');
    setErrors(next);
    if (next.name || next.domain) return;
    const body: CreateOrganizationRequest = { name: name.trim() };
    if (domain.trim()) body.domain = domain.trim().toLowerCase();
    setSaving(true);
    try {
      await api<OrganizationView>('/organizations', { method: 'POST', body });
      // API đặt tổ chức mới làm tổ chức đang làm việc; tải lại /me để có vai trò Quản trị.
      await load();
      setMode('admin');
      toast(t('orgCreate.created'));
      nav(P.orgMembers);
    } catch (err) {
      if (isApiError(err, 'ACCOUNT_IN_USE')) onInUse();
      else if (isApiError(err, 'ORG_NAME_EXISTS'))
        setErrors({ name: errorMessage(err) });
      else if (isApiError(err, 'VALIDATION_FAILED')) {
        const f = fieldErrors(err);
        setErrors({ name: f.name, domain: f.domain });
        if (!f.name && !f.domain) toast(errorMessage(err), 'danger');
      } else toast(errorMessage(err, t('orgCreate.createFailed')), 'danger');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={(e) => void submit(e)}
      noValidate
      style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
    >
      <Card
        style={{
          padding: '14px 20px',
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          flexWrap: 'wrap',
          background: 'var(--role-bg)',
        }}
      >
        <span style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
          <span className="cap muted">{t('orgCreate.chosenPlan')}</span>
          <span className="md">
            {t(`orgCreate.plan.${plan}.name`)} ·{' '}
            {t(`orgCreate.plan.${plan}.price`)}{' '}
            {t(`orgCreate.plan.${plan}.period`)}
          </span>
        </span>
        <Button variant="ghost" size="sm" icon={ArrowLeft} onClick={onBack}>
          {t('orgCreate.changePlan')}
        </Button>
      </Card>
      <Card
        style={{
          padding: 24,
          display: 'flex',
          flexDirection: 'column',
          gap: 20,
        }}
      >
        <TextField
          label={t('orgCreate.nameLabel')}
          placeholder={t('orgCreate.namePlaceholder')}
          value={name}
          error={errors.name}
          onChange={(e) => setName(e.target.value)}
        />
        <TextField
          label={t('orgCreate.domainLabel')}
          placeholder="hcmus.edu.vn"
          value={domain}
          error={errors.domain}
          hint={t('orgCreate.domainHint')}
          onChange={(e) => setDomain(e.target.value)}
        />
        <TextField
          label={t('orgCreate.ownerLabel')}
          readOnly
          value={me ? `${me.name} · ${me.email}` : ''}
          hint={t('orgCreate.ownerHint')}
        />
        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <Button variant="ghost" to={P.enter}>
            {tc('action.cancel')}
          </Button>
          <Button type="submit" disabled={blocked || saving}>
            {t('orgCreate.submit')}
          </Button>
        </div>
      </Card>
      <p className="cap muted">{t('orgCreate.demoNote')}</p>
    </form>
  );
}

export default OrgCreatePage;
