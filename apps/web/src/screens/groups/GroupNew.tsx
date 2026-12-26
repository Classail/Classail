'use client';

import { useState } from 'react';
import type { ClassDetail, ClassSummary, Paginated } from '@classail/contracts';
import { Globe, Lock } from 'lucide-react';
import { Button, Ic, Notice, TextField, toast } from '@classail/ui';
import { useNavigate } from '@classail/web-core/router';
import {
  api,
  errorMessage,
  fieldErrors,
  isApiError,
} from '@classail/web-core/api';
import { useApiQuery } from '@classail/web-core/query';
import { useMe } from '@classail/web-core/session';
import { common, useT } from '@classail/web-core/i18n';
import { PageShell, refreshTeacherClasses } from '../../shells';
import { PLAN_OFFER, refreshPlan, usePlan } from '../../lib/plan';
import { useSettingsDialog } from '../../lib/settingsDialog';
import { eGroups } from '../../lib/i18n/messages/e-groups';
import { ePlan } from '../../lib/i18n/messages/e-plan';
import { P } from '../../routes';

/**
 * NH-08 Tạo nhóm. Chỉ loại Lớp học mở (RB-127); nhóm nào cũng Riêng tư cho tới khi có nhóm Công khai. Đủ số nhóm của
 * gói (RB-125) thì nói ngay đầu biểu mẫu, không để điền xong mới báo lỗi.
 */
export default function GroupNew() {
  const nav = useNavigate();
  const me = useMe();
  const t = useT(eGroups);
  const tp = useT(ePlan);
  const tc = useT(common);
  const { plan, allows } = usePlan();
  const openSettings = useSettingsDialog((s) => s.open);
  const [name, setName] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState(false);

  // Đếm từ danh sách thay vì hồ sơ, để đúng ngay cả khi hồ sơ chưa tải lại. Lớp cũ của tổ chức không tính (RB-135).
  const q = useApiQuery(
    ['group-count', me?.id],
    () =>
      api<Paginated<ClassSummary>>('/classes', {
        query: { pageSize: 100 },
      }).then((p) => p.data.filter((c) => !c.archived && !c.orgName).length),
    { enabled: !!me },
  );
  const used = q.data ?? plan?.used.classes ?? 0;
  const max = plan?.limits.maxClasses ?? 0;
  const full = refused || (!!plan && used >= max);
  const over = !!plan && used > max;
  const pro = allows('CLASS_LIVE');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || full) return;
    if (!name.trim()) {
      setErr(t('form.nameRequired'));
      return;
    }
    setBusy(true);
    try {
      const created = await api<ClassDetail>('/classes', {
        method: 'POST',
        body: { name: name.trim(), kind: 'CLASS' },
      });
      toast(t('form.created'));
      refreshTeacherClasses();
      void refreshPlan();
      nav(P.classDetail(created.id));
    } catch (e2) {
      const fe = fieldErrors(e2);
      if (fe.name) setErr(fe.name);
      else if (isApiError(e2, 'PLAN_LIMIT_REACHED')) setRefused(true);
      else toast(errorMessage(e2, t('form.failed')), 'danger');
      setBusy(false);
    }
  };

  const soon = <span className="badge">{t('form.soon')}</span>;
  return (
    <PageShell
      title={t('create')}
      sub={t('form.lead')}
      crumb={{ label: t('title'), to: P.groups }}
      width={760}
      onClasses
    >
      <form
        onSubmit={(e) => void submit(e)}
        noValidate
        style={{ display: 'flex', flexDirection: 'column', gap: 28 }}
      >
        {full && plan && (
          <Notice
            tone="warning"
            title={tp(over ? 'limit.overTitle' : 'limit.title', {
              used,
              max,
              plan: plan.name,
            })}
          >
            <p>
              {pro
                ? tp('limit.textPro')
                : tp(over ? 'limit.overText' : 'limit.text', {
                    max,
                    pro: PLAN_OFFER.pro.classes,
                  })}
            </p>
            <p
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 12,
                marginTop: 12,
              }}
            >
              {!pro && (
                <Button size="sm" onClick={() => openSettings('plan')}>
                  {tp('seePro')}
                </Button>
              )}
              <Button size="sm" variant="secondary" to={P.groups}>
                {tp('limit.choose')}
              </Button>
            </p>
          </Notice>
        )}
        <fieldset className="option-card-field">
          <legend>{t('form.type')}</legend>
          <p className="sm muted">{t('form.typeHint')}</p>
          <div className="option-card-list">
            <label className="option-card">
              <input type="radio" name="group-type" defaultChecked />
              <span>
                <span className="md">{t('form.class')}</span>
                <span className="sm muted">{t('form.classText')}</span>
              </span>
            </label>
            {(['club', 'study'] as const).map((type) => (
              <label key={type} className="option-card">
                <input type="radio" name="group-type" disabled />
                <span>
                  <span className="md">{t(`form.${type}`)}</span>
                  <span className="sm">{t(`form.${type}Text`)}</span>
                  {soon}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <TextField
          label={t('form.name')}
          value={name}
          placeholder={t('form.namePlaceholder')}
          hint={t('form.nameHint')}
          error={err || undefined}
          maxLength={80}
          onChange={(e) => {
            setName(e.target.value);
            setErr('');
          }}
        />
        <fieldset className="option-card-field">
          <legend>{t('form.access')}</legend>
          <div className="option-card-list">
            <label className="option-card">
              <input type="radio" name="group-access" defaultChecked />
              <span>
                <span className="md option-card-title">
                  <Ic i={Lock} size={16} />
                  {t('form.private')}
                </span>
                <span className="sm muted">{t('form.privateText')}</span>
              </span>
            </label>
            <label className="option-card">
              <input type="radio" name="group-access" disabled />
              <span>
                <span className="md option-card-title">
                  <Ic i={Globe} size={16} />
                  {t('form.public')}
                </span>
                <span className="sm">{t('form.publicText')}</span>
                {soon}
              </span>
            </label>
          </div>
        </fieldset>
        <div className="page-actions">
          <Button type="submit" disabled={busy || full}>
            {t('form.submit')}
          </Button>
          <Button variant="ghost" to={P.groups}>
            {tc('action.cancel')}
          </Button>
          {plan && (
            <span className="sm muted">
              {t('form.used', { plan: plan.name, used, max })}
            </span>
          )}
        </div>
      </form>
    </PageShell>
  );
}
