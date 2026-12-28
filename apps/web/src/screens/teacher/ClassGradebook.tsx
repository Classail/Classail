'use client';

import { useState } from 'react';
import type { ClassGradebook as Gradebook } from '@classail/contracts';
import { Download, GraduationCap } from 'lucide-react';
import { api, downloadFile, errorMessage } from '@classail/web-core/api';
import { useApiQuery } from '@classail/web-core/query';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  IllCalculator,
  SkelTable,
  toast,
} from '@classail/ui';
import { AccountAvatar } from '../../components/AccountAvatar';
import { Forbidden } from './Gate';
import { classQueryKey, isClassForbidden } from './classApi';
import { common, useLocaleTag, useT } from '@classail/web-core/i18n';
import { eClass } from '../../lib/i18n/messages/e-class';

/** Bảng điểm lấy trực tiếp từ các hoạt động đã công bố (RB-60). `readOnly`: gói Pro đã hết hạn, chỉ xem và xuất (RB-126). */
export function ClassGradebook({
  classId,
  readOnly = false,
}: {
  classId: string;
  readOnly?: boolean;
}) {
  const q = useApiQuery([...classQueryKey(classId), 'gradebook'], () =>
    api<Gradebook>(`/classes/${classId}/gradebook`),
  );
  const [busy, setBusy] = useState(false);
  const t = useT(eClass);
  const tc = useT(common);
  const localeTag = useLocaleTag();
  if (q.error && isClassForbidden(q.error))
    return <Forbidden error={q.error} kind="class" />;
  if (q.state === 'loading')
    return (
      <SkelTable
        heads={[
          t('gradebook.studentId'),
          t('gradebook.name'),
          t('gradebook.average'),
        ]}
        rows={3}
      />
    );
  if (q.state === 'error' || !q.data)
    return <ErrorState title={t('gradebook.loadFailed')} onRetry={q.retry} />;
  const gb = q.data;
  const download = async () => {
    setBusy(true);
    try {
      await downloadFile(
        `/classes/${classId}/gradebook.xlsx`,
        'bang-diem.xlsx',
      );
    } catch (e) {
      toast(errorMessage(e, t('gradebook.downloadFailed')), 'danger');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card style={{ padding: 20 }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          gap: 16,
          flexWrap: 'wrap',
          marginBottom: 16,
        }}
      >
        <div>
          <h2 className="h2" style={{ display: 'flex', gap: 8 }}>
            {t('gradebook.title')}
            {readOnly && (
              <Badge tone="neutral">{t('gradebook.readOnly')}</Badge>
            )}
          </h2>
          <p className="sm muted">
            {t(readOnly ? 'gradebook.readOnlyHint' : 'gradebook.hint')}
          </p>
        </div>
        <Button
          icon={Download}
          variant="secondary"
          disabled={busy}
          onClick={() => void download()}
        >
          {busy ? tc('state.loading') : t('gradebook.export')}
        </Button>
      </div>
      {gb.rows.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title={t('gradebook.noStudentsTitle')}
          text={t('gradebook.noStudentsText')}
        />
      ) : gb.columns.length === 0 ? (
        <EmptyState
          illustration={<IllCalculator size={104} />}
          icon={GraduationCap}
          title={t('gradebook.noScoresTitle')}
          text={t('gradebook.noScoresText')}
        />
      ) : (
        <div
          style={{ overflowX: 'auto' }}
          tabIndex={0}
          role="region"
          aria-label={t('gradebook.region')}
        >
          <table className="table">
            <caption className="sr-only">
              {t('gradebook.caption', { name: gb.className })}
            </caption>
            <thead>
              <tr>
                <th scope="col">{t('gradebook.studentId')}</th>
                <th scope="col">{t('gradebook.name')}</th>
                <th scope="col">{t('gradebook.status')}</th>
                {gb.columns.map((c) => (
                  <th scope="col" key={c.activityId}>
                    {c.title}
                    <div className="cap muted">
                      {t(`gradebook.type.${c.type}`)}
                      <br />
                      {new Date(c.publishedAt).toLocaleDateString(localeTag)}
                    </div>
                  </th>
                ))}
                <th scope="col">{t('gradebook.average10')}</th>
              </tr>
            </thead>
            <tbody>
              {gb.rows.map((r) => (
                <tr key={r.accountId}>
                  <td>{r.studentId ?? '—'}</td>
                  <th scope="row" className="th-person">
                    <span className="person">
                      <AccountAvatar
                        avatar={r.avatar}
                        name={r.name}
                        size={28}
                      />
                      {r.name}
                    </span>
                  </th>
                  <td>
                    {r.left ? (
                      <Badge tone="neutral">{t('gradebook.left')}</Badge>
                    ) : r.activated ? (
                      t('gradebook.activated')
                    ) : (
                      t('gradebook.notActivated')
                    )}
                  </td>
                  {r.cells.map((c, i) => (
                    <td key={gb.columns[i].activityId}>
                      {c ? (
                        <>
                          {c.grade10}
                          <div className="cap muted">
                            {t('gradebook.correct', {
                              correct: c.correctCount,
                              total: gb.columns[i].questionCount,
                            })}
                          </div>
                        </>
                      ) : (
                        <span aria-label={t('gradebook.notTaken')}>—</span>
                      )}
                    </td>
                  ))}
                  <td>
                    <strong>{r.average10 ?? '—'}</strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
