'use client';

import { useState } from 'react';
import { useNavigate } from '@/lib/router';
import { CircleCheck } from 'lucide-react';
import { TeacherShell } from '../../shells';
import type {
  CreateOrganizationRequest,
  OrganizationView,
} from '@aquora/contracts';
import { api, errorMessage, fieldErrors, isApiError } from '@/lib/api';
import { hasRole, useMe, useSession } from '@/lib/session';
import { Badge, Button, Card, Ic, Notice, TextField, toast } from '../../ui';
import { P } from '../../routes';
import { common, useT } from '@/lib/i18n';
import { cAdmin } from '@/lib/i18n/messages/c-admin';

const DOMAIN_RE = /^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i;

const PERKS = [
  'orgCreate.perk1',
  'orgCreate.perk2',
  'orgCreate.perk3',
] as const;

/** A-01 Đăng ký tổ chức Enterprise: giá và số thành viên là dữ liệu mẫu, không có thanh toán. */
export function OrgCreatePage() {
  const me = useMe();
  const nav = useNavigate();
  const t = useT(cAdmin);
  const tc = useT(common);
  const load = useSession((s) => s.load);
  const setMode = useSession((s) => s.setMode);
  // RB-44: tài khoản đã dạy hoặc học không thành tài khoản quản trị. /me chỉ cho biết vai trò Giảng viên, Người học;
  // tài khoản đã soạn quiz hay làm bài thì API trả ACCOUNT_IN_USE khi bấm tạo.
  const [inUse, setInUse] = useState(false);
  const blocked = inUse || hasRole(me, 'TEACHER') || hasRole(me, 'LEARNER');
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
      if (isApiError(err, 'ACCOUNT_IN_USE')) setInUse(true);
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
    <TeacherShell
      role="admin"
      active="members"
      title={t('orgCreate.title')}
      sub={t('orgCreate.sub')}
    >
      <form
        onSubmit={(e) => void submit(e)}
        noValidate
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 24,
          alignItems: 'flex-start',
          maxWidth: 1000,
        }}
      >
        <Card
          style={{
            padding: 24,
            display: 'flex',
            flexDirection: 'column',
            gap: 20,
            flex: '1 1 380px',
            minWidth: 0,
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
          {blocked && (
            <Notice tone="warning" title={t('orgCreate.blockedTitle')}>
              {t('orgCreate.blockedText')}
            </Notice>
          )}
          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              gap: 12,
              flexWrap: 'wrap',
            }}
          >
            <Button variant="ghost" to={P.quizzes}>
              {tc('action.cancel')}
            </Button>
            <Button type="submit" disabled={blocked || saving}>
              {t('orgCreate.submit')}
            </Button>
          </div>
        </Card>

        <div style={{ flex: '0 1 360px', minWidth: 280 }}>
          <div
            className="card"
            style={{
              padding: 20,
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
              background: 'var(--primary-bg)',
              boxShadow: 'var(--shadow-sm)',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <span className="h3">{t('enterprise')}</span>
              <Badge bg="#FFFFFF">{t('orgCreate.selected')}</Badge>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span
                className="display num"
                style={{
                  fontSize: 34,
                  lineHeight: '40px',
                  whiteSpace: 'nowrap',
                }}
              >
                {t('orgCreate.price')}
              </span>
              <span className="sm muted">{t('orgCreate.maxMembers')}</span>
            </div>
            <ul
              className="sm"
              style={{ display: 'flex', flexDirection: 'column', gap: 6 }}
            >
              {PERKS.map((perk) => (
                <li key={perk} style={{ display: 'flex', gap: 8 }}>
                  <span
                    style={{
                      color: 'var(--success)',
                      display: 'inline-flex',
                      marginTop: 2,
                    }}
                  >
                    <Ic i={CircleCheck} size={16} />
                  </span>
                  {t(perk)}
                </li>
              ))}
            </ul>
            <span className="cap muted">{t('orgCreate.sampleNote')}</span>
          </div>
        </div>
      </form>
    </TeacherShell>
  );
}
